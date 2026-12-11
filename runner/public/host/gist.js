// A message between the page and a widget's frame in one readable line: its type, then the gist of each field (a long
// text cut, bytes counted), `instance` left out (every message carries it).

const MAX = 70;

const cut = (s, n = MAX) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** One value, short. */
export function short(v, n = MAX) {
  if (v === null || v === undefined || typeof v === 'number' || typeof v === 'boolean') {
    return String(v);
  }
  if (typeof v === 'string') {
    return v.length > n ? `${JSON.stringify(cut(v, n))} (${v.length} chars)` : JSON.stringify(v);
  }
  if (v instanceof ArrayBuffer) {
    return `<${v.byteLength} bytes>`;
  }
  if (typeof Blob !== 'undefined' && v instanceof Blob) {
    return `<${v.type || 'blob'}, ${v.size} bytes>`;
  }
  try {
    return cut(JSON.stringify(v), n);
  } catch {
    return Object.prototype.toString.call(v);
  }
}

/** `type field=value …`, the fields in the message's order. */
export function gist(msg) {
  if (!msg || typeof msg !== 'object') {
    return short(msg);
  }
  const fields = Object.entries(msg)
    .filter(([k, v]) => k !== 'type' && k !== 'instance' && v !== undefined)
    .map(([k, v]) => `${k}=${short(v, k === 'data' || k === 'settings' ? 50 : MAX)}`);
  return [String(msg.type), ...fields].join(' ');
}
