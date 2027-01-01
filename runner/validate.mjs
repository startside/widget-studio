// The packages' validator, run on a widget file for the bench: `swa validate` for an SWA file, `rwa validate` for an RWA
// one, as `npm run check` runs it, with `--json`. The packages give it as a command only, so it runs as a process of its
// own, one at a time, with a deadline: a file is anyone's, and one that holds its parser must not hold the server.

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const bin = (name) => join(dirname(require.resolve(`@startside/${name}/package.json`)), 'bin', `${name}.mjs`);
const COMMANDS = { swa: bin('swa'), rwa: bin('rwa') };
const DEADLINE = 10_000;
const MAX_OUTPUT = 2 * 1024 * 1024;
const MAX_FINDINGS = 200;
/** Files that may wait their turn. */
const MAX_WAITING = 8;

function run(file, format) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [COMMANDS[format], 'validate', file, '--json'], { stdio: ['ignore', 'pipe', 'ignore'] });
    const chunks = [];
    let size = 0;
    let why = '';
    const stop = (reason) => {
      why ||= reason;
      child.kill('SIGKILL');
    };
    const timer = setTimeout(() => stop(`it took more than ${DEADLINE / 1000} s`), DEADLINE);
    child.stdout.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_OUTPUT) {
        stop('it said too much');
      } else {
        chunks.push(chunk);
      }
    });
    child.once('error', (e) => {
      clearTimeout(timer);
      done({ ok: false, why: e.message });
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (why) {
        return done({ ok: false, why });
      }
      try {
        // Exit 0 without an error, 1 with one; anything else is its own failure.
        const found = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if ((code !== 0 && code !== 1) || !Array.isArray(found)) {
          throw new Error('not a list of findings');
        }
        const findings = found.map((f) => ({
          line: Number(f.line) || 1,
          col: Number(f.col) || 1,
          level: f.level === 'error' ? 'error' : 'warning',
          message: String(f.message ?? '').slice(0, 1000),
        }));
        // The errors first in what is kept, then the file's order.
        const kept = new Set([...findings.filter((f) => f.level === 'error'), ...findings.filter((f) => f.level !== 'error')].slice(0, MAX_FINDINGS));
        done({ ok: true, ran: `${format} validate`, findings: findings.filter((f) => kept.has(f)), more: findings.length - kept.size });
      } catch {
        done({ ok: false, why: `it gave no answer that can be read (it ended with ${code})` });
      }
    });
  });
}

let last = Promise.resolve();
let waiting = 0;

/**
 * What the format's validator says of the widget file at that real path: `{ ok: true, ran, findings: [{ line, col,
 * level: 'error' | 'warning', message }], more }`, or `{ ok: false, why }` when it could not run.
 */
export function validate(file, format) {
  if (waiting >= MAX_WAITING) {
    return Promise.resolve({ ok: false, why: 'too many files are being validated' });
  }
  waiting++;
  const mine = last.then(() => run(file, format)).finally(() => waiting--);
  last = mine.catch(() => {});
  return mine;
}
