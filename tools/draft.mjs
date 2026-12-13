// Fill drafts/ from a Startside pull request: each widget file as it is on the PR's branch, copied to drafts/ (or into
// its folder there, when the draft is a folder already). Read from GitHub with the `gh` command (signed in), so no
// Startside checkout is needed.
// Mika, December 13, 2026 (widget-studio#11: copying Salon and NIN Live into drafts/ took a tool outside the studio).
//
//   npm run draft -- <pr number> [<path in Startside>…]    the PR's widget files (public/xwa/*.swa.html, *.rwa.html)
//                                                          when no path is given
//   npm run draft -- <branch> <path in Startside>…         a branch's, the paths given
//   --repo=<owner/name>     Startside's repository (default startside/startside)
//
// Prints each file written with the commit it came from. Run it again as the PR moves: the copy follows its latest
// version (AGENTS.md, "Where a widget goes"); it goes once the PR merges or closes.
import './lib/need-node.mjs';

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';

import { parse } from './lib/args.mjs';

const HOME = join(import.meta.dirname, '..');
const WIDGET = /^public\/xwa\/[^/]+\.(swa|rwa)\.html$/;

const { values, positionals } = parse(import.meta.url, { repo: { type: 'string', default: 'startside/startside' } });
const [ref, ...asked] = positionals;
if (!ref || (!/^\d+$/.test(ref) && !asked.length)) {
  console.error('Usage: npm run draft -- <pr number> [<path>…]  or  npm run draft -- <branch> <path>…   (--help for more)');
  process.exit(2);
}
// gh's own hints on stderr kept out; its errors read from e.stderr.
const gh = (args, opts = {}) => execFileSync('gh', args, { maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...opts });

let sha;
let paths = asked;
try {
  if (/^\d+$/.test(ref)) {
    const pr = JSON.parse(gh(['pr', 'view', ref, '-R', values.repo, '--json', 'title,state,headRefName,headRefOid,files'], { encoding: 'utf8' }));
    sha = pr.headRefOid;
    console.log(`draft: #${ref} ${pr.title} (${pr.state.toLowerCase()}, ${pr.headRefName} at ${sha.slice(0, 8)})`);
    if (!paths.length) {
      paths = pr.files.map((f) => f.path).filter((p) => WIDGET.test(p));
      if (!paths.length) {
        console.error('  no widget file in this PR (public/xwa/*.swa.html, *.rwa.html): name the paths');
        process.exit(1);
      }
    }
  } else {
    sha = gh(['api', `repos/${values.repo}/commits/${encodeURIComponent(ref)}`, '--jq', '.sha'], { encoding: 'utf8' }).trim();
    console.log(`draft: ${ref} at ${sha.slice(0, 8)}`);
  }
} catch (e) {
  console.error(`  gh: ${String(e.stderr || e.message).trim()}`);
  process.exit(1);
}

let written = 0;
for (const [i, path] of paths.entries()) {
  const name = basename(path);
  const stem = name.replace(/\.(swa|rwa)\.html$|\.[^.]+$/, '');
  // A draft that is a folder already (drafts/<name>/<file>) is updated in place.
  const dest = existsSync(join(HOME, 'drafts', stem, name)) ? join(HOME, 'drafts', stem, name) : join(HOME, 'drafts', name);
  try {
    const bytes = gh(['api', '-H', 'Accept: application/vnd.github.raw+json', `repos/${values.repo}/contents/${path}?ref=${sha}`]);
    mkdirSync(join(dest, '..'), { recursive: true });
    writeFileSync(dest, bytes);
    written++;
    console.log(`[${i + 1}/${paths.length}] ${path} → ${relative(HOME, dest)}, ${bytes.length} bytes`);
  } catch (e) {
    console.log(
      `[${i + 1}/${paths.length}] ${path}: not copied (${
        String(e.stderr || e.message)
          .trim()
          .split('\n')[0]
      })`,
    );
  }
}
console.log(`${written} of ${paths.length} written. Then: npm run check -- drafts/`);
process.exit(written === paths.length ? 0 : 1);
