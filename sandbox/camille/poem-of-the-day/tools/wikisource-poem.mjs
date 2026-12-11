#!/usr/bin/env node
// A poem's text from Wikisource, as the page shows it (Sacha, November 20, 2026; for the poem-of-the-day widget's data).
//
//   node sandbox/camille/poem-of-the-day/tools/wikisource-poem.mjs <lang> "<page title>"          the poem's text and the page's URL
//   node sandbox/camille/poem-of-the-day/tools/wikisource-poem.mjs --search <lang> "<words>"      the page titles that match (a poem's page)
//   node sandbox/camille/poem-of-the-day/tools/wikisource-poem.mjs --links <lang> "<page title>"  the pages it links to (a collection's contents)
//   import { api, poem } from './wikisource-poem.mjs'                            as build-poems.mjs does
//
// It asks Wikisource's API for the page rendered (action=parse), so poems transcluded from scans (<pages index=…>) come
// out too, and keeps what's inside the page's poem blocks (<div class="poem…">, joined): line breaks kept, stanzas separated by
// an empty line, line numbers, footnote marks and editorial notes dropped. When a page has no poem block, it says so
// and prints nothing: look at the page rather than guess. The text is to be read by a person before it's used.
// The API asked through lib/wikimedia.mjs (since November 21, 2026).
import { helpIfAsked } from '../../../../tools/lib/args.mjs';
import { apiUrl, decodeEntities as decode, pacer } from '../../../../tools/lib/wikimedia.mjs';

// One request at a time, four seconds apart, and a longer wait when Wikisource says "too many requests" (it answers
// that in plain text): its API is shared, and a list of poems is no hurry.
const get = pacer({ name: 'Wikisource', gap: 4000, wait: 15, attempts: 5 });
export const api = (lang, params) => get(apiUrl(`${lang}.wikisource.org`, params));

/** The inner HTML of each <div class="poem…"> (nested divs counted), in page order. */
function poemDivs(html) {
  const out = [];
  const open = /<div\b[^>]*\bclass="poem\b[^"]*"[^>]*>/g;
  let m;
  while ((m = open.exec(html))) {
    let depth = 1;
    const tag = /<\/?div\b[^>]*>/g;
    tag.lastIndex = open.lastIndex;
    let t;
    while (depth && (t = tag.exec(html))) depth += t[0][1] === '/' ? -1 : 1;
    if (!t) break;
    out.push(html.slice(open.lastIndex, t.index));
    open.lastIndex = tag.lastIndex;
  }
  return out;
}

/**
 * A page's poem as text: its poem blocks joined (a poem split over two scanned pages is two blocks), line breaks kept,
 * stanzas separated by one empty line.
 */
export function poemOf(html) {
  let h = poemDivs(html).join('');
  if (!h) return '';
  h = h.replace(/[\r\n]+/g, '');
  h = h.replace(/<div[^>]*class="[^"]*ws-noexport[^"]*"[^>]*>[\s\S]*?<\/div>/g, ''); // line numbers (de)
  h = h.replace(/<sup[^>]*class="[^"]*reference[^"]*"[\s\S]*?<\/sup>/g, ''); // footnote marks
  h = h.replace(/<span[^>]*class="[^"]*(?:lineno|zeilennummer|pagenum|PageNumber)[^"]*"[^>]*>[\s\S]*?<\/span>(?:<\/span>)?/g, '');
  h = h.replace(/<br\s*\/?>/g, '\n');
  h = h.replace(/<\/p>/g, '\u0000'); // a paragraph's end: a line's end unless one is already there
  h = decode(h.replace(/<[^>]+>/g, ''));
  h = h.replace(/\n?\u0000/g, '\n');
  return h
    .split('\n')
    .filter((l) => !/^\s*\[?\d*\]\s*$/.test(l)) // de.wikisource's page numbers alone on a line: "[48]", a stray "]"
    .map((l) =>
      l
        .replace(/^\s*(?:\[\d+\]|\])\s*/, '')
        .replace(/\s+/g, ' ')
        .trim(),
    ) // …or before a line's text
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function poem(lang, title) {
  const j = await api(lang, { action: 'parse', page: title, prop: 'text', redirects: '1' });
  if (j.error) throw new Error(`${lang}:${title}: ${j.error.info}`);
  const text = poemOf(j.parse.text);
  return { title: j.parse.title, url: `https://${lang}.wikisource.org/wiki/${encodeURI(j.parse.title.replace(/ /g, '_'))}`, text };
}

export async function search(lang, words) {
  const j = await api(lang, { action: 'query', list: 'search', srsearch: words, srnamespace: '0', srlimit: '15' });
  return (j.query?.search ?? []).map((s) => s.title);
}

/** The pages a page links to (a collection's table of contents), in its namespace 0. */
export async function links(lang, title) {
  const out = [];
  let cont = {};
  do {
    const j = await api(lang, { action: 'query', prop: 'links', titles: title, plnamespace: '0', pllimit: 'max', redirects: '1', ...cont });
    for (const p of j.query?.pages ?? []) for (const l of p.links ?? []) out.push(l.title);
    cont = j.continue ?? null;
  } while (cont);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  helpIfAsked(import.meta.url);
  const [a, b, c] = process.argv.slice(2);
  if (a === '--search') {
    for (const t of await search(b, c)) console.log(t);
  } else if (a === '--links') {
    for (const t of await links(b, c)) console.log(t);
  } else if (a && b) {
    const p = await poem(a, b);
    console.log(p.url);
    console.log(p.text ? `(${p.text.split('\n').filter(Boolean).length} lines)\n${p.text}` : '(no poem block on this page)');
  } else {
    console.log('usage: wikisource-poem.mjs <lang> "<title>" | --search <lang> "<words>" | --links <lang> "<title>"');
    process.exit(1);
  }
}
