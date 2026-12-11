// Check the runner's page as a person uses it (npm start), headless: Add content lists the studio's widgets by folder,
// a click adds one in a column, the host panel's buttons reach it, and the widget reloads when its file changes. A
// picture of the page in light and dark. For changes to runner/ itself; a widget's own test is test-widget.mjs.
// Mika, December 11, 2026.
//
//   node tools/runner-check.mjs [--out=<dir>]     pictures in shots/runner/ by default
//
// The file-change check writes local/zz-runner-check.swa.html (a copy of a sandbox widget), touches it, and removes it.
import { copyFileSync, mkdirSync, rmSync, utimesSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { createServer, listen } from '../runner/server.mjs';
import { helpIfAsked } from './lib/args.mjs';
import { STUDIO_HOME as here, chromium, testingChrome } from './lib/browser.mjs';

helpIfAsked(import.meta.url);

const outArg = process.argv.find((a) => a.startsWith('--out='));
const out = resolve(outArg ? outArg.slice(6) : join(here, 'shots', 'runner'));
mkdirSync(out, { recursive: true });
const copy = join(here, 'local', 'zz-runner-check.swa.html');

let failures = 0;
const check = (ok, text) => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${text}`);
  failures += ok ? 0 : 1;
};

const server = createServer();
const port = await listen(server, 0);
let browser;
try {
  browser = await chromium().launch({ executablePath: testingChrome() });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // A widget's icon missing (Add content shows its monogram instead) is the widget's to fix, said apart.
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
  await page.goto(`http://localhost:${port}/`);
  console.log(`runner-check: http://localhost:${port}/`);

  await page.click('#add-toggle');
  await page.waitForSelector('#catalog-list summary');
  const folders = await page.locator('#catalog-list summary').evaluateAll((l) => l.map((s) => s.dataset.folder));
  const entries = await page.locator('#catalog-list button').count();
  console.log(`  Add content: ${entries} widgets in ${folders.join(', ')}`);
  check(
    ['camille', 'francois', 'simon', 'local'].every((f) => folders.includes(f)),
    'Add content lists camille, francois, simon and local',
  );
  // Collapsed at the start; a folder opens and closes by its summary, with the keyboard too.
  const open = () => page.locator('#catalog-list details[open]').count();
  const shown = () => page.locator('#catalog-list button:visible').count();
  check((await open()) === 0 && (await shown()) === 0, 'every folder starts collapsed');
  const camille = page.locator('#catalog-list summary[data-folder=camille]');
  check(/^camille\s*\d+$/i.test((await camille.innerText()).trim()), 'a folder shows its name and widget count');
  await camille.click();
  check((await open()) === 1 && (await shown()) > 0, 'a click opens a folder');
  await camille.click();
  check((await open()) === 0 && (await shown()) === 0, 'a second click closes it');
  await camille.focus();
  await page.keyboard.press('Enter');
  check((await open()) === 1, 'Enter opens it');
  await page.keyboard.press('Space');
  check((await open()) === 0, 'Space closes it');
  await camille.click();
  check(await page.locator('#catalog-list button[title$="poem-of-the-day/poem-of-the-day.swa.html"]').isVisible(), 'a widget in its own folder is listed');
  await camille.click();
  await page.locator('#catalog-list summary[data-folder=local]').click();
  await page.locator('#catalog-list button[title$="local/zz-runner-check.swa.html"]').click();
  await page.waitForFunction(() => window.studio.ready(), null, { timeout: 15000 });
  check((await page.locator('.widget').count()) === 1, 'a click adds the widget in a column');

  await page.click('[data-event=tab]');
  await page.click('[data-event=tab]');
  const log = await page.locator('#log').innerText();
  check(/visibility hidden=true/.test(log) && /visibility hidden=false/.test(log), 'the panel’s Hidden button sends visibility both ways');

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

  // Clear: asks first, Cancel keeps, Clear empties the page and its keys, the files stay in Add content.
  const keys = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('studio:memory:') || k.startsWith('studio:read:')));
  await page.evaluate(() => {
    const [w] = JSON.parse(localStorage.getItem('studio:page')).widgets;
    localStorage.setItem(`studio:memory:${w.id}`, '{"a":1}');
    localStorage.setItem(`studio:read:${w.id}`, '["x"]');
  });
  check((await page.getAttribute('#clear', 'aria-disabled')) === 'false', 'Clear is enabled with a widget on the page');
  await page.click('#clear');
  const dialog = page.locator('#clear-dialog');
  check(await dialog.evaluate((d) => d.open && d.getAttribute('role') === 'alertdialog'), 'Clear asks first, in an alert dialog');
  check(/Remove every widget from this page\? Their files stay in the sandbox\./.test(await dialog.innerText()), 'the question is worded as briefed');
  check(await page.evaluate(() => document.activeElement?.id === 'clear-cancel'), 'the focus starts on Cancel');
  await page.keyboard.press('Escape');
  check(!(await dialog.evaluate((d) => d.open)) && (await page.locator('.widget').count()) === 1, 'Esc cancels and keeps the widget');
  check(await page.evaluate(() => document.activeElement?.id === 'clear'), 'the focus is back on Clear');
  await page.click('#clear');
  await page.click('#clear-cancel');
  check((await page.locator('.widget').count()) === 1 && (await keys()).length === 2, 'Cancel keeps the widget and its keys');
  await page.click('#clear');
  await page.click('#clear-confirm');
  check((await page.locator('.widget').count()) === 0 && (await page.locator('iframe').count()) === 0, 'Clear removes every widget and its frame');
  check(
    (await keys()).length === 0 && (await page.evaluate(() => JSON.parse(localStorage.getItem('studio:page')).widgets.length)) === 0,
    'the page’s keys are gone',
  );
  check((await page.locator('#log li').count()) === 0 && (await page.evaluate(() => window.studio.messages.length)) === 0, 'the message log is emptied');
  check((await page.getAttribute('#clear', 'aria-disabled')) === 'true', 'Clear is disabled on an empty page');
  check(await page.evaluate(() => document.activeElement?.id === 'clear'), 'the focus is back on Clear');
  await page.click('#clear', { force: true });
  check(!(await dialog.evaluate((d) => d.open)), 'Clear on an empty page asks nothing');
  check((await page.locator('#catalog-list button[title$="local/zz-runner-check.swa.html"]').count()) === 1, 'the files stay in Add content');

  // The picture below needs a widget again.
  await page.locator('#catalog-list button[title$="local/zz-runner-check.swa.html"]').click();
  await page.waitForFunction(() => window.studio.ready(), null, { timeout: 15000 });
  for (const mode of ['light', 'dark']) {
    await page.selectOption('#mode', mode);
    await page.waitForTimeout(500);
    const p = join(out, `runner-${mode}.png`);
    await page.screenshot({ path: p });
    console.log(`  picture: ${p}`);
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
console.log(failures ? `FAILED: ${failures}` : 'passed');
process.exit(failures ? 1 : 0);
