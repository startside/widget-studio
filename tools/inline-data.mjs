// Put data into a widget file: a widget file dropped on a page has nothing beside it, so its data travels inside it.
// November 20, 2026 (the poems' and the words' data).
// node tools/inline-data.mjs <widget.swa.html> <data.json|data.js> [--id=<block id>] [--field=<name>] [--check]
//   data.json  a JSON list, into the file's `<script type="application/json" id="…">` block (Un poème par jour, Une
//              œuvre par jour); each entry listed as it goes in
//   data.js    a script as it is, notice and all, into the file's `<script id="…">` block (Mon mot du jour's words,
//              data/words.js, MPL 2.0: its notice stays with it); --id is required; its top-level constants listed
//   --id       the block's id (a JSON list: default, the file's first application/json block)
//   --field    the list is that field of the file's object (friedrich.json's `paintings`)
//   --check    say what would change, write nothing
// Then, by hand: npx prettier --write <widget.swa.html>, and npm run check -- <widget.swa.html>.
// An unknown option is refused (exit 2; lib/args.mjs since November 21, 2026).
import './lib/need-node.mjs';

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { parse } from './lib/args.mjs';

const { values, positionals } = parse(import.meta.url, { id: { type: 'string' }, field: { type: 'string' }, check: { type: 'boolean' } });
const [file, data] = positionals;
const id = values.id ?? '';
const field = values.field ?? '';
if (!file || !data) {
  console.error('Usage: inline-data.mjs <widget.swa.html> <data.json|data.js> [--id=<block id>] [--check]');
  process.exit(2);
}
const html = readFileSync(resolve(file), 'utf8');
const text = readFileSync(resolve(data), 'utf8');
const script = data.endsWith('.js');
if (script && !id) {
  console.error('A script goes into a block named by --id=<block id>.');
  process.exit(2);
}

let content;
let block;
if (script) {
  // "</script" would end the element early.
  if (/<\/script/i.test(text)) {
    console.error(`${data}: holds "</script", which would end the block`);
    process.exit(1);
  }
  block = new RegExp(`(<script id="${id}">)([\\s\\S]*?)(</script>)`);
  content = text.trimEnd();
  const names = [...text.matchAll(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
  console.log(`${file}: block #${id} ← ${data} (${text.length} characters; defines ${names.join(', ') || 'nothing at top level'})`);
} else {
  let list;
  try {
    list = JSON.parse(text);
  } catch (e) {
    console.error(`${data}: not JSON (${e.message})`);
    process.exit(1);
  }
  if (field) {
    list = list && typeof list === 'object' ? list[field] : undefined;
  }
  if (!Array.isArray(list)) {
    console.error(`${data}${field ? ` (its "${field}")` : ''}: a list is expected, one entry a day`);
    process.exit(1);
  }
  block = new RegExp(`(<script type="application/json" id="${id || '[^"]+'}">)([\\s\\S]*?)(</script>)`);
  // "</" can't stand in a script element: written as "<\/", the same JSON.
  content = JSON.stringify(list, null, 2).replace(/<\//g, '<\\/');
  const found = html.match(block);
  let before = [];
  try {
    before = found ? JSON.parse(found[2]) : [];
  } catch {
    before = [];
  }
  console.log(`${file}: ${Array.isArray(before) ? before.length : '?'} entries → ${list.length} from ${data}`);
  const name = (v) => (v && typeof v === 'object' ? v.fr || v.de || v.en || '' : v);
  list.forEach((entry, i) => console.log(`  ${String(i + 1).padStart(3)}. ${[entry.author || entry.composer, name(entry.title)].filter(Boolean).join(' · ')}`));
}
if (!block.test(html)) {
  console.error(`${file}: no ${script ? `<script id="${id}">` : `<script type="application/json"${id ? ` id="${id}"` : ''}>`} block`);
  process.exit(1);
}
if (values.check) {
  console.log('(--check: nothing written)');
} else {
  writeFileSync(
    resolve(file),
    html.replace(block, (_, open, _old, close) => `${open}\n${content}\n${close}`),
  );
  console.log('written: run Prettier and the SWA validator on it');
}
