// The nearest known word to one a tool was given and didn't know, said in the refusal (retro of December 10, 2026:
// desk-item failed 21 of 517 calls, slots 17 of 704, pr 16 of 430, mostly a flag or a command guessed:
// `set retro-1210 --status=progress --note=…` got only the list). Pure, tested in lib.test.mjs.
//
//   import { nearest, unknownMessage } from './lib/nearest.mjs';
//   nearest('--setion', ['--section', '--kind'])                 → '--section' (edit distance, then aliases)
//   nearest('--note', ['--reply', '--kind'], { '--note': '--reply' })  → '--reply' (an alias wins, if it is known)
//   unknownMessage('--status', ['--section', '--kind'], { aliases: { '--status': '--section' }, value: 'progress',
//     values: { section: ['you', 'progress', 'done'] } })
//     → 'unknown --status: did you mean --section? (progress is a section)'
//   unknownMessage('sett', ['set', 'done'])                      → 'unknown sett: did you mean set?'
//   unknownMessage('zzzz', ['set', 'done'])                      → 'unknown zzzz (known: set done)'
//
// `values` maps a known word's name (without its dashes) to the values it takes: when the value given belongs to the
// suggested one, the message says so ("progress is a section").

/** The edit distance between two words (insertions, deletions, substitutions). */
export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** The known word nearest to `word`: its alias when it has one, else the closest (3 edits at most, a third of the length), else null. */
export function nearest(word, known, aliases = {}) {
  if (aliases[word] && known.includes(aliases[word])) {
    return aliases[word];
  }
  const limit = Math.max(1, Math.min(3, Math.floor(word.length / 3)));
  let best = null;
  let bestDistance = Infinity;
  for (const k of known) {
    // A prefix either way ("--sect", "--sections") is close, whatever its length.
    const d = k.startsWith(word) || word.startsWith(k) ? 1 : distance(word, k);
    if (d < bestDistance) {
      best = k;
      bestDistance = d;
    }
  }
  return bestDistance <= limit ? best : null;
}

/** The refusal for an unknown flag or command: the nearest known one when there is one, else the known list. */
export function unknownMessage(word, known, { aliases = {}, value, values = {} } = {}) {
  const near = nearest(word, known, aliases);
  if (!near) {
    return `unknown ${word} (known: ${known.join(' ')})`;
  }
  const name = near.replace(/^-+/, '');
  const belongs = value !== undefined && value !== true && (values[name] || []).includes(String(value));
  return `unknown ${word}: did you mean ${near}?${belongs ? ` (${value} is a ${name})` : ''}`;
}
