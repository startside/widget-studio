// Check the runner's page as a person uses it (npm start), headless: it opens on the browser of the studio's folders
// and widgets, a folder opens by its link (the address following, Back too), a widget opens alone on the bench with the
// host panel, the address reopens it, the panel's buttons reach it, it reloads when its file changes, Reset starts it
// afresh, and the trail leads back. Pictures of the browser and of a widget open, in light and dark. For changes to
// runner/ itself; a widget's own test is test-widget.mjs.
// Mika, December 11, 2026; the browser and one widget at a time since December 12.
//
//   node tools/runner-check.mjs [--out=<dir>]     pictures in shots/runner/ by default
//
// First, what the server serves (runner/inside.mjs), on a made-up studio in a temporary folder: a file inside its
// folders, never one a link leads out to, and a file opened by its own address without the runner's origin.
// The widget checks write local/zz-runner-check.swa.html (a copy of a sandbox widget), touch it, and remove it. Then
// what the bench reports of a widget (checks/report.mjs, on tools/examples/report-probe/), and test-widget's own steps on a
// probe (tools/examples/steps-probe/, copied to local/zz-steps-probe.swa.html, removed).
import './lib/need-node.mjs';

import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { createServer, listen } from '../runner/server.mjs';
import { checkReport } from './checks/report.mjs';
import { helpIfAsked } from './lib/args.mjs';
import { STUDIO_HOME as here, chromium, testingChrome } from './lib/browser.mjs';

helpIfAsked(import.meta.url);

const outArg = process.argv.find((a) => a.startsWith('--out='));
const out = resolve(outArg ? outArg.slice(6) : join(here, 'shots', 'runner'));
mkdirSync(out, { recursive: true });
const copy = join(here, 'local', 'zz-runner-check.swa.html');
const COPY = 'local/zz-runner-check.swa.html';

let failures = 0;
const check = (ok, text) => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${text}`);
  failures += ok ? 0 : 1;
};

// --- Only files inside the folders, links followed: on a studio of its own, in a temporary folder.
console.log('what the runner serves:');
const tmp = mkdtempSync(join(tmpdir(), 'runner-check-'));
const put = (path, text) => {
  mkdirSync(dirname(join(tmp, path)), { recursive: true });
  writeFileSync(join(tmp, path), text);
};
const link = (to, path) => symlinkSync(join(tmp, to), join(tmp, path));
put('outside/secret.txt', 'SECRET');
put('outside/tea.swa.html', 'SECRET');
put('studio/drafts/.gitkeep', '');
put('studio/essentials/.gitkeep', '');
put('studio/community/.gitkeep', '');
put('studio/sandbox/lou/tea.swa.html', '<p>tea</p>');
put('studio/local/tea/tea.swa.html', '<p>tea</p>');
put('studio/local/tea/index.html', '<p>index</p>');
put('studio/local/tea/sound.mp3', '0123456789');
put('studio/local/tea/.hidden', 'SECRET');
put('studio/local/vendor/x.js', 'local');
put('studio/local/app.js', 'LOCAL');
put('site/public/xwa/clock.swa.html', '<p>clock</p>');
put('site/public/vendor/y.js', 'site');
link('outside/secret.txt', 'studio/local/tea/file.txt');
link('outside/secret.txt', 'studio/local/tea/page.html');
link('outside/tea.swa.html', 'studio/local/tea/linked.swa.html');
link('outside', 'studio/local/tea/folder');
link('studio/local/tea/folder', 'studio/local/tea/chain');
link('studio/sandbox/lou', 'studio/local/tea/beside');
link('studio/local/tea/tea.swa.html', 'studio/local/tea/same.swa.html');
link('outside/secret.txt', 'studio/local/vendor/out.js');
link('outside/secret.txt', 'site/public/vendor/out.js');
link('outside/secret.txt', 'site/public/xwa/out.txt');
link('site/public/xwa', 'by-a-link');
const small = createServer({ home: join(tmp, 'studio'), links: { xwa: join(tmp, 'site/public/xwa'), theirs: join(tmp, 'by-a-link') } });
let browser;
try {
  const at = `http://localhost:${await listen(small, 0)}`;
  const ask = async (path, headers = {}) => {
    const r = await fetch(at + path, { headers });
    return { status: r.status, text: await r.text(), headers: r.headers };
  };
  for (const [what, path, text] of [
    ['an ordinary widget', '/files/local/tea/tea.swa.html', '<p>tea</p>'],
    ['a folder’s index', '/files/local/tea/', '<p>index</p>'],
    ['a link to a file of the same folder', '/files/local/tea/same.swa.html', '<p>tea</p>'],
    ['a root address found in local/', '/vendor/x.js', 'local'],
    ['a --link folder', '/files/xwa/clock.swa.html', '<p>clock</p>'],
    ['a --link folder given by a link', '/files/theirs/clock.swa.html', '<p>clock</p>'],
    ['a --link folder’s site', '/vendor/y.js', 'site'],
  ]) {
    const r = await ask(path);
    check(r.status === 200 && r.text === text, `${what} is served (${r.status})`);
  }
  for (const [what, path] of [
    ['a linked file', '/files/local/tea/file.txt'],
    ['a linked page, its .html left out', '/files/local/tea/page'],
    ['a file in a linked folder', '/files/local/tea/folder/secret.txt'],
    ['a chain of links', '/files/local/tea/chain/secret.txt'],
    ['a link from one of the studio’s folders to another', '/files/local/tea/beside/tea.swa.html'],
    ['a link out of a --link folder', '/files/xwa/out.txt'],
    ['a path with an encoded ..', '/files/local/%2e%2e%2f%2e%2e%2foutside/secret.txt'],
    ['a dotfile', '/files/local/tea/.hidden'],
  ]) {
    const r = await ask(path);
    check(r.status === 404 && !r.text.includes('SECRET'), `${what} is not found (${r.status})`);
  }
  for (const path of ['/tea/file.txt', '/tea/folder/secret.txt', '/vendor/out.js']) {
    const r = await ask(path);
    check(!r.text.includes('SECRET'), `at the root address ${path} neither (${r.status})`);
  }
  const app = await ask('/app.js');
  check(app.status === 200 && app.text !== 'LOCAL', 'the page’s own app.js is served, not one of local/');
  const listed = (await (await fetch(`${at}/api/widgets`)).json()).map((w) => w.path);
  check(
    listed.join(' ') === 'local/tea/same.swa.html local/tea/tea.swa.html sandbox/lou/tea.swa.html theirs/clock.swa.html xwa/clock.swa.html',
    `the list has the widgets inside only (${listed.join(', ')})`,
  );
  const part = await ask('/files/local/tea/sound.mp3', { Range: 'bytes=2-4' });
  check(
    part.status === 206 && part.text === '234' && part.headers.get('content-range') === 'bytes 2-4/10' && part.headers.get('content-type') === 'audio/mpeg',
    `a part of a sound is served, its type said (${part.status}, ${part.text})`,
  );
  const past = await ask('/files/local/tea/sound.mp3', { Range: 'bytes=10-' });
  check(past.status === 416, `a part past its end is refused (${past.status})`);

  // A file opened by its own address: its scripts run, but not as the runner's page.
  browser = await chromium().launch({ executablePath: testingChrome() });
  put('studio/local/tea/own.html', '<script>document.title = `${origin} ${typeof document}`</script>');
  put('studio/local/tea/own.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>document.documentElement.id = origin</script></svg>');
  const own = await browser.newPage();
  for (const path of ['/files/local/tea/own.html', '/tea/own.html']) {
    await own.goto(at + path);
    check((await own.title()) === 'null object', `${path} opened by itself has no origin (${await own.title()})`);
  }
  await own.goto(`${at}/files/local/tea/own.svg`);
  const id = await own.evaluate(() => document.documentElement.id);
  check(id === 'null', `an SVG neither (${id})`);
} finally {
  await browser?.close();
  small.closeAllConnections?.();
  small.close();
  rmSync(tmp, { recursive: true, force: true });
}

const server = createServer();
const port = await listen(server, 0);
try {
  browser = await chromium().launch({ executablePath: testingChrome() });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // A widget's icon missing (the browser shows its monogram instead) is the widget's to fix, said apart.
  const missing = new Set();
  page.on('console', (m) => {
    const url = m.location()?.url ?? '';
    if (m.type() !== 'error') {
      return;
    }
    if (/404/.test(m.text()) && url.includes('/files/')) {
      missing.add(url.slice(url.indexOf('/files/') + 7));
    } else {
      errors.push(`${m.text()} ${url}`);
    }
  });
  copyFileSync(join(here, 'sandbox', 'camille', 'day-log.swa.html'), copy);
  const origin = `http://localhost:${port}`;
  await page.goto(`${origin}/`);
  console.log(`runner-check: ${origin}/`);

  // --- The browser.
  const rows = () => page.locator('#entries a').evaluateAll((l) => l.map((a) => a.dataset.path));
  const crumbs = () => page.locator('#crumbs li').allInnerTexts();
  const search = () => page.evaluate(() => location.search);
  const visible = (sel) => page.locator(sel).isVisible();
  await page.waitForSelector('#entries a');
  check((await visible('#browser')) && !(await visible('#bench')) && !(await visible('#side')), 'it opens on the browser, no bench, no report');
  check((await page.locator('.widget, iframe, #add-toggle, .column').count()) === 0, 'no widget, no column, no Add content');
  check(
    (await page.locator('h1').innerText()) === 'Widget studio' && (await crumbs()).join('/') === 'Widgets',
    'the header says Widget studio, the trail Widgets',
  );
  check((await rows()).join(',') === 'essentials,community,sandbox,drafts,local', 'the top lists essentials, community, sandbox, drafts, local');
  check(
    (await page.locator('#entries .entry-folder a[data-path=sandbox] .detail').innerText()).match(/^\d+ widgets · /) !== null,
    'a folder says how many widgets it holds',
  );

  await page.locator('#entries a[data-path=sandbox]').click();
  await page.waitForFunction(() => location.search === '?folder=sandbox');
  const people = await rows();
  console.log(`  sandbox: ${people.join(', ')}`);
  check(
    ['camille', 'francois', 'simon'].every((p) => people.includes(`sandbox/${p}`)),
    'a click opens sandbox: a folder each person',
  );
  check((await crumbs()).join('/') === 'Widgets/sandbox', 'the trail says Widgets › sandbox');
  await page.locator('#entries a[data-path="sandbox/camille"]').click();
  await page.waitForFunction(() => location.search === '?folder=sandbox%2Fcamille');
  const camille = await rows();
  check(camille.includes('sandbox/camille/day-log.swa.html'), 'a person’s folder lists their widgets');
  check(camille.includes('sandbox/camille/poem-of-the-day/poem-of-the-day.swa.html'), 'a widget alone in a folder of its name is listed as the widget');
  check(camille.includes('sandbox/camille/birdhouse-cam'), 'a folder holding more than one widget stays a folder');
  check(/\d+ widgets?/.test(await page.locator('#entries a[data-path="sandbox/camille/birdhouse-cam"]').innerText()), 'that folder says its count');
  await page.goBack();
  await page.waitForFunction(() => location.search === '?folder=sandbox');
  check((await rows()).includes('sandbox/camille'), 'Back goes back to sandbox');
  await page.goForward();
  await page.waitForFunction(() => location.search === '?folder=sandbox%2Fcamille');
  check((await rows()).includes('sandbox/camille/day-log.swa.html'), 'Forward comes back to camille');
  await page.reload();
  await page.waitForSelector('#entries a');
  check((await rows()).includes('sandbox/camille/day-log.swa.html'), 'a reload shows the same folder');
  await page.locator('#crumbs a', { hasText: 'Widgets' }).click();
  await page.waitForFunction(() => location.search === '');
  check((await rows()).join(',') === 'essentials,community,sandbox,drafts,local', 'the trail’s Widgets leads back to the top');
  // The keyboard alone: Tab to a row, Enter opens it.
  await page.locator('#entries a[data-path=local]').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.search === '?folder=local');
  check((await rows()).includes(COPY), 'Enter on a row opens it; local lists the copy');
  check(await page.evaluate(() => document.activeElement?.id === 'browser-title'), 'the focus starts again at the folder’s title');

  // --- A widget open, alone.
  await page.locator(`#entries a[data-path="${COPY}"]`).click();
  await page.waitForFunction(() => window.studio.ready(), null, { timeout: 15000 });
  check((await search()) === `?widget=${encodeURIComponent(COPY)}`, 'the address says which widget is open');
  check((await page.locator('.widget').count()) === 1 && (await visible('#report')) && !(await visible('#browser')), 'the widget alone, what it did beside it');
  check(!(await visible('.panel-target')), 'no widget to choose in the panel: there is one');
  check((await crumbs()).join('/') === 'Widgets/local/Day Log', `the trail says Widgets › local › its title (${(await crumbs()).join(' › ')})`);
  check(await visible('#width'), 'the width control is there');
  const firstId = await page.evaluate(() => window.studio.box().id);
  await page.evaluate((id) => localStorage.setItem(`studio:memory:${id}`, '{"a":1}'), firstId);
  await page.reload();
  await page.waitForFunction(() => window.studio?.ready(), null, { timeout: 15000 });
  check((await page.evaluate(() => window.studio.box().id)) === firstId, 'a reload reopens the same widget, the same copy');

  check(!(await visible('#panel')) && !(await visible('#log')), 'the host panel is folded and the messages closed at first');
  await page.click('#panel-toggle');
  await page.click('#messages summary');
  await page.click('[data-event=tab]');
  await page.click('[data-event=tab]');
  const log = await page.locator('#log').innerText();
  check(/visibility hidden=true/.test(log) && /visibility hidden=false/.test(log), 'the panel’s Hidden button sends visibility both ways');

  const width = () => page.evaluate(() => document.querySelector('.widget').offsetWidth);
  await page.selectOption('#width', 'narrow');
  check((await width()) === 300, `Width Narrow gives it 300px (${await width()})`);
  await page.selectOption('#width', 'medium');
  check((await width()) === 400, `Width Medium gives it 400px (${await width()})`);

  // Maximized as on Startside: the bar's button, Esc, a double-click on the bar, a click beside it, ▾'s item.
  const zoom = page.locator('.widget .bar > button.zoom');
  const isFull = () => page.evaluate(() => document.querySelector('.widget').classList.contains('full'));
  const fullSent = (on) =>
    page.evaluate((v) => window.studio.messages.filter((m) => m.direction === 'out' && m.msg.type === 'fullSize' && m.msg.on === v).length, on);
  check(/^Maximize /.test((await zoom.getAttribute('aria-label')) ?? ''), 'the bar has a Maximize button, named with the title');
  await zoom.click();
  await page.waitForTimeout(300);
  const shape = await page.evaluate(() => {
    const el = document.querySelector('.widget');
    return { width: el.offsetWidth, role: el.getAttribute('role'), focus: document.activeElement === el, backdrop: !!document.querySelector('.full-backdrop') };
  });
  check((await isFull()) && shape.role === 'dialog' && shape.backdrop, 'a click maximizes it, a dialog over the page');
  check(shape.width === 600, `a widget without maximizeWidth is 600px wide (${shape.width})`);
  check(shape.focus && (await zoom.getAttribute('aria-label'))?.startsWith('Minimize '), 'the focus is on its box, the button says Minimize');
  check((await fullSent(true)) === 1, 'the widget is told fullSize on');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check(!(await isFull()) && (await fullSent(false)) === 1, 'Esc puts it back, the widget told');
  check(await page.evaluate(() => document.activeElement?.classList.contains('zoom')), 'the focus is back on the button');
  await page.locator('.widget .bar h2').dblclick();
  await page.waitForTimeout(300);
  check(await isFull(), 'a double-click on the bar maximizes it');
  await page.mouse.click(5, 5);
  await page.waitForTimeout(300);
  check(!(await isFull()), 'a click beside it puts it back');
  await page.locator('.widget .bar > button[aria-label="Widget menu"]').click();
  await page.locator('.widget .menu button', { hasText: 'Maximize' }).click();
  await page.waitForTimeout(300);
  check(await isFull(), "▾'s Maximize maximizes it");
  await page.locator('.widget .bar > button[aria-label="Widget menu"]').click();
  await page.locator('.widget .menu button', { hasText: 'Minimize' }).click();
  await page.waitForTimeout(300);
  check(
    !(await isFull()) && (await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Widget menu')),
    "▾'s Minimize puts it back, the focus on ▾",
  );

  const loads = () => page.evaluate(() => window.studio.messages.filter((m) => m.direction === 'load').length);
  const before = await loads();
  const now = new Date();
  utimesSync(copy, now, now);
  copyFileSync(copy, copy);
  await page.waitForFunction((n) => window.studio.messages.filter((m) => m.direction === 'load').length > n, before, { timeout: 5000 }).catch(() => {});
  check((await loads()) > before, 'the widget reloads when its file changes');

  // Back to the browser by the trail, and in again: the same copy, as it was left.
  await page.locator('#crumbs a', { hasText: 'local' }).click();
  await page.waitForFunction(() => location.search === '?folder=local');
  check(
    (await visible('#browser')) && (await page.locator('.widget, iframe').count()) === 0 && !(await visible('#side')),
    'the trail’s folder leads back to the browser, the widget off screen',
  );
  await page.locator(`#entries a[data-path="${COPY}"]`).click();
  await page.waitForFunction(() => window.studio.ready(), null, { timeout: 15000 });
  check((await page.evaluate(() => window.studio.box().id)) === firstId, 'opened again, it is the same copy');

  // Reset: asks first, Cancel keeps, Reset starts it afresh (a new copy, its keys gone).
  const keys = (id) => page.evaluate((i) => Object.keys(localStorage).filter((k) => k.endsWith(i)), id);
  check((await keys(firstId)).length === 1, 'its memory is kept until then');
  await page.click('#reset');
  const dialog = page.locator('#reset-dialog');
  check(await dialog.evaluate((d) => d.open && d.getAttribute('role') === 'alertdialog'), 'Reset asks first, in an alert dialog');
  check(await page.evaluate(() => document.activeElement?.id === 'reset-cancel'), 'the focus starts on Cancel');
  await page.keyboard.press('Escape');
  check(!(await dialog.evaluate((d) => d.open)) && (await page.evaluate(() => window.studio.box().id)) === firstId, 'Esc cancels and keeps the widget');
  check(await page.evaluate(() => document.activeElement?.id === 'reset'), 'the focus is back on Reset');
  await page.click('#reset');
  await page.click('#reset-cancel');
  check((await keys(firstId)).length === 1, 'Cancel keeps its keys');
  await page.click('#reset');
  await page.click('#reset-confirm');
  await page.waitForFunction(() => window.studio.ready(), null, { timeout: 15000 });
  const newId = await page.evaluate(() => window.studio.box().id);
  check(newId !== firstId && (await keys(firstId)).length === 0 && (await page.locator('.widget').count()) === 1, 'Reset opens it afresh, its old keys gone');
  check(!(await page.locator('#log').innerText()).includes('visibility hidden'), 'the message log starts again');

  // ▾'s Remove: the copy forgotten, back to its folder.
  await page.locator('.widget .bar > button[aria-label="Widget menu"]').click();
  await page.locator('.widget .menu button', { hasText: 'Remove' }).click();
  await page.waitForFunction(() => location.search === '?folder=local');
  check(
    (await page.locator('.widget').count()) === 0 &&
      (await page.evaluate((f) => JSON.parse(localStorage.getItem('studio:page')).widgets.every((w) => w.file !== f), COPY)),
    "▾'s Remove forgets the copy and goes back to its folder",
  );

  // The pictures: the browser (a person's folder) and a widget open, light and dark.
  for (const mode of ['light', 'dark']) {
    await page.goto(`${origin}/?folder=sandbox%2Fcamille`);
    await page.selectOption('#mode', mode);
    await page.waitForSelector('#entries a');
    await page.waitForTimeout(500);
    const b = join(out, `browser-${mode}.png`);
    await page.screenshot({ path: b });
    await page.goto(`${origin}/?widget=${encodeURIComponent(COPY)}`);
    await page.waitForFunction(() => window.studio?.ready(), null, { timeout: 15000 });
    await page.waitForTimeout(500);
    const w = join(out, `widget-${mode}.png`);
    await page.screenshot({ path: w });
    console.log(`  pictures: ${b}, ${w}`);
  }
  await page.selectOption('#mode', 'auto');
  if (missing.size) {
    console.log(`  (widgets' files not found, the widgets' to fix: ${[...missing].join(', ')})`);
  }
  check(!errors.length, errors.length ? `errors in the console:\n    ${errors.join('\n    ')}` : 'no error in the console');
} finally {
  await browser?.close();
  rmSync(copy, { force: true });
  server.closeAllConnections?.();
  server.close();
}

// --- What the bench reports of a widget (tools/checks/report.mjs), and an error's place in its file's lines.
console.log('the report:');
const linesTest = spawnSync(process.execPath, ['--test', join(here, 'tools', 'checks', 'lines.test.mjs')], { encoding: 'utf8' });
check(linesTest.status === 0, `an error's place is said in the file's lines${linesTest.status === 0 ? '' : `\n${linesTest.stdout}`}`);
browser = await chromium().launch({ executablePath: testingChrome() });
try {
  await checkReport({ browser, check, home: here, out });
} finally {
  await browser.close();
}

// --- test-widget's own steps, on a probe widget (tools/examples/steps-probe/), after the page's browser is closed: one
// test browser at a time. Each run's exit code and the lines that prove it.
console.log('test-widget on tools/examples/steps-probe/:');
const probe = join(here, 'local', 'zz-steps-probe.swa.html');
const linked = join(here, 'local', 'zz-steps-linked.swa.html');
const outside = join(mkdtempSync(join(tmpdir(), 'runner-check-')), 'probe.swa.html');
const run = (args) => {
  const r = spawnSync(process.execPath, [join(here, 'tools', 'test-widget.mjs'), ...args], { cwd: here, encoding: 'utf8', timeout: 120_000 });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};
try {
  copyFileSync(join(here, 'tools', 'examples', 'steps-probe', 'probe.swa.html'), probe);
  const steps = run(['--steps=tools/examples/steps-probe/probe.steps']);
  check(
    steps.code === 0,
    `probe.steps passes: --stub, a selector with "=", the widget's own field, settings together, a mark and counts${steps.code === 0 ? '' : `\n${steps.out}`}`,
  );
  check(
    /requests that failed, the widget's to handle[\s\S]*api\/proxy\?url=https%3A%2F%2Fprobe\.invalid/.test(steps.out) &&
      /✓ no error in the console/.test(steps.out),
    'a request the proxy failed and the widget handled is listed apart, not an error (#7)',
  );
  const offline = run([
    'local/zz-steps-probe.swa.html',
    '--offline',
    '--quiet',
    'expect-requests:probe.example/pic.svg=1',
    'expect-eval:!widget.body.querySelector(".pic.loaded")',
    'expect-no-request',
  ]);
  check(
    offline.code === 0,
    `--offline stops the frame's own picture: asked once, never loaded, nothing past the proxy (#1)${offline.code === 0 ? '' : `\n${offline.out}`}`,
  );
  const early = run([
    'local/zz-steps-probe.swa.html',
    '--offline',
    '--quiet',
    'answer:probe.example/pic.svg=@tools/examples/steps-probe/pic.svg',
    'expect:img.pic.loaded',
  ]);
  check(
    early.code === 0 && /\(before the widget loads\)/.test(early.out),
    `an answer: step first answers the frame's first request (#1)${early.code === 0 ? '' : `\n${early.out}`}`,
  );
  const wrong = run(['local/zz-steps-probe.swa.html', '--offline', '--quiet', 'expect-requests:probe.example/pic.svg=0']);
  check(wrong.code === 1 && /✗ 1 request to "probe\.example\/pic\.svg", not 0/.test(wrong.out), 'a wrong count fails, naming the request (#2)');
  // Links leading out of the folders: the widget itself, a step's file.
  writeFileSync(outside, readFileSync(probe));
  symlinkSync(outside, linked);
  const out = run(['local/zz-steps-linked.swa.html', '--offline', '--quiet']);
  check(out.code === 2 && /leads out of/.test(out.out), `a widget that is a link out of local/ is refused${out.code === 2 ? '' : ` (exit ${out.code})`}`);
  const answered = run(['local/zz-steps-probe.swa.html', '--offline', '--quiet', 'answer:probe.example=@local/zz-steps-linked.swa.html']);
  check(answered.code !== 0 && /leads out of/.test(answered.out), 'a step’s file that is a link out is refused');
} finally {
  rmSync(probe, { force: true });
  rmSync(linked, { force: true });
  rmSync(dirname(outside), { recursive: true, force: true });
}
console.log(failures ? `FAILED: ${failures}` : 'passed');
process.exit(failures ? 1 : 0);
