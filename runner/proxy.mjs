// /api/proxy: what a widget's widget.fetch asks of another site, fetched by the server (a frame can't read most sites).
// From smallside's server/proxy.js (December 11, 2026): the internet only, never this machine or its network.

import { lookup } from 'node:dns';

import ipaddr from 'ipaddr.js';
import { Agent, buildConnector, fetch } from 'undici';

import { sendJson } from './send.mjs';

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;
// The app and a contact, in the form MusicBrainz asks for (https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting):
// sites that want a contact find it, and a widget can't set this header itself (widget-studio#8).
export const USER_AGENT = 'startside/0.1 ( contact@startside.app )';

/** A refused request, with the status it's answered with. */
export class Refused extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

/** An address a widget asked for, from the request's `url` parameter: http and https only. */
export function askedUrl(req) {
  const raw = new URL(req.url, 'http://localhost').searchParams.get('url') ?? '';
  try {
    const url = new URL(raw);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return url;
    }
  } catch {
    // not an address
  }
  throw new Refused('Only http and https URLs are allowed', 400);
}

// A widget is someone else's code: through the proxies it reaches the internet, never this machine or its network.
// Checked on each connection, so after DNS and at every redirect.
const LOCAL = 'ESTUDIO_LOCAL';
const isPublic = (address) => ipaddr.process(address).range() === 'unicast';
const notPublic = (host) => Object.assign(new Error(`${host} is on this machine or its network`), { code: LOCAL });

function publicLookup(hostname, options, callback) {
  lookup(hostname, options, (err, address, family) => {
    if (err) {
      return callback(err);
    }
    const all = Array.isArray(address) ? address : [{ address, family }];
    if (!all.every((a) => isPublic(a.address))) {
      return callback(notPublic(hostname));
    }
    callback(null, address, family);
  });
}

const connect = buildConnector({ lookup: publicLookup });
const PUBLIC_ONLY = new Agent({
  connect(opts, callback) {
    // An address written as an IP isn't looked up.
    const host = opts.hostname.replace(/^\[|\]$/g, '');
    if (ipaddr.isValid(host) && !isPublic(host)) {
      return callback(notPublic(host), null);
    }
    connect(opts, callback);
  },
});
const ANYWHERE = new Agent();

/** The agent the proxies fetch with: the internet only, unless a test asks for its own local server. */
export const upstreamAgent = ({ allowLocal = false } = {}) => (allowLocal ? ANYWHERE : PUBLIC_ONLY);

// The browser caches what the proxies answer: a feed 5 minutes (SWA 8.4), anything else a minute.
export const FEED_CACHE = 'private, max-age=300';
const PROXY_CACHE = 'private, max-age=60';

/** The upstream's body and type; a Refused with the message to show when it fails, times out or is too large. */
export async function fetchUpstream(url, { dispatcher = PUBLIC_ONLY } = {}) {
  let r;
  try {
    r = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS), dispatcher });
  } catch (e) {
    if (e?.cause?.code === LOCAL) {
      throw new Refused(`Not allowed: ${e.cause.message}`, 403);
    }
    throw new Refused(e?.name === 'TimeoutError' ? `${url.host} timed out` : `Could not reach ${url.host}`);
  }
  if (!r.ok) {
    await r.body?.cancel();
    throw new Refused(`HTTP ${r.status}`);
  }
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of r.body ?? []) {
      size += chunk.length;
      if (size > MAX_BYTES) {
        throw new Refused('The answer is too large');
      }
      chunks.push(chunk);
    }
  } catch (e) {
    throw e instanceof Refused ? e : new Refused(e?.name === 'TimeoutError' ? `${url.host} timed out` : String(e?.message ?? e));
  }
  return { type: r.headers.get('content-type') ?? 'application/octet-stream', body: Buffer.concat(chunks) };
}

export const refusal = (res, e) => sendJson(res, e instanceof Refused ? e.status : 502, { error: e instanceof Error ? e.message : String(e) });

export async function handleProxy(req, res, dispatcher) {
  try {
    const { type, body } = await fetchUpstream(askedUrl(req), { dispatcher });
    // Read by the page as data only: never run as a page of this origin, whatever the upstream says it is.
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': PROXY_CACHE,
      'Content-Security-Policy': "sandbox; default-src 'none'",
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(body);
  } catch (e) {
    refusal(res, e);
  }
}
