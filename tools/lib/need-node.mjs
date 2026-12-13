// Stops a studio tool at once on a Node older than the studio's own (.nvmrc), before it does anything: on an older one
// some things half work (Startside's proxy answered 502 to every fetch on Node 24). Imported first by every entry point
// (the runner, check, try, test-widget and the others).
// Mika, December 13, 2026 (widget-studio#12: this Mac's shell starts on Node 24, and briefs had to say "Node 26 first").
//
//   import './lib/need-node.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const want = Number(
  readFileSync(join(import.meta.dirname, '..', '..', '.nvmrc'), 'utf8')
    .trim()
    .replace(/^v/, '')
    .split('.')[0],
);
const have = Number(process.versions.node.split('.')[0]);
if (have < want) {
  console.error(`Node ${want} needed (this is ${process.version}). With nvm, in the same command: source ~/.nvm/nvm.sh && nvm use (it reads .nvmrc).`);
  process.exit(1);
}
