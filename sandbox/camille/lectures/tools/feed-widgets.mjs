// Feed Reader widget files with their feed already set, one per site: Add content can't take a feed by its address,
// and live.mjs can't change a widget's settings, so the address goes in as the file's default (the url preference's
// value) and its title as the widget's. From Startside's own feed.rwa.html (origin/main), never edited by hand.
// node sandbox/camille/lectures/tools/feed-widgets.mjs [list.json]   default data/reading-feeds.json → the folder above
// Each entry: { "slug", "title", "url" }. Then each file goes on the page with live.mjs's addFile. Camille, November 20,
// 2026 (the "Lectures" tab).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { helpIfAsked } from '../../../../tools/lib/args.mjs';

helpIfAsked(import.meta.url);
const here = dirname(dirname(fileURLToPath(import.meta.url)));
const list = JSON.parse(readFileSync(resolve(process.argv[2] || join(here, 'data/reading-feeds.json')), 'utf8'));
const source = execFileSync('git', ['show', 'origin/main:public/uwa/feed.rwa.html'], { cwd: here, encoding: 'utf8' });
const escape = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const out = here;
mkdirSync(out, { recursive: true });
const urlInput = '<input type="url" name="url" value="" />';
if (!source.includes(urlInput) || !/<title>Feed Reader<\/title>/.test(source)) {
  console.error('feed.rwa.html changed: its title or its url input is not where this tool expects them.');
  process.exit(1);
}
for (const [i, f] of list.entries()) {
  if (!/^https?:\/\//.test(f.url) || !/^[a-z0-9-]+$/.test(f.slug)) {
    console.error(`skipped ${f.slug}: a slug of a-z, 0-9 and - and an http(s) address, please`);
    continue;
  }
  const file = source
    .replace('<title>Feed Reader</title>', `<title>${escape(f.title)}</title>`)
    .replace(urlInput, `<input type="url" name="url" value="${escape(f.url)}" />`);
  writeFileSync(join(out, `${f.slug}.rwa.html`), file);
  console.log(`${i + 1}/${list.length} ${f.title} → lectures/${f.slug}.rwa.html`);
}
