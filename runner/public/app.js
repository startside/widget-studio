// The runner's page: columns of widgets (smallside's), Add content listing the studio's widgets by folder, a widget
// reloading when its file changes, and the host panel: a button per host event, held requests, and every message
// between the page and the widgets. `window.studio` is the same, for tools/test-widget.mjs.
//
// Test mode (the page's address): ?test=<path> puts that widget alone on a page of its own (kept under another prefix),
// with &features=all|none|<a,b>, &people=me:x,from:y, &width=<px>, &offline=1, &mode=light|dark.

import Sortable from '/vendor/sortable/sortable.esm.js';

import { gist } from './host/gist.js';
import { createRequests } from './host/requests.js';
import { createStore, MAX_COLUMNS } from './host/store.js';
import { FEATURES, mountWidget, readWidgetFile, widgetIcon } from './host/widget.js';
import { parseWidget } from '@startside/rwa/rwa/1.0/host.js';

const params = new URLSearchParams(location.search);
const test = params.get('test');
const store = createStore(localStorage, test ? 'studio-test:' : 'studio:');
const board = document.getElementById('board');
const catalog = document.getElementById('catalog');
const catalogList = document.getElementById('catalog-list');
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
/** `direction`: 'in' (widget → page), 'out' (page → widget), 'load', 'note', 'event'. */
function log(direction, msg, box) {
  const arrow = { in: '←', out: '→', load: '⟳', note: '·', event: '⚑' }[direction] ?? ' ';
  const who = box ? (box.doc?.title ?? box.file.split('/').pop()) : '';
  const line = `${arrow} ${gist(msg)}`;
  messages.push({ direction, type: msg?.type, msg, widget: box?.id ?? null });
  globalThis.__studioLog?.({ direction, line, widget: who });
  const li = document.createElement('li');
  li.className = direction;
  li.textContent = mounted.size > 1 && who ? `${who}: ${line}` : line;
  logList.append(li);
  while (logList.children.length > MAX_LOG) {
    logList.firstElementChild.remove();
  }
  logList.scrollTop = logList.scrollHeight;
}
document.getElementById('log-clear').addEventListener('click', () => logList.replaceChildren());

// --- Requests: through the proxies, or held, answered or refused (the panel, a test's steps).

const heldList = document.getElementById('held');
const requests = createRequests({
  offline: params.get('offline') === '1',
  note: (text) => log('note', { type: text }),
  changed: drawHeld,
});
function drawHeld() {
  heldList.replaceChildren(
    ...requests.held().map((href, i) => {
      const li = document.createElement('li');
      const text = Object.assign(document.createElement('span'), { textContent: href, title: href });
      const ok = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Answer' });
      const no = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Refuse' });
      ok.addEventListener('click', () => requests.release(i, false));
      no.addEventListener('click', () => requests.release(i, true));
      li.append(text, ok, no);
      return li;
    }),
  );
}
document.getElementById('hold').addEventListener('change', (e) => {
  requests.clear();
  if (e.target.checked) {
    requests.add({ match: '', act: 'hold' });
  } else {
    // Unticked: whatever is held goes through the proxy.
    while (requests.held().length) {
      requests.release(0, false);
    }
  }
});

// --- Columns: as many as fit at the column width (smallside's).

const WIDTHS = { narrow: 300, medium: 400, wide: 520 };
const GAP = 12;
const PADDING = 32;
const columns = [];
let count = 0;
let fixedWidth = Number(params.get('width')) || 0;
const columnWidth = () => fixedWidth || WIDTHS[store.columnWidth()];

const keepsFrames = 'moveBefore' in Element.prototype;
function moveInto(col, node, before) {
  if (keepsFrames && node.isConnected && col.isConnected) {
    try {
      return col.moveBefore(node, before);
    } catch {
      // moved the usual way below, reloaded
    }
  }
  Node.prototype.insertBefore.call(col, node, before);
}

function column(i) {
  while (columns.length <= i) {
    const el = document.createElement('div');
    el.className = 'column';
    el.dataset.col = String(columns.length);
    el.setAttribute('aria-label', `Column ${columns.length + 1}`);
    el.setAttribute('role', 'region');
    board.append(el);
    columns.push(el);
    el.insertBefore = (node, before) => (moveInto(el, node, before ?? null), node);
    el.appendChild = (node) => (moveInto(el, node, null), node);
    Sortable.create(el, {
      group: 'widgets',
      handle: '.bar',
      // Not a maximized widget's bar: it's a window over the page then, not a card to move.
      filter: '.bar > button, .menu, .widget.full > .bar',
      preventOnFilter: false,
      fallbackTolerance: 5,
      ghostClass: 'dragging',
      animation: 150,
      forceFallback: true,
      onStart: () => {
        board.classList.add('moving');
        document.querySelectorAll('.sortable-fallback iframe').forEach((f) => f.remove());
      },
      onEnd: (e) => {
        board.classList.remove('moving');
        store.move(e.item.dataset.id, Number(e.to.dataset.col), e.item.nextElementSibling?.dataset.id ?? null);
      },
    });
  }
  return columns[i];
}

const shownColumn = (col) => column(Math.min(col, count - 1));

/** The columns shown for the board's width; a widget moves only when its column changes. */
function layout() {
  const width = columnWidth();
  board.style.setProperty('--column-width', `${width}px`);
  const fit = Math.floor((board.clientWidth - PADDING + GAP) / (width + GAP));
  const n = Math.max(1, Math.min(MAX_COLUMNS, fit));
  if (n !== count) {
    count = n;
    board.style.setProperty('--columns', String(n));
    for (let i = 0; i < Math.max(n, columns.length); i++) {
      column(i).hidden = i >= n;
    }
    for (const w of store.page().widgets) {
      const box = mounted.get(w.id);
      const to = shownColumn(w.col);
      if (box && box.el.parentElement !== to) {
        moveInto(to, box.el, null);
      }
    }
  }
}

/** The width changed (the Columns menu, a test's resize): every widget told (host.md's `resize`). */
function resized() {
  layout();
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

// --- The widgets on the page.

const mounted = new Map();
let target = null;
const targetSelect = document.getElementById('target');

function drawTargets() {
  targetSelect.replaceChildren(...[...mounted.values()].map((b) => new Option(b.doc?.title ?? b.file, b.id)));
  if (target && mounted.has(target.id)) {
    targetSelect.value = target.id;
  }
  drawPanel();
  drawClear();
}
targetSelect.addEventListener('change', () => {
  target = mounted.get(targetSelect.value) ?? null;
  drawPanel();
});

function mount(widget, first = false) {
  const box = mountWidget(widget, {
    store,
    look,
    requests,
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
    // addWidget: a widget of the studio (its path, or its name beside the asking one) added; another, said only.
    onAdd: (spec, from) => {
      const file = String(spec?.file ?? '');
      const near = from.file.split('/').slice(0, -1).concat(file).join('/');
      const path = [file, near].find((p) => /^(sandbox|local)\//.test(p));
      if (path && !test) {
        add(path);
      }
    },
  });
  mounted.set(widget.id, box);
  shownColumn(widget.col)[first ? 'prepend' : 'append'](box.el);
  target = box;
  // Its title once read.
  setTimeout(drawTargets, 300);
  return box;
}

function remove(id) {
  mounted.get(id)?.destroy();
  mounted.delete(id);
  store.remove(id);
  if (target?.id === id) {
    target = mounted.values().next().value ?? null;
  }
  drawTargets();
}

// Clear: every widget removed as its own Remove does, the log and the held requests emptied; the sandbox's files stay.
const clearButton = document.getElementById('clear');
const clearDialog = document.getElementById('clear-dialog');
function drawClear() {
  // aria-disabled, not disabled: the focus can still come back to it after the last widget goes.
  clearButton.setAttribute('aria-disabled', String(mounted.size === 0));
}
clearButton.addEventListener('click', () => {
  if (mounted.size) {
    clearDialog.showModal();
  }
});
document.getElementById('clear-cancel').addEventListener('click', () => clearDialog.close());
// Esc closes the dialog itself; either way the focus goes back to Clear.
clearDialog.addEventListener('close', () => clearButton.focus());
document.getElementById('clear-confirm').addEventListener('click', () => {
  for (const id of [...mounted.keys()]) {
    remove(id);
  }
  while (requests.held().length) {
    requests.release(0, true);
  }
  logList.replaceChildren();
  messages.length = 0;
  clearDialog.close();
});

function add(file, col) {
  const counts = columns.slice(0, count).map((c) => c.children.length);
  const box = mount(store.add(file, col ?? counts.indexOf(Math.min(...counts))), true);
  box.el.focus();
  drawTargets();
  return box;
}

// --- Add content: the studio's widgets by folder (camille, francois, simon…, local), each by its title.

const addToggle = document.getElementById('add-toggle');
function showCatalog(open) {
  catalog.hidden = !open;
  addToggle.setAttribute('aria-expanded', String(open));
}
addToggle.addEventListener('click', () => showCatalog(catalog.hidden));
catalog.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    showCatalog(false);
    addToggle.focus();
  }
});

async function describe({ path, folder }) {
  try {
    const { text, url } = await readWidgetFile(path);
    const doc = parseWidget(text, url);
    return { path, folder, title: doc.title, hint: `${doc.metas.description || ''}\n${path}`.trim(), doc };
  } catch (e) {
    return { path, folder, title: path.split('/').pop(), hint: `${path}: ${e instanceof Error ? e.message : e}`, doc: { title: path } };
  }
}

const openFolders = new Set();

async function listFiles() {
  let entries = [];
  let problem = '';
  try {
    const r = await fetch('/api/widgets');
    entries = await Promise.all((await r.json()).map(describe));
  } catch (e) {
    problem = `The widget files could not be listed: ${e instanceof Error ? e.message : e}`;
  }
  const groups = Map.groupBy(
    entries.sort((a, b) => (a.folder === 'local') - (b.folder === 'local') || a.folder.localeCompare(b.folder) || a.title.localeCompare(b.title)),
    (e) => e.folder,
  );
  // A folder is a disclosure, collapsed when the page opens; a rebuild (a file changed) keeps what was opened.
  const folderBox = (folder, list) => {
    const box = document.createElement('details');
    box.open = openFolders.has(folder);
    box.addEventListener('toggle', () => (box.open ? openFolders.add(folder) : openFolders.delete(folder)));
    const summary = document.createElement('summary');
    summary.dataset.folder = folder;
    summary.append(folder, Object.assign(document.createElement('span'), { className: 'count', textContent: String(list.length) }));
    box.append(
      summary,
      ...list.map((e) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', title: e.hint });
        b.append(widgetIcon(e.doc), e.title);
        b.addEventListener('click', () => add(e.path));
        return b;
      }),
    );
    return box;
  };
  catalogList.replaceChildren(
    ...(problem ? [Object.assign(document.createElement('p'), { textContent: problem })] : []),
    ...[...groups].map(([folder, list]) => folderBox(folder, list)),
  );
}

// A file changed: its widgets reload; a script, stylesheet or data file beside widgets reloads those of its folder.
const events = new EventSource('/api/events');
events.addEventListener('message', (e) => {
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
    listFiles();
  }
});

// --- The host panel: a button per host event, for the widget chosen (the last one used).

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

const widthSelect = document.getElementById('columns');
widthSelect.value = store.columnWidth();
widthSelect.addEventListener('change', () => {
  store.setColumnWidth(widthSelect.value);
  fixedWidth = 0;
  resized();
});
new ResizeObserver(() => layout()).observe(board);

applyMode();
layout();
try {
  const r = await fetch('/swa/1.0/frame.css');
  look.css = r.ok ? await r.text() : '';
} catch {
  // the frames without the runtime's base styles: still drawn
}
if (test) {
  document.documentElement.classList.add('testing');
  store.page().widgets.forEach((w) => store.remove(w.id));
  add(test, 0);
} else {
  await listFiles();
  for (const widget of store.page().widgets) {
    mount(widget);
  }
  drawTargets();
}
