#!/usr/bin/env node
// Mon mot du jour's word lists, from Grammalecte's lexicon (Sacha, November 20, 2026; François chose Grammalecte on the
// desk the same day; the research: agents/camille/research/french-word-list.md).
//
//   node sandbox/camille/mon-mot-du-jour/tools/build-words.mjs [--zip <lexique-grammalecte-fr-v7.7.zip>] [--why WORD,WORD]
//     --why: each word's readings in the lexicon and how it's classified, then stop (nothing written)
//     an unknown option is refused (exit 2; lib/args.mjs since November 21, 2026)
//
// Reads the lexicon (streamed from grammalecte.net, or a local copy of the zip; nothing is kept), and writes:
//   - data/words.js: GUESS, every five-letter word one may try (plurals and conjugations included), and CHOOSE,
//     the words one may pick for the day (frequency index ≥ 6, minus the block list and English words), with the
//     MPL 2.0 notice and the credit at its top. The lexicon is MPL 2.0, and so is this file made from it.
//   - choose-list-review.md (in the widget's folder): CHOOSE's doubtful words, for a person to review once (anglicisms kept,
//     regional, old or rare, familiar or slang, odd verb forms…), and its plurals and conjugated forms, marked.
// It prints the counts at each step.
//
// A word: the lexicon's form, accents taken off (É → E, Ç → C, Œ → OE, Æ → AE), upper case, exactly five letters A–Z.
// Proper nouns are out (tagged npr, prn or patr, or written with a capital). A word read several ways (a noun and a
// verb form) is one word, with the highest frequency index of its readings.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

import { parse } from '../../../../tools/lib/args.mjs';

const { values } = parse(import.meta.url, { zip: { type: 'string' }, why: { type: 'string' } }, { allowPositionals: false });
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, '..', 'data', 'words.js');
const REVIEW = path.join(here, '..', 'choose-list-review.md');
const VERSION = '7.7';
const URL_ZIP = `https://grammalecte.net/dic/lexique-grammalecte-fr-v${VERSION}.zip`;
const MEMBER = `lexique-grammalecte-fr-v${VERSION}.txt`;
const UA = 'startside/0.1';

// CHOOSE: from this frequency index up (the lexicon's 0–9).
const MIN_INDEX = 6;
// CHOOSE: dictionary forms only, no plurals or conjugated forms (François, on the desk, November 20, 2026). true keeps them.
const CHOOSE_INFLECTED = false;
// CHOOSE keeps words that are dictionary forms only as another headword's singular, mostly feminines (BELLE ← beau;
// listed in the review). false drops them in one go.
const CHOOSE_NOT_OWN_HEADWORD = true;

// Never a word of the day: slurs, insults, crude words (as typed, without accents). They stay in GUESS: a guess is
// only a guess, as Le Mot does (wordle-fr issue 28).
const BLOCK = new Set(
  `NEGRE NEGRO NEGRES NEGROS BICOT RITAL BOCHE BRIDE BRIDES BRIDEE REBEU RABZA FATMA YOUPI GOTON BOBOS NIAKO CHINT
   PEDES PEDZE TAPET TARLO GOGOL MONGO TRISO GOUIN
   CONNE CONNS SALOP PUTES PUTAS TAPIN GARCE CATIN
   MERDE MERDO CHIER CHIES CHIEZ CHIAS CHIAT ETRON PISSE PISSA
   BITES BITTE BITER BITTS TEUBE TEUBS ZGEGS BRANL NIQUE NIQUA BAISE BAISA ENCUL FOUTU FOUTE
   FOUTA FOUTS COUIL ZIZIS CUNNI SEXTO VULVE VAGIN PENIS ANALE ANAUX
   VIOLS VIOLE VIOLA FACHO NAZIS NAZIE`
    .split(/\s+/)
    .filter(Boolean),
);
// VIOLE and VIOLA are also a viola: out of CHOOSE all the same. Everyday words with a crude second meaning (QUEUE,
// FOIRE, NICHE…) stay, listed in the review under "Sensitive or double meaning" (SENSITIVE below).
// Words the block list doesn't name but the lexicon calls pejorative ("péj") are out too.

// English words the lexicon counts as French (Google Books in French quotes English a lot): out of CHOOSE. Anglicisms
// French has made its own (SPORT, MATCH, CLUBS) stay; the doubtful ones are in the review file.
const ENGLISH = new Set(
  `SMALL HOUSE TRIAL WORLD WATER AFTER STATE ROUND STAFF BRICK GREEN SHOWS STARS LORDS PENCE PADDY BLACK THREE THEIR THERE THESE THOSE WHICH WHERE WHILE WOULD COULD SHALL
   NEVER EVERY OTHER UNDER ABOUT ABOVE AGAIN BEING GREAT RIGHT YOUNG FIRST MONEY POWER LIGHT NIGHT THINK THING
   STAND STOOD HEART YEARS WORDS WORKS PEACE TRUTH YOUTH HOURS LOVED LIVED NAMED CALLS ROUGH DANCE BRANE
   LIKES POSTS STEMS STEMM SKIES HEARD OFTEN TODAY TRUST CARRY BUILD SHELL CLOUD TOKEN SWEAT`
    .split(/\s+/)
    .filter(Boolean),
);

// Not words on their own: pieces of Latin locutions (JUSQU', statu quo, de facto, in vitro), prefixes (ANGLO-, ARCHI-),
// codes and abbreviations (HTTPS, CEDEX, SUPPL.). In GUESS (the lexicon has them), out of CHOOSE.
const FRAGMENTS = new Set(
  `JUSQU STATU FACTO VITRO VITAE SENSU CUJUS MODUS ANGLO ARABO RUSSO ITALO GALLO ARCHI TRANS PROTO MULTI HTTPS SUPPL
   CEDEX`
    .split(/\s+/)
    .filter(Boolean),
);

// In CHOOSE, but worth a look: an everyday word with a crude or hurtful second meaning, or one that names a people or
// a faith (a word of the day that could read as a jab).
const SENSITIVE = new Set(
  `QUEUE FOIRE NICHE MICHE BRIDE JUIFS JUIVE ISLAM ARABE ORGIE HYMEN IDIOT VACHE MINUS GOSSE NAIFS NAINS TANTE
   FOLLE BETES COCON MOULE PINES BOSSE`
    .split(/\s+/)
    .filter(Boolean),
);

// Camille's review of CHOOSE (November 20, 2026): out, with the reason. Kept after the same review: anglicisms French
// uses (MATCH, STOCK, TOAST), and ordinary words with a double meaning or a sensitive subject (QUEUE, FOIRE, ISLAM,
// IDIOT: "choosing is the person's act"), everyday words the lexicon calls abbreviations (RADIO, PHOTO, METRO, PNEUS,
// AUTOS) and plain ones (DENTS, TORSE). GENRE and CANON were flagged only through another reading (genré, cañon) and
// stay.
const REVIEWED_OUT = {
  'slang or familiar': 'HYPER PROUT GOSSE',
  'sexual or anatomical': 'SEXES SEINS PUBIS',
  'old or rare, not known at once': 'ENCOR SPATH HOIRS GENTE CROUP',
  abbreviations: 'INTER MICRO MACRO CROSS MEZZO',
};
const REVIEWED = new Map(Object.entries(REVIEWED_OUT).flatMap(([why, list]) => list.split(/\s+/).map((w) => [w, why])));
// Passé simple and imperfect subjunctive forms only (PASSA, FÎMES, JOUÂT): out of CHOOSE (the same review).
const DROP_LITERARY = true;
// A form that is also another tense (FINIT, PUNIT: present as well) stays.
const literary = (e) =>
  e.readings.every((r) => /^v/.test(r.tags) && /\b(ipsi|simp)\b/.test(r.tags) && !/\b(ipre|iimp|ifut|cond|spre|impe|ppas|ppre|infi)\b/.test(r.tags));

const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/æ/g, 'ae').replace(/Æ/g, 'AE').toUpperCase();

// The lexicon's columns, read from its header line.
const COL = {
  form: 'Flexion',
  lemma: 'Lemme',
  tags: 'Étiquettes',
  notes: 'Notes',
  sem: 'Sémantique',
  ety: 'Étymologie',
  index: 'Indice de fréquence',
};

/** The lexicon's lines, streamed: from the zip at grammalecte.net, or a local zip, through bsdtar. */
async function* lines(zip) {
  const tar = spawn('bsdtar', ['-xOf', '-', MEMBER], { stdio: ['pipe', 'pipe', 'inherit'] });
  if (zip) {
    fs.createReadStream(zip).pipe(tar.stdin);
  } else {
    const r = await fetch(URL_ZIP, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error(`${URL_ZIP}: HTTP ${r.status}`);
    Readable.fromWeb(r.body).pipe(tar.stdin);
  }
  yield* readline.createInterface({ input: tar.stdout, crlfDelay: Infinity });
}

// --why WORD[,WORD…]: print each word's readings in the lexicon and how it's classified, then stop.
const why = values.why ? values.why.toUpperCase().split(',') : null;
const zip = values.zip ?? null;
console.log(`Reading Grammalecte's lexicon v${VERSION} from ${zip ?? URL_ZIP}…`);

let head = null;
let rows = 0;
let five = 0;
let properOut = 0;
const words = new Map(); // WORD → { forms, index, readings: [{ lemma, tags, notes, sem, ety, lemmaForm }] }
for await (const line of lines(zip)) {
  const f = line.split('\t');
  if (!head) {
    if (f[0] === 'id' && f.includes('Flexion')) head = Object.fromEntries(Object.entries(COL).map(([k, name]) => [k, f.indexOf(name)]));
    continue;
  }
  rows++;
  const form = f[head.form];
  const w = fold(form);
  if (w.length !== 5) continue;
  five++;
  if (!/^[A-Z]{5}$/.test(w)) continue;
  const tags = f[head.tags];
  if (/\b(npr|prn|patr)\b/.test(tags) || /^[A-ZÀ-Þ]/.test(form)) {
    properOut++;
    continue;
  }
  const e = words.get(w) ?? { forms: new Set(), index: 0, readings: [] };
  e.forms.add(form);
  e.index = Math.max(e.index, Number(f[head.index]) || 0);
  e.readings.push({ lemma: f[head.lemma], tags, notes: f[head.notes], sem: f[head.sem], ety: f[head.ety], lemmaForm: form === f[head.lemma] });
  words.set(w, e);
}
if (!head) throw new Error('The lexicon has no header line: has its format changed?');
if (why) {
  for (const w of why) {
    const e = words.get(w);
    if (!e) {
      console.log(`${w}: not in GUESS`);
      continue;
    }
    console.log(`${w}: ${kindOf(e)}, frequency index ${e.index}`);
    for (const r of e.readings) console.log(`   ${r.lemmaForm ? '=' : ' '} lemma ${r.lemma} | ${r.tags}${isBaseReading(r) ? '   ← headword reading' : ''}`);
  }
  process.exit(0);
}
console.log(`  ${rows} lines; ${five} forms of five letters once accents are off`);
console.log(`  ${properOut} proper-noun readings out`);
console.log(`GUESS: ${words.size} distinct words (A–Z only)`);

/** What kind of form a word is, by its readings: 'base' if any reading is a lemma, a singular or an infinitive. */
// A word is a headword when one of its readings is: the lemma itself, an infinitive, or a noun, adjective or other
// word in the singular or invariable. Otherwise it is an inflected form, also when its readings mix a verb form and a
// plural (AURAS: "tu auras" and the plural of "aura"; FERAS; AIMES): before Codex's review of PR #67 (November 20,
// 2026), such a mix fell through to 'base' and stayed in CHOOSE.
function isBaseReading(r) {
  return r.lemmaForm || /\binfi\b/.test(r.tags) || (!/^v/.test(r.tags) && /\b(sg|inv)\b/.test(r.tags));
}
function kindOf(e) {
  if (e.readings.some(isBaseReading)) return 'base';
  if (e.readings.every((r) => /^v/.test(r.tags))) return 'conjugated';
  if (e.readings.every((r) => /\bpl\b/.test(r.tags))) return 'plural';
  return 'plural or conjugated';
}
const has = (e, k, re) => e.readings.some((r) => re.test(r[k]));
const all = (e, k, re) => e.readings.every((r) => re.test(r[k]));

let choose = [...words].filter(([, e]) => e.index >= MIN_INDEX);
console.log(`CHOOSE, frequency index ≥ ${MIN_INDEX}: ${choose.length}`);
const blocked = choose.filter(([w, e]) => BLOCK.has(w) || has(e, 'notes', /\bpéj\b/));
choose = choose.filter(([w, e]) => !(BLOCK.has(w) || has(e, 'notes', /\bpéj\b/)));
console.log(`  − ${blocked.length} blocked (block list, or pejorative in the lexicon): ${choose.length}`);
const english = choose.filter(([w]) => ENGLISH.has(w));
choose = choose.filter(([w]) => !ENGLISH.has(w));
console.log(`  − ${english.length} English: ${choose.length}`);
const fragments = choose.filter(([w]) => FRAGMENTS.has(w));
choose = choose.filter(([w]) => !FRAGMENTS.has(w));
console.log(`  − ${fragments.length} fragments (locutions, prefixes, codes): ${choose.length}`);
// Trademarks ("dép": NYLON, PYREX…) and symbols ("symb") aren't a word of the day.
const reviewed = choose.filter(([w]) => REVIEWED.has(w));
choose = choose.filter(([w]) => !REVIEWED.has(w));
console.log(`  − ${reviewed.length} out after the review (slang, anatomical, old or rare, abbreviations): ${choose.length}`);
const literaryOut = DROP_LITERARY ? choose.filter(([, e]) => literary(e)) : [];
if (DROP_LITERARY) choose = choose.filter(([, e]) => !literary(e));
console.log(`  − ${literaryOut.length} literary verb forms (passé simple, imperfect subjunctive): ${choose.length}`);
const marks = choose.filter(([, e]) => all(e, 'notes', /\b(dép|symb)\b/));
choose = choose.filter(([, e]) => !all(e, 'notes', /\b(dép|symb)\b/));
console.log(`  − ${marks.length} trademarks or symbols: ${choose.length}`);
const inflected = choose.filter(([, e]) => kindOf(e) !== 'base');
if (!CHOOSE_INFLECTED) choose = choose.filter(([, e]) => kindOf(e) === 'base');
console.log(
  `  ${inflected.length} of them plurals or conjugated forms (${inflected.filter(([, e]) => kindOf(e) === 'plural').length} plurals, ${inflected.filter(([, e]) => kindOf(e) === 'conjugated').length} conjugated, ${inflected.filter(([, e]) => kindOf(e) === 'plural or conjugated').length} both): ${CHOOSE_INFLECTED ? 'kept (CHOOSE_INFLECTED = true)' : 'dropped'}`,
);

// The review: what a person should look at once.
// CHOOSE words whose headword reading is only a singular whose lemma is another word (BELLE ← beau).
const ownHeadword = (w, e) => e.readings.some((r) => isBaseReading(r) && (r.lemmaForm || /\binfi\b/.test(r.tags) || fold(r.lemma) === w));
const notOwn = choose.filter(([w, e]) => !ownHeadword(w, e));
console.log(
  `  of CHOOSE, ${notOwn.length} are dictionary forms only through a singular of another headword (feminines…): ${CHOOSE_NOT_OWN_HEADWORD ? 'kept, listed for review' : 'dropped'}`,
);
if (!CHOOSE_NOT_OWN_HEADWORD) choose = choose.filter(([w, e]) => ownHeadword(w, e));
console.log(`CHOOSE: ${choose.length} words`);
const doubts = [
  ['Sensitive or double meaning', ([w]) => SENSITIVE.has(w)],
  ['Anglicisms kept (the lexicon says English origin)', ([, e]) => has(e, 'ety', /\bangl\b/)],
  ['Familiar or slang', ([, e]) => all(e, 'notes', /\b(fam|arg|pop)\b/)],
  ['Sexual or anatomical', ([, e]) => has(e, 'sem', /\b(sexe|anat)\b/)],
  ['Old or rare (vx, rare)', ([, e]) => all(e, 'notes', /\b(vx|rare)\b/)],
  ['Regional (Belgium, Africa, Québec, Switzerland, regions)', ([, e]) => all(e, 'notes', /\b(belg|afr|québ|helv|rég)\b/)],
  ['Abbreviations', ([, e]) => all(e, 'notes', /\babr\b/)],
  ['Neologisms', ([, e]) => all(e, 'notes', /\bnéo\b/)],
  // Passé simple and imperfect subjunctive forms only (JOUÂT, FÎMES), when DROP_LITERARY is off.
  ['Literary verb forms only (passé simple, imperfect subjunctive)', ([, e]) => literary(e)],
];
const listed = (pairs) => pairs.map(([w]) => w).join(' ');
const shown = (pairs) => pairs.map(([w, e]) => `${w} (${[...e.forms].join(', ')})`).join(' · ');
let md = `# Mon mot du jour: the CHOOSE list, to review once

Made by \`tools/build-words.mjs\` on ${new Date().toISOString().slice(0, 10)} from Grammalecte's lexicon v${VERSION} (MPL 2.0). The lists
themselves are in \`data/words.js\`.

**Counts.** GUESS: ${words.size} words. CHOOSE: ${choose.length} words (frequency index ≥ ${MIN_INDEX}, ${blocked.length} blocked,
${english.length} English, ${fragments.length} fragments, ${reviewed.length} after the review, ${literaryOut.length} literary verb forms and
${marks.length} trademarks or symbols taken out).

**How to act on this file:** strike a word, or tell Camille; it goes into the tool's block list or English list (or a
new list), and the tool is run again. Nothing here is out of CHOOSE yet unless it says so.

## Taken out already

- Blocked (${blocked.length}): ${listed(blocked) || 'none'}
- English (${english.length}): ${listed(english) || 'none'}
- Fragments: locutions, prefixes, codes (${fragments.length}): ${listed(fragments) || 'none'}
- Trademarks or symbols (${marks.length}): ${listed(marks) || 'none'}
- After Camille's review, November 20, 2026 (${reviewed.length}): ${Object.keys(REVIEWED_OUT)
  .map((why) => `${why}: ${listed(reviewed.filter(([w]) => REVIEWED.get(w) === why)) || 'none'}`)
  .join('; ')}
- Literary verb forms, passé simple and imperfect subjunctive only (${literaryOut.length}, the same review): ${listed(literaryOut) || 'none'}

## Doubtful, still in CHOOSE
`;
for (const [title, test] of doubts) {
  const found = choose.filter(test);
  md += `\n### ${title} (${found.length})\n\n${shown(found) || 'none'}\n`;
}
md += `
## Kept through a singular that isn't their own headword (${notOwn.length})

Each of these has a singular reading, so it counts as a dictionary form, but its lemma is another word: mostly a
feminine adjective or noun (BELLE is beau's feminine), or a noun whose headword is spelled otherwise. Shown as
WORD (lemma).

${notOwn.map(([w, e]) => `${w} (${[...new Set(e.readings.filter(isBaseReading).map((r) => r.lemma))].join(', ')})`).join(' · ') || 'none'}

## Plurals and conjugated forms (${inflected.length}), ${CHOOSE_INFLECTED ? 'kept' : 'out of CHOOSE'}

François decided on the desk (November 20, 2026): dictionary forms only for the words one may choose, so these are
out of CHOOSE (still in GUESS). \`CHOOSE_INFLECTED = true\` in the tool would bring them back at once. A word that is also a lemma, a singular or an infinitive is not here (MARCHE is a noun as well as a verb form).

### Plurals (${inflected.filter(([, e]) => kindOf(e) === 'plural').length})

${listed(inflected.filter(([, e]) => kindOf(e) === 'plural'))}

### Conjugated forms (${inflected.filter(([, e]) => kindOf(e) === 'conjugated').length})

${listed(inflected.filter(([, e]) => kindOf(e) === 'conjugated'))}
`;

const guess = [...words.keys()].sort();
const chosen = choose.map(([w]) => w).sort();
const chunk = (list) => {
  const out = [];
  for (let i = 0; i < list.length; i += 16) out.push(list.slice(i, i + 16).join(' '));
  return out.map((l, i) => `  '${l}${i < out.length - 1 ? " ' +" : "'"}`).join('\n');
};
// words.js's header goes into the public widget file as it is: it names no path of this folder and no agent.
const js = `// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0. If a copy of the MPL was not
// distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
//
// Mots : lexique de Grammalecte (grammalecte.net), MPL 2.0
//
// Mon mot du jour's words, made with build-words.mjs on ${new Date().toISOString().slice(0, 10)} from Grammalecte's
// "Lexique des formes fléchies du français" v${VERSION} (Olivier R., https://grammalecte.net/, MPL 2.0): its five-letter words,
// accents taken off (ÉLÈVE is ELEVE), upper case, proper nouns out. Changed from the lexicon: only these words kept.
//   GUESS: every word one may try (${guess.length}), plurals and conjugated forms included.
//   CHOOSE: the words one may pick for the day (${chosen.length}): frequency index ≥ ${MIN_INDEX}, slurs, insults, crude words,
//           English words, fragments (JUSQU, ANGLO…), trademarks and symbols taken out, and after a review by
//           hand slang, anatomical words, old or rare words, abbreviations and literary verb forms${CHOOSE_INFLECTED ? '' : '; dictionary forms only, no plurals or conjugated forms'}.
// Each list is one string, the words separated by a space.

const GUESS =
${chunk(guess)};

const CHOOSE =
${chunk(chosen)};
`;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, js);
fs.writeFileSync(REVIEW, md);
// CHOOSE must be inside GUESS: a word one can pick is a word one can try.
const g = new Set(guess);
const missing = chosen.filter((w) => !g.has(w));
if (missing.length) throw new Error(`CHOOSE words not in GUESS: ${missing.join(' ')}`);
console.log(`\nWrote ${OUT} (${fs.statSync(OUT).size} bytes) and ${REVIEW}`);
