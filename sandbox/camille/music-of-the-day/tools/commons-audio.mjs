#!/usr/bin/env node
// Recordings on Wikimedia Commons a widget may play, per composer (Sacha, November 20, 2026; for "Une œuvre classique
// par jour").
//
//   node sandbox/camille/music-of-the-day/tools/commons-audio.mjs                every composer below → data/music-candidates.json
//   node sandbox/camille/music-of-the-day/tools/commons-audio.mjs "Erik Satie"   one composer, printed (nothing written)
//
// For each composer it searches Commons' audio files by the names below and keeps those:
//   - that are recordings: no MIDI, no spoken word (Lingua Libre's pronunciations "LL-…", a concert hall's spoken
//     introductions "Inleiding…"), at least 30 seconds;
//   - whose licence a widget can follow: public domain, CC0, CC BY, CC BY-SA (never NC, ND, or anything else);
//   - that name the composer (in the file's title, description or categories), so a search's stray hits stay out.
// Each candidate: title, composer, performer (Commons' "Artist" field, as text), duration, licence and its URL,
// whether a credit is required, the file page, and a URL a browser plays everywhere: the original when it's MP3,
// else Commons' MP3 transcode (served with CORS). Candidates are for a person to listen to and choose, not to ship as
// they are.
//
// Commons' API: one request every two seconds, waiting when it says so (429, Retry-After), the project's User-Agent
// (lib/wikimedia.mjs since November 21, 2026; its waits are said on stderr).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { helpIfAsked } from '../../../../tools/lib/args.mjs';
import { apiUrl, decodeEntities, pacer } from '../../../../tools/lib/wikimedia.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, '..', 'data', 'music-candidates.json');

// The composers asked for, and the names their files go by on Commons.
const COMPOSERS = [
  { name: 'Johann Sebastian Bach', search: ['"Johann Sebastian Bach"', 'Bach BWV'], match: /\bbach\b|\bbwv\b/i },
  { name: 'Antonio Vivaldi', search: ['Vivaldi'], match: /vivaldi/i },
  { name: 'Wolfgang Amadeus Mozart', search: ['Mozart'], match: /mozart/i, exclude: /leopold\s+mozart/i },
  { name: 'Ludwig van Beethoven', search: ['Beethoven'], match: /beethoven/i },
  { name: 'Franz Schubert', search: ['Schubert'], match: /schubert/i },
  { name: 'Frédéric Chopin', search: ['Chopin'], match: /chopin/i },
  // Robert, not Clara: a file naming Clara is hers (or both), never counted as his.
  { name: 'Robert Schumann', search: ['"Robert Schumann"', 'Schumann Träumerei', 'Schumann Kinderszenen'], match: /schumann/i, exclude: /clara|wieck/i },
  { name: 'Edvard Grieg', search: ['Grieg'], match: /grieg/i },
  { name: 'Gabriel Fauré', search: ['Fauré', 'Faure'], match: /faur[ée]/i },
  { name: 'Claude Debussy', search: ['Debussy'], match: /debussy/i },
  { name: 'Erik Satie', search: ['Satie'], match: /satie/i },
  { name: 'Fanny Hensel', search: ['"Fanny Hensel"', '"Fanny Mendelssohn"'], match: /fanny\s+(hensel|mendelssohn|cäcilie)|hensel,\s*fanny/i },
  { name: 'Clara Schumann', search: ['"Clara Schumann"', '"Clara Wieck"'], match: /clara\s+(schumann|wieck)|schumann,\s*clara/i },
  { name: 'Lili Boulanger', search: ['"Lili Boulanger"'], match: /lili\s+boulanger/i },
  { name: 'Cécile Chaminade', search: ['Chaminade'], match: /chaminade/i },
  { name: 'Amy Beach', search: ['"Amy Beach"', '"H. H. A. Beach"'], match: /amy\s+beach|h\.\s*h\.\s*a\.\s*beach|beach,\s*amy/i },
  { name: 'Hildegard von Bingen', search: ['"Hildegard von Bingen"', 'Hildegard Bingen'], match: /hildegard/i },
];

const OK_LICENCE = /^(public domain|pd\b|pd-|cc0|cc[- ]by(?:[- ]sa)?[- ]\d)/i;
const SPOKEN = /^File:LL-|inleiding|pronunciation|\bspoken\b/i;
const MIN_SECONDS = 30;

// Too many requests, the servers lagging or the network dropping: waited out, as asked (Retry-After), else longer
// each time.
const get = pacer({ name: 'Commons', gap: 2000, wait: 20, attempts: 6 });
const api = (params) => get(apiUrl('commons.wikimedia.org', params));

const text = (html = '') =>
  decodeEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

/** The audio files a search finds, with what's needed to judge them (up to `max`). */
async function searchAudio(q, max = 150) {
  const out = [];
  let offset = 0;
  while (offset !== undefined && out.length < max) {
    const j = await api({
      action: 'query',
      generator: 'search',
      gsrnamespace: '6',
      gsrsearch: `${q} filetype:audio`,
      gsrlimit: '50',
      gsroffset: String(offset),
      prop: 'videoinfo',
      viprop: 'url|mime|size|extmetadata|derivatives',
      viextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|ObjectName|ImageDescription|Categories|AttributionRequired',
    });
    for (const p of j.query?.pages ?? []) if (p.videoinfo?.[0]) out.push({ title: p.title, ...p.videoinfo[0] });
    offset = j.continue?.gsroffset;
  }
  return out;
}

function candidate(f, composer) {
  const m = f.extmetadata ?? {};
  const v = (k) => m[k]?.value ?? '';
  const licence = text(v('LicenseShortName'));
  const about = `${f.title} ${text(v('ObjectName'))} ${text(v('ImageDescription'))} ${v('Categories')}`;
  const why = [];
  if (/midi/i.test(f.mime)) why.push('MIDI');
  if (SPOKEN.test(f.title)) why.push('spoken');
  if (!OK_LICENCE.test(licence)) why.push(`licence ${licence || 'unknown'}`);
  if (!composer.match.test(about)) why.push('composer not named');
  else if (composer.exclude?.test(about)) why.push('another composer');
  if (!(f.duration >= MIN_SECONDS)) why.push(`under ${MIN_SECONDS} s`);
  if (why.length) return { skip: why.join(', ') };
  const mp3 = f.mime === 'audio/mpeg' ? f.url : f.derivatives?.find((d) => d.type?.startsWith('audio/mpeg'))?.src;
  if (!mp3) return { skip: 'no MP3' };
  return {
    title: text(v('ObjectName')) || f.title.replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, ''),
    composer: composer.name,
    performer: text(v('Artist')) || null,
    durationSeconds: Math.round(f.duration),
    licence,
    licenceUrl: v('LicenseUrl') || null,
    creditRequired: !/^(public domain|pd\b|pd-|cc0)/i.test(licence),
    filePage: f.descriptionurl,
    mp3,
    original: f.url,
  };
}

export async function candidatesFor(composer) {
  const seen = new Map();
  const skipped = {};
  for (const q of composer.search) {
    for (const f of await searchAudio(q)) {
      if (seen.has(f.title)) continue;
      const c = candidate(f, composer);
      if (c.skip) {
        skipped[c.skip] = (skipped[c.skip] ?? 0) + 1;
        seen.set(f.title, null);
      } else seen.set(f.title, c);
    }
  }
  // One recording uploaded twice (an .ogg and its .wav): one entry, the lighter file.
  const one = new Map();
  for (const c of [...seen.values()].filter(Boolean)) {
    const k = decodeURIComponent(c.filePage).replace(/\.[a-z0-9]+$/i, '');
    if (!one.has(k) || /\.wav$/i.test(one.get(k).original)) one.set(k, c);
  }
  const kept = [...one.values()].sort((a, b) => a.title.localeCompare(b.title));
  return { kept, skipped };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  helpIfAsked(import.meta.url);
  const only = process.argv[2];
  const list = only ? COMPOSERS.filter((c) => c.name.toLowerCase().includes(only.toLowerCase())) : COMPOSERS;
  if (!list.length) {
    console.log(`No composer "${only}"; known: ${COMPOSERS.map((c) => c.name).join(', ')}`);
    process.exit(1);
  }
  const all = [];
  for (const [i, c] of list.entries()) {
    console.log(`[${i + 1}/${list.length}] ${c.name}…`);
    const { kept, skipped } = await candidatesFor(c);
    console.log(
      `  ${kept.length} kept; skipped: ${
        Object.entries(skipped)
          .map(([k, n]) => `${n} ${k}`)
          .join('; ') || 'none'
      }`,
    );
    for (const k of only ? kept : kept.slice(0, 3))
      console.log(`   ${k.title} | ${k.performer ?? '?'} | ${Math.round(k.durationSeconds / 60)} min | ${k.licence}`);
    all.push(...kept);
  }
  if (!only) {
    const byComposer = Object.fromEntries(COMPOSERS.map((c) => [c.name, all.filter((a) => a.composer === c.name).length]));
    const before = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
    const extra = before.byHand ?? [];
    const notChosen = before.notChosen ?? [];
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(
      OUT,
      JSON.stringify(
        { made: new Date().toISOString().slice(0, 10), by: 'tools/commons-audio.mjs', counts: byComposer, candidates: all, byHand: extra, notChosen },
        null,
        2,
      ) + '\n',
    );
    console.log(
      `\n${all.length} candidates (${Object.entries(byComposer)
        .map(([k, n]) => `${k} ${n}`)
        .join(', ')}) → ${OUT}`,
    );
    console.log('Entries added by hand (byHand, notChosen) are kept from the previous file.');
  }
}
