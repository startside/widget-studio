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
  await page.waitForSelector('#catalog-list button');
  const folders = await page.locator('#catalog-list h2').allTextContents();
  const entries = await page.locator('#catalog-list button').count();
  console.log(`  Add content: ${entries} widgets in ${folders.join(', ')}`);
  check(
    ['camille', 'francois', 'simon', 'local'].every((f) => folders.includes(f)),
    'Add content lists camille, francois, simon and local',
  );
  check(await page.locator('#catalog-list button[title$="poem-of-the-day/poem-of-the-day.swa.html"]').count(), 'a widget in its own folder is listed');

  await page.locator('#catalog-list button[title$="local/zz-runner-check.swa.html"]').click();
  await page.waitForFunction(() => window.studio.ready(), null, { timeout: 15000 });
  check((await page.locator('.widget').count()) === 1, 'a click adds the widget in a column');

  await page.click('[data-event=tab]');
  await page.click('[data-event=tab]');
  const log = await page.locator('#log').innerText();
  check(/visibility hidden=true/.test(log) && /visibility hidden=false/.test(log), 'the panel’s Hidden button sends visibility both ways');

  const loads = () => page.evaluate(() => window.studio.messages.filter((m) => m.direction === 'load').length);
  const before = await loads();
  const now = new Date();
  utimesSync(copy, now, now);
  copyFileSync(copy, copy);
  await page.waitForFunction((n) => window.studio.messages.filter((m) => m.direction === 'load').length > n, before, { timeout: 5000 }).catch(() => {});
  check((await loads()) > before, 'the widget reloads when its file changes');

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
