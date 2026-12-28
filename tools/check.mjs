// Check the studio's widgets: each widget file validated by its format's own package (@startside/swa, @startside/rwa),
// and the studio's one layout rule: in a person's folder, a widget is one file, or a folder once it has more than one.
// Camille, December 11, 2026.
//
//   npm run check                      every widget under essentials/, community/, sandbox/ and drafts/
//   npm run check -- <file|folder>…    only those
//
// Nothing sits loose in sandbox/ or community/ itself. In sandbox/<folder>/ (a person's or an initiative's) and
// community/<maker>/, a loose file is a widget file (*.swa.html, *.rwa.html, *.xhtml, *.widget.zip) or Markdown notes;
// anything else (data, a picture, a script) belongs in that widget's own folder. Prints each file as it goes, then a count; exits 1 on any error.
import './lib/need-node.mjs';

import { readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative, resolve } from 'node:path';

const HOME = resolve(import.meta.dirname, '..');
const WIDGET = /\.(swa\.html|rwa\.html|xhtml|widget\.zip)$/;
const SKIP = new Set(['node_modules', '.git', 'shots']);

function walk(dir, found = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name) || name.startsWith('.')) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, found);
    else found.push(path);
  }
  return found;
}

const targets = process.argv.slice(2).map((a) => resolve(a));
const ROOTS = ['essentials', 'community', 'sandbox', 'drafts'].map((r) => join(HOME, r));
const files = (targets.length ? targets : ROOTS).flatMap((t) => (statSync(t).isDirectory() ? walk(t) : [t]));

let errors = 0;
let checked = 0;

// The layout rule: nothing loose in sandbox/ itself (a folder first, a person's or an initiative's) nor in community/ (its
// maker's folder first); in that folder, a loose file is a widget file or Markdown notes, anything else belongs in its
// widget's own folder.
for (const file of files) {
  const parts = relative(HOME, file).split('/');
  // drafts/ (a widget with a draft pull request in Startside) and essentials/ (a top category: the widgets every page
  // starts from): a widget file, or a folder once it has more than one.
  if (parts[0] === 'drafts' || parts[0] === 'essentials') {
    if (parts.length === 2 && !WIDGET.test(parts[1]) && !/\.md$/i.test(parts[1])) {
      console.log(`${relative(HOME, file)}: error: not a widget file; a widget with more than one file is a folder of its own`);
      errors++;
    }
    continue;
  }
  if (parts[0] !== 'sandbox' && parts[0] !== 'community') continue;
  if (parts.length === 2) {
    const whose = parts[0] === 'sandbox' ? "a person's or an initiative's" : "its maker's";
    console.log(`${relative(HOME, file)}: error: loose in ${parts[0]}/; put it in a folder (${whose})`);
    errors++;
  } else if (parts.length === 3 && !WIDGET.test(parts[2]) && !/\.md$/i.test(parts[2])) {
    console.log(`${relative(HOME, file)}: error: not a widget file; a widget with more than one file is a folder of its own`);
    errors++;
  }
}

const widgets = files.filter((f) => WIDGET.test(f));
for (const [i, file] of widgets.entries()) {
  const rel = relative(HOME, file);
  const pkg = file.endsWith('.swa.html') ? 'swa' : file.endsWith('.rwa.html') ? 'rwa' : null;
  if (!pkg) {
    console.log(`[${i + 1}/${widgets.length}] ${rel}: ${file.endsWith('.widget.zip') ? 'Zip Drive widget file' : 'UWA'}, listed, not validated`);
    continue;
  }
  try {
    const out = execFileSync(process.execPath, [join(HOME, 'node_modules', '@startside', pkg, 'bin', `${pkg}.mjs`), 'validate', file], {
      encoding: 'utf8',
    });
    console.log(`[${i + 1}/${widgets.length}] ${rel}: ok${out.trim() ? `\n${out.trim()}` : ''}`);
  } catch (e) {
    errors++;
    console.log(`[${i + 1}/${widgets.length}] ${rel}: FAILED\n${String(e.stdout || e.message).trim()}`);
  }
  checked++;
}

console.log(`\n${checked} widget file${checked === 1 ? '' : 's'} validated, ${errors} error${errors === 1 ? '' : 's'}.`);
process.exit(errors ? 1 : 0);
