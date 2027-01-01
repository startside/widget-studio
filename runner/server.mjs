// The studio's runner, about widgets: a browser of the studio's folders and widgets, and a widget opened alone in a
// sandboxed frame as any host runs it, on the published @startside/swa and @startside/rwa packages alone (their
// host.md, host.js, frame.js). One page, two ways in: `npm start` for people (a browser), `npm run test-widget` for
// agents (tools/test-widget.mjs starts this server on a free port and drives the same page headless).
// Mika, December 11, 2026, built from smallside (~/Dev/smallside: its server.js, server/, public/); a browser and one
// widget at a time since December 12 (it was a small dashboard).
//
//   npm start                 http://localhost:5197/ (a free port if it's taken, said on start); PORT=<n> for another
//   npm start -- --link=<dir>  also another folder's widget files (Startside's public/xwa/, anyone's), as a folder
//                              named after it; --link=<name>=<dir> to name it, several times for several (links.mjs)
//
// Routes: the page (runner/public/), the packages' runtimes (/swa/1.0/, /rwa/1.0/), the studio's widget files
// (/files/sandbox/…, /files/local/…), their list (/api/widgets) and changes (/api/events), a file's validation
// (/api/validate), and two proxies for a widget's requests (/api/proxy, /api/feed). A root address the page doesn't
// serve is looked for in local/: a copy of a Startside widget naming /vendor/… finds its scripts there.
import '../tools/lib/need-node.mjs';

import { existsSync } from 'node:fs';
import { createServer as httpServer } from 'node:http';
import { dirname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import sirv from 'sirv';

import { handleFeed } from './feed.mjs';
import { realInside, serveInside } from './inside.mjs';
import { STUDIO_ROOTS as ROOTS, linkedFolders, siteOf } from './links.mjs';
import { handleProxy, upstreamAgent } from './proxy.mjs';
import { sendJson } from './send.mjs';
import { validate } from './validate.mjs';
import { watchFolders, widgetFiles } from './widgets.mjs';

/** The studio's root folder. */
export const STUDIO_HOME = resolve(import.meta.dirname, '..');
const DEFAULT_PORT = 5197;
/** The runner's own page. */
const PUBLIC = join(import.meta.dirname, 'public');

// The runner's own files (its page, the packages), read from the disk at each request and never cached (sirv). Widgets'
// folders go through serveInside (inside.mjs): what a link there leads out to is never served.
const folder = (dir) => sirv(dir, { dev: true, dotfiles: false, onNoMatch: (_req, res) => sendJson(res, 404, { error: 'Not found' }) });
const packaged = (file) => folder(dirname(fileURLToPath(import.meta.resolve(file))));

// What the packages publish: the widget runtimes a frame loads.
const PACKAGES = {
  '/swa/1.0/': packaged('@startside/swa/swa/1.0/frame.js'),
  '/rwa/1.0/': packaged('@startside/rwa/rwa/1.0/frame.js'),
};

// Only this machine's names for it: a site whose name resolves to 127.0.0.1 (DNS rebinding) would otherwise be the
// page's own origin, and could use the proxies to read this machine's network.
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/**
 * The runner's server. `allowLocal` lets the proxies reach this machine's network: only for a test whose upstream is a
 * local server. `links`: folders from outside the studio, by name (`{ xwa: <Startside's public/xwa>, … }`, links.mjs).
 */
export function createServer({ home = STUDIO_HOME, allowLocal = false, links = {} } = {}) {
  const dispatcher = upstreamAgent({ allowLocal });
  const page = folder(PUBLIC);
  // Every root by name, the studio's then the linked ones, each served from its own folder.
  const roots = { ...Object.fromEntries(ROOTS.map((r) => [r, join(home, r)])), ...links };
  // Where a root address is looked for: local/, then the linked folders' sites (Startside's public/, for /vendor/…).
  const sites = [roots.local, ...Object.values(links).map(siteOf).filter(Boolean)];
  const listeners = new Set();
  let unwatch = null;

  // GET /api/events: every change of a file under a root, as a server-sent event, while a page listens.
  function events(req, res) {
    unwatch ??= watchFolders(Object.fromEntries(Object.entries(roots).filter(([, d]) => existsSync(d))), (file) => listeners.forEach((l) => l(file)));
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    res.write(': listening\n\n');
    const tell = (file) => res.write(`data: ${JSON.stringify({ file })}\n\n`);
    listeners.add(tell);
    req.on('close', () => {
      listeners.delete(tell);
      if (!listeners.size) {
        unwatch?.();
        unwatch = null;
      }
    });
  }

  // GET /api/validate?widget=<path>: what the format's validator says of a widget file (validate.mjs), only for one inside
  // the folders.
  async function validated(req, res) {
    const path = normalize(new URL(req.url, 'http://localhost').searchParams.get('widget') ?? '');
    const format = /\.(swa|rwa)\.html$/i.exec(path)?.[1].toLowerCase();
    const root = Object.keys(roots).find((r) => path.startsWith(`${r}/`));
    const file = format && root && !/(^|\/)\./.test(path) && realInside(roots[root], path.slice(root.length + 1));
    return file ? sendJson(res, 200, await validate(file, format)) : sendJson(res, 404, { ok: false, why: 'not a widget file of these folders' });
  }

  // A widget's frame has an opaque origin ("null"): its scripts loaded with CORS, so their errors aren't muted.
  const frameCors = (req, res) => req.headers.origin === 'null' && res.setHeader('Access-Control-Allow-Origin', 'null');

  async function route(req, res) {
    if (!LOCAL_HOST.test(req.headers.host ?? '')) {
      return sendJson(res, 403, { error: 'Only localhost' });
    }
    let path;
    try {
      path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    } catch {
      return sendJson(res, 400, { error: 'Not an address' });
    }
    if (path.startsWith('/api/')) {
      // Only this page: another site open in the browser may not use the proxies.
      const site = req.headers['sec-fetch-site'];
      if (site && site !== 'same-origin' && site !== 'none') {
        return sendJson(res, 403, { error: 'Only this page may ask' });
      }
      if (path === '/api/proxy') {
        return handleProxy(req, res, dispatcher);
      }
      if (path === '/api/feed') {
        return handleFeed(req, res, dispatcher);
      }
      if (path === '/api/widgets') {
        return sendJson(res, 200, widgetFiles(roots));
      }
      if (path === '/api/validate') {
        return validated(req, res);
      }
      if (path === '/api/events') {
        return events(req, res);
      }
      return sendJson(res, 404, { error: 'Not found' });
    }
    if (path.startsWith('/files/')) {
      // The roots only (sandbox/, drafts/, local/, a linked xwa/…): never the studio's tools, its node_modules or a
      // dotfile.
      const rel = normalize(path.slice('/files/'.length));
      const root = Object.keys(roots).find((r) => rel.startsWith(`${r}/`));
      // The file, else a page of that name, else the folder's.
      const file = root && rel.slice(root.length + 1).replace(/\/$/, '');
      frameCors(req, res);
      return (root && serveInside(roots[root], [file, `${file}.html`, join(file, 'index.html')], req, res)) || sendJson(res, 404, { error: 'Not found' });
    }
    const prefix = /\.(js|css|mjs)$/.test(path) && Object.keys(PACKAGES).find((p) => path.startsWith(p));
    if (prefix) {
      // With CORS, which a frame's opaque origin needs.
      res.setHeader('Access-Control-Allow-Origin', '*');
      req.url = req.url.slice(prefix.length - 1);
      return PACKAGES[prefix](req, res);
    }
    // The page's own files; else a file of local/ by the same address (a copied widget's /vendor/…, /games/…), else of a
    // linked folder's site (Startside's /vendor/…).
    if (path !== '/' && !realInside(PUBLIC, `.${path}`)) {
      frameCors(req, res);
      if (sites.some((dir) => serveInside(dir, [`.${path}`], req, res))) {
        return;
      }
      res.removeHeader('Access-Control-Allow-Origin');
    }
    page(req, res);
  }

  const server = httpServer((req, res) =>
    route(req, res).catch((e) => {
      if (res.headersSent) {
        return res.destroy();
      }
      sendJson(res, 500, { error: e instanceof Error ? e.message : String(e) });
    }),
  );
  server.on('close', () => unwatch?.());
  return server;
}

/** Listens on localhost, on `port` (0: a free one); resolves to the port. */
export function listen(server, port = 0) {
  return new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(port, 'localhost', () => done(server.address().port));
  });
}

if (import.meta.main) {
  // 5197 unless asked otherwise (Startside's 5173, smallside's 5180, atside's 5195 and the others stay free); taken, a
  // free one.
  const links = linkedFolders(process.argv.slice(2));
  const server = createServer({ links });
  const port = await listen(server, Number(process.env.PORT) || DEFAULT_PORT).catch((e) => {
    if (e?.code !== 'EADDRINUSE' || process.env.PORT) {
      throw e;
    }
    return listen(server, 0);
  });
  console.log(`widget studio runner: http://localhost:${port}/`);
  console.log(`widgets: ${[...ROOTS.map((r) => join(STUDIO_HOME, r)), ...Object.entries(links).map(([r, d]) => `${d} (as ${r}/)`)].join(', ')}`);
}
