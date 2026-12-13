// What a test answers a widget's request with: a text given in the step, or a file from disk (`@file`), ready both for
// the page (a request through the host: widget.fetch, fetchFeed, fetchImage) and for the browser (a request the widget's
// frame sends itself: an <img>, its own fetch). Mika, December 13, 2026 (widget-studio#1: a rule reached the host's
// requests only, so a cover the frame loaded itself went to the real site in an --offline run).
//
//   import { answerOf, typeOf } from './lib/answers.mjs';
//   answerOf('@fixtures/cover.jpg', find)   { label, body, image, bytes, type }: `body` the text (a text file), `image`
//                                           a data: address (a picture, for fetchImage), `bytes` and `type` for the
//                                           browser; `find(path)` resolves the path
//   answerOf('{"ok":true}')                 the text itself, typed JSON when it parses
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

const TYPES = {
  '.json': 'application/json',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.html': 'text/html',
  '.xml': 'application/xml',
  '.rss': 'application/rss+xml',
  '.atom': 'application/atom+xml',
  '.txt': 'text/plain',
  '.csv': 'text/csv',
  '.md': 'text/markdown',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

/** A file's type from its extension (application/octet-stream when unknown). */
export const typeOf = (path) => TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream';

const isText = (type) => /^text\/|json|xml|javascript|svg/.test(type);

/** The answer for `value` (a text, or `@path`); undefined for none (the request goes through the proxy, for real). */
export function answerOf(value, find = (p) => p) {
  if (value === undefined) {
    return undefined;
  }
  if (!value.startsWith('@')) {
    let type = 'text/plain';
    try {
      JSON.parse(value);
      type = 'application/json';
    } catch {
      // a text
    }
    return { label: value, body: value, bytes: Buffer.from(value), type };
  }
  const path = find(value.slice(1));
  const bytes = readFileSync(path);
  const type = typeOf(path);
  return {
    label: `@${value.slice(1)}`,
    // A picture's bytes as text would be noise: the page's fetch gets its text only for a text file.
    body: isText(type) ? bytes.toString('utf8') : '',
    ...(type.startsWith('image/') ? { image: `data:${type};base64,${bytes.toString('base64')}` } : {}),
    bytes,
    type,
  };
}
