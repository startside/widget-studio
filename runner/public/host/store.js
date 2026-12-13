// What the runner's page keeps, in localStorage: every copy of a widget opened (its file, settings; `col` is from the
// columns the page had before December 12, 2026, read and kept, unused) and what each keeps. From smallside's
// public/host/store.js (December 11, 2026), less its files from disk and its export. Every read survives missing or
// malformed data, every write a full or blocked storage. A test (tools/test-widget.mjs) keeps its own under another
// prefix, in a browser of its own.

const MAX_READ = 500;
/** The most columns a page shows (app.js), so the most a widget's column can be. */
export const MAX_COLUMNS = 8;

/** @param {Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>} storage */
export function createStore(storage, prefix = 'studio:') {
  const PAGE = `${prefix}page`;
  const MODE = `${prefix}mode`;
  const COLUMNS = `${prefix}columns`;
  // Each followed by a widget's id (memory, read) or a file's path (stored).
  const MEMORY = `${prefix}memory:`;
  const READ = `${prefix}read:`;
  const STORED = `${prefix}stored:`;

  const get = (key) => {
    try {
      const raw = storage.getItem(key);
      return raw == null ? undefined : JSON.parse(raw);
    } catch {
      return undefined;
    }
  };
  const set = (key, value) => {
    try {
      if (value === undefined) {
        storage.removeItem(key);
      } else {
        storage.setItem(key, JSON.stringify(value));
      }
      return true;
    } catch {
      return false;
    }
  };
  const isObject = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const objectAt = (key) => {
    const v = get(key);
    return isObject(v) ? v : {};
  };
  const strings = (o) => Object.fromEntries(Object.entries(isObject(o) ? o : {}).filter(([, v]) => typeof v === 'string'));

  function page() {
    const p = get(PAGE);
    if (!isObject(p) || p.v !== 1 || !Array.isArray(p.widgets)) {
      return { v: 1, widgets: [] };
    }
    const widgets = p.widgets
      .filter((w) => isObject(w) && typeof w.id === 'string' && typeof w.file === 'string' && w.file)
      .map((w) => ({
        id: w.id,
        file: w.file,
        col: Number.isInteger(w.col) && w.col >= 0 && w.col < MAX_COLUMNS ? w.col : 0,
        values: strings(w.values),
        ...(typeof w.title === 'string' ? { title: w.title } : {}),
      }));
    return { v: 1, widgets };
  }
  const savePage = (p) => set(PAGE, p);
  const change = (id, fn) => {
    const p = page();
    const w = p.widgets.find((x) => x.id === id);
    if (w) {
      fn(w);
      savePage(p);
    }
  };

  /** A new widget, first of its column. */
  function add(file, col) {
    const p = page();
    const w = { id: crypto.randomUUID(), file, col, values: {} };
    p.widgets.unshift(w);
    savePage(p);
    return w;
  }

  function remove(id) {
    const p = page();
    p.widgets = p.widgets.filter((w) => w.id !== id);
    savePage(p);
    set(MEMORY + id, undefined);
    set(READ + id, undefined);
  }

  /** To column `col`, before the widget `beforeId`, or last in that column when null. */
  function move(id, col, beforeId) {
    const p = page();
    const w = p.widgets.find((x) => x.id === id);
    if (!w || id === beforeId) {
      return;
    }
    p.widgets = p.widgets.filter((x) => x !== w);
    w.col = col;
    let at = beforeId ? p.widgets.findIndex((x) => x.id === beforeId) : -1;
    if (at < 0) {
      const last = p.widgets.findLastIndex((x) => x.col === col);
      at = last < 0 ? p.widgets.length : last + 1;
    }
    p.widgets.splice(at, 0, w);
    savePage(p);
  }

  const keep = (key, name, value) => {
    const o = objectAt(key);
    if (value === undefined) {
      delete o[name];
    } else {
      o[name] = value;
    }
    set(key, o);
  };

  function read(id) {
    const v = get(READ + id);
    return Array.isArray(v) ? v.filter((k) => typeof k === 'string') : [];
  }

  function setRead(id, keys, on) {
    const asked = (Array.isArray(keys) ? keys : []).map(String);
    let all = read(id).filter((k) => !asked.includes(k));
    if (on) {
      all = all.concat(asked);
    }
    set(READ + id, all.slice(-MAX_READ));
  }

  return {
    page,
    add,
    remove,
    move,
    setValue: (id, name, value) => change(id, (w) => (w.values[name] = String(value))),
    deleteValue: (id, name) => change(id, (w) => delete w.values[name]),
    setTitle: (id, title) => change(id, (w) => (w.title = title)),
    memory: (id) => objectAt(MEMORY + id),
    remember: (id, key, value) => keep(MEMORY + id, key, value),
    stored: (file) => objectAt(STORED + file),
    setStored: (file, key, value) => keep(STORED + file, key, value),
    /** Everything a widget's file stored (storage.local), forgotten: a widget started afresh. */
    forgetStored: (file) => set(STORED + file, undefined),
    read,
    setRead,
    /** The page's mode: 'light' or 'dark' as chosen, else 'auto' (the system's). */
    mode: () => (['light', 'dark'].includes(get(MODE)) ? get(MODE) : 'auto'),
    setMode: (mode) => set(MODE, mode === 'light' || mode === 'dark' ? mode : undefined),
    /** The column width: 'narrow' or 'wide' as chosen, else 'medium'. */
    columnWidth: () => (['narrow', 'wide'].includes(get(COLUMNS)) ? get(COLUMNS) : 'medium'),
    setColumnWidth: (width) => set(COLUMNS, width === 'narrow' || width === 'wide' ? width : undefined),
  };
}
