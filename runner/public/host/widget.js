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
 * onRemove(id), onAdd(file), onFocus(box), onActions(box) }. `look`: { vars, mode, css, origin }.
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
  bar.append(title, badge, menuB, menu);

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

  /** The menu: Refresh, the file's declared actions (with `actions`), Settings, Remove. */
  function drawMenu() {
    menu.replaceChildren();
    item('Refresh', () => post({ type: 'refresh' }));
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
    store.setValue(id, name, value);
    post({ type: 'settingsChanged', settings: { [name]: prefValues(doc, current().values)[name] } });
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
        }
        frame.style.height = `${Math.ceil(Number(m.height) || 0)}px`;
        break;
      case 'setTitle': {
        const text = String(m.title ?? '').trim() || doc.title;
        title.textContent = text;
        frame.title = text;
        store.setTitle(id, text);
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
          el.classList.add('full');
          answer({ type: 'fullSize', on: true });
        }
        break;
      case 'closeFull':
        el.classList.remove('full');
        answer({ type: 'fullSize', on: false });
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
    try {
      const file = await readWidgetFile(w.file);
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
      // Startside's extension (SWA 7.2, environment.people): the runtime reads it from the config.
      ...(p ? { people: p } : {}),
    };
    setAutoRefresh(0);
    told.clear();
    ready = false;
    actionStates = {};
    tokens = new Map();
    unread = null;
    drawBadge();
    el.classList.remove('full');
    frame = document.createElement('iframe');
    frame.setAttribute('sandbox', SANDBOX);
    frame.setAttribute('allow', 'fullscreen; autoplay');
    frame.name = `widget-${id}`;
    frame.title = w.title || doc.title;
    const runtime = { src: `${look.origin}/${doc.format === 'rwa' ? 'rwa/1.0/frame.js' : 'swa/1.0/frame.js'}` };
    frame.srcdoc = buildSrcdoc(doc, config, { ...look, runtime });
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
    destroy() {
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
