// Test a widget's conversation with its host, headless: the runner's page (runner/) opens the widget alone, as any host
// built on @startside/swa and @startside/rwa runs it, then runs the steps in order, each printed as it runs with every
// message between the page and the widget under it, one line each. Exit 0 when every assertion holds, 1 otherwise.
// Mika, December 11, 2026; steps added December 13 (widget-studio#1 to #7).
//
//   npm run test-widget -- <widget file> [options] [steps…]
//   npm run test-widget -- --steps=<file>   the widget file, options and steps from a file, one a line ("#" a comment)
//
// The widget file is under community/, sandbox/, drafts/ or local/ (a widget from elsewhere: copy it to local/ first,
// with what it loads). A path in a steps file (the widget, `@file`, eval-file:) is read beside the steps file first, then from the
// studio's root: a widget's steps and fixtures sit in its own folder (sandbox/mika/track/track.steps).
// Options:
//   --features=all|none|<a,b>  what the page offers beyond the core (host.md: reader, audio, video, photo, maximize,
//                       files, actions, save, add, share); default all, as Startside
//   --people=me:camille,from:francois   environment.people from the first load (Startside's conversations)
//   --mode=light|dark   the page's mode at the start (default light)
//   --width=<px>        the widget's width, as a Startside column's (default 400)
//   --size=WxH          the window (default 1200x900)
//   --offline           a request no rule answers is refused: never sent to the proxy, and the frame's own (an <img>,
//                       its own fetch) stopped in the browser
//   --stub=<file.json>  try-widget's stub file, its routes as answer: rules from the start (a "file" relative to it,
//                       a status other than 200 as a refusal) and its "deny" words as refuse: rules
//   --both              each shot: in light, then in dark (-light.png, -dark.png)
//   --out=<dir>         where pictures go (default shots/test/)
//   --quiet             the messages not printed (the steps and assertions still are)
//   --link=[<name>=]<dir>   another folder linked in, as <name>/ (its own name by default: Startside's public/xwa is
//                       xwa/): <name>/<file> tests one of its widgets; several times for several folders
// Requests: answer:, refuse: and hold: reach every request the widget makes, through the host (widget.fetch, fetchFeed,
// fetchImage) and its frame's own (an <img>, a fetch of its own). Rule steps before any other step are in place before
// the widget loads; later ones from that step on.
//   answer:<match>[=<text>|=@<file>]   requests whose address contains <match> answered with that body (a picture file:
//                     fetchImage gets a data: address, an <img> the bytes); none: through the proxy, for real. Held
//                     ones released
//   refuse:<match>[=<error>]   refused ("HTTP 503" by default, an <img> or a fetch of its own gets that status;
//                     "NotAllowedError" gives that name)
//   hold:<match>      held until an answer: or refuse: step matches them ("" in <match> is every request)
// Host events:
//   setting:<name>=<value>   one setting changed in the host's form: saved, settingsChanged sent
//   settings:{"a":"x","b":"y"}   several changed together, one settingsChanged, as a settings dialog saved at once
//   mode:light|dark   accent:blue|green|orange   resize:<px> (the widget's width; resize sent)
//   hidden   visible   tab-switch (hidden, half a second, visible)
//   reload            a new frame, a new instance; its memory, storage and settings kept
//   people:me:x,from:y|none   preview:on|off (as Add content shows a widget: features without add; reloads)
//   features:all|none|<a,b>   the widget run again with those features
//   refresh   action:<id>   focus   read-all
//   maximize   minimize   (as the bar's button: over the page, at the size its `maximize` metadata asks; fullSize sent)
//   escape            Esc pressed on the page (a maximized widget goes back; key:<sel>:Escape is Esc inside it)
// The widget's own (as try-widget.mjs). A selector is looked up in the widget's content, never in its settings form
// (#preferences, hidden: settings go through setting: and settings:):
//   click:<sel>   clicks:<sel>,<sel>   force-click:<sel>   key:<sel>:<Key>   type:<sel>:<word>   text:<sel>
//   eval:<expression>   eval-file:<path>   wait:<ms>   shot:<name> (the widget's box; maximized, the window)
// Assertions:
//   mark                    the counts below start again from here (until then, from the start)
//   expect:<sel>            drawn (in the widget, visible)       expect:<sel>=<text>   its text contains <text> (the
//                           first "=" outside brackets and quotes splits: expect:[data-state=found] is a selector)
//   expect-stored:<key>[=<json or text>]   kept by the host for it: storage.local, memory or a setting
//   expect-message:<type>   the widget sent it (since the mark)  expect-no-message:<type>   it didn't
//   expect-requests:<match>=<n>   exactly n requests whose address contains <match> since the mark, through the host
//                           and the frame's own together ("expect-requests:musicbrainz.org=0"); without =<n>, at least one
//   expect-eval:<expression>   true in the widget's document ("expect-eval:typeof widget.addWidget === 'undefined'")
//   expect-no-request       no request from the widget's frame left for another site (only the page's proxy)
//   and always, at the end: no error in the console. A request that failed (the proxy's 502, an <img> refused) is the
//   widget's to handle: listed apart, not an error.
// Examples: tools/examples/*.steps (Day Log: storage and memory across a reload; SIDE-8: preview on then off, no
// features); sandbox/mika/track/track.steps (fixtures, a mark and request counts, settings together).
import './lib/need-node.mjs';

import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { realInside } from '../runner/inside.mjs';
import { STUDIO_ROOTS, inLink, linkedFolders, withoutLinks } from '../runner/links.mjs';
import { createServer, listen } from '../runner/server.mjs';
import { answerOf } from './lib/answers.mjs';
import { helpIfAsked } from './lib/args.mjs';
import { STUDIO_HOME as here, chromium, testingChrome } from './lib/browser.mjs';

helpIfAsked(import.meta.url);

// --steps=<file>: the widget file, options and steps read from it, one a line ("#" a comment), in its place. Paths are
// looked for beside each steps file first, then from the studio's root.
const bases = [];
const given = process.argv.slice(2).flatMap((a) => {
  if (!a.startsWith('--steps=')) {
    return [a];
  }
  const file = resolve(a.slice(8));
  bases.push(dirname(file));
  return readFileSync(file, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
});
bases.push(here);
// --link=[<name>=]<dir>: another folder's widget files linked in, as the runner's <name>/ folder (runner/links.mjs).
const links = linkedFolders(given);
const args = withoutLinks(given);
// The folders files are read from: one that a link there leads out to is refused (runner/inside.mjs).
const folders = [...Object.values(links), ...STUDIO_ROOTS.map((r) => join(here, r)), ...bases];
function inside(file) {
  const folder = folders.find((d) => file.startsWith(d + sep));
  if (folder && existsSync(file) && !realInside(folder, file)) {
    throw new Error(`${file} leads out of ${folder}`);
  }
  return file;
}
/** A path from a step: absolute as it is, else the first base where it exists (the studio's root when none). */
const find = (p) => inside(isAbsolute(p) ? p : (bases.map((b) => resolve(b, p)).find((f) => existsSync(f)) ?? resolve(here, p)));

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
/** The widget's path as the runner names it (sandbox/…, <name>/… for a linked one), and where it is on the disk. */
function widgetPath(arg) {
  // <name>/<file>: in the folder linked as <name>, unless the studio has that path itself.
  const [first, ...rest] = arg.split('/');
  if (links[first] && rest.length && !existsSync(join(here, arg))) {
    return { rel: arg, file: inside(join(links[first], ...rest)) };
  }
  const file = find(arg);
  return { rel: inLink(links, file)?.rel ?? relative(here, file).split(sep).join('/'), file };
}
let widget;
try {
  widget = widgetPath(fileArg);
} catch (e) {
  console.error(`test-widget: ${e.message}`);
  process.exit(2);
}
const { rel, file: widgetFile } = widget;
const roots = [...STUDIO_ROOTS.filter((r) => r !== 'essentials'), ...Object.keys(links)];
if (!roots.includes(rel.split('/')[0]) || !existsSync(widgetFile)) {
  console.error(`test-widget: ${fileArg}: not a file under ${roots.map((r) => `${r}/`).join(', ')} (link its folder with --link=<dir>, or copy it to local/)`);
  process.exit(2);
}
const out = resolve(opt('out', join(here, 'shots', 'test')));
mkdirSync(out, { recursive: true });
const [w, h] = opt('size', '1200x900').split('x').map(Number);
const quiet = flag('quiet');
const offline = flag('offline');

let failures = 0;
const pass = (text) => console.log(`  ✓ ${text}`);
const fail = (text) => {
  failures++;
  console.log(`  ✗ ${text}`);
};

/** `<left>=<right>` split at the first "=" outside brackets, parentheses and quotes; [arg] when there's none. */
function splitAtEquals(arg) {
  let depth = 0;
  let quote = '';
  for (let i = 0; i < arg.length; i++) {
    const c = arg[i];
    if (quote) {
      if (c === '\\') {
        i++;
      } else if (c === quote) {
        quote = '';
      }
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '[' || c === '(') {
      depth++;
    } else if (c === ']' || c === ')') {
      depth--;
    } else if (c === '=' && depth === 0) {
      return [arg.slice(0, i), arg.slice(i + 1)];
    }
  }
  return [arg];
}

/** A rule step (answer:, refuse:, hold:) as a rule for the page and the browser both. */
function ruleOf(kind, arg) {
  const [match, ...rest] = arg.split('=');
  const value = rest.length ? rest.join('=') : undefined;
  if (kind === 'answer') {
    const a = answerOf(value, find);
    return { match, act: 'answer', ...(a ?? {}) };
  }
  if (kind === 'refuse') {
    return { match, act: 'refuse', error: value || 'HTTP 503', ...(value === 'NotAllowedError' ? { name: 'NotAllowedError' } : {}) };
  }
  return { match, act: 'hold' };
}

/** --stub's file as rules: its routes answered (a status other than 200 refused), its deny words refused. */
function stubRules(path) {
  const stub = JSON.parse(readFileSync(path, 'utf8'));
  const beside = (p) => inside(resolve(dirname(path), p));
  const rules = (stub.deny || []).map((word) => ({ match: String(word), act: 'refuse', error: 'Denied by the stub file' }));
  for (const r of stub.routes || []) {
    if (r.status && r.status !== 200) {
      rules.push({ match: r.match, act: 'refuse', error: `HTTP ${r.status}` });
      continue;
    }
    const a = r.file ? answerOf(`@${r.file}`, beside) : answerOf(r.json !== undefined ? JSON.stringify(r.json) : String(r.body ?? ''));
    rules.push({ match: r.match, act: 'answer', ...a, ...(r.type ? { type: r.type } : {}) });
  }
  return rules;
}

// The rules in place before the widget loads: --stub's, then the rule steps the list starts with.
const RULE_STEPS = new Set(['answer', 'refuse', 'hold']);
const kindOf = (step) => (step.includes(':') ? step.slice(0, step.indexOf(':')) : step);
const leading = [];
while (steps.length && RULE_STEPS.has(kindOf(steps[0]))) {
  leading.push(steps.shift());
}
const startRules = [...(opt('stub', '') ? stubRules(find(opt('stub', ''))) : []), ...leading.map((s) => ruleOf(kindOf(s), s.slice(s.indexOf(':') + 1)))];

const server = createServer({ links });
const port = await listen(server, 0);
const origin = `http://localhost:${port}`;
const query = new URLSearchParams({
  test: rel,
  features: opt('features', 'all'),
  mode: opt('mode', 'light'),
  width: opt('width', '400'),
  ...(opt('people', '') ? { people: opt('people', '') } : {}),
  ...(offline ? { offline: '1' } : {}),
});

let browser;
const errors = [];
const failedLoads = [];
// Every request the widget's frame sent itself, past the page (an <img>, its own fetch): { url, type, what }.
const direct = [];
// The rules as the browser applies them to those requests (the page keeps its own copy for the host's).
const rules = [];
const heldDirect = [];
const note = (line) => !quiet && console.log(`    ${line}`);

/** A request of the frame's own, decided by `rule` (or by none). */
async function decideDirect(route, rule, entry) {
  const status = /^HTTP (\d{3})$/.exec(rule?.error ?? '')?.[1];
  if (rule?.act === 'refuse') {
    entry.what = `refused: ${rule.error}`;
    return status ? route.fulfill({ status: Number(status), body: '' }) : route.abort(rule.name === 'NotAllowedError' ? 'accessdenied' : 'failed');
  }
  if (rule?.act === 'answer' && rule.bytes) {
    entry.what = `answered with ${rule.label}`;
    return route.fulfill({
      status: 200,
      body: rule.bytes,
      contentType: rule.type,
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  }
  if (!rule && offline) {
    entry.what = 'stopped (--offline, no rule answers it)';
    return route.abort('blockedbyclient');
  }
  entry.what = 'sent';
  entry.left = true;
  return route.continue();
}

try {
  browser = await chromium().launch({ executablePath: testingChrome() });
  const context = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() !== 'error') {
      return;
    }
    const line = `${m.text()}${m.location()?.url ? ` (${m.location().url.slice(0, 100)})` : ''}`;
    // A request that failed: the browser's own line, the widget's to handle (a 503 retried, a cover not found).
    (m.text().startsWith('Failed to load resource') ? failedLoads : errors).push(line);
  });
  // The rules the page applies to the host's requests, in place before the widget loads.
  const forPage = (r) => {
    const { bytes, type, ...rest } = r;
    return rest;
  };
  await page.addInitScript((list) => (window.__studioRules = list), startRules.map(forPage));
  rules.push(...startRules);
  // The frame's own requests to other sites: the same rules, or --offline's refusal.
  await context.route(
    (url) => !url.href.startsWith(origin) && /^https?:$/.test(url.protocol),
    async (route) => {
      const r = route.request();
      const url = r.url();
      const entry = { url, type: r.resourceType(), what: '' };
      direct.push(entry);
      const rule = rules.findLast((x) => url.includes(x.match));
      if (rule?.act === 'hold') {
        entry.what = 'held';
        note(`↗ ${entry.type} ${url.slice(0, 100)}: held`);
        heldDirect.push({ route, entry });
        return;
      }
      await decideDirect(route, rule, entry).catch(() => {});
      note(`↗ ${entry.type} ${url.slice(0, 100)}: ${entry.what}`);
    },
  );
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
  /** `sel` in the widget's content: never inside its hidden settings form (#preferences), whose fields share names. */
  const inWidget = async (sel) => {
    const fr = await root();
    return fr.locator(sel).and(fr.locator(':not(#preferences, #preferences *)')).first();
  };
  const studio = (fn, arg) => page.evaluate(fn, arg);
  const box = () => page.locator('.widget').first();
  /** A rule for both: the page's (the host's requests) and the browser's (the frame's own); held ones released. */
  const addRule = async (rule) => {
    rules.push(rule);
    if (rule.act !== 'hold') {
      for (const hd of heldDirect.filter((x) => x.entry.url.includes(rule.match))) {
        heldDirect.splice(heldDirect.indexOf(hd), 1);
        await decideDirect(hd.route, rule, hd.entry).catch(() => {});
        note(`↗ ${hd.entry.type} ${hd.entry.url.slice(0, 100)}: ${hd.entry.what}`);
      }
    }
    await studio((r) => window.studio.rule(r), forPage(rule));
  };
  // Where the counts start: the page's messages and the frame's own requests, at the last mark.
  let mark = { messages: 0, direct: 0 };
  const sinceMark = () => studio((from) => window.studio.messages.slice(from), mark.messages);

  console.log(`test-widget: ${rel} on ${origin}/ (features ${opt('features', 'all')})`);
  for (const s of leading) {
    console.log(`▸ ${s} (before the widget loads)`);
  }
  await page.goto(`${origin}/?${query}`);
  await waitReady();

  for (const step of steps) {
    const kind = kindOf(step);
    const arg = step.includes(':') ? step.slice(step.indexOf(':') + 1) : '';
    console.log(`▸ ${step}`);
    try {
      if (kind === 'setting') {
        const [name, ...v] = arg.split('=');
        await studio(([n, value]) => window.studio.setting(n, value), [name, v.join('=')]);
      } else if (kind === 'settings') {
        let values;
        try {
          values = JSON.parse(arg);
        } catch {
          throw new Error(`settings: wants a JSON object, settings:{"artist":"Radiohead","track":"Karma Police"}`);
        }
        await studio((v) => window.studio.settings(v), Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)])));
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
      } else if (RULE_STEPS.has(kind)) {
        await addRule(ruleOf(kind, arg));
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
        await (await inWidget(arg)).click({ timeout: 5000 });
      } else if (kind === 'clicks' || kind === 'force-click') {
        for (const sel of kind === 'clicks' ? arg.split(',') : [arg]) {
          await (await inWidget(sel.trim())).click({ timeout: 5000, force: true });
          await page.waitForTimeout(600);
        }
      } else if (kind === 'key' || kind === 'type') {
        const j = arg.lastIndexOf(':');
        const target = await inWidget(arg.slice(0, j));
        for (const k of kind === 'key' ? [arg.slice(j + 1)] : [...arg.slice(j + 1)]) {
          await target.press(k, { timeout: 5000 });
        }
      } else if (kind === 'text') {
        console.log(`    ${arg}: ${(await (await inWidget(arg)).innerText({ timeout: 5000 })).trim()}`);
      } else if (kind === 'eval' || kind === 'eval-file') {
        const code = kind === 'eval' ? `(async () => (${arg}))()` : `(${readFileSync(find(arg), 'utf8').trim().replace(/;$/, '')}\n)()`;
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
      } else if (kind === 'mark') {
        mark = { messages: await studio(() => window.studio.messages.length), direct: direct.length };
        console.log('    counting from here');
      } else if (kind === 'expect') {
        const [sel, t] = splitAtEquals(arg);
        const loc = await inWidget(sel);
        const visible = await loc.isVisible().catch(() => false);
        if (!visible) {
          fail(`${sel} is not drawn`);
        } else if (t !== undefined) {
          const text = (await loc.innerText()).trim();
          if (text.includes(t)) {
            pass(`${sel} says "${t}"`);
          } else {
            fail(`${sel} says "${text.slice(0, 120)}", not "${t}"`);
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
        const sent = (await sinceMark()).filter((m) => m.direction === 'in' && m.type === arg).length;
        const since = mark.messages ? ' since the mark' : '';
        if (kind === 'expect-message') {
          (sent ? pass : fail)(sent ? `the widget sent ${arg} (${sent}×${since})` : `the widget never sent ${arg}${since}`);
        } else {
          (sent ? fail : pass)(sent ? `the widget sent ${arg} (${sent}×${since})` : `the widget didn't send ${arg}${since}`);
        }
      } else if (kind === 'expect-requests') {
        const at = arg.lastIndexOf('=');
        const counted = at >= 0 && /^\d+$/.test(arg.slice(at + 1));
        const match = counted ? arg.slice(0, at) : arg;
        const viaHost = (await sinceMark())
          .filter((m) => m.direction === 'in' && m.type === 'fetch' && String(m.msg?.url ?? '').includes(match))
          .map((m) => `host ${m.msg.kind ?? 'text'} ${m.msg.url}`);
        const own = direct
          .slice(mark.direct)
          .filter((d) => d.url.includes(match))
          .map((d) => `frame ${d.type} ${d.url}`);
        const all = [...viaHost, ...own];
        const n = counted ? Number(arg.slice(at + 1)) : null;
        const ok = n === null ? all.length > 0 : all.length === n;
        const what = `${all.length} request${all.length === 1 ? '' : 's'} to "${match}"${mark.messages ? ' since the mark' : ''}`;
        (ok ? pass : fail)(
          `${what}${ok ? '' : `, not ${n === null ? 'at least one' : n}`}${all.length && !ok ? `:\n      ${all.map((l) => l.slice(0, 140)).join('\n      ')}` : ''}`,
        );
      } else if (kind === 'expect-eval') {
        const v = await (await root()).evaluate(`(async () => (${arg}))()`);
        (v ? pass : fail)(`${arg}${v ? '' : ` is ${JSON.stringify(v)}`}`);
      } else if (kind === 'expect-no-request') {
        const outside = direct.filter((d) => d.left).map((d) => `${d.type} ${d.url}`);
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
  if (failedLoads.length) {
    console.log(`  · requests that failed, the widget's to handle (not errors):\n      ${failedLoads.join('\n      ')}`);
  }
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
