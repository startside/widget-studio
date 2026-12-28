// Folders outside the studio, linked in: `--link=<dir>` shows a folder's widget files as a folder of the studio, named
// after it (Startside's public/xwa/ as `xwa`), read from the disk as they are, never copied. `--link=<name>=<dir>`
// names it otherwise; the option can be given several times. Asked by François, December 13, 2026: Startside's xwa
// folder first, then "more generic than just xwa: can be any third party directory".
//
//   npm start -- --link=../widget/public/xwa
//   npm start -- --link=../widget/public/xwa --link=theirs=~/Downloads/their-widgets
//   npm run test-widget -- --link=../widget/public/xwa xwa/clock.swa.html …

import { existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, resolve, sep } from 'node:path';

/** The studio's own folders: a link may not take their names. */
export const STUDIO_ROOTS = ['essentials', 'community', 'sandbox', 'drafts', 'local'];

const NAME = /^[a-z0-9][a-z0-9._-]*$/i;
const isLink = (a) => a === '--link' || a.startsWith('--link=');

/** The arguments without the --link options and their values, for a tool that reads the rest itself. */
export function withoutLinks(args) {
  return args.filter((a, i) => !isLink(a) && !(i > 0 && args[i - 1] === '--link'));
}

/**
 * The folders `args` link, as `{ <name>: <absolute folder> }` (empty without --link). A folder that isn't there, a name
 * already taken or one of the studio's own stops the tool: a mistyped path would otherwise only show an empty list.
 */
export function linkedFolders(args) {
  const links = {};
  const stop = (text) => {
    console.error(`--link: ${text}`);
    process.exit(2);
  };
  args.forEach((a, i) => {
    if (!isLink(a)) {
      return;
    }
    const value = a === '--link' ? (args[i + 1] ?? '') : a.slice('--link='.length);
    // <name>=<dir>, or <dir> alone (named after its last part).
    const eq = value.indexOf('=');
    const named = eq > 0 && NAME.test(value.slice(0, eq));
    const given = named ? value.slice(eq + 1) : value;
    const dir = given && resolve(given.replace(/^~(?=$|\/)/, homedir()));
    if (!dir || !existsSync(dir) || !statSync(dir).isDirectory()) {
      stop(`${given || '(no folder)'}: not a folder`);
    }
    const name = named ? value.slice(0, eq) : basename(dir);
    if (!NAME.test(name)) {
      stop(`${dir}: name it with --link=<name>=${given} (letters, digits, "-", "_", ".")`);
    }
    if (STUDIO_ROOTS.includes(name) || links[name]) {
      stop(`${name}: ${links[name] ? 'linked twice' : 'one of the studio’s own folders'}; name it with --link=<another name>=${given}`);
    }
    links[name] = dir;
  });
  return links;
}

/** The linked folder a file is in, as `{ name, rel }` (`rel` from the studio's naming: xwa/clock.swa.html), or null. */
export function inLink(links, file) {
  for (const [name, dir] of Object.entries(links)) {
    if (file.startsWith(dir + sep)) {
      const inside = file.slice(dir.length + 1).split(sep);
      return { name, rel: [name, ...inside].join('/') };
    }
  }
  return null;
}

/**
 * The site folder a linked folder sits in, when it's a site's public/ (Startside's): the root addresses its widgets
 * name (/vendor/…) are looked for there. Else none, so that no folder above what was linked is ever served.
 */
export function siteOf(dir) {
  const parent = dirname(dir);
  return basename(parent) === 'public' ? parent : null;
}
