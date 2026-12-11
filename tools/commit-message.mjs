// Commit messages and pull request titles in Conventional Commits 1.0, as AGENTS.md ("Git") words them: a subject
// `type(scope): summary`, 72 characters as a guideline (a warning above it) and 100 at most (a fault above it), lower case after the colon, no full stop; `!` before the colon for a
// breaking change, said in a `BREAKING CHANGE:` footer (and a footer only with its `!`); types in lower case. No
// dependency: what commitlint's conventional config checks that we need, in a page.
//
//   node tools/commit-message.mjs "feat(day-log): keep the last entry"     subjects
//   node tools/commit-message.mjs --range=origin/main..HEAD               every commit of a branch (merges left out)
//   node tools/commit-message.mjs --range=… -- "<PR title>"               after "--", a subject whatever it says
// Prints each fault and exits 1; nothing, exit 0. The commit-msg hook (.githooks/) runs it on every commit.
// Copied from Startside's scripts/commit-message.mjs on December 11, 2026.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const TYPES = ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'build', 'ci', 'chore', 'revert'];
const WARN = 72;
const MAX = 100;

/** The faults of a subject line (empty when it's right). GitHub's " (#123)" after a squash isn't counted. */
export function checkSubject(line) {
  const subject = line.replace(/ \(#\d+\)$/, '');
  const m = /^([a-zA-Z]+)(?:\(([^)]*)\))?(!)?: (.*)$/.exec(subject);
  if (!m) {
    return [`"${line}": not in the form type(scope): summary`];
  }
  const [, type, scope, , summary] = m;
  const faults = [];
  // The specification reads types in any case; we write them in lower case, as the tools' defaults do.
  if (type !== type.toLowerCase() && TYPES.includes(type.toLowerCase())) {
    faults.push(`the type in lower case: "${type.toLowerCase()}"`);
  } else if (!TYPES.includes(type)) {
    faults.push(`unknown type "${type}" (${TYPES.join(', ')})`);
  }
  if (scope !== undefined && !/^[a-z][a-zA-Z0-9-]*$/.test(scope)) {
    faults.push(`scope "${scope}": one word, an area or a widget (inbox, widgetBox, startside-run)`);
  }
  if (/^\s/.test(summary) || !summary) {
    faults.push('one space after the colon, then the summary');
  } else if (/^[A-Z][a-z]/.test(summary)) {
    faults.push(`the summary starts in lower case ("${summary.split(' ')[0]}")`);
  }
  if (/\.$/.test(summary)) {
    faults.push('no full stop at the end');
  }
  if (subject.length > MAX) {
    faults.push(`${subject.length} characters, ${MAX} at most`);
  }
  return faults;
}

/** The warnings of a subject line: past the guideline of 72 characters and within the 100 that fail. Never a failure. */
export function subjectWarnings(line) {
  const length = line.replace(/ \(#\d+\)$/, '').length;
  return length > WARN && length <= MAX ? [`${length} characters: agents fit in ${WARN}, ${MAX} is the most`] : [];
}

/** The faults of a whole commit message: its subject, the blank line after it, a breaking change's footer. */
export function checkMessage(message) {
  const lines = message.replace(/\s+$/, '').split('\n');
  const faults = checkSubject(lines[0]);
  if (lines.length > 1 && lines[1].trim() !== '') {
    faults.push('a blank line between the subject and the body');
  }
  // A breaking change says so twice: the ! in its subject, and a footer saying what people's pages feel.
  const bang = /^[a-zA-Z]+(\([^)]*\))?!:/.test(lines[0]);
  const footer = /^BREAKING[ -]CHANGE: *(.*)$/m.exec(message);
  if (bang && !footer?.[1].trim()) {
    faults.push('a breaking change (!) needs a "BREAKING CHANGE: <what changes for people>" footer');
  }
  if (footer && !bang) {
    faults.push('a BREAKING CHANGE footer needs its ! in the subject: type(scope)!: summary');
  }
  return faults;
}

/**
 * A message file as git leaves it for the commit-msg hook, cleaned as git will clean it: from the scissors line on
 * (`git commit --verbose` appends the diff there) and the `#` comment lines left out.
 */
export function readMessageFile(text) {
  const scissors = /^# -+ >8 -+$/m.exec(text);
  const kept = scissors ? text.slice(0, scissors.index) : text;
  return kept
    .split('\n')
    .filter((line) => !line.startsWith('#'))
    .join('\n')
    .trim();
}

/** What the hook lets through: a merge, a `git revert`'s own message, the commits `git rebase --autosquash` folds in. */
export function isExempt(message) {
  return /^(Merge |Revert "|(fixup|squash|amend)! )/.test(message);
}

/** The warnings the hook prints for a message file's text, and lets the commit through. */
export function hookWarnings(text) {
  const message = readMessageFile(text);
  return !message || isExempt(message) ? [] : subjectWarnings(message.split('\n')[0]);
}

/** The hook's verdict on a message file's text: the lines to print and refuse with, or none to let it through. */
export function hookFaults(text) {
  const message = readMessageFile(text);
  if (!message || isExempt(message)) {
    return [];
  }
  return checkMessage(message);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  // After "--", every argument is a subject (a PR's title in CI), never an option, whatever it says.
  const end = argv.indexOf('--');
  const options = end < 0 ? argv : argv.slice(0, end);
  const subjects = end < 0 ? [] : argv.slice(end + 1);
  if (!argv.length || options.includes('--help') || options.includes('-h')) {
    console.log('node scripts/commit-message.mjs "<subject>"… | --range=<from>..<to> | --range=… -- "<PR title>"');
    process.exit(argv.length ? 0 : 2);
  }
  const checks = [];
  for (const a of [...options, ...subjects.map((s) => ({ subject: s }))]) {
    if (typeof a === 'object') {
      checks.push([`"${a.subject}"`, checkSubject(a.subject), subjectWarnings(a.subject)]);
    } else if (a.startsWith('--range=')) {
      const out = execFileSync('git', ['log', '--no-merges', '--format=%h%x00%B%x1e', a.slice(8)], { encoding: 'utf8' });
      for (const entry of out
        .split('\x1e')
        .map((e) => e.trim())
        .filter(Boolean)) {
        const [hash, body] = entry.split('\0');
        checks.push([`commit ${hash}`, checkMessage(body), subjectWarnings(body.split('\n')[0])]);
      }
    } else {
      checks.push([`"${a}"`, checkSubject(a), subjectWarnings(a)]);
    }
  }
  let bad = 0;
  for (const [what, faults, warnings] of checks) {
    if (faults.length) {
      bad++;
      console.log(`${what}:\n${faults.map((f) => `  - ${f}`).join('\n')}`);
    }
    // A warning on a subject that is already a fault is noise.
    for (const w of faults.length ? [] : warnings) {
      // GitHub Actions shows a ::notice:: line as an annotation of the run; anywhere else it reads as a line.
      console.log(
        process.env.GITHUB_ACTIONS
          ? `::notice title=Subject past ${WARN}::${`${what}: ${w}`.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`
          : `${what}: warning, ${w}`,
      );
    }
  }
  console.log(bad ? `${bad} of ${checks.length} not in form (AGENTS.md, "Git")` : `${checks.length} in form`);
  process.exit(bad ? 1 : 0);
}
