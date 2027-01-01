// An error's place, said in the widget file's own lines (runner/public/lines.js), without a browser.
//
//   node --test tools/checks/lines.test.mjs     (tools/runner-check.mjs runs it first)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildSrcdoc } from '@startside/rwa/rwa/1.0/host.js';

import { createLines } from '../../runner/public/lines.js';

// A widget file, and the file as host.js reads it in a browser (`parseWidget`, which needs a DOMParser): its scripts
// in the file's order, each with its text as it is between its tags.
const HEAD = "\n      // The head's script.\n      console.info('from the head');\n    ";
const BODY = "\n      widget.addEventListener('load', () => {\n        const text = '</script>';\n        boom('here');\n      });\n    ";
const LAST = "console.log('one line'); later();";
const FILE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <script src="https://startside.app/swa/1.0/runtime.js"></script>
    <title>Lines</title>
    <script>${HEAD}</script>
    <script src="beside.js"></script>
  </head>
  <body>
    <p>Text</p>
    <script>${BODY}</script>
    <p>More</p> <script>${LAST}</script>
  </body>
</html>
`;
const ORIGIN = 'http://localhost:5197';
const BASE = `${ORIGIN}/files/sandbox/lou/`;
const FRAME = `${ORIGIN}/swa/1.0/frame.js`;
const DOC = {
  url: `${BASE}lines.swa.html`,
  format: 'swa',
  title: 'Lines',
  icon: null,
  metas: {},
  preferences: [],
  actions: [],
  styles: ['.x { color: red; }\n.y { color: blue; }'],
  stylesheets: [],
  scripts: [{ code: HEAD }, { src: `${BASE}beside.js` }, { code: BODY }, { code: LAST }],
  body: '<p>Text</p>\n    \n    <p>More</p> \n  ',
};
const written = (doc = DOC, added = '') =>
  buildSrcdoc(
    doc,
    { instance: 'i', settings: {}, features: [] },
    { mode: 'light', vars: { '--text': '#000' }, css: 'body { margin: 0 }\n.xwa-body { padding: 8px }', runtime: { src: FRAME }, origin: ORIGIN },
  ).replace('<meta charset="utf-8">\n', (meta) => meta + added);
const linesOf = (html, file = FILE, doc = DOC) => createLines({ text: file, html, doc, name: 'lines.swa.html', base: BASE, origin: ORIGIN });
/** Where a piece of text is in a text, as a browser says it: line and column from 1. */
const at = (text, piece) => {
  const index = text.indexOf(piece);
  assert.ok(index >= 0, piece);
  const before = text.slice(0, index).split('\n');
  return { line: before.length, col: before.at(-1).length + 1 };
};

test('a place in the frame’s document is said in the file’s lines: every inline script, wherever the file has it', () => {
  const html = written();
  const lines = linesOf(html);
  assert.equal(lines.scripts.length, 3);
  for (const piece of ["console.info('from the head')", "boom('here')", "const text = '<"]) {
    const there = at(html, piece);
    const here = at(FILE, piece);
    assert.notEqual(there.line, here.line, 'the document’s lines are not the file’s');
    assert.deepEqual(lines.locate('about:srcdoc', there.line, there.col), {
      file: 'lines.swa.html',
      line: here.line,
      col: here.col,
      own: true,
      excerpt: FILE.split('\n')[here.line - 1].trim(),
    });
  }
  assert.equal(lines.locate('about:srcdoc', at(html, "boom('here')").line).excerpt, "boom('here');");
});

test('a script on one line of the file, after other things on that line, keeps its columns', () => {
  const html = written();
  const there = at(html, 'later()');
  const here = at(FILE, 'later()');
  assert.deepEqual(linesOf(html).locate('about:srcdoc', there.line, there.col), {
    file: 'lines.swa.html',
    line: here.line,
    col: here.col,
    own: true,
    excerpt: `<p>More</p> <script>${LAST}</script>`,
  });
});

test('what the bench adds to the document moves the lines, and they are still found', () => {
  const html = written(DOC, '<script>\n// a tap\n// of\n// several lines\n</script>\n');
  const there = at(html, "boom('here')");
  assert.equal(there.line, at(written(), "boom('here')").line + 5);
  assert.equal(linesOf(html).locate('about:srcdoc', there.line, there.col).line, at(FILE, "boom('here')").line);
});

test('a file saved with Windows line ends has the same lines', () => {
  const html = written();
  const there = at(html, "boom('here')");
  assert.equal(linesOf(html, FILE.replace(/\n/g, '\r\n')).locate('about:srcdoc', there.line, there.col).line, at(FILE, "boom('here')").line);
});

test('a place that is none of the file’s is named for what it is', () => {
  const lines = linesOf(written());
  assert.deepEqual(lines.locate('about:srcdoc', 2, 1), { file: 'the frame’s document', line: 2, col: 1, own: false });
  assert.deepEqual(lines.locate(`${BASE}beside.js`, 3, 9), { file: 'beside.js', line: 3, col: 9, own: true });
  assert.deepEqual(lines.locate(`${BASE}sub/a%20b.js?v=2`, 1, 1), { file: 'sub/a b.js', line: 1, col: 1, own: true });
  assert.deepEqual(lines.locate(FRAME, 4, 19438), { file: 'frame.js (the runtime)', line: 4, col: 19438, own: false });
  assert.deepEqual(lines.locate('https://cdn.example/lib.js', 1, 5), { file: 'https://cdn.example/lib.js', line: 1, col: 5, own: false });
  // A root address, outside the folder: by its path, and not the widget's own.
  assert.deepEqual(lines.locate(`${ORIGIN}/vendor/player.js?v=2`, 3, 9), { file: '/vendor/player.js', line: 3, col: 9, own: false });
  assert.equal(lines.named(`${BASE}icons/a.svg`), 'icons/a.svg');
  assert.equal(lines.named('https://example.com/feed.xml'), 'https://example.com/feed.xml');
});

test('a stack is said again in the file’s lines, each place whole, the port of an address not taken for a line', () => {
  const html = written();
  const lines = linesOf(html);
  const there = at(html, "boom('here')");
  const here = at(FILE, "boom('here')");
  const stack = [
    'ReferenceError: boom is not defined',
    `    at EventTarget.<anonymous> (about:srcdoc:${there.line}:${there.col})`,
    `    at window.besideThrows (${BASE}beside.js:3:9)`,
    `    at s.wrapped (${FRAME}:4:19438)`,
    '    at about:srcdoc:2:21',
  ].join('\n');
  assert.equal(
    lines.rewrite(stack),
    [
      'ReferenceError: boom is not defined',
      `    at EventTarget.<anonymous> (lines.swa.html:${here.line}:${here.col})`,
      '    at window.besideThrows (beside.js:3:9)',
      '    at s.wrapped (frame.js (the runtime):4:19438)',
      '    at the frame’s document:2:21',
    ].join('\n'),
  );
  assert.deepEqual(lines.first(stack), { file: 'lines.swa.html', line: here.line, col: here.col, own: true, excerpt: "boom('here');" });
  assert.deepEqual(
    lines.own(stack).map((p) => p.file),
    ['lines.swa.html', 'beside.js'],
  );
  assert.equal(lines.first(`    at s.wrapped (${FRAME}:4:19438)`), null, 'the runtime’s lines are not the widget’s');
  assert.equal(lines.rewrite(`see ${ORIGIN}/ and https://example.com:8443/x`), `see ${ORIGIN}/ and https://example.com:8443/x`);
});

test('RWA’s JSX runs under the file’s own name with its lines kept: such a place is the file’s, without the compiled column', () => {
  const lines = linesOf(written());
  const here = at(FILE, "boom('here')");
  assert.deepEqual(lines.first(`    at press (lines.swa.html:${here.line}:7)`), {
    file: 'lines.swa.html',
    line: here.line,
    own: true,
    excerpt: "boom('here');",
  });
  assert.equal(lines.first('at press (other.swa.html:16:17)'), null);
});

test('a document that isn’t laid out as expected breaks nothing: its places stay the document’s', () => {
  const lines = createLines({ text: FILE, html: '<html><script>boom()</script></html>', doc: DOC, name: 'lines.swa.html' });
  assert.deepEqual(lines.scripts, []);
  assert.deepEqual(lines.locate('about:srcdoc', 1, 15), { file: 'the frame’s document', line: 1, col: 15, own: false });
  // A script the file doesn't hold as host.js read it (the reading changed its text): the others are still found.
  const odd = { ...DOC, scripts: [{ code: 'not in the file' }, { code: BODY }] };
  const html = written(odd);
  const there = at(html, "boom('here')");
  assert.equal(linesOf(html, FILE, odd).locate('about:srcdoc', there.line, there.col).line, at(FILE, "boom('here')").line);
});
