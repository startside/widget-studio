// /api/feed: a feed read for a widget (SWA's widget.fetchFeed, RWA's <Feed>), as JSON Feed 1.1, the format widgets read.
// RSS, RDF and Atom are read by rss-parser; a publisher's own JSON Feed is taken as it is.
// Copied from smallside's server/feed.js (December 11, 2026).

import Parser from 'rss-parser';

import { askedUrl, FEED_CACHE, fetchUpstream, refusal } from './proxy.mjs';
import { send } from './send.mjs';

const MAX_ITEMS = 99;

// Media RSS's pictures, which rss-parser leaves out unless asked.
const parser = new Parser({
  customFields: {
    item: [
      ['media:content', 'mediaContent'],
      ['media:thumbnail', 'mediaThumbnail'],
    ],
  },
});

const isoDate = (d) => {
  const t = Date.parse(d ?? '');
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
};

/** An item's picture: Media RSS's, else an image enclosure, else a podcast episode's. */
function imageOf(item) {
  const media = [item.mediaContent, item.mediaThumbnail]
    .flat()
    .map((m) => m?.$)
    .find((m) => m?.url && (!m.medium || m.medium === 'image'));
  if (media) {
    return media.url;
  }
  if (item.enclosure?.type?.startsWith('image/')) {
    return item.enclosure.url;
  }
  return item.itunes?.image;
}

/** An item's categories as text: one with a domain (the Guardian's, the NYT's) is an object, its text in `_`. */
function tagsOf(categories) {
  const tags = (categories ?? []).map((c) => (typeof c === 'string' ? c : c?._)).filter((c) => typeof c === 'string' && c.trim());
  return tags.length ? tags : undefined;
}

/** RSS, RDF or Atom, as JSON Feed 1.1. */
async function fromXml(xml, feedUrl) {
  const feed = await parser.parseString(xml).catch(() => {
    throw new Error('Not a feed: neither RSS, RDF nor Atom');
  });
  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: feed.title,
    home_page_url: feed.link,
    feed_url: feedUrl,
    items: feed.items.map((item) => {
      const audio = /^(audio|video)\//.test(item.enclosure?.type ?? '') ? item.enclosure : null;
      const author = item.creator ?? item.author;
      return {
        id: item.guid ?? item.id ?? item.link,
        url: item.link,
        title: item.title,
        summary: item.contentSnippet,
        content_html: item['content:encoded'] ?? item.content,
        image: imageOf(item),
        date_published: isoDate(item.isoDate ?? item.pubDate),
        authors: author ? [{ name: author }] : undefined,
        tags: tagsOf(item.categories),
        attachments: audio ? [{ url: audio.url, mime_type: audio.type, size_in_bytes: Number(audio.length) || undefined }] : undefined,
      };
    }),
  };
}

/** The feed at `url` as the page gives it to a widget: JSON Feed 1.1, 99 items at most (tools/fixture.mjs --feed too). */
export async function feedOf(url, { dispatcher } = {}) {
  const { type, body } = await fetchUpstream(url, { dispatcher });
  const text = body.toString('utf8');
  let feed;
  if (/json/i.test(type) || text.trimStart().startsWith('{')) {
    feed = JSON.parse(text);
    if (!/jsonfeed\.org\/version\/1/.test(feed?.version) || !Array.isArray(feed.items)) {
      throw new Error('Not a feed: JSON, but not a JSON Feed');
    }
  } else {
    feed = await fromXml(text, url.href);
  }
  return { ...feed, items: feed.items.slice(0, MAX_ITEMS) };
}

export async function handleFeed(req, res, dispatcher) {
  try {
    const feed = await feedOf(askedUrl(req), { dispatcher });
    send(res, 200, 'application/json; charset=utf-8', JSON.stringify(feed), { 'Cache-Control': FEED_CACHE });
  } catch (e) {
    refusal(res, e);
  }
}
