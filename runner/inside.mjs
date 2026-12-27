// A folder's files and nothing else: a file counts as inside a folder when its real path is, every link followed. The one
// rule for what the runner serves and lists and for what test-widget reads.

import { closeSync, constants, createReadStream, fstatSync, openSync, realpathSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream';

import { lookup } from 'mrmime';

/** The real path of `path` (from `dir`, or absolute) when it is inside `dir`'s real folder; null when not, or not there. */
export function realInside(dir, path) {
  try {
    const base = realpathSync(dir);
    const real = realpathSync(resolve(dir, path));
    return real.startsWith(base.endsWith(sep) ? base : base + sep) ? real : null;
  } catch {
    return null;
  }
}

// The real path is opened as it was checked: a link put on it since is refused. On macOS anywhere on the path
// (O_NOFOLLOW_ANY, sys/fcntl.h, which Node doesn't name), elsewhere at its end.
const NOFOLLOW = process.platform === 'darwin' ? 0x20000000 : (constants.O_NOFOLLOW ?? 0);

/** A file inside `dir`, open: `{ fd, stats, real }`; null for a folder, a dotfile or anything not inside. */
function openInside(dir, path) {
  const real = realInside(dir, path);
  if (!real || /(^|[\\/])\./.test(relative(realpathSync(dir), real))) {
    return null;
  }
  let fd;
  try {
    fd = openSync(real, constants.O_RDONLY | NOFOLLOW | (constants.O_NONBLOCK ?? 0));
  } catch {
    return null;
  }
  const stats = fstatSync(fd);
  if (stats.isFile()) {
    return { fd, stats, real };
  }
  closeSync(fd);
  return null;
}

/** The bytes a Range header asks of a file: `{ start, end }`, null for all of them, false when there are none there. */
function rangeOf(header, size) {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header ?? '') ?? [];
  if (!from && !to) {
    return null;
  }
  const start = from ? Number(from) : Math.max(0, size - Number(to));
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  return start <= end && { start, end };
}

/**
 * Answers with the first of `paths` that is a file inside `dir`, read from the disk and never cached; false, nothing
 * said, when none is. Opened by its own address, a page runs its scripts without the runner's origin (CSP's sandbox).
 */
export function serveInside(dir, paths, req, res) {
  let file = null;
  for (const path of paths) {
    file ??= openInside(dir, path);
  }
  if (!file) {
    return false;
  }
  const { fd, stats, real } = file;
  const type = lookup(real) ?? '';
  const range = rangeOf(req.headers.range, stats.size);
  const headers = {
    'Content-Type': type === 'text/html' ? 'text/html;charset=utf-8' : type,
    'Content-Security-Policy': 'sandbox allow-scripts',
    'Cache-Control': 'no-store',
    'Last-Modified': stats.mtime.toUTCString(),
    'Accept-Ranges': 'bytes',
  };
  if (range === false) {
    closeSync(fd);
    res.writeHead(416, { 'Content-Range': `bytes */${stats.size}` }).end();
    return true;
  }
  if (range) {
    headers['Content-Range'] = `bytes ${range.start}-${range.end}/${stats.size}`;
  }
  res.writeHead(range ? 206 : 200, { ...headers, 'Content-Length': range ? range.end - range.start + 1 : stats.size });
  // Closes the file when it is sent, or when the browser goes away before.
  pipeline(createReadStream('', { fd, ...range }), res, () => {});
  return true;
}
