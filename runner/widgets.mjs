// The studio's widget files: listed by folder, and watched.

import { readdirSync, statSync, watch } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { realInside } from './inside.mjs';

const WIDGET = /\.(swa|rwa)\.html$/i;
const SKIP = new Set(['node_modules', 'shots', 'archive']);

/**
 * Every SWA and RWA file under `roots` (`{ name: folder }`: the studio's own, and a linked one like `xwa`), sorted:
 * `{ path, folder }`, `path` from its root's name (sandbox/camille/day-log.swa.html, xwa/clock.swa.html), `folder` the
 * person's or initiative's (camille), or the root's name for the others (drafts, local, xwa). A widget in its own
 * folder (sandbox/camille/poem-of-the-day/poem-of-the-day.swa.html) is found too. What a link leads out to is not.
 */
export function widgetFiles(roots) {
  const found = [];
  const walk = (dir, root, top) => {
    let names = [];
    try {
      names = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of names) {
      if (name.startsWith('.') || SKIP.has(name)) {
        continue;
      }
      const path = join(dir, name);
      const real = realInside(top, path);
      if (!real) {
        continue;
      }
      if (statSync(real, { throwIfNoEntry: false })?.isDirectory()) {
        walk(path, root, top);
      } else if (WIDGET.test(name)) {
        const rel = `${root}/${relative(top, path).split(sep).join('/')}`;
        const parts = rel.split('/');
        found.push({ path: rel, folder: parts[0] === 'sandbox' ? (parts[1] ?? '') : parts[0] });
      }
    }
  };
  Object.entries(roots).forEach(([root, dir]) => walk(dir, root, dir));
  return found.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Calls `told(path)` (from its root's name, like widgetFiles' paths) when a file under `roots` (`{ name: folder }`)
 * changes, once for changes within 100 ms of each other. Returns a function that stops watching.
 */
export function watchFolders(roots, told) {
  const timers = new Map();
  const watchers = Object.entries(roots).map(([root, dir]) =>
    watch(dir, { recursive: true }, (_event, name) => {
      if (!name) {
        return;
      }
      const file = `${root}/${String(name).split(sep).join('/')}`;
      clearTimeout(timers.get(file));
      timers.set(
        file,
        setTimeout(() => {
          timers.delete(file);
          told(file);
        }, 100),
      );
    }),
  );
  return () => {
    watchers.forEach((w) => w.close());
    timers.forEach(clearTimeout);
  };
}
