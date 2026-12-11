// Test a widget's conversation with its host, headless: the runner's page (runner/) with the widget in a column, as any
// host built on @startside/swa and @startside/rwa runs it, then steps in order, each printed as it runs, and every
// message between the page and the widget, both ways, one line each. Exit 0 when every assertion holds, 1 otherwise.
// Mika, December 11, 2026 (François: "testing standalone is a nice thing but is not enough"; "a runner similar to
// smallside or tinyside, with columns"; "for agents to run automated test first, and humans to preview").
//
//   npm run test-widget -- <widget file> [options] [steps…]
//   npm run test-widget -- --steps=tools/examples/day-log.steps    the file, options and steps from a file, one a line
//
// The file is under sandbox/, drafts/ or local/ (a widget from elsewhere: copy it to local/ first, with what it loads).
// Options:
//   --features=all|none|<a,b>  what the page offers beyond the core (host.md: reader, audio, video, photo, maximize,
//                       files, actions, save, add, share); default all, as Startside
//   --people=me:camille,from:francois   environment.people from the first load (Startside's conversations)
//   --mode=light|dark   the page's mode at the start (default light)
//   --width=<px>        the column's width (default 400)
//   --size=WxH          the window (default 1200x900)
//   --offline           a request no rule answers is refused, never sent to the proxy
//   --both              each shot: in light, then in dark (-light.png, -dark.png)
//   --out=<dir>         where pictures go (default shots/test/)
//   --quiet             the messages not printed (the steps and assertions still are)
// Host events (steps):
//   setting:<name>=<value>   a setting changed in the host's form: saved, settingsChanged sent
//   mode:light|dark   accent:blue|green|orange   resize:<px> (the column's width; resize sent)
//   hidden   visible   tab-switch (hidden, half a second, visible)
//   reload            a new frame, a new instance; its memory, storage and settings kept
//   people:me:x,from:y|none   preview:on|off (as Add content shows a widget: features without add; reloads)
//   features:all|none|<a,b>   the widget run again with those features
//   answer:<match>[=<text>|=@<file>]   requests whose address contains <match> answered with that body (none: through
//                     the proxy); held ones released
//   refuse:<match>[=<error>]   refused ("HTTP 503" by default; "NotAllowedError" gives that name)
//   hold:<match>      held until an answer: or refuse: step matches them ("" in <match> is every request)
//   refresh   action:<id>   focus   read-all
//   maximize   minimize   (as the bar's button: over the page, at the size its `maximize` metadata asks; fullSize sent)
//   escape            Esc pressed on the page (a maximized widget goes back; key:<sel>:Escape is Esc inside it)
// The widget's own (as try-widget.mjs; a selector is looked up inside the widget):
//   click:<sel>   clicks:<sel>,<sel>   force-click:<sel>   key:<sel>:<Key>   type:<sel>:<word>   text:<sel>
//   eval:<expression>   eval-file:<path>   wait:<ms>   shot:<name> (the widget's box; maximized, the window)
// Assertions:
//   expect:<sel>            drawn (in the widget, visible)       expect:<sel>=<text>   its text contains <text>
//   expect-stored:<key>[=<json or text>]   kept by the host for it: storage.local, memory or a setting
//   expect-message:<type>   the widget sent it (since the start)  expect-no-message:<type>   it didn't
//   expect-eval:<expression>   true in the widget's document ("expect-eval:typeof widget.addWidget === 'undefined'")
//   expect-no-request       no request from the widget's frame left for another site (only the page's proxy)
//   and always, at the end: no error in the console
// Examples: tools/examples/*.steps (Day Log: storage and memory across a reload; Tic Tac Toe: people and sending;
// SIDE-8: preview on then off, no features).
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { createServer, listen } from '../runner/server.mjs';
import { helpIfAsked } from './lib/args.mjs';
import { STUDIO_HOME as here, chromium, testingChrome } from './lib/browser.mjs';

helpIfAsked(import.meta.url);

// --steps=<file>: the widget file, options and steps read from it, one a line ("#" a comment), in its place.
const args = process.argv.slice(2).flatMap((a) =>
  a.startsWith('--steps=')
    ? readFileSync(resolve(a.slice(8)), 'utf8')
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#'))
    : [a],
);
const opt = (name, fallback) => {
  const a = args.find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : fallback;
};
const flag = (name) => args.includes(`--${name}`);
const [fileArg, ...steps] = args.filter((a) => !a.startsWith('--'));
if (!fileArg) {
  console.error('Usage: npm run test-widget -- <widget file> [options] [steps…]   (--help for all)');
  process.exit(2);
}
const rel = relative(here, resolve(here, fileArg)).split('\\').join('/');
if (!/^(sandbox|drafts|local)\//.test(rel) || !existsSync(join(here, rel))) {
  console.error(`test-widget: ${fileArg}: not a file under sandbox/, drafts/ or local/ (copy a widget from elsewhere to local/)`);
  process.exit(2);
}
const out = resolve(opt('out', join(here, 'shots', 'test')));
mkdirSync(out, { recursive: true });
const [w, h] = opt('size', '1200x900').split('x').map(Number);
const quiet = flag('quiet');

let failures = 0;
const pass = (text) => console.log(`  ✓ ${text}`);
const fail = (text) => {
  failures++;
  console.log(`  ✗ ${text}`);
};

const server = createServer();
const port = await listen(server, 0);
const origin = `http://localhost:${port}`;
const query = new URLSearchParams({
  test: rel,
  features: opt('features', 'all'),
  mode: opt('mode', 'light'),
  width: opt('width', '400'),
  ...(opt('people', '') ? { people: opt('people', '') } : {}),
  ...(flag('offline') ? { offline: '1' } : {}),
});

let browser;
const errors = [];
const outside = [];
try {
  browser = await chromium().launch({ executablePath: testingChrome() });
  const context = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${m.text()}${m.location()?.url ? ` (${m.location().url.slice(0, 80)})` : ''}`));
  // A request the widget's frame sends itself to another site, past the page's proxy.
  page.on('request', (r) => {
    if (r.frame() !== page.mainFrame() && !r.url().startsWith(origin) && /^(fetch|xhr|websocket|eventsource)$/.test(r.resourceType())) {
      outside.push(`${r.resourceType()} ${r.url()}`);
    }
  });
  await page.exposeFunction('__studioLog', ({ direction, line }) => {
    if (!quiet || direction === 'event') {
      console.log(`    ${line}`);
    }
  });

  const waitReady = async () => {
    await page
      .waitForFunction(() => window.studio?.ready(), null, { timeout: 15000 })
      .catch(() => fail('the widget never said it was up (no height message in 15 s)'));
    await page.waitForTimeout(300);
  };
  /** The widget's document: its frame, found again after each reload. */
  const root = async () => {
    const id = await page.evaluate(() => window.studio.box().id);
    const fr = page.frame({ name: `widget-${id}` });
    if (!fr) {
      throw new Error('the widget has no frame');
    }
    return fr;
  };
  const studio = (fn, arg) => page.evaluate(fn, arg);
  const box = () => page.locator('.widget').first();

  console.log(`test-widget: ${rel} on ${origin}/ (features ${opt('features', 'all')})`);
  await page.goto(`${origin}/?${query}`);
  await waitReady();

  for (const step of steps) {
    const i = step.indexOf(':');
    const kind = i < 0 ? step : step.slice(0, i);
    const arg = i < 0 ? '' : step.slice(i + 1);
    console.log(`▸ ${step}`);
    try {
      if (kind === 'setting') {
        const [name, ...v] = arg.split('=');
        await studio(([n, value]) => window.studio.setting(n, value), [name, v.join('=')]);
      } else if (kind === 'mode') {
        await studio((m) => window.studio.mode(m), arg);
      } else if (kind === 'accent') {
        await studio((a) => window.studio.accent(a), arg);
      } else if (kind === 'resize') {
        await studio((px) => window.studio.width(px), Number(arg));
      } else if (kind === 'hidden' || kind === 'visible') {
        await studio((on) => window.studio.hidden(on), kind === 'hidden');
      } else if (kind === 'tab-switch') {
        await studio(() => window.studio.hidden(true));
        await page.waitForTimeout(500);
        await studio(() => window.studio.hidden(false));
      } else if (kind === 'reload') {
        await studio(() => window.studio.reload());
        await waitReady();
      } else if (kind === 'people') {
        await studio((text) => {
          const pairs = text === 'none' ? [] : text.split(',').map((kv) => kv.split(':'));
          const p = Object.fromEntries(pairs);
          return window.studio.people(pairs.length ? { me: p.me ?? 'me', from: p.from ?? null, to: p.to ?? null } : null);
        }, arg);
        await waitReady();
      } else if (kind === 'preview') {
        await studio((on) => window.studio.preview(on), arg !== 'off');
        await waitReady();
      } else if (kind === 'features') {
        await studio((list) => window.studio.features(list), arg === 'all' ? null : arg === 'none' || !arg ? [] : arg.split(','));
        await waitReady();
      } else if (kind === 'answer' || kind === 'refuse' || kind === 'hold') {
        const [match, ...rest] = arg.split('=');
        let value = rest.length ? rest.join('=') : undefined;
        if (kind === 'answer' && value?.startsWith('@')) {
          value = readFileSync(resolve(here, value.slice(1)), 'utf8');
        }
        const rule =
          kind === 'answer'
            ? { match, act: 'answer', body: value }
            : kind === 'refuse'
              ? { match, act: 'refuse', error: value || 'HTTP 503', ...(value === 'NotAllowedError' ? { name: 'NotAllowedError' } : {}) }
              : { match, act: 'hold' };
        await studio((r) => window.studio.rule(r), rule);
        await page.waitForTimeout(200);
      } else if (kind === 'refresh') {
        await studio(() => window.studio.refresh());
      } else if (kind === 'action') {
        await studio((a) => window.studio.action(a), arg);
      } else if (kind === 'focus') {
        await studio(() => window.studio.focus());
      } else if (kind === 'read-all') {
        await studio(() => window.studio.readAll(true));
      } else if (kind === 'maximize' || kind === 'minimize') {
        await studio((on) => window.studio.maximize(on), kind === 'maximize');
        await page.waitForTimeout(400);
      } else if (kind === 'escape') {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
      } else if (kind === 'click') {
        await (await root()).locator(arg).first().click({ timeout: 5000 });
      } else if (kind === 'clicks' || kind === 'force-click') {
        for (const sel of kind === 'clicks' ? arg.split(',') : [arg]) {
          await (await root()).locator(sel.trim()).first().click({ timeout: 5000, force: true });
          await page.waitForTimeout(600);
        }
      } else if (kind === 'key' || kind === 'type') {
        const j = arg.lastIndexOf(':');
        const target = (await root()).locator(arg.slice(0, j)).first();
        for (const k of kind === 'key' ? [arg.slice(j + 1)] : [...arg.slice(j + 1)]) {
          await target.press(k, { timeout: 5000 });
        }
      } else if (kind === 'text') {
        console.log(`    ${arg}: ${(await (await root()).locator(arg).first().innerText({ timeout: 5000 })).trim()}`);
      } else if (kind === 'eval' || kind === 'eval-file') {
        const code = kind === 'eval' ? `(async () => (${arg}))()` : `(${readFileSync(resolve(here, arg), 'utf8').trim().replace(/;$/, '')}\n)()`;
        const v = await (await root()).evaluate(code);
        if (v !== undefined) {
          console.log(`    = ${typeof v === 'string' ? v : JSON.stringify(v)}`);
        }
      } else if (kind === 'wait') {
        await page.waitForTimeout(Number(arg) || 500);
      } else if (kind === 'shot') {
        const name = arg || String(Date.now());
        const take = async (suffix) => {
          await page.waitForTimeout(400);
          const p = join(out, `${name}${suffix}.png`);
          // Maximized, the window: the widget over the page, as it's seen.
          if (await box().evaluate((el) => el.classList.contains('full'))) {
            await page.screenshot({ path: p });
          } else {
            await box().screenshot({ path: p });
          }
          console.log(`    picture: ${p}`);
        };
        if (flag('both')) {
          const was = await studio(() => document.documentElement.dataset.mode);
          for (const m of ['light', 'dark']) {
            await studio((mode) => window.studio.mode(mode), m);
            await take(`-${m}`);
          }
          await studio((mode) => window.studio.mode(mode), was);
        } else {
          await take('');
        }
      } else if (kind === 'expect') {
        const [sel, ...t] = arg.split('=');
        const loc = (await root()).locator(sel).first();
        const visible = await loc.isVisible().catch(() => false);
        if (!visible) {
          fail(`${sel} is not drawn`);
        } else if (t.length) {
          const text = (await loc.innerText()).trim();
          if (text.includes(t.join('='))) {
            pass(`${sel} says "${t.join('=')}"`);
          } else {
            fail(`${sel} says "${text.slice(0, 120)}", not "${t.join('=')}"`);
          }
        } else {
          pass(`${sel} is drawn`);
        }
      } else if (kind === 'expect-stored') {
        const [key, ...v] = arg.split('=');
        const found = await studio((k) => window.studio.stored(k), key);
        if (!found) {
          fail(`nothing kept under "${key}" (storage.local, memory or settings)`);
        } else if (v.length) {
          // A setting is a string, compared as written; a stored value, as JSON (a text when it isn't JSON).
          let want = v.join('=');
          if (typeof found.value !== 'string') {
            try {
              want = JSON.parse(want);
            } catch {
              // a text
            }
          }
          const same = JSON.stringify(found.value) === JSON.stringify(want);
          (same ? pass : fail)(`${key} in ${found.where} is ${JSON.stringify(found.value).slice(0, 120)}${same ? '' : `, not ${JSON.stringify(want)}`}`);
        } else {
          pass(`${key} kept in ${found.where}: ${JSON.stringify(found.value).slice(0, 120)}`);
        }
      } else if (kind === 'expect-message' || kind === 'expect-no-message') {
        const sent = await studio((type) => window.studio.messages.filter((m) => m.direction === 'in' && m.type === type).length, arg);
        if (kind === 'expect-message') {
          (sent ? pass : fail)(sent ? `the widget sent ${arg} (${sent}×)` : `the widget never sent ${arg}`);
        } else {
          (sent ? fail : pass)(sent ? `the widget sent ${arg} (${sent}×)` : `the widget didn't send ${arg}`);
        }
      } else if (kind === 'expect-eval') {
        const v = await (await root()).evaluate(`(async () => (${arg}))()`);
        (v ? pass : fail)(`${arg}${v ? '' : ` is ${JSON.stringify(v)}`}`);
      } else if (kind === 'expect-no-request') {
        (outside.length ? fail : pass)(outside.length ? `requests past the proxy:\n      ${outside.join('\n      ')}` : 'no request past the proxy');
      } else {
        fail(`unknown step: ${step}`);
      }
    } catch (e) {
      fail(`${step}: ${e instanceof Error ? e.message.split('\n')[0] : e}`);
    }
    // The messages a step sets off printed under it, not under the next.
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(300);
  if (errors.length) {
    fail(`errors in the console:\n      ${errors.join('\n      ')}`);
  } else {
    pass('no error in the console');
  }
} finally {
  await browser?.close();
  server.closeAllConnections?.();
  server.close();
}
console.log(failures ? `FAILED: ${failures} assertion${failures === 1 ? '' : 's'} failed` : 'passed');
process.exit(failures ? 1 : 0);
