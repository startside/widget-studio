// The bench's ears inside a widget's frame: a script report.js writes first in the frame's document, on a person's bench
// only (a test's page doesn't have it).
//
// A frame of no origin is closed to its page: its console, its errors and what it loads itself can only be told from
// inside. This tells them to the page in batches, as { type: 'studio:tap', load, entries, dropped }, and is made not to
// show: its element leaves the document as it runs, the console's functions are wrapped in proxies (same name, same
// text), nothing else is replaced (the frame's `fetch` is timed by the browser, never wrapped), and the page never
// sends it a message.
//
// Nothing here is trusted by the page: a widget can say the same things itself, and only fills its own report.

/** Runs in the frame, as text: it may use nothing of this module. */
function tap(load) {
  document.currentScript.remove();
  const host = window.parent;
  const post = host.postMessage.bind(host);
  const later = window.setTimeout.bind(window);
  const apply = Reflect.apply;
  const now = () => performance.timeOrigin + performance.now();
  const BATCH = 200; // entries told at once; the rest of a burst is counted, not told
  const LONGEST = 2000; // characters of one entry's text

  let queue = [];
  let dropped = 0;
  let waiting = false;
  const flush = () => {
    waiting = false;
    const entries = queue;
    const missed = dropped;
    queue = [];
    dropped = 0;
    post({ type: 'studio:tap', load, entries, dropped: missed }, '*');
  };
  const tell = (entry) => {
    if (queue.length >= BATCH) {
      dropped++;
    } else {
      queue.push({ at: now(), ...entry });
    }
    if (!waiting) {
      waiting = true;
      later(flush, 50);
    }
  };
  const cut = (text, max = LONGEST) => (text.length > max ? `${text.slice(0, max)}…` : text);

  /** A value as a console shows it, in one short string: a few keys, two levels, and no getter or toJSON of it run. */
  const show = (value, depth = 0) => {
    try {
      if (typeof value === 'string') {
        return depth ? JSON.stringify(cut(value, 100)) : cut(value);
      }
      if (typeof value === 'function') {
        return `function ${value.name || ''}()`;
      }
      if (value === null || typeof value !== 'object') {
        return typeof value === 'bigint' ? `${value}n` : String(value);
      }
      if (value instanceof Error) {
        const stack = String(value.stack || '');
        return cut(stack.includes(value.message) ? stack : `${value.name}: ${value.message}\n${stack}`);
      }
      if (value instanceof Element) {
        return `<${value.localName}${value.id ? `#${value.id}` : ''}>`;
      }
      if (value instanceof Date) {
        return String(value);
      }
      if (value instanceof Map || value instanceof Set) {
        return `${value instanceof Map ? 'Map' : 'Set'}(${value.size})`;
      }
      // A long list's first items only, never its every key read.
      const list = Array.isArray(value) || (ArrayBuffer.isView(value) && 'length' in value);
      const kind = Array.isArray(value) ? '' : Object.prototype.toString.call(value).slice(8, -1);
      if (depth > 1) {
        return list ? `[${value.length}]` : `{…}`;
      }
      const keys = list ? Array.from({ length: Math.min(20, value.length) }, (_, i) => String(i)) : Object.keys(value);
      const some = keys.slice(0, 20).map((key) => {
        const own = Object.getOwnPropertyDescriptor(value, key);
        const said = own && 'value' in own ? show(own.value, depth + 1) : own ? '(…)' : '(empty)';
        return list ? said : `${key}: ${said}`;
      });
      const all = list ? value.length : keys.length;
      if (all > some.length) {
        some.push(`… ${all - some.length} more`);
      }
      return cut(`${kind && kind !== 'Object' ? `${kind} ` : ''}${list ? '[' : '{'}${some.join(', ')}${list ? ']' : '}'}`);
    } catch {
      return '(a value that can’t be shown)';
    }
  };
  /** A line's values, its %s, %d and %c read as the console reads them. */
  const line = (values) => {
    const rest = [...values];
    let first = '';
    if (typeof rest[0] === 'string') {
      first = cut(rest.shift()).replace(/%[sdifoOc%]/g, (mark) => {
        if (mark === '%%') {
          return '%';
        }
        if (!rest.length) {
          return mark;
        }
        const value = rest.shift();
        return mark === '%c' ? '' : show(value);
      });
    }
    return cut([...(first ? [first] : []), ...rest.slice(0, 50).map((v) => show(v))].join(' '));
  };

  // The console: each line, its level, and the line of code that wrote it.
  const LEVELS = {
    debug: 'debug',
    log: 'log',
    info: 'info',
    warn: 'warn',
    error: 'error',
    dir: 'log',
    table: 'log',
    trace: 'log',
    group: 'log',
    assert: 'error',
  };
  for (const [name, level] of Object.entries(LEVELS)) {
    if (typeof console[name] !== 'function') {
      continue;
    }
    console[name] = new Proxy(console[name], {
      apply(real, self, values) {
        try {
          if (name !== 'assert') {
            tell({ kind: 'console', level, text: line(values), stack: cut(String(new Error().stack || '')) });
          } else if (!values[0]) {
            tell({ kind: 'console', level, text: `Assertion failed: ${line(values.slice(1))}`, stack: cut(String(new Error().stack || '')) });
          }
        } catch {
          // Not told; the line is still written below.
        }
        return apply(real, self, values);
      },
    });
  }

  // What a script threw and nobody caught, and a file the document names that did not load.
  window.addEventListener(
    'error',
    (event) => {
      if (event instanceof ErrorEvent) {
        tell({
          kind: 'error',
          text: cut(String(event.message)),
          url: String(event.filename || ''),
          line: event.lineno || 0,
          col: event.colno || 0,
          stack: cut(String(event.error?.stack || '')),
        });
      } else if (event.target instanceof Element) {
        const el = event.target;
        tell({
          kind: 'unloaded',
          tag: el.localName,
          rel: String(el.getAttribute('rel') || '').slice(0, 100),
          url: String(el.currentSrc || el.src || el.href || '').slice(0, LONGEST),
        });
      }
    },
    true,
  );
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    tell({
      kind: 'rejection',
      text: reason instanceof Error ? cut(`${reason.name}: ${reason.message}`) : show(reason),
      stack: reason instanceof Error ? cut(String(reason.stack || '')) : '',
    });
  });
  // What the frame's own policy refused (host.md: `connect-src https:`).
  document.addEventListener('securitypolicyviolation', (event) => {
    tell({ kind: 'blocked', directive: String(event.effectiveDirective), url: String(event.blockedURI).slice(0, LONGEST) });
  });

  // The frame's own requests (its scripts, styles, pictures, sound, its own fetch), as the browser timed them: told as
  // each ends.
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        tell({
          kind: 'loaded',
          at: performance.timeOrigin + entry.startTime,
          as: entry.initiatorType,
          url: entry.name.slice(0, LONGEST),
          ms: entry.duration,
          status: entry.responseStatus || 0,
        });
      }
    }).observe({ type: 'resource', buffered: true });
  } catch {
    // A browser without it: the report has fewer requests.
  }
}

/** The script's element, for the frame's document of that load. */
export const tapScript = (load) => `<script>(${tap})(${Number(load)});\n//# sourceURL=studio-tap.js</script>\n`;
