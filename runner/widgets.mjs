// The studio's widget files: listed by folder, and watched.

import { readdirSync, statSync, watch } from 'node:fs';
import { join, relative, sep } from 'node:path';

const WIDGET = /\.(swa|rwa)\.html$/i;
const SKIP = new Set(['node_modules', 'shots', 'archive']);

/**
 * Every SWA and RWA file under `roots` (folders of `home`), sorted: `{ path, folder }`, `path` from `home`
 * (sandbox/camille/day-log.swa.html), `folder` the person's or initiative's (camille), or `drafts`, `local` for those
 * stages. A widget
 * in its own folder (sandbox/camille/poem-of-the-day/poem-of-the-day.swa.html) is found too.
 */
export function widgetFiles(home, roots) {
  const found = [];
  const walk = (dir) => {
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
      let stat;
      try {
        stat = statSync(path);
      } catch {
        continue;
      }
      if (stat.isDirectory()) {
        walk(path);
      } else if (WIDGET.test(name)) {
        const rel = relative(home, path).split(sep).join('/');
        const parts = rel.split('/');
        found.push({ path: rel, folder: parts[0] === 'sandbox' ? (parts[1] ?? '') : parts[0] });
      }
    }
  };
  roots.forEach((r) => walk(join(home, r)));
  return found.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Calls `told(path)` (from `home`) when a file under `dirs` changes, once for changes within 100 ms of each other.
 * Returns a function that stops watching.
 */
export function watchFolders(dirs, home, told) {
  const timers = new Map();
  const watchers = dirs.map((dir) =>
    watch(dir, { recursive: true }, (_event, name) => {
      if (!name) {
        return;
      }
      const file = relative(home, join(dir, name)).split(sep).join('/');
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
