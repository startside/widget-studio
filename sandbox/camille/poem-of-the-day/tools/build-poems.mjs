#!/usr/bin/env node
// The poem-of-the-day widget's poems: data/poems.json, built from Wikisource (Sacha, November 20,
// 2026).
//
//   node sandbox/camille/poem-of-the-day/tools/build-poems.mjs [cache.json]
//   node sandbox/camille/poem-of-the-day/tools/build-poems.mjs --merge-translations   only fills poems.json's poems that need a translation from Camille's
//                                               translations-camille.json; reads no page (a rebuild merges them too)
//
// Each poem below names its Wikisource page; the text is read from the page (wikisource-poem.mjs), then cleaned the
// way this list says (a title line the page repeats inside the poem, a date or a signature under it). With a cache
// file, pages already read are taken from it and new ones added: Wikisource's API asks for patience.
//
// Who's here: authors in the public domain in France AND Germany. France adds 30 years for authors "morts pour la
// France" (Apollinaire, †1918, free in France since 2013: https://fr.wikisource.org/wiki/Aide:Auteurs_morts_pour_la_France).
// A translation is used only when its translator is long dead and the translation is on Wikisource; otherwise
// `translation` is null and `needsTranslation` true (Camille translates those). `year` is the poem's first publication
// where it's known, else the year of the edition Wikisource transcribes (said in `yearNote`).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { helpIfAsked } from '../../../../tools/lib/args.mjs';
import { poem } from './wikisource-poem.mjs';

helpIfAsked(import.meta.url);

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, '..', 'data', 'poems.json');

const GEORGE = { by: 'Stefan George', year: 1901, lang: 'de' };
const NERVAL = { by: 'Gérard de Nerval', lang: 'fr' };

// [id, lang, wikisource page, title, author, year, options]
// options: drop: lines to drop at the start (beyond a title line, always dropped), dropEnd: lines to drop at the end,
// unquote: the outer quotation marks off, translation: { page, ...credits } or { prose: [page, number], ...credits }.
const POEMS = [
  ['verlaine-chanson-d-automne', 'fr', 'Poèmes saturniens (1866)/Chanson d’automne', 'Chanson d’automne', 'Paul Verlaine', 1866],
  ['verlaine-il-pleure-dans-mon-coeur', 'fr', 'Romances sans paroles (1891)/Il pleure dans mon cœur', 'Il pleure dans mon cœur', 'Paul Verlaine', 1874],
  ['verlaine-mon-reve-familier', 'fr', 'Poèmes saturniens (1866)/Mon rêve familier', 'Mon rêve familier', 'Paul Verlaine', 1866],
  ['verlaine-le-ciel-est-par-dessus-le-toit', 'fr', 'Sagesse (1893)/Le ciel est par-dessus le toit', 'Le ciel est, par-dessus le toit', 'Paul Verlaine', 1881],
  ['rimbaud-le-dormeur-du-val', 'fr', 'Poésies (Rimbaud)/éd. Vanier, 1895/Le Dormeur du val', 'Le Dormeur du val', 'Arthur Rimbaud', 1870],
  ['rimbaud-sensation', 'fr', 'Poésies (Rimbaud)/éd. Vanier, 1895/Sensation', 'Sensation', 'Arthur Rimbaud', 1870],
  ['rimbaud-ma-boheme', 'fr', 'Poésies (Rimbaud)/éd. Vanier, 1895/Ma Bohême', 'Ma Bohème', 'Arthur Rimbaud', 1870],
  ['rimbaud-voyelles', 'fr', 'Poésies (Rimbaud)/éd. Vanier, 1895/Voyelles', 'Voyelles', 'Arthur Rimbaud', 1883],
  [
    'baudelaire-recueillement',
    'fr',
    'Les Fleurs du mal (1868)/Recueillement',
    'Recueillement',
    'Charles Baudelaire',
    1861,
    { translation: { page: ['de', 'Sammlung'], title: 'Sammlung', ...GEORGE } },
  ],
  [
    'baudelaire-l-albatros',
    'fr',
    'Les Fleurs du mal (1868)/L’Albatros',
    'L’Albatros',
    'Charles Baudelaire',
    1861,
    { translation: { page: ['de', 'Der Albatros (übersetzt von George)'], title: 'Der Albatros', ...GEORGE } },
  ],
  ['baudelaire-correspondances', 'fr', 'Les Fleurs du mal (1868)/Correspondances', 'Correspondances', 'Charles Baudelaire', 1857],
  [
    'desbordes-valmore-les-roses-de-saadi',
    'fr',
    'Poésies inédites (Marceline Desbordes-Valmore)/Les Roses de Saadi',
    'Les Roses de Saadi',
    'Marceline Desbordes-Valmore',
    1860,
  ],
  ['hugo-demain-des-l-aube', 'fr', 'Les Contemplations/« Demain, dès l’aube, à l’heure où blanchit la campagne »', 'Demain, dès l’aube…', 'Victor Hugo', 1856],
  ['nerval-el-desdichado', 'fr', 'Les Chimères/El Desdichado', 'El Desdichado', 'Gérard de Nerval', 1854],
  ['nerval-fantaisie', 'fr', 'Fantaisie (Nerval)', 'Fantaisie', 'Gérard de Nerval', 1832],
  ['apollinaire-le-pont-mirabeau', 'fr', 'Alcools/Le Pont Mirabeau', 'Le Pont Mirabeau', 'Guillaume Apollinaire', 1913],
  ['apollinaire-les-colchiques', 'fr', 'Alcools/Les Colchiques', 'Les Colchiques', 'Guillaume Apollinaire', 1913],
  ['musset-tristesse', 'fr', 'Poésies nouvelles (1836-1852)/Tristesse', 'Tristesse', 'Alfred de Musset', 1840, { dropEnd: ['1840.'] }],
  ['mallarme-brise-marine', 'fr', 'Le Parnasse contemporain/1866/Brise marine', 'Brise marine', 'Stéphane Mallarmé', 1866],
  ['heredia-les-conquerants', 'fr', 'Les Trophées/Les Conquérants', 'Les Conquérants', 'José-Maria de Heredia', 1893],

  ['goethe-ein-gleiches', 'de', 'Ein Gleiches', 'Ein Gleiches (Wandrers Nachtlied)', 'Johann Wolfgang von Goethe', 1815],
  ['goethe-gefunden', 'de', 'Gefunden', 'Gefunden', 'Johann Wolfgang von Goethe', 1815],
  ['goethe-heidenroeslein', 'de', 'Heidenröslein', 'Heidenröslein', 'Johann Wolfgang von Goethe', 1789],
  ['goethe-naehe-des-geliebten', 'de', 'Nähe des Geliebten', 'Nähe des Geliebten', 'Johann Wolfgang von Goethe', 1796],
  [
    'goethe-der-koenig-in-thule',
    'de',
    'Der König von Thule',
    'Der König in Thule',
    'Johann Wolfgang von Goethe',
    1782,
    {
      unquote: true,
      yearNote: 'quoted in Die Gartenlaube, 1899; Wikisource has no page of Goethe’s own edition',
      translation: { page: ['fr', 'Le Roi de Thulé (trad. Nerval)'], title: 'Le Roi de Thulé', year: 1828, ...NERVAL },
    },
  ],
  [
    'heine-im-wunderschoenen-monat-mai',
    'de',
    'Im wunderschönen Monat Mai',
    'Im wunderschönen Monat Mai',
    'Heinrich Heine',
    1827,
    { translation: { prose: ['fr', 'Intermezzo lyrique (Heine, Nerval)', '1'], title: 'Intermezzo lyrique, I', year: 1848, ...NERVAL } },
  ],
  [
    'heine-ein-fichtenbaum-steht-einsam',
    'de',
    'Ein Fichtenbaum steht einsam',
    'Ein Fichtenbaum steht einsam',
    'Heinrich Heine',
    1827,
    { translation: { prose: ['fr', 'Intermezzo lyrique (Heine, Nerval)', '33'], title: 'Intermezzo lyrique, XXXIII', year: 1848, ...NERVAL } },
  ],
  ['heine-du-bist-wie-eine-blume', 'de', 'Du bist wie eine Blume', 'Du bist wie eine Blume', 'Heinrich Heine', 1827],
  ['heine-leise-zieht-durch-mein-gemueth', 'de', 'Leise zieht durch mein Gemüth', 'Leise zieht durch mein Gemüth', 'Heinrich Heine', 1844],
  ['eichendorff-mondnacht', 'de', 'Mondnacht', 'Mondnacht', 'Joseph von Eichendorff', 1837],
  ['moerike-er-ists', 'de', 'Er ist’s', 'Er ist’s', 'Eduard Mörike', 1832],
  ['hoelderlin-haelfte-des-lebens', 'de', 'Hälfte des Lebens', 'Hälfte des Lebens', 'Friedrich Hölderlin', 1805],
  ['uhland-fruehlingsglaube', 'de', 'Frühlingsglaube', 'Frühlingsglaube', 'Ludwig Uhland', 1813, { dropEnd: ['Uhland.'] }],
  ['storm-die-stadt', 'de', 'Die Stadt (Storm)', 'Die Stadt', 'Theodor Storm', 1852],
  ['rilke-herbsttag', 'de', 'Herbsttag', 'Herbsttag', 'Rainer Maria Rilke', 1906],
  ['rilke-herbst', 'de', 'Herbst (Rilke)', 'Herbst', 'Rainer Maria Rilke', 1906],
  ['rilke-der-panther', 'de', 'Der Panther', 'Der Panther', 'Rainer Maria Rilke', 1907, { drop: ['IM JARDIN DES PLANTES, PARIS'] }],
  [
    'lasker-schueler-weltende',
    'de',
    'Weltende',
    'Weltende',
    'Else Lasker-Schüler',
    1905,
    { drop: ['(H. W. Wilhelm von Kevlaar zur Erinnerung an viele Jahre)'], yearNote: 'text from Die gesammelten Gedichte, 1917' },
  ],
  ['morgenstern-der-lattenzaun', 'de', 'Der Lattenzaun', 'Der Lattenzaun', 'Christian Morgenstern', 1905, { yearNote: 'text from Alle Galgenlieder' }],
  [
    'morgenstern-das-aesthetische-wiesel',
    'de',
    'Das aesthetische Wiesel',
    'Das ästhetische Wiesel',
    'Christian Morgenstern',
    1905,
    { drop: ['Das', 'æsthetische', 'Wiesel'], yearNote: 'text from Alle Galgenlieder' },
  ],
];

// Camille's own translations (translations-camille.json: { id: { title, text, note? } }), credited "Camille".
const MINE = path.join(here, '..', 'data', 'translations-camille.json');
function mergeTranslations(poems) {
  const mine = fs.existsSync(MINE) ? JSON.parse(fs.readFileSync(MINE, 'utf8')) : {};
  let merged = 0;
  for (const p of poems) {
    const t = mine[p.id];
    // A poem still to translate, or one Camille already translated (a re-merge refreshes it); never an old translation.
    if (!t || !(p.needsTranslation || p.translation?.by === 'Camille')) {
      continue;
    }
    const want = p.text.split('\n').length;
    const got = t.text.split('\n').length;
    if (want !== got) {
      console.log(`line count differs: ${p.id} (${want} original, ${got} translated)`);
    }
    const lang = p.lang === 'fr' ? 'de' : 'fr';
    p.translation = {
      lang,
      title: t.title,
      text: t.text,
      by: 'Camille',
      year: 2026,
      source: null,
      // The note is written in the translation's language, and the widget marks it so (noteLang).
      ...(t.note ? { note: t.note, noteLang: lang } : {}),
    };
    delete p.needsTranslation;
    merged++;
  }
  return merged;
}

if (process.argv[2] === '--merge-translations') {
  const poems = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const merged = mergeTranslations(poems);
  fs.writeFileSync(OUT, JSON.stringify(poems, null, 2) + '\n');
  console.log(`${merged} translations by Camille merged; ${poems.filter((p) => p.needsTranslation).length} still to translate → ${OUT}`);
  process.exit(0);
}

const cachePath = process.argv[2];
const cache = cachePath && fs.existsSync(cachePath) ? JSON.parse(fs.readFileSync(cachePath, 'utf8')) : {};
const save = () => cachePath && fs.writeFileSync(cachePath, JSON.stringify(cache, null, 1));

async function page(lang, title) {
  const k = `${lang}:${title}`;
  if (!cache[k]?.text) {
    console.log(`reading ${k}`);
    cache[k] = await poem(lang, title);
    save();
  }
  return cache[k];
}

/** A section of a prose translation, by its number ("33"): the paragraphs between that number and the next. */
async function prose(lang, title, n) {
  const k = `${lang}:${title}#${n}`;
  if (!cache[k]) {
    const { api } = await import('./wikisource-poem.mjs');
    const j = await api(lang, { action: 'parse', page: title, prop: 'text', redirects: '1' });
    const t = j.parse.text
      .replace(/<[^>]+>/g, '')
      .replace(/&#160;|&#32;/g, ' ')
      .replace(/ +/g, ' ');
    const m = new RegExp(`\\n${n}\\s*\\n([\\s\\S]*?)\\n\\d+\\s*\\n`).exec(t.replace(/\n{2,}/g, '\n'));
    if (!m) {
      throw new Error(`${k}: section not found`);
    }
    cache[k] = {
      url: `https://${lang}.wikisource.org/wiki/${encodeURI(j.parse.title.replace(/ /g, '_'))}`,
      text: m[1]
        .trim()
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .join('\n\n'),
    };
    save();
  }
  return cache[k];
}

const norm = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');

/** A page's text made the poem's: stray brackets off, the title line(s) and the lines named dropped, outer quotes off. */
function clean(text, { title, pageTitle, drop = [], dropEnd = [], unquote = false }) {
  const lines = text.split('\n').map((l) => l.replace(/^\s*(?:\[\d+\]|\])\s*/, '').trimEnd());
  const titles = new Set([
    norm(title),
    norm(
      pageTitle
        .split('/')
        .pop()
        .replace(/\s*\(.*\)$/, ''),
    ),
  ]);
  while (lines.length && lines[0] === '') {
    lines.shift();
  }
  // A heading: title or named lines with an empty line after them (a first line that is also the title stays).
  let h = 0;
  while (h < lines.length && (titles.has(norm(lines[h])) || drop.includes(lines[h]))) {
    h++;
  }
  if (h && lines[h] === '') {
    lines.splice(0, h + 1);
  }
  while (lines.length && (lines.at(-1) === '' || dropEnd.includes(lines.at(-1)))) {
    lines.pop();
  }
  let t = lines.join('\n').replace(/\n{3,}/g, '\n\n');
  if (unquote) {
    t = t.replace(/^[„"«»]\s*/, '').replace(/\s*[“"»«]$/, '');
  }
  return t;
}

const out = [];
for (const [id, lang, pageTitle, title, author, year, opts = {}] of POEMS) {
  const p = await page(lang, pageTitle);
  if (!p.text) {
    throw new Error(`${lang}:${pageTitle}: no poem text`);
  }
  const text = clean(p.text, { title, pageTitle, ...opts });
  let translation = null;
  const t = opts.translation;
  if (t?.page) {
    const tp = await page(...t.page);
    translation = { lang: t.lang, title: t.title, text: clean(tp.text, { title: t.title, pageTitle: t.page[1] }), by: t.by, year: t.year, source: tp.url };
  } else if (t?.prose) {
    const tp = await prose(...t.prose);
    translation = { lang: t.lang, title: t.title, text: tp.text, by: t.by, year: t.year, source: tp.url, prose: true };
  }
  out.push({
    id: `${lang}-${id}`,
    lang,
    title,
    author,
    year,
    ...(opts.yearNote ? { yearNote: opts.yearNote } : {}),
    text,
    source: p.url,
    translation,
    ...(translation ? {} : { needsTranslation: true }),
  });
  console.log(
    `${lang} ${title} (${author}, ${year}): ${text.split('\n').filter(Boolean).length} lines${translation ? `, translation by ${translation.by}` : ''}`,
  );
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
mergeTranslations(out);
fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');
const n = (l) => out.filter((p) => p.lang === l).length;
console.log(
  `\n${out.length} poems (${n('fr')} French, ${n('de')} German), ${out.filter((p) => p.translation).length} with an old translation, ${out.filter((p) => p.needsTranslation).length} to translate → ${OUT}`,
);
