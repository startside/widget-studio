// What the bench reports of a widget (runner/public/report.js), as a person sees it: a widget that fails in every way it
// tells, one in RWA whose JSX throws, a hostile one, the host panel folded with a held request. Run by
// tools/runner-check.mjs, on copies of tools/examples/report-probe/ in a temporary folder, linked as `probe`.

import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createServer, listen } from '../../runner/server.mjs';

const FINE = `<!doctype html>
<html lang="en" data-css-layers>
  <head>
    <meta charset="utf-8" />
    <title>Report probe, repaired</title>
    <meta name="author" content="Widget studio" />
    <meta name="description" content="Nothing fails" />
    <script src="https://startside.app/swa/1.0/runtime.js"></script>
  </head>
  <body>
    <p>Fine</p>
    <script>
      console.log('all is well');
    </script>
  </body>
</html>
`;

export async function checkReport({ browser, check, home, out }) {
  const dir = mkdtempSync(join(tmpdir(), 'report-check-'));
  cpSync(join(home, 'tools', 'examples', 'report-probe'), dir, { recursive: true });
  const server = createServer({ links: { probe: dir } });
  try {
    const origin = `http://localhost:${await listen(server, 0)}`;
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const own = [];
    page.on('pageerror', (e) => /\/(app|report|lines)\.js/.test(e.stack ?? '') && own.push(e.stack));
    const open = async (name) => {
      await page.goto(`${origin}/?widget=probe/${name}`);
      await page.waitForFunction(() => window.studio?.report()?.settled, null, { timeout: 15000 });
      await page.waitForTimeout(400);
    };
    const report = () => page.evaluate(() => window.studio.report());
    const inWidget = (sel) => page.frameLocator('.widget iframe').locator(sel);
    const press = async (sel) => {
      await inWidget(sel).click();
      await page.waitForTimeout(400);
    };
    const failed = (r, message) => r.failures.find((f) => f.message.includes(message));
    const verdict = () => page.locator('#verdict-title').innerText();

    // --- What failed, with the file's line.
    await open('throws.swa.html');
    let r = await report();
    check((await inWidget('#seen').innerText()) === '', `the widget sees nothing of what listens to it (${await inWidget('#seen').innerText()})`);
    const onLoad = failed(r, 'missing is not defined');
    check(onLoad?.place === 'throws.swa.html:34:9' && onLoad.line.startsWith('missing.name ='), `an error on load has its line, shown (${onLoad?.place})`);
    check((await page.locator('#failures').innerText()).includes("missing.name = 'thrown on load';"), 'the verdict shows that line of the file');
    check(/^2 failures$/.test((await verdict()).trim()), `the verdict counts them (${await verdict()})`);
    check(
      r.validator.findings.some((f) => f.level === 'error' && /POST/.test(f.message)) && !!failed(r, 'The validator refuses it'),
      'the validator’s error is a failure',
    );
    const head = r.console.find((c) => c.text.startsWith('from the head'));
    check(
      head?.level === 'info' && head.where === '11:15' && head.text.includes('list: [1, 2, 3]'),
      `a console line has its level and line (${head?.where} ${head?.text})`,
    );
    check(
      r.console.some((c) => c.level === 'warn' && c.where === '33:17'),
      'a warning too',
    );
    await press('#throw');
    await press('#throw');
    await press('#deep');
    r = await report();
    check(
      failed(r, 'pressed')?.place === 'throws.swa.html:37:15' && failed(r, 'pressed').times === 2,
      'an error in a click, twice, is one failure counted twice',
    );
    check(r.console.filter((c) => c.text.includes('pressed')).length === 1, 'the runtime’s second telling of it is not a second line');
    check(
      r.console.some((c) => /called from throws\.swa\.html:41:9/.test(c.text)),
      'an error in a function says where it was called',
    );

    // --- The requests, through the page and the frame's own.
    await press('#ask');
    await press('#write');
    await page.waitForFunction(() => window.studio.report().requests.length >= 4, null, { timeout: 10000 }).catch(() => {});
    r = await report();
    const request = (by, what) => r.requests.find((q) => q.by === by && q.what === what);
    check(
      request('page', 'text')?.failed && /Could not reach/.test(request('page', 'text').outcome) && request('page', 'text').ms >= 0,
      'a request through the page says how it ended, and in how long',
    );
    check(request('frame', 'fetch')?.failed && request('frame', 'fetch').ms > 0, 'the frame’s own fetch too');
    check(request('frame', 'img')?.outcome === 'did not load', 'a picture that did not load too');
    check(/refused/.test(request('page', 'POST')?.outcome ?? ''), 'a write says it was refused');
    check(!failed(r, 'probe.invalid'), 'a request that failed and was handled is not a failure');
    check(await page.evaluate(() => !window.studio.messages.some((m) => /tap/.test(m.type ?? ''))), 'what listens sends no message of the widget’s');
    check(!(await page.locator('#log').isVisible()) && !(await page.locator('#panel').isVisible()), 'the messages and the host panel are closed at first');

    // --- A thousand lines: nothing moves, the reader's place and focus kept.
    await page.locator('#console ol').focus();
    const place = () =>
      page.evaluate(() => ({
        requests: document.getElementById('requests').getBoundingClientRect().top,
        height: document.querySelector('#console ol').offsetHeight,
        focus: document.activeElement === document.querySelector('#console ol'),
        first: document.querySelector('#console ol').scrollTop,
      }));
    const frame = page.frames().find((f) => f.name().startsWith('widget-'));
    const forty = async (from) => {
      await frame.evaluate((n) => {
        for (let i = n; i < n + 40; i++) {
          console.log(`one more ${i}`);
        }
      }, from);
      await page.waitForFunction((last) => window.studio.report().console.some((c) => c.text === `one more ${last}`), from + 39);
      await page.waitForTimeout(300);
    };
    await forty(0);
    check((await place()).first > 0, 'left at its end, the console follows its last line');
    await page.evaluate(() => (document.querySelector('#console ol').scrollTop = 0));
    const before = await place();
    await forty(40);
    const after = await place();
    check(JSON.stringify(after) === JSON.stringify(before), `forty lines move nothing under a reader, nor the focus (${JSON.stringify(after)})`);
    await frame.evaluate(() => document.getElementById('many').click());
    await page.waitForTimeout(800);
    check(
      (await page.locator('#console li').count()) <= 300 && /in a burst, not shown/.test(await page.locator('#console .sum').innerText()),
      'a thousand at once are cut, and said to be',
    );

    // --- The host panel folded, a held request never in it.
    await page.click('#panel-toggle');
    check(
      (await page.locator('#panel').isVisible()) && (await page.getAttribute('#panel-toggle', 'aria-expanded')) === 'true',
      'one press unfolds the host panel',
    );
    await page.check('#hold');
    await page.click('#panel-toggle');
    await press('#ask');
    check(!(await page.locator('#panel').isVisible()) && (await page.locator('#held li').isVisible()), 'folded again, a held request still shows');
    check(/^1 request held/.test(await page.locator('#holding-title').innerText()), 'and says it waits for an answer');
    await page.locator('#held button').last().focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    check(
      (await page.locator('#held li').count()) === 0 && (await page.evaluate(() => document.activeElement?.id === 'holding-title')),
      'refused with the keyboard, the focus goes to the list’s title',
    );
    await page.click('#panel-toggle');
    await page.uncheck('#hold');
    check(!(await page.locator('#holding').isVisible()), 'no longer held, it goes');

    // --- Saved again, the report starts again; the file gone, it says so.
    await page.screenshot({ path: join(out, 'report-fold.png') });
    await page.click('#panel-toggle');
    writeFileSync(join(dir, 'throws.swa.html'), FINE);
    await page.waitForFunction(() => document.getElementById('verdict-title').textContent === 'Nothing failed', null, { timeout: 8000 }).catch(() => {});
    r = await report();
    check((await verdict()) === 'Nothing failed' && !r.failures.length, `repaired and saved, nothing failed (${await verdict()})`);
    check(
      r.console.length === 1 && r.console[0].where === '13:15' && (await page.locator('#console li').count()) === 1,
      'the console starts again with the load',
    );
    check(r.validator.ran === 'swa validate' && !r.validator.findings.some((f) => f.level === 'error'), 'the validator ran again');
    rmSync(join(dir, 'throws.swa.html'));
    await page.waitForFunction(() => window.studio.report().failures.length > 0, null, { timeout: 8000 }).catch(() => {});
    check(!!failed(await report(), 'The file could not be run'), 'a file that is gone is a failure');

    // --- RWA: the JSX's line.
    await open('draws.rwa.html');
    r = await report();
    const jsx = r.failures[0];
    check(jsx?.place === 'draws.rwa.html:14' && jsx.line === 'return <b>{nobody.name}</b>;', `an error in JSX has its line (${jsx?.place} ${jsx?.line})`);

    // --- A hostile widget writes no markup in the page, and does not hold it.
    await page.goto(`${origin}/?widget=probe/hostile.swa.html`);
    await page.waitForTimeout(1500);
    const asked = Date.now();
    await page.evaluate(() => 1);
    const took = Date.now() - asked;
    await page.waitForTimeout(3000);
    const hostile = await page.evaluate(() => ({
      markup: document.querySelectorAll('.hacked, #report img, #report b').length,
      ran: 'hacked' in window,
      rows: Math.max(...[...document.querySelectorAll('#report ol')].map((l) => l.children.length)),
      longest: Math.max(...[...document.querySelectorAll('#report li')].map((l) => l.textContent.length)),
      wide: document.documentElement.scrollWidth - innerWidth,
    }));
    check(!hostile.markup && !hostile.ran, 'a hostile widget’s markup is text');
    check(hostile.rows <= 300 && hostile.longest < 5000 && hostile.wide <= 0, `its lines are cut and counted (${JSON.stringify(hostile)})`);
    check(took < 4000, `the page still answers (${took} ms)`);

    // --- The window's width: beside from 1024, under it below.
    writeFileSync(join(dir, 'fine.swa.html'), FINE);
    for (const width of [1024, 900]) {
      await page.setViewportSize({ width, height: 768 });
      await open('fine.swa.html');
      await page.selectOption('#width', 'wide');
      const at = await page.evaluate(() => {
        const [w, s] = ['.widget', '#report'].map((x) => document.querySelector(x).getBoundingClientRect());
        return { beside: s.left >= w.right, under: s.top >= w.bottom, wide: document.documentElement.scrollWidth - innerWidth };
      });
      check((width >= 1024 ? at.beside : at.under) && at.wide <= 0, `${width} wide, the report is ${width >= 1024 ? 'beside' : 'under'} the widget`);
    }

    // --- A test's page has none of it.
    await page.goto(`${origin}/?test=probe/fine.swa.html`);
    await page.waitForFunction(() => window.studio?.ready());
    check(
      await page.evaluate(() => window.studio.report() === null && !document.querySelector('.widget iframe').srcdoc.includes('studio:tap')),
      'a test’s page runs the widget without any of it',
    );
    check(!own.length, own.length ? `errors in the page’s own scripts:\n    ${own.join('\n    ')}` : 'no error in the page’s own scripts');
    await page.close();
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
