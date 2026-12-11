// A tool's arguments and its --help, one way for the shelf (Lou, November 21, 2026; item 3 of
// research/tools-refactoring.md: thirteen hand-made parsers, and no tool had --help, some acting on it).
//
//   import { helpIfAsked, parse } from './lib/args.mjs';
//   helpIfAsked(import.meta.url)          --help or -h among the arguments (before a "--"): the file's header printed
//                                         on stdout, exit 0, before the tool does anything
//   helpIfAsked(import.meta.url, argv)    only those arguments looked at (say.mjs: its first, the rest is a message)
//   const { values, positionals } = parse(import.meta.url, { out: { type: 'string' }, offline: { type: 'boolean' } })
//                                         helpIfAsked, then Node's util.parseArgs, strict: an unknown option, a missing
//                                         value or a stray positional (allowPositionals: false) is said on stderr,
//                                         exit 2. Both --x=v and --x v are read.
// The header is the file's leading comment block: every line from the top starting with "//" (a "#!" line skipped).
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { unknownMessage } from './nearest.mjs';

/** The leading // comment block of the file at `url`, without the slashes. */
export function header(url) {
  const lines = readFileSync(fileURLToPath(url), 'utf8').split('\n');
  const out = [];
  for (const [i, line] of lines.entries()) {
    if (i === 0 && line.startsWith('#!')) {
      continue;
    }
    if (!line.startsWith('//')) {
      break;
    }
    out.push(line.replace(/^\/\/ ?/, ''));
  }
  return out.join('\n');
}

/** Prints the header and exits 0 when --help or -h is among `argv` (up to a "--"). */
export function helpIfAsked(url, argv = process.argv.slice(2)) {
  const end = argv.indexOf('--');
  if ((end < 0 ? argv : argv.slice(0, end)).some((a) => a === '--help' || a === '-h')) {
    console.log(header(url));
    process.exit(0);
  }
}

/** util.parseArgs, strict, after helpIfAsked; a usage error exits 2. */
export function parse(url, options = {}, { allowPositionals = true, argv = process.argv.slice(2), aliases = {} } = {}) {
  helpIfAsked(url, argv);
  try {
    return parseArgs({ args: argv, options, strict: true, allowPositionals });
  } catch (e) {
    // An unknown option names the nearest known one (lib/nearest.mjs, December 10, 2026).
    const word = e.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' ? /'(--?[^']+)'/.exec(e.message)?.[1] : null;
    const message = word
      ? unknownMessage(
          word,
          Object.keys(options).map((k) => `--${k}`),
          { aliases },
        )
      : e.message;
    console.error(`${basename(fileURLToPath(url))}: ${message}\n(--help for its usage)`);
    process.exit(2);
  }
}
