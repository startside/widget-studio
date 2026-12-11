// Try a widget file on its own, in a throwaway browser: open it standalone, act, take pictures, report the page's
// errors. For checking a widget before it goes on a page.
// Camille, November 20, 2026 (in Startside's agents/camille/tools/); options and steps added since by Camille, Lou and
// Mika; brought to the studio on December 11, 2026.
// npm run try -- <file> [options] [steps…]   (node tools/try-widget.mjs …; a relative file is read from the studio's root)
// Options:
//   --hash=<…>      the standalone page's options: mode=dark, width=300 (joined as #mode=dark&width=300)
//   --size=WxH      the window (default 420x560)
//   --out=<dir>     where pictures go (default shots/try/)
//   --people=me:camille,from:francois
//                   widget.environment.people as Startside's conversations give it (me, from, to), set before the
//                   widget loads: a copy received (from), a copy sent (to), one's own page (me alone). Standalone has
//                   none (null) without it.
//   --clock=<date>  a fake clock from that time: 2026-11-20T18:48 (this machine's zone) or 2026-11-20T18:48:00+01:00;
//                   `wait:` then moves it on at once
//   --timezone=<tz> the browser's time zone (Europe/Berlin)
//   --reduced-motion  the system asks for less motion
//   --init=<file>   a script run before the page's own, in every frame: a stand-in for what standalone lacks
//                   (checks/standalone-files.js: widget.storage.files in memory, so a camera's prints pile up)
//   --camera        a stand-in camera, allowed without asking: Chrome's own moving pattern; --camera=<file.mjpeg|y4m>
//                   plays that video instead (a still photo into one: ffmpeg -loop 1 -i photo.jpg -t 2 -vf scale=1280:720
//                   -r 15 photo.mjpeg); --camera=2 gives two cameras (Chrome's say no facing: not a back camera)
//   --stub=<file.json>  answer chosen requests from the file, and stop every other request to a host naming a denied
//                   word (the address's host, or that of an address in its query: the proxy's url=…), so a
//                   site that refuses us (its robots.txt) is never reached: { "deny": ["vimeo"], "routes": [{ "match":
//                   "oembed.json", "status": 200, "json": {…} }, { "match": "player.vimeo.com", "type": "text/html",
//                   "body": "<p>stand-in</p>" }, { "match": "i.vimeocdn.com", "file": "still.jpg" }] } (a file relative
//                   to the stub file). `match` is a substring of the decoded address (the standalone
//                   page's /api/proxy?url=… included); the first route matching answers. Prints `stubbed:` and
//                   `blocked:` lines. (Mika, November 29, 2026, for Vimeo Video: Vimeo disallows Anthropic's agents.)
// The file may be a served address instead (http://localhost:5187/uwa/x.rwa.html): an RWA file whose runtime's site
// doesn't answer, from a dev server of one's own.
//   --scale=<n>     the pictures' device scale factor (default 1; 2 for a mockup that places them at their CSS size:
//                   Noa, December 2, 2026, #400)
//   --pace=<ms>     the pause after each click of `clicks:` (default 600: a computer's answer, a reveal's start)
// Steps, in order (a CSS selector is looked up inside the widget):
//   click:<selector>        click it          key:<selector>:<Key>   press a key on it (Enter, ArrowLeft…)
//   text:<selector>         print its text    wait:<ms>              wait (the fake clock: move it on)
//   shot:<name>             a picture of the window, <out>/<name>.png
//   frames:<name>:<n>:<ms>  a recording: n pictures ms apart, <out>/<name>-000.png…; with --clock, exactly ms of the
//                           widget's time between them (frames:hop:21:143, three seconds at 7 a second). Into a GIF:
//                           ffmpeg -framerate 7 -i <name>-%03d.png -vf "split[a][b];[a]palettegen[p];[b][p]paletteuse" <name>.gif
//   page-click:<selector>   click it on the standalone page around the widget, outside its frame (the accent dots,
//                           the mode switch: "page-click:[aria-label='Accent: Green']")
//   force-click:<selector> click it even when aria-disabled (a game's cell), pausing --pace after
//   clicks:<sel>,<sel>,…    click each in turn, even disabled (aria-disabled cells of a game), pausing --pace between
//                           (selectors without commas: "clicks:.board>button:nth-child(1),.board>button:nth-child(9)")
//   type:<selector>:<word>  press each letter of the word on it, nothing else (add key:…:Enter)
//   eval:<expression>       run it in the widget's document and print what it gives (not undefined); may await:
//                           "eval:widget.settings.set('level', 'hard')", "eval:T.game.b"
//   eval-file:<path>        a file holding one function, `async () => { … }`, called in the widget's document, what it
//                           returns printed; ready-made checks are in tools/checks/ (README.md)
//   visibility:hidden|visible  the page as hidden (another tab) or seen again: document.visibilityState and its event
//   drop:<selector>:<path>  drop that file from disk on it: dragenter, dragover, drop, with a DataTransfer holding the
//                           file (its type from its extension); the selector "body" drops on the widget as a whole
//   pick:<selector>:<path>  choose that file in a file input (<input type="file">) as the person would; the selector
//                           is the input, hidden or not
//                           (drop: and pick: added by Mika, November 21, 2026, for Startside Run's GPX)
// Examples:
//   npm run try -- sandbox/camille/tic-tac-toe.swa.html "click:.board button:nth-child(1)" \
//     "text:.status" shot:after
//   npm run try -- sandbox/camille/tic-tac-toe.swa.html --people=me:francois,from:camille \
//     "eval:widget.settings.set('game', JSON.stringify({ b: '         ', n: 0 }))" text:.players
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { helpIfAsked } from './lib/args.mjs';
import { STUDIO_HOME as here, chromium, testingChrome } from './lib/browser.mjs';

helpIfAsked(import.meta.url);

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) || '').split('=').slice(1).join('=') || fallback;
const flag = (name) => args.includes(`--${name}`);
const [file, ...steps] = args.filter((a) => !a.startsWith('--'));
if (!file) {
  console.error('Usage: try-widget.mjs <file> [--hash=…] [--size=WxH] [--out=dir] [--people=…] [--clock=…] [steps…]');
  process.exit(2);
}
const out = resolve(opt('out', join(here, 'shots', 'try')));
mkdirSync(out, { recursive: true });
const [w, h] = opt('size', '420x560').split('x').map(Number);
// A file, or a widget served by a dev server (http://localhost:5187/uwa/x.rwa.html: an RWA file whose runtime the
// site it names doesn't serve).
const served = /^https?:\/\//.test(file);
const path = served ? file : resolve(file.startsWith('/') ? file : resolve(here, file));
const hash = opt('hash', '');
const pace = Number(opt('pace', '600'));
// "me:camille,from:francois" → { me: 'camille', from: 'francois' }
const people = opt('people', '')
  ? Object.fromEntries(
      opt('people', '')
        .split(',')
        .map((kv) => kv.split(':').map((s) => s.trim())),
    )
  : null;
const clock = opt('clock', '');

// A stand-in camera: Chrome's fake device (and its permission prompt answered yes), or a video file played as it.
const camera = flag('camera') ? 'on' : opt('camera', '');
const cameraArgs = camera
  ? [
      '--use-fake-ui-for-media-stream',
      camera === '2' ? '--use-fake-device-for-media-stream=device-count=2' : '--use-fake-device-for-media-stream',
      ...(camera !== 'on' && camera !== '2' ? [`--use-file-for-fake-video-capture=${resolve(camera)}`] : []),
    ]
  : [];
// Playwright's Chromium, never the Google Chrome app François uses (December 2, 2026, #354).
const browser = await chromium().launch({ executablePath: testingChrome(), args: cameraArgs });
const context = await browser.newContext({
  viewport: { width: w, height: h },
  ...(opt('scale', '') ? { deviceScaleFactor: Number(opt('scale', '')) } : {}),
  ...(opt('timezone', '') ? { timezoneId: opt('timezone', '') } : {}),
  ...(flag('reduced-motion') ? { reducedMotion: 'reduce' } : {}),
  // --stub: a service worker's requests would pass the routes by, so none runs.
  ...(opt('stub', '') ? { serviceWorkers: 'block' } : {}),
});
// --stub=<file.json>: chosen requests answered, any other naming a denied word stopped before it leaves.
if (opt('stub', '')) {
  const stub = JSON.parse(readFileSync(resolve(opt('stub', '')), 'utf8'));
  const deny = (stub.deny || []).map((d) => String(d).toLowerCase());
  await context.route('**/*', (route) => {
    const url = route.request().url();
    let plain = url;
    try {
      plain = decodeURIComponent(url);
    } catch {
      // not decodable: matched as it is
    }
    const hit = (stub.routes || []).find((r) => plain.includes(r.match));
    if (hit) {
      console.log(`stubbed: ${plain.slice(0, 160)}`);
      // "file": a picture or any file from disk, relative to the stub file.
      if (hit.file) {
        return route.fulfill({ status: hit.status || 200, path: resolve(dirname(resolve(opt('stub', ''))), hit.file) });
      }
      return route.fulfill({
        status: hit.status || 200,
        contentType: hit.type || (hit.json !== undefined ? 'application/json' : 'text/plain'),
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: hit.json !== undefined ? JSON.stringify(hit.json) : hit.body || '',
      });
    }
    // Denied by host: the address's own, and that of any address in its query (the proxy's url=…).
    const denied = (address) => {
      const hosts = [];
      try {
        const u = new URL(address);
        hosts.push(u.hostname);
        for (const value of u.searchParams.values()) {
          try {
            hosts.push(new URL(value).hostname);
          } catch {
            // not an address
          }
        }
      } catch {
        // not an address: nothing to deny
      }
      return deny.some((d) => hosts.some((h) => h.toLowerCase().includes(d)));
    };
    if (denied(url)) {
      console.log(`blocked: ${plain.slice(0, 160)}`);
      return route.abort('blockedbyclient');
    }
    // Redirects followed here, each hop checked: Playwright routes only a chain's first request, so a 302 handed to the
    // browser is followed unchecked (measured, November 29, 2026: a 302 to vimeo.com reached it). Ten hops at most.
    // Not http(s) (the widget's own file:): nothing to redirect, and route.fetch can't read it.
    if (!/^https?:/.test(url)) {
      return route.continue();
    }
    return (async () => {
      let next = url;
      for (let hop = 0; hop < 10; hop++) {
        const response = await route.fetch({ url: next, maxRedirects: 0 });
        const to = response.status() >= 300 && response.status() < 400 && response.headers().location;
        if (!to) {
          return route.fulfill({ response });
        }
        next = new URL(to, next).href;
        if (denied(next)) {
          console.log(`blocked: ${next.slice(0, 160)} (a redirect from ${url.slice(0, 80)})`);
          return route.abort('blockedbyclient');
        }
      }
      return route.abort('failed');
    })().catch(() => route.abort('failed'));
  });
}
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
if (people) {
  // The runtime reads its start from window.__WIDGET_CONFIG__ (standalone/index.js sets it; __UWA_CONFIG__ before the
  // xwa rename, still hooked for an older runtime): people added as it's set, in every frame, so environment.people is
  // the conversations' from the first draw. (Mika, November 28, 2026: --people had silently given null since the rename.)
  await context.addInitScript((people) => {
    for (const name of ['__WIDGET_CONFIG__', '__UWA_CONFIG__']) {
      let config;
      Object.defineProperty(window, name, {
        configurable: true,
        get: () => config,
        // The same object, people added: the page goes on filling it after setting it (a copy lost its settings).
        set: (c) => {
          if (c && typeof c === 'object') {
            c.people = people;
          }
          config = c;
        },
      });
    }
  }, people);
}
// --init=<file>: a script run in every frame before the page's own (a stand-in for what the standalone page lacks).
if (opt('init', '')) {
  await context.addInitScript({ path: resolve(opt('init', '')) });
}
if (clock) {
  await page.clock.install({ time: new Date(clock) });
}
const pause = (ms) => (clock ? page.clock.runFor(ms) : page.waitForTimeout(ms));
// What a step gave, after its code shortened to a label.
const show = (label, value) =>
  value !== undefined && console.log(`${label.length > 50 ? label.slice(0, 47) + '…' : label}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);
try {
  await page.goto((served ? path : pathToFileURL(path).href) + (hash ? `#${hash}` : ''));
  await pause(2500);
  // The widget's own document: the page itself standalone, or a frame inside it.
  const root = page.frames().find((fr) => fr !== page.mainFrame() && fr.url().startsWith(served ? 'http' : 'file:')) || page.mainFrame();
  for (const step of steps) {
    const [kind, ...rest] = step.split(':');
    const arg = rest.join(':');
    if (kind === 'click') {
      await root.locator(arg).first().click({ timeout: 5000 });
    } else if (kind === 'page-click') {
      await page.locator(arg).first().click({ timeout: 5000 });
    } else if (kind === 'clicks' || kind === 'force-click') {
      for (const sel of kind === 'clicks' ? arg.split(',') : [arg]) {
        await root.locator(sel.trim()).first().click({ timeout: 5000, force: true });
        await pause(pace);
      }
    } else if (kind === 'key') {
      const i = arg.lastIndexOf(':');
      await root
        .locator(arg.slice(0, i))
        .first()
        .press(arg.slice(i + 1), { timeout: 5000 });
    } else if (kind === 'type') {
      const i = arg.lastIndexOf(':');
      const target = root.locator(arg.slice(0, i)).first();
      for (const c of arg.slice(i + 1)) {
        await target.press(c, { timeout: 5000 });
      }
    } else if (kind === 'text') {
      console.log(`${arg}: ${(await root.locator(arg).first().innerText({ timeout: 5000 })).trim()}`);
    } else if (kind === 'eval') {
      show(arg, await root.evaluate(`(async () => (${arg}))()`));
    } else if (kind === 'eval-file') {
      const code = readFileSync(resolve(arg.startsWith('/') ? arg : resolve(here, arg)), 'utf8');
      // Its comments stay (a line comment ends at its newline, inside the parentheses too); a closing ; goes.
      show(arg, await root.evaluate(`(${code.trim().replace(/;$/, '')}\n)()`));
    } else if (kind === 'visibility') {
      await root.evaluate((state) => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => state === 'hidden' });
        document.dispatchEvent(new Event('visibilitychange'));
      }, arg);
    } else if (kind === 'drop' || kind === 'pick') {
      // The last ":" ends the selector, as key:'s: a path has none on a Mac.
      const i = arg.lastIndexOf(':');
      const sel = arg.slice(0, i);
      const filePath = resolve(arg.slice(i + 1));
      if (kind === 'pick') {
        await root.locator(sel).first().setInputFiles(filePath, { timeout: 5000 });
      } else {
        const types = { gpx: 'application/gpx+xml', json: 'application/json', txt: 'text/plain', png: 'image/png', jpg: 'image/jpeg' };
        const ext = filePath.split('.').pop().toLowerCase();
        const dt = await root.evaluateHandle(
          ({ b64, name, type }) => {
            const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
            const t = new DataTransfer();
            t.items.add(new File([bytes], name, { type }));
            return t;
          },
          { b64: readFileSync(filePath).toString('base64'), name: filePath.split('/').pop(), type: types[ext] || '' },
        );
        const target = root.locator(sel).first();
        for (const type of ['dragenter', 'dragover', 'drop']) {
          await target.dispatchEvent(type, { dataTransfer: dt });
        }
      }
    } else if (kind === 'wait') {
      await pause(Number(arg) || 500);
    } else if (kind === 'shot') {
      await pause(400);
      const p = join(out, `${arg || Date.now()}.png`);
      await page.screenshot({ path: p });
      console.log(`picture: ${p}`);
    } else if (kind === 'frames') {
      // A recording: <count> pictures, <ms> apart (the fake clock moved on exactly between them, with --clock).
      const [name = 'frames', count = '21', ms = '143'] = arg.split(':');
      for (let i = 0; i < Number(count); i++) {
        await page.screenshot({ path: join(out, `${name}-${String(i).padStart(3, '0')}.png`) });
        await pause(Number(ms));
      }
      console.log(`frames: ${join(out, name)}-000.png … (${count}, ${ms} ms apart)`);
    } else {
      console.error(`Unknown step: ${step}`);
    }
  }
} finally {
  console.log(errors.length ? `errors:\n${errors.join('\n')}` : 'errors: none');
  await browser.close();
}
