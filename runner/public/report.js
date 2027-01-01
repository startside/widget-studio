// What the widget on the bench did, since its last load: whether it works, what its format's validator says, its console
// with the file's own lines, its requests. A person's bench only: a test's page has none of it (app.js).
//
// It hears the frame through tap.js, a script added to the frame's document, and the page's side through app.js: the
// document as it is loaded (`document`), each request as it is made (`requests`), the log's notes (`heard`). It says
// places in the file's lines through lines.js.
//
// Everything a widget says is anyone's: only text is read, cut to a length, a list keeps its last lines and counts the
// rest, a load has a share of the page's time. It is drawn as text nodes. What is on screen stays where it is: lines are
// added, never drawn again, a list follows its end only when it was there, and the lists keep one height (report.css).

import { webUrl } from './host/requests.js';
import { createLines } from './lines.js';
import { tapScript } from './tap.js';

const KEPT = 300; // lines kept of each list
const MAX_FAILURES = 20; // different failures shown
const LONGEST = 2000; // characters of a text
const READING = 200; // ms a second the page gives to what a frame tells
const SETTLING = 700; // ms a new load has before it replaces the last one on screen
const SILENT = 15_000; // ms without a word before a widget is said not to be up (as test-widget waits)
const LEVELS = ['debug', 'log', 'info', 'warn', 'error'];

const text = (value, max = LONGEST) => (typeof value === 'string' ? (value.length > max ? `${value.slice(0, max)}…` : value) : '');
const number = (value) => (Number.isFinite(value) ? value : 0);
const clock = () => performance.timeOrigin + performance.now();
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== ''));
  return node;
}

/**
 * How the runtime begins the console line of an error it caught: "[XWA] …", "RWA: <file>, line <n>: …" (RWA 15.2). A
 * host is sent no message for one: these beginnings are all there is.
 */
const CAUGHT = /^(\[XWA\] |RWA: (?:[^:\n]+, line \d+[^:\n]*: )?)/;

/** An error's message alone, to know one told twice (uncaught, then written by the runtime) as the same. */
const core = (message) =>
  message
    .split('\n')[0]
    .replace(CAUGHT, '')
    .replace(/^(Uncaught |Unhandled rejection: )+/, '')
    .replace(/^\w*(Error|Exception): /, '');

const ago = (ms) => (ms < 10_000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);
const size = (n) => (n < 1000 ? `${n} B` : n < 1e6 ? `${(n / 1000).toFixed(1)} kB` : `${(n / 1e6).toFixed(1)} MB`);

/** `root`: the report's element (index.html, #report); `box()`: the widget on the bench. */
export function createReport({ root, box }) {
  const $ = (selector) => root.querySelector(selector);
  const lists = { validator: $('#validator ol'), console: $('#console ol'), requests: $('#requests ol') };

  let load = 0;
  let open = false;
  let began = 0;
  let lines = null;
  let name = '';
  let validator = null;
  let fresh = false; // a new load, not on screen yet
  let timer = 0;
  let silent = 0;
  let second = 0;
  let spent = 0;

  const empty = () => ({ console: [], requests: [], failures: new Map(), unloaded: new Set(), dropped: 0, earlier: { console: 0, requests: 0 }, more: false });
  let seen = empty();

  /** A load begins (or could not): the report starts again; what is on screen stays until the new one has something. */
  function begin() {
    load++;
    open = true;
    began = clock();
    seen = empty();
    fresh = true;
    clearTimeout(silent);
    silent = 0;
    draw();
  }

  function keep(which, entry) {
    const list = seen[which];
    list.push(entry);
    if (list.length > KEPT) {
      list.shift().row?.remove();
      seen.earlier[which]++;
    }
    draw();
    return entry;
  }

  /** A failure, by what failed and where: told again (or by the browser and the runtime both), it is counted. */
  function fail(kind, message, place = null) {
    const key = `${core(message)}|${place ? lines.said(place) : ''}`;
    let one = seen.failures.get(key);
    if (!one) {
      if (seen.failures.size >= MAX_FAILURES) {
        seen.more = true;
        return;
      }
      one = { message: message || 'An error without a message', place, by: {} };
      seen.failures.set(key, one);
    }
    one.by[kind] = (one.by[kind] ?? 0) + 1;
    draw();
  }

  const timesOf = (failure) => Math.max(...Object.values(failure.by));

  /** A console line; the same one again right after is counted on it. */
  function say(entry) {
    const last = seen.console.at(-1);
    if (last && last.level === entry.level && last.text === entry.text && last.where === entry.where) {
      last.times++;
      last.changed = true;
      draw();
      return;
    }
    keep('console', { times: 1, ...entry });
  }
  /** A place as a console line has it: `31:27` in the widget's file, else the file's name too; the line itself. */
  const placed = (place) =>
    place
      ? { where: place.file === name ? `${place.line}${place.col ? `:${place.col}` : ''}` : lines.said(place), code: place.excerpt ?? '' }
      : { where: '', code: '' };

  /** One thing the frame told (tap.js). */
  function told(entry) {
    const at = Math.max(0, number(entry.at) - began);
    const stack = text(entry.stack);
    if (entry.kind === 'console') {
      const level = LEVELS.includes(entry.level) ? entry.level : 'log';
      const raw = text(entry.text, LONGEST + 1);
      // A stack without the runtime's own steps, which tell a widget's author nothing.
      const said = lines
        .rewrite(raw)
        .split('\n')
        .filter((l) => !/^\s+at .*(\(the runtime\)|the frame’s document):\d/.test(l))
        .join('\n');
      const caught = level === 'error' && CAUGHT.test(raw);
      let place = caught ? lines.first(raw) : lines.first(stack);
      if (caught && !place) {
        const [, file, line] = /^RWA: ([^:\n]+), line (\d+)/.exec(raw) ?? [];
        place = file === name ? lines.locate(name, Number(line)) : lines.first(stack);
      }
      // The one the browser just told as uncaught: the same error, not said a second time.
      const last = seen.console.at(-1);
      if (!(caught && last?.thrown && core(last.text) === core(said) && last.where === placed(place).where)) {
        say({ at, level, text: said, ...placed(place) });
      }
      if (caught) {
        fail('runtime', said.split('\n')[0].replace(CAUGHT, ''), place);
      }
    } else if (entry.kind === 'error' || entry.kind === 'rejection') {
      const message = text(entry.text, LONGEST + 1);
      const line = number(entry.line);
      if (/^ResizeObserver loop/.test(message)) {
        // The browser's own remark, no one's error (the runtime passes over it too).
        return say({ at, level: 'warn', text: message, ...placed(null) });
      }
      const own = lines.own(stack);
      const place = own[0] ?? (entry.kind === 'error' && line ? lines.locate(text(entry.url), line, number(entry.col) || undefined) : null);
      const hidden = entry.kind === 'error' && !entry.url && !line;
      const said = `${entry.kind === 'rejection' ? 'Unhandled rejection: ' : ''}${message}${hidden ? ' (in a script of another site: the browser says no more)' : ''}`;
      const from = own.slice(1, 4).map((p) => `called from ${lines.said(p)}  ${p.excerpt ?? ''}`.trim());
      say({ at, level: 'error', thrown: true, text: [said, ...from].join('\n'), ...placed(place) });
      fail(entry.kind, said, place);
    } else if (entry.kind === 'unloaded') {
      const tag = text(entry.tag, 20);
      const url = text(entry.url);
      const file = lines.named(url);
      say({ at, level: 'error', text: `<${tag}> did not load: ${file}`, ...placed(null) });
      if (tag === 'script' || (tag === 'link' && /stylesheet/i.test(text(entry.rel, 100)))) {
        fail('unloaded', `A ${tag === 'script' ? 'script' : 'stylesheet'} it names did not load: ${file}`);
      }
      seen.unloaded.add(url);
      const known = seen.requests.findLast((r) => r.by === 'frame' && r.href === url);
      if (known) {
        end(known, { outcome: known.failed ? known.outcome : 'did not load', failed: true });
      } else {
        keep('requests', { at, by: 'frame', what: tag, href: url, url: file, outcome: 'did not load', failed: true });
      }
    } else if (entry.kind === 'blocked') {
      const file = lines.named(text(entry.url));
      say({ at, level: 'error', text: `Refused by the frame’s own policy (${text(entry.directive, 60)}): ${file}`, ...placed(null) });
      keep('requests', { at, by: 'frame', what: text(entry.directive, 60), url: file, outcome: 'refused by the frame’s own policy', failed: true });
    } else if (entry.kind === 'loaded') {
      loaded(entry, at);
    }
  }

  /** One of the frame's own requests, ended. */
  function loaded(entry, at) {
    const url = text(entry.url);
    if (lines.named(url).endsWith(' (the runtime)') || /^(data|blob):/.test(url)) {
      return;
    }
    const what = text(entry.as, 20) || 'file';
    const status = number(entry.status);
    const asked = what === 'fetch' || what === 'xmlhttprequest';
    const failed = status >= 400 || (!status && (asked || seen.unloaded.has(url)));
    // Without a status: the browser keeps it to itself for another site's picture, and there is none for no answer.
    const outcome = status ? `HTTP ${status}` : asked ? 'no answer it could read (the network, or CORS)' : failed ? 'did not load' : 'loaded';
    const known = seen.unloaded.has(url) && seen.requests.findLast((r) => r.by === 'frame' && r.href === url && r.ms === undefined);
    if (known) {
      end(known, { ms: number(entry.ms), outcome });
    } else {
      keep('requests', { at, by: 'frame', what, href: url, url: lines.named(url), ms: number(entry.ms), outcome, failed });
    }
  }

  function end(request, more) {
    Object.assign(request, more, { changed: true });
    draw();
  }

  window.addEventListener('message', (event) => {
    const m = event.data;
    if (m?.type !== 'studio:tap' || !open || m.load !== load || !lines || event.source !== box()?.frame?.contentWindow || !Array.isArray(m.entries)) {
      return;
    }
    const start = performance.now();
    if (start - second > 1000) {
      second = start;
      spent = 0;
    }
    seen.dropped += Math.max(0, Math.round(number(m.dropped)));
    for (const [i, entry] of m.entries.entries()) {
      if (i >= KEPT || spent + performance.now() - start > READING) {
        seen.dropped += m.entries.length - i;
        break;
      }
      if (entry && typeof entry === 'object') {
        told(entry);
      }
    }
    spent += performance.now() - start;
    draw();
  });

  /** What the format's validator says of the file as it is now (runner/validate.mjs); the last answer shown until then. */
  async function validate(path) {
    const mine = load;
    validator = { ...(validator ?? { findings: [] }), waiting: true };
    let answer;
    try {
      const r = await fetch(`/api/validate?widget=${encodeURIComponent(path)}`);
      answer = await r.json();
    } catch (e) {
      answer = { ok: false, why: e instanceof Error ? e.message : String(e) };
    }
    if (mine !== load || !open) {
      return;
    }
    validator = answer.ok ? { ran: answer.ran, findings: answer.findings, more: answer.more } : { findings: [], why: answer.why };
    for (const f of validator.findings.filter((x) => x.level === 'error')) {
      fail('validator', `The validator refuses it: ${f.message}`, { ...lines.locate(name, f.line, f.col) });
    }
    validator.changed = true;
    draw();
  }

  // --- On screen.

  function draw() {
    timer ||= setTimeout(() => {
      timer = 0;
      paint();
    }, 100);
  }

  const settled = () => !!seen.problem || (!!box()?.ready && !validator?.waiting);

  function paint() {
    if (!open) {
      return;
    }
    const since = clock() - began;
    if (fresh && since < SETTLING && !settled()) {
      return draw();
    }
    if (fresh) {
      fresh = false;
      lists.console.replaceChildren();
      lists.requests.replaceChildren();
    }
    seen.silent = !seen.problem && !box()?.ready && since >= SILENT;
    if (!settled() && !silent) {
      // Looked at again until it's up: nothing else says so.
      silent = setTimeout(() => {
        silent = 0;
        draw();
      }, 250);
    }
    paintVerdict();
    paintValidator();
    const { console: said, requests } = seen;
    const failedOnes = requests.filter((r) => r.failed).length;
    const waiting = requests.filter((r) => r.outcome === undefined).length;
    sum('console', [count(said.length + seen.earlier.console, 'line'), seen.dropped && `${seen.dropped} more in a burst, not shown`, earlier('console')]);
    sum('requests', [
      count(requests.length + seen.earlier.requests, 'request'),
      failedOnes && `${failedOnes} failed`,
      waiting && `${waiting} without an answer yet`,
      earlier('requests'),
    ]);
    follow(lists.console, said, consoleRow);
    follow(lists.requests, requests, requestRow);
  }

  const earlier = (which) => seen.earlier[which] && `the last ${KEPT} shown`;
  const set = (node, value) => node.textContent !== value && (node.textContent = value);
  const sum = (which, parts) => set($(`#${which} .sum`), parts.filter(Boolean).join(', '));

  /** A list brought up to its entries: rows added, changed ones filled again; its end followed only from its end. */
  function follow(list, entries, fill) {
    const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 4;
    let added = false;
    for (const entry of entries) {
      if (!entry.row) {
        entry.row = el('li');
        fill(entry, entry.row);
        list.append(entry.row);
        added = true;
      } else if (entry.changed) {
        fill(entry, entry.row);
      }
      entry.changed = false;
    }
    if (added && atEnd) {
      list.scrollTop = list.scrollHeight;
    }
  }

  function consoleRow(c, li) {
    li.className = c.level;
    const place = el('span', 'place', c.where);
    place.title = c.where;
    li.replaceChildren(
      el('span', 'at', ago(c.at)),
      el('span', 'level', c.level),
      el(
        'span',
        'said',
        c.text,
        c.times > 1 ? el('span', 'times', `×${c.times}`) : null,
        c.code && ['warn', 'error'].includes(c.level) ? el('code', '', c.code) : null,
      ),
      place,
    );
  }

  function requestRow(r, li) {
    li.className = r.failed ? 'error' : '';
    const how = r.outcome === undefined ? 'no answer yet' : [r.outcome, r.bytes && size(r.bytes)].filter(Boolean).join(', ');
    li.replaceChildren(
      el('span', 'at', ago(r.at)),
      el('span', 'level', r.by),
      el('span', 'said', el('span', 'what', r.what), ` ${r.url}`, el('span', 'outcome', `${r.failed ? '✕ ' : ''}${how}`)),
      el('span', 'place', r.ms === undefined ? '' : ago(r.ms)),
    );
  }

  /** What failed, the page's own findings first: the file could not be run, or it never said it is up. */
  function failed() {
    const own = seen.problem
      ? `The file could not be run: ${seen.problem}`
      : seen.silent
        ? `It has not said that it is up (no height message in ${SILENT / 1000} s)`
        : '';
    return [...(own ? [{ message: own, place: null, by: { page: 1 } }] : []), ...seen.failures.values()];
  }

  let failuresShown = '';
  function paintVerdict() {
    const failures = failed();
    const state = failures.length ? 'failed' : settled() ? 'fine' : 'starting';
    root.dataset.state = state;
    const waiting = seen.requests.some((r) => r.outcome === undefined);
    const title =
      state === 'failed'
        ? `${seen.more ? 'More than ' : ''}${count(failures.length, 'failure')}`
        : state === 'starting'
          ? 'Starting…'
          : validator?.why
            ? 'Nothing failed, but the validator could not run'
            : `Nothing failed${waiting ? ' so far' : ''}`;
    set($('#verdict-title'), title);
    const shown = JSON.stringify([seen.more, failures.map((f) => [f.message, f.place, timesOf(f)])]);
    if (shown === failuresShown) {
      return;
    }
    failuresShown = shown;
    const items = failures.map((f) => {
      const code = f.place?.excerpt ? el('code', '', f.place.excerpt) : null;
      return el(
        'li',
        '',
        el('span', 'why', f.message),
        timesOf(f) > 1 ? el('span', 'times', `×${timesOf(f)}`) : null,
        f.place ? el('span', 'line', el('span', 'place', lines.said(f.place)), code) : null,
      );
    });
    if (seen.more) {
      items.push(el('li', '', 'and more, in the console'));
    }
    $('#failures').replaceChildren(...items);
  }

  function paintValidator() {
    if (!validator || (validator.waiting && !validator.findings.length && !validator.ran)) {
      sum('validator', [validator?.waiting ? '…' : 'did not run']);
      lists.validator.replaceChildren();
      return;
    }
    if (validator.waiting) {
      return;
    }
    const errors = validator.findings.filter((f) => f.level === 'error').length;
    const warnings = validator.findings.length - errors;
    sum(
      'validator',
      validator.why
        ? [`could not run: ${validator.why}`]
        : [`${validator.ran}: ${count(errors, 'error')}`, count(warnings, 'warning'), validator.more && `${validator.more} more`],
    );
    if (!validator.changed) {
      return;
    }
    validator.changed = false;
    lists.validator.replaceChildren(
      ...validator.findings.map((f) =>
        el(
          'li',
          f.level === 'error' ? 'error' : 'warn',
          el('span', 'level', f.level),
          el('span', 'said', f.message, el('code', '', lines.excerpt(f.line))),
          el('span', 'place', `${f.line}:${f.col}`),
        ),
      ),
    );
  }

  return {
    /** The frame's document of a new load, the tap its first script. */
    document(html, { text: file, url, doc }) {
      begin();
      const written = html.replace('<meta charset="utf-8">\n', (meta) => meta + tapScript(load));
      name = decodeURIComponent(url.split('/').pop());
      lines = createLines({ text: file, html: written, doc, name, base: url.slice(0, url.lastIndexOf('/') + 1), origin: location.origin });
      validate(decodeURIComponent(new URL(url).pathname.slice('/files/'.length)));
      return written;
    },
    /** The widget's file could not be read or run. */
    problem(why) {
      begin();
      seen.problem = text(why, 500);
      validator = null;
    },
    /** `requests` (host/requests.js) with each request told here as it is made and as it ends. */
    requests: (requests) => ({
      ...requests,
      request(kind, raw, base) {
        const answer = requests.request(kind, raw, base);
        const asked = clock();
        const entry = keep('requests', { at: asked - began, by: 'page', what: text(kind, 20), url: text(webUrl(raw, base)?.href ?? String(raw)) });
        answer.then(
          (data) => end(entry, { ms: clock() - asked, outcome: 'ok', bytes: typeof data === 'string' ? data.length : 0 }),
          (e) => end(entry, { ms: clock() - asked, outcome: text(e instanceof Error ? e.message : String(e), 300), failed: true }),
        );
        return answer;
      },
    }),
    /** A line of the page's log: a write, which the runner refuses itself, and what the host says of the widget. */
    heard(direction, msg, about) {
      if (!open || !lines || !about) {
        return;
      }
      const at = clock() - began;
      if (direction === 'note') {
        say({ at, level: 'host', text: text(String(msg.type)), ...placed(null) });
      } else if (direction === 'in' && msg.type === 'fetch' && msg.method && msg.method !== 'GET') {
        const url = text(webUrl(msg.url, about.doc.url)?.href ?? String(msg.url));
        keep('requests', { at, by: 'page', what: text(String(msg.method), 10), url, outcome: 'refused: the runner keeps no keys', failed: true });
      }
    },
    /** Off the bench: nothing more is heard or drawn. */
    close() {
      open = false;
      load++;
      clearTimeout(silent);
      silent = 0;
      validator = null;
      failuresShown = '';
      root.dataset.state = 'starting';
      set($('#verdict-title'), 'Starting…');
      for (const part of ['validator', 'console', 'requests']) {
        sum(part, []);
        lists[part].replaceChildren();
      }
      $('#failures').replaceChildren();
    },
    /** Everything the report shows, as data. */
    read: () => ({
      settled: open && settled() && !fresh,
      failures: failed().map((f) => ({ message: f.message, place: f.place ? lines.said(f.place) : '', line: f.place?.excerpt ?? '', times: timesOf(f) })),
      validator: validator && { ran: validator.ran ?? '', why: validator.why ?? '', waiting: !!validator.waiting, findings: validator.findings },
      console: seen.console.map(({ at, level, text: said, where, code, times }) => ({ at, level, text: said, where, code, times })),
      requests: seen.requests.map(({ at, by, what, url, outcome, failed, ms }) => ({ at, by, what, url, outcome, failed: !!failed, ms })),
      dropped: seen.dropped,
    }),
  };
}
