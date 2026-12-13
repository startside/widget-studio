// Save what an address answers as a fixture: fetched as the runner's proxy fetches a widget's request (the same
// User-Agent, timeout, size limit and the internet only: runner/proxy.mjs), the body written as it came, for
// test-widget's `answer:<match>=@<file>` and try's --stub. --feed saves what widget.fetchFeed gets instead: the feed read
// as JSON Feed 1.1, as the runner's /api/feed gives it.
// Mika, December 13, 2026 (widget-studio#3: looking at MusicBrainz's answers for Track took curl, jq and retry loops).
//
//   npm run fixture -- <address> <file> [--feed]
//   npm run fixture -- "https://musicbrainz.org/ws/2/recording/?query=…&fmt=json" sandbox/mika/track/fixtures/mb.json
//
// One request each run: an API's own limits still apply (MusicBrainz: one a second). Prints the status, the type, the
// size, and the answer: step that uses the file. A refusal (an HTTP error, a timeout, too large) is said, exit 1.
import './lib/need-node.mjs';

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

import { feedOf } from '../runner/feed.mjs';
import { fetchUpstream, USER_AGENT } from '../runner/proxy.mjs';
import { parse } from './lib/args.mjs';

const { values, positionals } = parse(import.meta.url, { feed: { type: 'boolean' } });
const [address, file] = positionals;
if (!address || !file || positionals.length > 2) {
  console.error('Usage: npm run fixture -- <address> <file> [--feed]   (--help for more)');
  process.exit(2);
}
let url;
try {
  url = new URL(address);
} catch {
  console.error(`fixture: ${address}: not an address`);
  process.exit(2);
}
const out = resolve(file);
console.log(`fixture: ${url.href}\n  as ${USER_AGENT}${values.feed ? ', read as a feed' : ''}`);
try {
  let body;
  let type;
  if (values.feed) {
    body = Buffer.from(`${JSON.stringify(await feedOf(url), null, 2)}\n`);
    type = 'application/json (JSON Feed 1.1)';
  } else {
    ({ body, type } = await fetchUpstream(url));
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, body);
  console.log(`  ${type}, ${body.length} bytes\n  written: ${out}`);
  // From the studio's root (test-widget finds it there from any steps file); outside the studio, the whole path.
  const fromRoot = relative(resolve(import.meta.dirname, '..'), out);
  console.log(`  in a steps file: answer:${url.host}${url.pathname}=@${fromRoot.startsWith('..') ? out : fromRoot}`);
} catch (e) {
  console.error(`  refused: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}
