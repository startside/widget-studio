// A widget's requests (widget.fetch, fetchFeed, fetchImage), answered by the page: through the server's proxies, or, as
// a test or a person chooses, answered with a given body, refused, or held until one of those. A rule matches a request
// whose address contains its `match` ("" matches all); the newest rule that matches decides.

import { short } from './gist.js';

/** An http or https address, resolved against `base`, or null. */
export function webUrl(raw, base) {
  try {
    const url = new URL(String(raw), base);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

async function answerOf(res) {
  if (res.ok) {
    return res;
  }
  const body = await res.json().catch(() => ({}));
  throw new Error(body.error || `HTTP ${res.status}`);
}

/** The body given for a request of that kind: a feed's JSON read, a picture's address as it is. */
function given(kind, body, url) {
  if (kind === 'jsonfeed') {
    return JSON.parse(body);
  }
  return kind === 'image' && !body ? url.href : body;
}

/**
 * `offline`: a request no rule matches is refused rather than sent to the proxy. `changed()` is called when the held
 * requests change; `note(line)` says what a rule did.
 */
export function createRequests({ offline = false, changed = () => {}, note = () => {} } = {}) {
  const rules = [];
  const held = [];

  const ruleFor = (href) => rules.findLast((r) => href.includes(r.match));

  async function viaProxy(kind, url) {
    if (kind === 'text' || kind === 'json') {
      return (await answerOf(await fetch(`/api/proxy?url=${encodeURIComponent(url.href)}`))).text();
    }
    if (kind === 'jsonfeed') {
      return (await answerOf(await fetch(`/api/feed?url=${encodeURIComponent(url.href)}`))).json();
    }
    if (kind === 'image') {
      // The address itself: the frame loads the picture (host.md).
      return url.href;
    }
    throw new Error(`Unsupported request kind: ${kind}`);
  }

  function decide(rule, kind, url) {
    if (rule.act === 'refuse') {
      note(`refused ${short(url.href, 60)}: ${rule.error}`);
      return Promise.reject(Object.assign(new Error(rule.error), { name: rule.name }));
    }
    if (rule.body !== undefined) {
      note(`answered ${short(url.href, 60)} with ${short(rule.body, 40)}`);
      return Promise.resolve(given(kind, rule.body, url));
    }
    return viaProxy(kind, url);
  }

  return {
    /** The answer to a widget's request, or a rejection with the error to give it. */
    request(kind, raw, base) {
      const url = webUrl(raw, base);
      if (!url) {
        return Promise.reject(new Error('Only http and https URLs are allowed'));
      }
      if (url.origin === location.origin) {
        return Promise.reject(new Error('Sandboxed widgets cannot request the page’s own addresses'));
      }
      if (!['text', 'json', 'jsonfeed', 'image'].includes(kind)) {
        return Promise.reject(new Error(`Unsupported request kind: ${kind}`));
      }
      const rule = ruleFor(url.href);
      if (rule?.act === 'hold') {
        note(`held ${short(url.href, 60)}`);
        return new Promise((resolve, reject) => {
          held.push({ kind, url, resolve, reject });
          changed();
        });
      }
      if (rule) {
        return decide(rule, kind, url);
      }
      return offline ? Promise.reject(new Error('Offline: no rule answers this request (test-widget --offline)')) : viaProxy(kind, url);
    },
    /**
     * A rule, newest first: `{ match, act: 'answer', body? }` (no body: through the proxy), `{ match, act: 'refuse',
     * error, name? }`, `{ match, act: 'hold' }`. An answer or a refusal releases the held requests it matches.
     */
    add(rule) {
      rules.push(rule);
      if (rule.act !== 'hold') {
        for (const h of held.filter((x) => x.url.href.includes(rule.match))) {
          held.splice(held.indexOf(h), 1);
          decide(rule, h.kind, h.url).then(h.resolve, h.reject);
        }
        changed();
      }
    },
    /** Rules given up, the held requests still held (a person's "Hold requests" unticked releases them through the proxy). */
    clear() {
      rules.length = 0;
    },
    held: () => held.map((h) => h.url.href),
    /** One held request answered (through the proxy) or refused, by its place in `held()`. */
    release(i, refuse) {
      const h = held.splice(i, 1)[0];
      if (h) {
        decide(refuse ? { act: 'refuse', error: 'Refused in the runner' } : { act: 'answer' }, h.kind, h.url).then(h.resolve, h.reject);
        changed();
      }
    },
  };
}
