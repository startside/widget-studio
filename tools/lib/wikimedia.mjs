// Wikimedia's APIs (Commons, Wikisource), asked politely: one request at a time, a gap between them, a wait when the
// site says so, the project's User-Agent (Lou, November 21, 2026; item 3 of research/tools-refactoring.md: three
// versions of the same wait, only one of which survived a network drop).
//
//   import { pacer, apiUrl, decodeEntities, USER_AGENT } from './lib/wikimedia.mjs';
//   const get = pacer({ name: 'Commons', gap: 2000, wait: 20, attempts: 6 });
//   const j = await get(apiUrl('commons.wikimedia.org', { action: 'query', … }));
//     gap       ms between two requests of this pacer
//     wait      seconds waited on a refusal, times the attempt (1, 2, 3…), unless the answer's Retry-After says
//     attempts  then it gives up (throws)
//   A refusal: a 429, a 5xx, a "maxlag" error, an answer that isn't JSON (Wikisource's plain-text "too many requests"),
//   or the network dropping. Any other HTTP error throws at once. Waits are said on stderr.
//   apiUrl(host, params)   https://<host>/w/api.php?… with format=json, formatversion=2, maxlag=5
//   decodeEntities(s)      &amp; &lt; &gt; &quot; &apos; &#39; &nbsp; and numeric entities, as text
// Used by commons-audio.mjs and wikisource-poem.mjs. build-friedrich.mjs keeps its own get() (it also fetches files
// and hands back a refused response): not moved yet.
export const USER_AGENT = 'startside/0.1';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export const apiUrl = (host, params) => `https://${host}/w/api.php?` + new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params });

/** A paced JSON getter: one request at a time, `gap` ms apart, refusals waited out. */
export function pacer({ name, gap = 2000, wait = 20, attempts = 6 }) {
  let last = 0;
  return async function get(url) {
    for (let attempt = 0; attempt < attempts; attempt++) {
      await pause(Math.max(0, last + gap - Date.now()));
      last = Date.now();
      const later = wait * (attempt + 1);
      let r;
      try {
        r = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      } catch (e) {
        console.error(`  (${name}: network ${e.cause?.code ?? e.message}; trying again in ${later}s)`);
        await pause(later * 1000);
        continue;
      }
      if (r.ok) {
        try {
          const j = JSON.parse(await r.text());
          if (j.error?.code !== 'maxlag') {
            return j;
          }
        } catch {
          // Not JSON: a "too many requests" page.
        }
      } else if (r.status !== 429 && r.status < 500) {
        throw new Error(`${name}: HTTP ${r.status}`);
      }
      const seconds = Number(r.headers.get('retry-after')) || later;
      console.error(`  (${name} asks to wait; ${seconds}s)`);
      await pause(seconds * 1000);
    }
    throw new Error(`${name} kept refusing; try again later`);
  };
}

/** HTML entities decoded (no tags removed). */
export const decodeEntities = (s) =>
  s
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
