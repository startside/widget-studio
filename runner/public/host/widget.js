// A widget's box: its title bar, its settings, and its sandboxed frame, whose messages it answers as SWA's host.md says,
// every one logged both ways. From smallside's public/host/frame.js (December 11, 2026), with the host's events a test
// or a person sends (the runner's side panel), the features beyond the core (each offered or not), Startside's own
// extensions the SWA spec describes (`people`, a preview without `add`), and requests answered by rules.

import { accepts, buildSrcdoc, parseWidget, prefValues } from '@startside/rwa/rwa/1.0/host.js';

import { mayAct } from './activation.js';
import { audioStateFor, pauseAudio, playAudio, released } from './audio.js';
import { webUrl } from './requests.js';
import { hasSettings, settingsForm } from './settings.js';

const SANDBOX = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox';

/** Every feature host.md names, as Startside offers them all. */
export const FEATURES = ['reader', 'audio', 'video', 'photo', 'maximize', 'files', 'actions', 'save', 'add', 'share'];

/**
 * Maximized as on Startside (its src/widgetBox/fullSize.ts and 06-widget-chrome.css, December 2026): one widget at a
 * time, its own box laid over the page (never moved, so its frame doesn't reload), the page blurred behind; the bar's
 * button, ▾'s Maximize, a double-click on the bar or the widget's openFull() in; the same, Esc, or a click beside it
 * out. Sized by its `maximize` metadata: `column` (its `maximizeWidth`, 600 without, its content's height), `fill` (the
 * window), `fit` (as wide as lets its content fit the window's height).
 */
let fullBox = null;
const COLUMN = 600;
const FIT_MIN = 360;
const FIT_MAX = 1600;
const maximizeOf = (doc) => (['fill', 'fit'].includes(doc?.metas?.maximize) ? doc.metas.maximize : 'column');
function columnWidthOf(doc) {
  const own = Number(doc?.metas?.maximizeWidth);
  return Number.isFinite(own) && own >= FIT_MIN ? Math.min(FIT_MAX, Math.round(own)) : COLUMN;
}
/** Its four corners, pointing out (maximize) or in (back): Startside's FullSizeIcon. */
function fullSizeIcon(on) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 12 12');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('full-size-icon');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', on ? 'M4 1v3H1M8 1v3h3M4 11V8H1M8 11V8h3' : 'M1 4V1h3M11 4V1H8M1 8v3h3M11 8v3H8');
  svg.append(path);
  return svg;
}

/** A widget file's address and text, or null when it's gone. `file` is its path in the studio (sandbox/…, local/…). */
export async function readWidgetFile(file) {
  const url = new URL(`/files/${file.split('/').map(encodeURIComponent).join('/')}`, location.origin).href;
  const r = await fetch(url, { cache: 'no-store' });
  if (r.status === 404) {
    return null;
  }
  if (!r.ok) {
    throw new Error(`HTTP ${r.status}`);
  }
  return { url, text: await r.text() };
}

/** Whether black text reads better than white on a CSS color (WCAG's relative luminance), the color read from a pixel. */
let pixel = null;
function isLight(color) {
  pixel ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  pixel.clearRect(0, 0, 1, 1);
  pixel.fillStyle = '#fff';
  pixel.fillRect(0, 0, 1, 1);
  pixel.fillStyle = color;
  pixel.fillRect(0, 0, 1, 1);
  const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = pixel.getImageData(0, 0, 1, 1).data;
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) > 0.179;
}

/** A widget's icon, or its monogram on its own color. Decorative: the title beside it says what it is. */
export function widgetIcon(doc) {
  const el = document.createElement('span');
  el.className = 'icon';
  el.setAttribute('aria-hidden', 'true');
  if (doc?.icon) {
    const img = Object.assign(document.createElement('img'), { src: doc.icon, alt: '', width: 16, height: 16 });
    img.addEventListener('error', () => el.replaceWith(widgetIcon({ ...doc, icon: null })));
    el.append(img);
  } else {
    el.classList.add('monogram');
    el.textContent = [...(doc?.title ?? '?').trim()][0]?.toUpperCase() ?? '?';
    const color = doc?.metas?.chromeColor;
    if (color && CSS.supports('color', color)) {
      el.style.setProperty('--chrome', color);
    }
  }
  return el;
}

/** A widget's files (`storage.files`), kept by the page for as long as it's open: its own collection, by widget id. */
const collections = new Map();
let fileSeq = 0;
function filesOp(id, op, m) {
  const files = collections.get(id) ?? new Map();
  collections.set(id, files);
  const fail = (name, message) => ({ ok: false, error: { name, message } });
  if (op === 'list') {
    return { ok: true, value: [...files.values()].map(({ id: fid, at, meta, blob }) => ({ id: fid, at, meta, type: blob.type, size: blob.size })) };
  }
  if (op === 'get') {
    const f = files.get(String(m.id));
    return f ? { ok: true, value: f.blob } : fail('NotFoundError', 'No such file');
  }
  if (op === 'add') {
    if (!(m.file instanceof Blob)) {
      return fail('TypeError', 'Not a file');
    }
    if (m.file.size > 10 * 1024 * 1024) {
      return fail('RangeError', 'Over 10 MB');
    }
    const fid = `f${++fileSeq}`;
    files.set(fid, { id: fid, at: Date.now(), meta: m.meta ?? null, blob: m.file });
    return { ok: true, value: fid, changed: true };
  }
  if (op === 'delete') {
    files.delete(String(m.id));
    return { ok: true, value: undefined, changed: true };
  }
  return fail('NotSupportedError', `No such operation: ${op}`);
}

/**
 * A widget's box on the page. `ctx`: { store, look, requests, log(direction, msg, box), test, features(), people(),
 * onRemove(id), onAdd(file), onFocus(box), onActions(box), onFull(box), onRead(box) (its file read, `box.doc` set),
 * document(html, { text, url, doc }) (the frame's document as it is to be loaded, report.js), onProblem(text) (its file
 * could not be run) }.
 * `look`: { vars, mode, css, origin }.
 */
export function mountWidget(widget, ctx) {
  const { store, look } = ctx;
  const id = widget.id;
  const el = document.createElement('section');
  el.className = 'widget';
  el.dataset.id = id;
  el.dataset.file = widget.file;

  const bar = document.createElement('header');
  bar.className = 'bar';
  const title = document.createElement('h2');
  title.textContent = widget.title || widget.file.split('/').pop();
  title.id = `title-${id}`;
  el.setAttribute('aria-labelledby', title.id);
  el.tabIndex = -1;
  const badge = document.createElement('span');
  badge.className = 'badge';
  const menuB = Object.assign(document.createElement('button'), { type: 'button', textContent: '▾', title: 'Widget menu' });
  menuB.setAttribute('aria-label', 'Widget menu');
  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.popover = 'auto';
  menuB.popoverTargetElement = menu;
  // Maximize or Minimize, named as Startside's zoom box is ("Maximize <its title>"), its icon Startside's four corners.
  const zoomB = Object.assign(document.createElement('button'), { type: 'button', className: 'zoom' });
  bar.append(title, badge, zoomB, menuB, menu);

  const settings = document.createElement('div');
  settings.className = 'settings-box';
  settings.hidden = true;
  const content = document.createElement('div');
  content.className = 'content';
  el.append(bar, settings, content);

  // Per widget, as a host event sets them: a preview (Add content's, without `add`), the people of a conversation's
  // copy, the features offered (null: the page's).
  const opts = { preview: false, people: undefined, features: null };
  let doc = null;
  let frame = null;
  let timer = 0;
  let instance = id;
  let loads = 0;
  let ready = false;
  let actionStates = {};
  let tokens = new Map();
  let unread = null;
  const told = new Set();

  const features = () => {
    const list = opts.features ?? ctx.features();
    return opts.preview ? list.filter((f) => f !== 'add') : list;
  };
  const has = (f) => features().includes(f);
  const people = () => (opts.people === undefined ? ctx.people() : opts.people);

  // Maximized (fullBox, above): the focus it had before, given back as it's minimized; its frame's height on the page,
  // given back at once (Startside's XwaWidget: the frame reports its own a moment later, its maximized one showing in
  // the column meanwhile); the backdrop, a click on it minimizing.
  let full = false;
  let fullBefore = null;
  let pageHeight = '';
  let fitTries = 0;
  const backdrop = document.createElement('div');
  backdrop.className = 'full-backdrop';
  backdrop.addEventListener('click', () => setFull(false));
  // Esc on the page minimizes it (in the frame, its runtime does: closeFull); not while its menu is open, which takes it.
  const onFullKey = (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented && !menu.matches(':popover-open')) {
      e.preventDefault();
      setFull(false);
    }
  };
  // A window over the page (the dialog pattern): the focus kept in it, back on the box when it leaves.
  const onFullFocus = (e) => {
    if (e.target instanceof Node && !el.contains(e.target)) {
      el.focus({ preventScroll: true });
    }
  };
  const side = () => (innerWidth > 600 ? 56 : 12);
  const onFullResize = () => {
    if (maximizeOf(doc) === 'fit') {
      fitTries = 0;
      fit();
    }
    requestAnimationFrame(() => post({ type: 'resize' }));
  };

  /** `fit`: as wide as lets its content, whose height grows with its width, fit the window's height. */
  function fit() {
    const h = frame?.getBoundingClientRect().height ?? 0;
    const w = content.clientWidth;
    if (!full || h <= 0 || w <= 0 || fitTries > 6) {
      return;
    }
    const room = innerHeight - 24 - (el.offsetHeight - content.offsetHeight);
    const most = innerWidth - 2 * side() - (el.offsetWidth - w);
    const want = Math.round(Math.max(FIT_MIN, Math.min(most, (w * room) / h)));
    if (Math.abs(want - w) >= 2) {
      fitTries++;
      el.style.setProperty('--full-width', `${want + el.offsetWidth - w}px`);
    }
  }

  /** Its size as its file asks, maximized: the classes and width app.css reads. */
  function sizeFull() {
    const mode = maximizeOf(doc);
    el.classList.remove('full-column', 'full-fill', 'full-fit');
    el.classList.add(`full-${mode}`);
    el.style.removeProperty('--full-width');
    if (mode === 'column') {
      el.style.setProperty('--full-width', `${columnWidthOf(doc)}px`);
    } else if (mode === 'fit') {
      fitTries = 0;
      fit();
    }
  }

  function drawZoom() {
    const label = full ? 'Minimize' : 'Maximize';
    zoomB.title = label;
    zoomB.setAttribute('aria-label', `${label} ${title.textContent}`);
    zoomB.replaceChildren(fullSizeIcon(full));
    zoomB.hidden = !has('maximize') || opts.preview;
  }

  /** Maximized or back, the widget told (`fullSize`, then `resize`: its frame's width changed). */
  function setFull(on, { tell = true } = {}) {
    on = !!on && has('maximize') && !!doc;
    if (on === full) {
      return;
    }
    if (on && fullBox && fullBox !== box) {
      fullBox.setFull(false);
    }
    full = on;
    fullBox = on ? box : fullBox === box ? null : fullBox;
    el.classList.toggle('full', on);
    if (on) {
      // From ▾'s Maximize, the ▾ itself: its item is gone with the menu.
      fullBefore = menu.contains(document.activeElement) ? menuB : document.activeElement;
      pageHeight = frame?.style.height ?? '';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      document.body.append(backdrop);
      document.body.classList.add('widget-full-size');
      sizeFull();
      // The box, as a window opening takes it (Startside's holdFocus), unless its content has it (a click in the frame):
      // left on the bar's button, the keyboard was on a control, not in the window.
      if (!content.contains(document.activeElement)) {
        el.focus({ preventScroll: true });
      }
      document.addEventListener('keydown', onFullKey);
      document.addEventListener('focusin', onFullFocus);
      window.addEventListener('resize', onFullResize);
    } else {
      el.classList.remove('full-column', 'full-fill', 'full-fit');
      el.style.removeProperty('--full-width');
      el.removeAttribute('role');
      el.removeAttribute('aria-modal');
      backdrop.remove();
      document.body.classList.remove('widget-full-size');
      document.removeEventListener('keydown', onFullKey);
      document.removeEventListener('focusin', onFullFocus);
      window.removeEventListener('resize', onFullResize);
      if (frame && pageHeight) {
        frame.style.height = pageHeight;
      }
      // Back where it was (the bar's button, the frame, the host panel's button), else on the bar's button.
      const back = fullBefore instanceof HTMLElement && fullBefore.isConnected && fullBefore !== document.body ? fullBefore : zoomB.hidden ? menuB : zoomB;
      fullBefore = null;
      if (tell) {
        back.focus({ preventScroll: true });
      }
    }
    drawZoom();
    drawMenu();
    ctx.onFull?.(box);
    if (tell && ready) {
      post({ type: 'fullSize', on });
      requestAnimationFrame(() => post({ type: 'resize' }));
    }
  }

  zoomB.addEventListener('click', () => setFull(!full));
  // A double-click on the bar (not on its buttons) maximizes it or brings it back, as on Startside; not a preview's.
  bar.addEventListener('dblclick', (e) => {
    if (e.target instanceof Element && e.target.closest('button, a, input, select, textarea')) {
      return;
    }
    if (opts.preview || !has('maximize')) {
      return;
    }
    getSelection()?.removeAllRanges();
    setFull(!full);
  });

  const post = (msg, to = instance) => {
    if (frame?.contentWindow) {
      ctx.log('out', msg, box);
      frame.contentWindow.postMessage({ ...msg, instance: to }, '*');
    }
  };
  const player = { tell: (state) => post({ type: 'audioState', state }) };

  const item = (label, run) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
    b.addEventListener('click', () => {
      menu.hidePopover();
      run();
    });
    menu.append(b);
    return b;
  };

  /** The menu: Refresh, Maximize (with `maximize`), the file's declared actions (with `actions`), Settings, Remove. */
  function drawMenu() {
    menu.replaceChildren();
    item('Refresh', () => post({ type: 'refresh' }));
    if (has('maximize')) {
      item(full ? 'Minimize' : 'Maximize', () => setFull(!full));
    }
    if (has('actions')) {
      for (const a of doc?.actions ?? []) {
        const s = actionStates[a.id] ?? {};
        if (s.hidden ?? a.hidden) {
          continue;
        }
        item(s.label || a.label || a.id, () => sendAction(a.id)).disabled = !!(s.disabled ?? a.disabled);
      }
    }
    item('Settings', () => showSettings(settings.hidden)).disabled = !hasSettings(doc);
    item('Remove', () => ctx.onRemove(id));
  }
  menu.addEventListener('beforetoggle', (e) => {
    if (e.newState === 'open') {
      if (has('actions') && ready) {
        post({ type: 'askActions' });
      }
      const r = menuB.getBoundingClientRect();
      menu.style.top = `${r.bottom + 2}px`;
      menu.style.right = `${innerWidth - r.right}px`;
    }
  });

  function sendAction(actionId) {
    const a = doc?.actions?.find((x) => x.id === actionId);
    const msg = { type: 'action', id: actionId };
    if (a?.save?.length && has('save')) {
      msg.token = crypto.randomUUID();
      tokens.set(msg.token, actionId);
    }
    post(msg);
  }

  function showMessage(text) {
    const p = document.createElement('p');
    p.className = 'message';
    p.setAttribute('role', 'alert');
    p.textContent = text;
    content.replaceChildren(p);
    frame = null;
    ctx.onProblem?.(text);
  }

  function showSettings(on) {
    settings.hidden = !on;
    if (on && doc) {
      settings.replaceChildren(
        settingsForm(
          doc,
          prefValues(doc, current().values),
          (name, value) => setSetting(name, value),
          () => {
            showSettings(false);
            menuB.focus();
          },
        ),
      );
    }
  }

  const current = () => store.page().widgets.find((w) => w.id === id) ?? widget;

  /** A setting changed by the host (its form, a test): saved, and the widget told. */
  function setSetting(name, value) {
    setSettings({ [name]: value });
  }

  /** Several settings changed together, as a settings dialog saved at once does: saved, and the widget told once. */
  function setSettings(values) {
    for (const [name, value] of Object.entries(values)) {
      store.setValue(id, name, value);
    }
    const now = prefValues(doc, current().values);
    post({ type: 'settingsChanged', settings: Object.fromEntries(Object.keys(values).map((name) => [name, now[name]])) });
  }

  function paint(chrome, background) {
    const ok = (c) => typeof c === 'string' && CSS.supports('color', c);
    el.classList.toggle('tinted', ok(chrome));
    el.style.removeProperty('--chrome');
    if (ok(chrome)) {
      el.style.setProperty('--chrome', chrome);
      el.style.setProperty('--chrome-ink', isLight(chrome) ? '#111' : '#fff');
    }
    content.style.background = ok(background) ? background : '';
  }

  function paintFromFile() {
    const m = doc?.metas ?? {};
    const dark = look.mode === 'dark';
    paint((dark && m.chromeColorDark) || m.chromeColor, dark ? m.backgroundDark : m.background);
  }

  function drawBadge() {
    const parts = [];
    if (opts.preview) {
      parts.push('preview');
    }
    if (unread) {
      parts.push(String(unread));
    }
    badge.textContent = parts.join(' · ');
    badge.hidden = !parts.length;
  }

  function setAutoRefresh(minutes) {
    clearInterval(timer);
    timer = 0;
    const m = Number(minutes);
    if (m > 0) {
      timer = setInterval(() => document.visibilityState === 'visible' && !el.hidden && post({ type: 'refresh' }), Math.max(1, m) * 60_000);
    }
  }

  /** An address the widget may open: a web address, never the page's own origin. Tests never open one. */
  function openOutside(raw) {
    const url = webUrl(raw, doc.url);
    if (url && url.origin !== location.origin && !ctx.test) {
      window.open(url.href, '_blank', 'noopener');
    }
  }

  // What only a click in the widget may do (6.7): refused otherwise, and said in the log.
  const gated = (type) => {
    if (mayAct(frame)) {
      return true;
    }
    ctx.log('note', { type: `${type} ignored: no click or key in the widget just before (SWA 6.7)` }, box);
    return false;
  };

  async function onMessage(event) {
    if (!frame || !accepts(event, frame.contentWindow, instance)) {
      return;
    }
    const m = event.data;
    ctx.log('in', m, box);
    const asked = instance;
    const answer = (msg) => post(msg, asked);
    switch (m.type) {
      case 'height':
        if (!ready) {
          ready = true;
          // host.md: audioState once the frame is up, then at each change.
          post({ type: 'audioState', state: audioStateFor(player) });
          // A new frame of a widget left maximized (its file changed, a reload): told it still is.
          if (full) {
            post({ type: 'fullSize', on: true });
          }
        }
        frame.style.height = `${Math.ceil(Number(m.height) || 0)}px`;
        if (full && maximizeOf(doc) === 'fit') {
          requestAnimationFrame(fit);
        }
        break;
      case 'setTitle': {
        const text = String(m.title ?? '').trim() || doc.title;
        title.textContent = text;
        frame.title = text;
        store.setTitle(id, text);
        drawZoom();
        break;
      }
      case 'setIcon':
        bar.querySelector('.icon')?.replaceWith(widgetIcon({ ...doc, icon: webUrl(m.url, doc.url)?.href ?? doc.icon }));
        break;
      case 'setSetting':
        store.setValue(id, String(m.name), m.value);
        if (!settings.hidden) {
          showSettings(true);
        }
        break;
      case 'resetSetting':
        store.deleteValue(id, String(m.name));
        break;
      case 'fetch':
        if (m.method && m.method !== 'GET') {
          // A write (8.2): the runner keeps no keys, so it refuses every one, as host.md says such a host does.
          answer({ type: 'fetchResult', reqId: m.reqId, ok: false, error: 'The runner keeps no keys: writes are refused', name: 'NotAllowedError' });
          break;
        }
        try {
          answer({ type: 'fetchResult', reqId: m.reqId, ok: true, data: await ctx.requests.request(m.kind, m.url, doc.url) });
        } catch (e) {
          answer({
            type: 'fetchResult',
            reqId: m.reqId,
            ok: false,
            error: e instanceof Error ? e.message : String(e),
            ...(e?.name === 'NotAllowedError' ? { name: e.name } : {}),
          });
        }
        break;
      case 'setMemory':
        store.remember(id, String(m.key), m.value);
        break;
      case 'setLocal':
        store.setStored(widget.file, String(m.key), m.value);
        break;
      case 'setRead':
        store.setRead(id, m.keys, m.read !== false);
        break;
      case 'setUnreadCount':
        unread = Math.max(0, Math.floor(Number(m.count)) || 0);
        drawBadge();
        break;
      case 'loading':
        el.setAttribute('aria-busy', String(!!m.on));
        break;
      case 'autoRefresh':
        setAutoRefresh(m.minutes);
        break;
      case 'openURL':
        if (gated('openURL')) {
          openOutside(m.url);
        }
        break;
      case 'openItems':
        // The reader: the item's page, as a host without one does; told which shows when asked.
        if (gated('openItems')) {
          const it = Array.isArray(m.items) ? m.items[Number(m.index) || 0] : null;
          if (it?.url) {
            openOutside(it.url);
          }
          if (m.options?.onOpen) {
            answer({ type: 'itemOpened', index: Number(m.index) || 0 });
          }
        }
        break;
      case 'unusedKey':
        if (m.key === 'Escape') {
          menuB.focus();
        }
        break;
      case 'openPreferences':
        if (gated('openPreferences')) {
          showSettings(true);
        }
        break;
      case 'playAudio':
        if (gated('playAudio')) {
          playAudio(player, m.spec);
        } else {
          answer({ type: 'audioState', state: { ...audioStateFor(player), error: 'blocked' } });
        }
        break;
      case 'pauseAudio':
        pauseAudio(player);
        break;
      case 'playVideo':
        if (gated('playVideo')) {
          answer({ type: 'videoState', state: { provider: m.video?.provider, id: m.video?.id, playing: true } });
        }
        break;
      case 'openPhoto':
        if (gated('openPhoto') && m.spec?.src) {
          openOutside(m.spec.src);
        }
        break;
      case 'openFull':
        if (gated('openFull')) {
          setFull(true);
        }
        break;
      case 'closeFull':
        setFull(false);
        break;
      case 'setFullScreen':
        if (!m.on) {
          if (document.fullscreenElement) {
            await document.exitFullscreen().catch(() => {});
          }
          answer({ type: 'fullScreen', on: false, whole: false });
        } else if (gated('setFullScreen')) {
          const on = await frame.requestFullscreen().then(
            () => true,
            () => false,
          );
          answer({ type: 'fullScreen', on, whole: on });
        }
        break;
      case 'files': {
        const r = filesOp(id, m.op, m);
        answer(r.ok ? { type: 'filesResult', reqId: m.reqId, ok: true, value: r.value } : { type: 'filesResult', reqId: m.reqId, ok: false, error: r.error });
        break;
      }
      case 'setActionStates':
        actionStates = m.states && typeof m.states === 'object' ? m.states : {};
        drawMenu();
        ctx.onActions?.(box);
        break;
      case 'saveFile': {
        const ok = tokens.has(m.token);
        tokens.delete(m.token);
        if (ok && !ctx.test) {
          const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([m.data], { type: m.mime })), download: String(m.name) });
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href));
        }
        answer({ type: 'saveFileResult', reqId: m.reqId, ok, ...(ok ? {} : { error: 'NotAllowedError' }) });
        break;
      }
      case 'addWidget':
        if (gated('addWidget')) {
          ctx.onAdd?.(m.spec, box);
        }
        break;
      case 'setChromeColor':
        if (m.color == null && m.background == null) {
          paintFromFile();
        } else {
          paint(m.color ?? undefined, m.background ?? undefined);
        }
        break;
      case 'sendTo':
      case 'share':
      case 'audioInfo':
      case 'audioStarted':
      case 'audioStopped':
      case 'setTitleLinks':
      case 'setMaxValue':
      case 'seekAudio':
        // Logged above: the runner has no conversation, share sheet, player bar or form limit of its own.
        break;
      default:
        if (!told.has(m.type)) {
          told.add(m.type);
          ctx.log('note', { type: `not a message of host.md: ${m.type}` }, box);
        }
    }
  }
  window.addEventListener('message', onMessage);

  async function load() {
    const w = current();
    let file;
    try {
      file = await readWidgetFile(w.file);
      if (!file) {
        return showMessage('widget file not found');
      }
      doc = parseWidget(file.text, file.url);
    } catch (e) {
      return showMessage(e instanceof Error ? e.message : String(e));
    }
    if (!w.title) {
      title.textContent = doc.title;
    }
    ctx.onRead?.(box);
    bar.querySelector('.icon')?.remove();
    bar.prepend(widgetIcon(doc));
    paintFromFile();
    instance = `${id}:${++loads}`;
    const p = people();
    const config = {
      instance,
      settings: prefValues(doc, w.values),
      lang: navigator.language,
      memory: store.memory(id),
      local: store.stored(w.file),
      read: store.read(id),
      features: features(),
      // Startside's extensions (SWA 7.2, environment.people and .preview): the runtime reads them from the config.
      ...(p ? { people: p } : {}),
      ...(opts.preview ? { preview: true } : {}),
    };
    setAutoRefresh(0);
    told.clear();
    ready = false;
    actionStates = {};
    tokens = new Map();
    unread = null;
    drawBadge();
    // Left maximized while it's run again (its file changed, a reload): it stays, at the size its file now asks, and
    // its new frame is told once up (`height`); run again without `maximize`, it's back on the page.
    if (full && has('maximize')) {
      sizeFull();
    } else {
      setFull(false, { tell: false });
    }
    drawZoom();
    frame = document.createElement('iframe');
    frame.setAttribute('sandbox', SANDBOX);
    frame.setAttribute('allow', 'fullscreen; autoplay');
    frame.name = `widget-${id}`;
    frame.title = w.title || doc.title;
    const runtime = { src: `${look.origin}/${doc.format === 'rwa' ? 'rwa/1.0/frame.js' : 'swa/1.0/frame.js'}` };
    const html = buildSrcdoc(doc, config, { ...look, runtime });
    frame.srcdoc = ctx.document?.(html, { text: file.text, url: file.url, doc }) ?? html;
    ctx.log('load', { type: 'load', file: w.file, format: doc.format, features: config.features.join(',') || 'none', people: p ?? null }, box);
    content.replaceChildren(frame);
    drawMenu();
    if (!settings.hidden) {
      showSettings(hasSettings(doc));
    }
  }

  el.addEventListener('focusin', () => ctx.onFocus?.(box));
  el.addEventListener('pointerdown', () => ctx.onFocus?.(box));

  const box = {
    id,
    el,
    file: widget.file,
    get doc() {
      return doc;
    },
    get frame() {
      return frame;
    },
    get ready() {
      return ready;
    },
    get opts() {
      return { ...opts, features: features(), people: people() };
    },
    actionStates: () => actionStates,
    reload: load,
    post,
    setSetting,
    setSettings,
    sendAction,
    /** The page's mode changed: told in place (host.md, "Look"); a frame not up yet is made again in it. */
    setLook(modeVars, accentVars) {
      paintFromFile();
      if (!frame) {
        return;
      }
      if (!ready) {
        return load();
      }
      post({ type: 'mode', mode: look.mode, vars: modeVars });
      post({ type: 'accent', vars: accentVars });
    },
    /** Hidden without unloading (a tab switch), or shown again. */
    setHidden(hidden) {
      el.hidden = hidden;
      post({ type: 'visibility', hidden });
    },
    setPreview(on) {
      opts.preview = !!on;
      return load();
    },
    setPeople(p) {
      opts.people = p;
      return load();
    },
    setFeatures(list) {
      opts.features = list;
      return load();
    },
    get full() {
      return full;
    },
    setFull,
    destroy() {
      setFull(false, { tell: false });
      released(player);
      window.removeEventListener('message', onMessage);
      setAutoRefresh(0);
      collections.delete(id);
      el.remove();
    },
  };
  load();
  return box;
}
