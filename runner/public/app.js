// The runner's page, about widgets: a browser of the studio's folders and the widgets in each, and a widget opened alone
// on the bench for testing, reloading when its file changes, beside what it did (report.js: works or failed, the
// validator, the console, the requests; then every message between the page and the widget) and the host panel, folded
// away: a button per host event. `window.studio` is the same, for tools/test-widget.mjs.
// Mika, December 11, 2026; the browser and the bench since December 12 (François: "about widgets and not a dashboard
// replacement").
//
// Its addresses: / the browser's top, ?folder=<path> a folder (sandbox/camille), ?widget=<path> that widget open
// (sandbox/camille/day-log.swa.html). A reload or a shared link opens the same.
//
// The bench is a list of widgets on screen, holding one today: room for a second copy of it (or another widget) later,
// to test duplicate, clone or send between copies. Each widget's settings and memory are kept per copy (store.js), so a
// widget opened again comes back as it was left.
//
// Test mode (the page's address): ?test=<path> opens that widget alone on a bench of its own (kept under another
// prefix, started afresh), with &features=all|none|<a,b>, &people=me:x,from:y, &width=<px>, &offline=1,
// &mode=light|dark.

import { gist } from './host/gist.js';
import { createRequests } from './host/requests.js';
import { createStore } from './host/store.js';
import { FEATURES, mountWidget, readWidgetFile, widgetIcon } from './host/widget.js';
import { createReport } from './report.js';
import { parseWidget } from '@startside/rwa/rwa/1.0/host.js';

const params = new URLSearchParams(location.search);
const test = params.get('test');
const store = createStore(localStorage, test ? 'studio-test:' : 'studio:');
const benchEl = document.getElementById('bench');
const browserEl = document.getElementById('browser');
const side = document.getElementById('side');
const panel = document.getElementById('panel');
const logList = document.getElementById('log');
const dark = matchMedia('(prefers-color-scheme: dark)');

/** "me:camille,from:francois" → { me, from, to }, null when empty. */
export function parsePeople(text) {
  const pairs = String(text ?? '')
    .split(',')
    .map((kv) => kv.split(':').map((s) => s.trim()))
    .filter(([k, v]) => ['me', 'from', 'to'].includes(k) && v);
  if (!pairs.length) {
    return null;
  }
  const p = Object.fromEntries(pairs);
  return { me: p.me ?? 'me', from: p.from ?? null, to: p.to ?? null };
}

const featureList = (text) =>
  text === 'none' || text === '' ? [] : !text || text === 'all' ? [...FEATURES] : text.split(',').filter((f) => FEATURES.includes(f));
const page = { features: featureList(params.get('features')), people: parsePeople(params.get('people')) };

// --- The log: every message, both ways, one line each; a test reads them as they come (window.__studioLog).

const messages = [];
const MAX_LOG = 500;
const MAX_LINE = 2000;
const logSum = document.querySelector('#messages .sum');
let logged = 0;
/** `direction`: 'in' (widget → page), 'out' (page → widget), 'load', 'note', 'event'. */
function log(direction, msg, box) {
  const arrow = { in: '←', out: '→', load: '⟳', note: '·', event: '⚑' }[direction] ?? ' ';
  const who = box ? (box.doc?.title ?? box.file.split('/').pop()) : '';
  const line = `${arrow} ${gist(msg)}`;
  messages.push({ direction, type: msg?.type, msg, widget: box?.id ?? null });
  globalThis.__studioLog?.({ direction, line, widget: who });
  const li = document.createElement('li');
  li.className = direction;
  li.textContent = (mounted.size > 1 && who ? `${who}: ${line}` : line).slice(0, MAX_LINE);
  // Its end followed only from its end: someone reading further up isn't moved. Closed, it has no height: at its end.
  const atEnd = logList.scrollHeight - logList.scrollTop - logList.clientHeight < 4;
  logList.append(li);
  while (logList.children.length > MAX_LOG) {
    logList.firstElementChild.remove();
  }
  if (atEnd) {
    logList.scrollTop = logList.scrollHeight;
  }
  logCount(++logged);
  report?.heard(direction, msg, box);
}
const logCount = (n) => {
  logged = n;
  logSum.textContent = n > MAX_LOG ? `${n} messages, the last ${MAX_LOG} shown` : `${n} message${n === 1 ? '' : 's'}`;
};
function clearLog() {
  logList.replaceChildren();
  messages.length = 0;
  logCount(0);
}
document.getElementById('log-clear').addEventListener('click', () => {
  logList.replaceChildren();
  logCount(0);
});
// Opened, it shows its end, as it was following it.
document.getElementById('messages').addEventListener('toggle', () => (logList.scrollTop = logList.scrollHeight));

// --- The report: what the widget did (report.js). Not on a test's page, whose widget runs without it.

const report = test ? null : createReport({ root: document.getElementById('report'), box: () => target });

// --- Requests: through the proxies, or held, answered or refused (the panel, a test's steps).

const heldList = document.getElementById('held');
const holding = document.getElementById('holding');
const holdingTitle = document.getElementById('holding-title');
const holdBox = document.getElementById('hold');
const requests = createRequests({
  offline: params.get('offline') === '1',
  note: (text) => log('note', { type: text }),
  changed: drawHeld,
});
// A test's rules in place before the widget loads (test-widget's --stub and leading answer:, refuse:, hold: steps).
for (const rule of globalThis.__studioRules ?? []) {
  requests.add(rule);
}
/** The held requests, each with its two answers: on the report, never in the host panel's fold. */
function drawHeld() {
  const n = requests.held().length;
  holding.hidden = !n && !holdBox.checked;
  holdingTitle.textContent = n
    ? `${n} request${n === 1 ? '' : 's'} held, waiting for your answer`
    : holdBox.checked
      ? 'Requests are held: the next one waits here for your answer'
      : '';
  // The keyboard on one of these buttons stays there: the same place in the list, else on its title.
  const buttons = () => [...heldList.querySelectorAll('button')];
  const at = buttons().indexOf(document.activeElement);
  heldList.replaceChildren(
    ...requests.held().map((href, i) => {
      const li = document.createElement('li');
      const text = Object.assign(document.createElement('span'), { textContent: href, title: href });
      const ok = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Answer' });
      const no = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Refuse' });
      ok.addEventListener('click', () => requests.release(i, false));
      no.addEventListener('click', () => requests.release(i, true));
      ok.setAttribute('aria-label', `Answer ${href}`);
      no.setAttribute('aria-label', `Refuse ${href}`);
      li.append(text, ok, no);
      return li;
    }),
  );
  if (at !== -1) {
    const now = buttons();
    (now[at] ?? now[now.length - 2 + (at % 2)] ?? (holding.hidden ? document.getElementById('panel-toggle') : holdingTitle)).focus({ preventScroll: true });
  }
}
holdBox.addEventListener('change', (e) => {
  requests.clear();
  if (e.target.checked) {
    requests.add({ match: '', act: 'hold' });
  } else {
    // Unticked: whatever is held goes through the proxy.
    while (requests.held().length) {
      requests.release(0, false);
    }
  }
  drawHeld();
});

// --- The width a widget is given: Startside's column widths, or a test's own.

const WIDTHS = { narrow: 300, medium: 400, wide: 520 };
let fixedWidth = Number(params.get('width')) || 0;
const columnWidth = () => fixedWidth || WIDTHS[store.columnWidth()];

/** The width changed (the Width menu, a test's resize): every widget told (host.md's `resize`). */
function resized() {
  benchEl.style.setProperty('--column-width', `${columnWidth()}px`);
  requestAnimationFrame(() => mounted.forEach((box) => box.post({ type: 'resize' })));
}

// --- The look: light, dark, the accent (smallside's variables, told to frames in place).

const look = { vars: {}, mode: 'light', css: '', origin: location.origin };
const MODE_VARS = ['--text', '--muted', '--link', '--link-visited', '--bg', '--widget-bg', '--border', '--hover'];
const ACCENT_VARS = ['--accent', '--accent-ink', '--accent-glow'];
const FRAME_VARS = [...MODE_VARS, ...ACCENT_VARS, '--font-body'];
// --accent-ink reads at 4.5:1 on white, --accent-glow at 4.5:1 on the dark widget ground (SWA 4.7).
const ACCENTS = {
  blue: { '--accent': '#2b6fd6', '--accent-ink': '#2866c5', '--accent-glow': '#84abe7' },
  green: { '--accent': '#3a9d23', '--accent-ink': '#2e7d1c', '--accent-glow': '#7fcf6a' },
  orange: { '--accent': '#e8710a', '--accent-ink': '#b35600', '--accent-glow': '#f5a55c' },
};
let accent = 'blue';
function readLook() {
  for (const [k, v] of Object.entries(ACCENTS[accent])) {
    document.documentElement.style.setProperty(k, v);
  }
  const css = getComputedStyle(document.documentElement);
  look.vars = Object.fromEntries(FRAME_VARS.map((name) => [name, css.getPropertyValue(name).trim()]));
  look.vars['--widget-bg'] = look.vars['--bg'];
}
const pick = (names) => Object.fromEntries(names.map((name) => [name, look.vars[name]]));

const modeSelect = document.getElementById('mode');
let testMode = params.get('mode');
function applyMode() {
  const chosen = testMode ?? store.mode();
  look.mode = chosen === 'light' || chosen === 'dark' ? chosen : dark.matches ? 'dark' : 'light';
  document.documentElement.dataset.mode = look.mode;
  modeSelect.value = chosen === 'light' || chosen === 'dark' ? chosen : 'auto';
  readLook();
}
const tellLook = () => mounted.forEach((box) => box.setLook(pick(MODE_VARS), pick(ACCENT_VARS)));
function setMode(mode) {
  if (test) {
    testMode = mode;
  } else {
    store.setMode(mode);
  }
  applyMode();
  tellLook();
}
modeSelect.addEventListener('change', () => setMode(modeSelect.value));
dark.addEventListener('change', () => {
  if ((testMode ?? store.mode()) === 'auto') {
    applyMode();
    tellLook();
  }
});
const accentSelect = document.getElementById('accent');
accentSelect.append(...Object.keys(ACCENTS).map((a) => new Option(a[0].toUpperCase() + a.slice(1), a)));
function setAccent(name) {
  if (!ACCENTS[name]) {
    throw new Error(`No accent ${name}: ${Object.keys(ACCENTS).join(', ')}`);
  }
  accent = name;
  accentSelect.value = name;
  readLook();
  mounted.forEach((box) => box.post({ type: 'accent', vars: pick(ACCENT_VARS) }));
}
accentSelect.addEventListener('change', () => setAccent(accentSelect.value));

// --- The bench: the widgets on screen (one today), each kept in the store with its settings and memory.

/** The ids on the bench, in order: the store's copies shown now. */
let bench = [];
const mounted = new Map();
let target = null;
const targetSelect = document.getElementById('target');

function drawTargets() {
  targetSelect.replaceChildren(...[...mounted.values()].map((b) => new Option(b.doc?.title ?? b.file, b.id)));
  // Chosen only when there's a choice: one widget on the bench is the one.
  targetSelect.closest('.panel-target').hidden = mounted.size < 2;
  if (target && mounted.has(target.id)) {
    targetSelect.value = target.id;
  }
  // The trail and the tab say the widget's title once its file is read.
  const title = target?.doc?.title;
  if (title && !benchEl.hidden) {
    crumbsEl.querySelector('[aria-current]').textContent = title;
    document.title = `${title} · Widget studio`;
  }
  drawPanel();
  drawReset();
}
targetSelect.addEventListener('change', () => {
  target = mounted.get(targetSelect.value) ?? null;
  drawPanel();
});

function mount(widget) {
  const box = mountWidget(widget, {
    store,
    look,
    requests: report?.requests(requests) ?? requests,
    document: report?.document,
    onProblem: report?.problem,
    log,
    test: !!test,
    features: () => page.features,
    people: () => page.people,
    onRemove: remove,
    onFocus: (b) => {
      if (target !== b) {
        target = b;
        drawTargets();
      }
    },
    onActions: (b) => b === target && drawPanel(),
    onFull: (b) => b === target && drawPanel(),
    // Its title, once its file is read: the panel's choice, the trail and the tab.
    onRead: () => drawTargets(),
    // addWidget: one widget at a time, so what it asked is said, not done.
    onAdd: (spec) => log('note', { type: `addWidget asked for ${String(spec?.file ?? '(no file)')}: the bench shows one widget at a time` }),
  });
  mounted.set(widget.id, box);
  benchEl.append(box.el);
  target = box;
  return box;
}

/** Off the bench without forgetting it: its copy stays in the store, as it was left. */
function unmount(id) {
  mounted.get(id)?.destroy();
  mounted.delete(id);
  bench = bench.filter((x) => x !== id);
  if (target?.id === id) {
    target = mounted.values().next().value ?? null;
  }
}

/** ▾'s Remove: the copy forgotten (settings, memory); the bench empty, back to the widget's folder. */
function remove(id) {
  const file = mounted.get(id)?.file;
  unmount(id);
  store.remove(id);
  drawTargets();
  if (!bench.length && !test && file) {
    go(folderHref(parentOf(file)));
  }
}

/** The bench holding `file`: its first copy in the store, or a new one. */
function openWidget(file) {
  closeBench();
  const copy = store.page().widgets.find((w) => w.file === file) ?? store.add(file, 0);
  bench = [copy.id];
  benchEl.style.setProperty('--column-width', `${columnWidth()}px`);
  for (const id of bench) {
    mount(store.page().widgets.find((w) => w.id === id));
  }
  drawTargets();
}

/** Every widget off the bench (the browser shown, another widget opened), their copies kept. */
function closeBench() {
  [...mounted.keys()].forEach(unmount);
  bench = [];
  while (requests.held().length) {
    requests.release(0, true);
  }
  clearLog();
  report?.close();
}

// Reset: the widgets on the bench afresh, their copies, memory and storage forgotten; asked first.
const resetButton = document.getElementById('reset');
const resetDialog = document.getElementById('reset-dialog');
function drawReset() {
  // aria-disabled, not disabled: the focus can stay on it.
  resetButton.setAttribute('aria-disabled', String(mounted.size === 0));
}
resetButton.addEventListener('click', () => {
  if (mounted.size) {
    resetDialog.showModal();
  }
});
document.getElementById('reset-cancel').addEventListener('click', () => resetDialog.close());
// Esc closes the dialog itself; either way the focus goes back to Reset.
resetDialog.addEventListener('close', () => resetButton.focus());
document.getElementById('reset-confirm').addEventListener('click', () => {
  const files = [...new Set([...mounted.values()].map((b) => b.file))];
  for (const id of [...mounted.keys()]) {
    unmount(id);
    store.remove(id);
  }
  files.forEach((f) => store.forgetStored(f));
  resetDialog.close();
  files.forEach((f) => openWidget(f));
});

// --- The browser: the studio's folders and widgets, from /api/widgets. A widget alone in a folder of its own name
// (sandbox/camille/poem-of-the-day/poem-of-the-day.swa.html) is listed as that widget in the folder above.

const ROOTS = [
  { name: 'essentials', about: 'The essential widgets, as Startside has them today.' },
  { name: 'community', about: 'Widgets their makers published on Startside: a folder for each maker.' },
  { name: 'sandbox', about: 'Where a widget starts: a folder for each person or initiative.' },
  { name: 'drafts', about: 'Widgets with a draft pull request open in Startside.' },
  { name: 'local', about: 'This machine’s own corner, never committed.' },
];
// And the folders linked from elsewhere (`npm start -- --link=<dir>`): the first part of a listed path that isn't one of
// the studio's.
const shownRoots = () => [
  ...ROOTS,
  ...[...new Set((files ?? []).map((f) => f.path.split('/')[0]))]
    .filter((name) => !ROOTS.some((r) => r.name === name))
    .sort()
    .map((name) => ({ name, about: 'Linked from another folder with --link, read from there as it is.' })),
];
const crumbsEl = document.getElementById('crumbs');
const entriesEl = document.getElementById('entries');
let files = null;

const parentOf = (path) => path.split('/').slice(0, -1).join('/');
const folderHref = (folder) => (folder ? `?folder=${encodeURIComponent(folder)}` : './');
const widgetHref = (path) => `?widget=${encodeURIComponent(path)}`;

/** The folder a widget is shown in: the one above its own folder when it's alone there and named after it. */
function shownIn(path, all) {
  const dir = parentOf(path);
  const name = path
    .split('/')
    .pop()
    .replace(/\.(swa|rwa)\.html$/i, '');
  // Never a root, nor a person's folder in the sandbox (sandbox/simon/simon.swa.html stays in simon).
  const depth = dir.split('/').length;
  const own = dir.split('/').pop() === name && depth > (dir.startsWith('sandbox/') ? 2 : 1);
  return own && all.filter((f) => f.path.startsWith(`${dir}/`)).length === 1 ? parentOf(dir) : dir;
}

async function describe(path) {
  try {
    const read = await readWidgetFile(path);
    const doc = read ? parseWidget(read.text, read.url) : { title: path.split('/').pop() };
    return { path, title: doc.title || path.split('/').pop(), about: doc.metas?.description ?? '', doc };
  } catch (e) {
    return { path, title: path.split('/').pop(), about: e instanceof Error ? e.message : String(e), doc: { title: path } };
  }
}

/** Every widget file, described (title, icon, description); read again when a file changes. */
async function listFiles() {
  try {
    const r = await fetch('/api/widgets');
    files = await Promise.all((await r.json()).map(({ path }) => describe(path)));
  } catch (e) {
    files = [];
    files.problem = `The widget files could not be listed: ${e instanceof Error ? e.message : e}`;
  }
}

/** The address's trail: Widgets › sandbox › camille (› the widget open), each a link but the last. */
function drawCrumbs(folder, widget) {
  const parts = folder ? folder.split('/') : [];
  const trail = [{ label: 'Widgets', href: folderHref('') }, ...parts.map((p, i) => ({ label: p, href: folderHref(parts.slice(0, i + 1).join('/')) }))];
  if (widget) {
    trail.push({ label: widget });
  }
  crumbsEl.replaceChildren(
    ...trail.map((c, i) => {
      const li = document.createElement('li');
      const last = i === trail.length - 1;
      const el = Object.assign(document.createElement(last ? 'span' : 'a'), { textContent: c.label });
      if (last) {
        el.setAttribute('aria-current', 'page');
      } else {
        el.href = c.href;
      }
      li.append(el);
      return li;
    }),
  );
}

function entry({ href, icon, name, detail, kind, path }) {
  const li = document.createElement('li');
  li.className = `entry-${kind}`;
  const a = Object.assign(document.createElement('a'), { href });
  if (path) {
    a.dataset.path = path;
  }
  const label = Object.assign(document.createElement('span'), { className: 'name', textContent: name });
  a.append(icon, label);
  if (detail) {
    a.append(Object.assign(document.createElement('span'), { className: 'detail', textContent: detail }));
  }
  li.append(a);
  return li;
}

const folderIcon = () => Object.assign(document.createElement('span'), { className: 'icon folder', ariaHidden: 'true' });
const plural = (n) => `${n} widget${n === 1 ? '' : 's'}`;

function drawBrowser(folder) {
  const all = files ?? [];
  const title = document.getElementById('browser-title');
  const about = document.getElementById('browser-about');
  const root = shownRoots().find((r) => r.name === folder);
  title.textContent = folder || 'Widgets';
  about.textContent =
    all.problem ?? (folder ? (root?.about ?? '') : 'The studio’s folders, and the widgets in each. Pick a widget to open it alone for testing.');
  document.title = `${folder ? `${folder} · ` : ''}Widget studio`;
  const inside = (dir) => all.filter((f) => f.path.startsWith(`${dir}/`));
  // The folders here: the roots at the top, else the next part of each widget's folder below this one.
  const subfolders = folder
    ? [
        ...new Set(
          inside(folder)
            .map((f) => shownIn(f.path, all))
            .filter((d) => d !== folder)
            .map((d) => d.slice(folder.length + 1).split('/')[0]),
        ),
      ]
    : shownRoots().map((r) => r.name);
  const widgets = folder ? inside(folder).filter((f) => shownIn(f.path, all) === folder) : [];
  const rows = [
    ...subfolders
      .sort((a, b) => (folder ? a.localeCompare(b) : 0))
      .map((name) => {
        const dir = folder ? `${folder}/${name}` : name;
        const n = inside(dir).length;
        return entry({
          kind: 'folder',
          href: folderHref(dir),
          icon: folderIcon(),
          name,
          detail: folder ? plural(n) : `${plural(n)} · ${shownRoots().find((r) => r.name === name).about}`,
          path: dir,
        });
      }),
    ...widgets
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((f) =>
        entry({
          kind: 'widget',
          href: widgetHref(f.path),
          icon: widgetIcon(f.doc),
          name: f.title,
          detail: [f.about, f.path.slice(folder.length + 1)].filter(Boolean).join(' · '),
          path: f.path,
        }),
      ),
  ];
  if (!rows.length && files && !all.problem) {
    rows.push(Object.assign(document.createElement('li'), { className: 'empty', textContent: 'No widget here.' }));
  }
  entriesEl.replaceChildren(...rows);
}

// --- Where the page is: the address says the folder or the widget; links inside the page change it in place.

function route() {
  const at = new URLSearchParams(location.search);
  const widget = test ?? at.get('widget');
  const showBench = !!widget;
  browserEl.hidden = showBench;
  benchEl.hidden = !showBench;
  side.hidden = !showBench;
  document.querySelectorAll('[data-bench]').forEach((el) => (el.hidden = !showBench));
  if (showBench) {
    drawCrumbs(parentOf(widget), widget.split('/').pop());
    document.title = `${widget.split('/').pop()} · Widget studio`;
    if (bench.length !== 1 || mounted.get(bench[0])?.file !== widget) {
      openWidget(widget);
    }
  } else {
    closeBench();
    drawTargets();
    const folder = (at.get('folder') ?? '').replace(/^\/+|\/+$/g, '');
    drawCrumbs(folder);
    drawBrowser(folder);
  }
}

function go(href) {
  history.pushState(null, '', href);
  route();
  // The keyboard starts again at the top of what's shown: the page's title, or the widget.
  (benchEl.hidden ? document.getElementById('browser-title') : mounted.values().next().value?.el)?.focus({ preventScroll: true });
  scrollTo(0, 0);
}
document.getElementById('browser-title').tabIndex = -1;
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || test) {
    return;
  }
  const url = new URL(a.href, location.href);
  if (url.origin === location.origin && url.pathname === '/' && !a.closest('.widget')) {
    e.preventDefault();
    go(url.search || './');
  }
});
addEventListener('popstate', route);

// A file changed: its widgets reload; a script, stylesheet or data file beside widgets reloads those of its folder.
// The browser reads the list again.
const events = new EventSource('/api/events');
events.addEventListener('message', async (e) => {
  const { file } = JSON.parse(e.data);
  const dir = file.split('/').slice(0, -1).join('/');
  const shared = !/\.(swa|rwa)\.html$/i.test(file);
  for (const box of mounted.values()) {
    if (box.file === file || (shared && box.file.startsWith(`${dir}/`))) {
      log('event', { type: 'file changed', file });
      box.reload();
    }
  }
  if (!shared && !test) {
    await listFiles();
    if (!browserEl.hidden) {
      drawBrowser(new URLSearchParams(location.search).get('folder') ?? '');
    }
  }
});

// --- The host panel: a button per host event, for the widget chosen (the last one used).

// Folded away at first: one press on the bar's Host panel, and another folds it again.
const panelToggle = document.getElementById('panel-toggle');
panelToggle.addEventListener('click', () => {
  panel.hidden = !panel.hidden;
  panelToggle.setAttribute('aria-expanded', String(!panel.hidden));
});

const featuresBox = document.getElementById('features');
const actionsBox = document.getElementById('actions');
const peopleInput = document.getElementById('people');

function drawPanel() {
  const b = target;
  panel.querySelectorAll('button[data-event], #features input, #people-form button').forEach((el) => (el.disabled = !b));
  if (!b) {
    return;
  }
  const o = b.opts;
  panel.querySelector('[data-event=tab]').setAttribute('aria-pressed', String(b.el.hidden));
  panel.querySelector('[data-event=preview]').setAttribute('aria-pressed', String(o.preview));
  const max = panel.querySelector('[data-event=maximize]');
  max.setAttribute('aria-pressed', String(b.full));
  max.disabled = !o.features.includes('maximize');
  const p = o.people;
  peopleInput.value = p
    ? Object.entries(p)
        .filter(([, v]) => v)
        .map(([k, v]) => `${k}:${v}`)
        .join(',')
    : '';
  featuresBox.querySelectorAll('input').forEach((i) => (i.checked = o.features.includes(i.value)));
  const states = b.actionStates();
  actionsBox.replaceChildren(
    ...(b.doc?.actions ?? []).map((a) => {
      const s = states[a.id] ?? {};
      const btn = Object.assign(document.createElement('button'), { type: 'button', textContent: `Action: ${s.label || a.label || a.id}` });
      btn.disabled = !!(s.disabled ?? a.disabled);
      btn.addEventListener('click', () => b.sendAction(a.id));
      return btn;
    }),
  );
}
featuresBox.append(
  ...FEATURES.map((f) => {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'checkbox', value: f });
    input.addEventListener('change', () => {
      if (target) {
        studio.features([...featuresBox.querySelectorAll('input:checked')].map((i) => i.value));
      }
    });
    label.append(input, ` ${f}`);
    return label;
  }),
);
document.getElementById('people-form').addEventListener('submit', (e) => {
  e.preventDefault();
  studio.people(parsePeople(peopleInput.value));
});

const event = (name, detail) => log('event', { type: name, ...(detail !== undefined ? { value: detail } : {}) });

/** The host events, on the widget chosen: the panel's buttons and test-widget.mjs's steps. */
const studio = {
  messages,
  /** What the widget did, as data (report.js); null on a test's page. */
  report: () => report?.read() ?? null,
  box: () => target,
  ready: () => !!target?.ready,
  refresh() {
    event('refresh');
    target.post({ type: 'refresh' });
  },
  reload() {
    event('reload', 'memory and storage kept');
    return target.reload();
  },
  setting(name, value) {
    event('setting', `${name}=${value}`);
    target.setSetting(name, value);
  },
  /** Several settings at once (`{ name: value }`), one settingsChanged, as a settings dialog saved at once. */
  settings(values) {
    event(
      'settings',
      Object.entries(values)
        .map(([n, v]) => `${n}=${v}`)
        .join(', '),
    );
    target.setSettings(values);
  },
  mode(mode) {
    event('mode', mode);
    setMode(mode);
  },
  accent(name) {
    event('accent', name);
    setAccent(name);
  },
  width(px) {
    event('resize', `${px}px`);
    fixedWidth = Number(px) || 0;
    resized();
  },
  hidden(on) {
    event(on ? 'hidden' : 'visible');
    target.setHidden(on);
    drawPanel();
  },
  people(p) {
    event('people', p);
    page.people = p;
    return target.setPeople(p).then(drawPanel);
  },
  preview(on) {
    event('preview', on ? 'on (features without add)' : 'off');
    return target.setPreview(on).then(drawPanel);
  },
  features(list) {
    event('features', list.join(',') || 'none');
    return target.setFeatures(list).then(drawPanel);
  },
  action(id) {
    event('action', id);
    target.sendAction(id);
  },
  /** Maximized as a person does it (the bar's button), or back. */
  maximize(on = true) {
    event(on ? 'maximize' : 'minimize');
    target.setFull(on);
  },
  focus() {
    event('focus');
    target.post({ type: 'focus' });
  },
  key(key, down = true) {
    target.post({ type: 'key', key, down });
  },
  readAll(read = true) {
    event('read all', read);
    target.post({ type: 'readAll', read });
  },
  /** A request rule (requests.js): answer, refuse or hold what matches. */
  rule(rule) {
    event(rule.act, `${rule.match || '(every request)'}${rule.error ? `: ${rule.error}` : ''}`);
    requests.add(rule);
  },
  /** Where a key is kept for the chosen widget: its local storage, its memory, its settings. */
  stored(key) {
    const w = store.page().widgets.find((x) => x.id === target.id);
    for (const [where, area] of [
      ['local', store.stored(target.file)],
      ['memory', store.memory(target.id)],
      ['settings', w?.values ?? {}],
    ]) {
      if (Object.hasOwn(area, key)) {
        return { where, value: area[key] };
      }
    }
    return null;
  },
};
window.studio = studio;

panel.addEventListener('click', (e) => {
  const name = e.target.closest?.('button[data-event]')?.dataset.event;
  if (!name || !target) {
    return;
  }
  const actions = {
    refresh: () => studio.refresh(),
    reload: () => studio.reload(),
    tab: () => studio.hidden(!target.el.hidden),
    preview: () => studio.preview(!target.opts.preview),
    focus: () => studio.focus(),
    maximize: () => studio.maximize(!target.full),
    'read-all': () => studio.readAll(true),
    settings: () => target.el.querySelector('.menu button:nth-last-child(2)')?.click(),
  };
  actions[name]?.();
});

// --- Start.

const widthSelect = document.getElementById('width');
widthSelect.value = store.columnWidth();
widthSelect.addEventListener('change', () => {
  store.setColumnWidth(widthSelect.value);
  fixedWidth = 0;
  resized();
});

applyMode();
try {
  const r = await fetch('/swa/1.0/frame.css');
  look.css = r.ok ? await r.text() : '';
} catch {
  // the frames without the runtime's base styles: still drawn
}
if (test) {
  document.documentElement.classList.add('testing');
  store.page().widgets.forEach((w) => store.remove(w.id));
  route();
} else {
  // The list first, so the browser draws whole; a widget open doesn't wait on it.
  const listed = listFiles();
  if (!new URLSearchParams(location.search).get('widget')) {
    await listed;
  }
  route();
  listed.then(() => !browserEl.hidden && drawBrowser(new URLSearchParams(location.search).get('folder') ?? ''));
}
