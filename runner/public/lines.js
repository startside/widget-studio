// The widget file's own lines (SWA 7.15): where a place in the frame's document is in the file it was written from.
//
// A frame runs a document the packages' host.js writes (`buildSrcdoc`): the file's inline scripts are in it, each
// whole, after the frame's own lines. An error there is told by the browser as `about:srcdoc:<line>:<column>`. This
// finds each script in both texts, and says the place again in the file's. No browser is needed:
// tools/checks/lines.test.mjs.

const START = '<script>__startside.start();</script>';
const ATTACH = '<script>__startside.attachBody();</script>';
/** Where the runner serves the packages' runtimes (server.mjs, PACKAGES). */
const RUNTIME = /^\/(swa|rwa)\/1\.0\//;
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const lineAt = (text, index) => {
  let line = 1;
  let last = -1;
  for (let at = text.indexOf('\n'); at !== -1 && at < index; at = text.indexOf('\n', at + 1)) {
    line++;
    last = at;
  }
  return { line, col: index - last };
};

/**
 * @param {object} given
 * @param {string} given.text The widget file's text.
 * @param {string} given.html The frame's document, as it is loaded (with anything the bench added).
 * @param {{ scripts: ({ src: string } | { code: string })[] }} given.doc The file as host.js read it (`parseWidget`).
 * @param {string} given.name The file's name, as an error should say it.
 * @param {string} [given.base] The address of the file's folder: a script beside the file is named by its path there.
 * @param {string} [given.origin] The page's origin, where the runtime's files are.
 */
export function createLines({ text, html, doc, name, base = '', origin = '' }) {
  // A place as the browser writes it: an address, a line, a column, then the end of the place.
  // `about:srcdoc:12:5`, `http://localhost:5197/files/…/beside.js:3:9`, and for RWA's JSX, which its runtime runs under
  // the file's own name with its lines kept (RWA 15.1), `name.rwa.html:16:17`.
  const PLACE = new RegExp(`(about:srcdoc|https?://[^\\s()]+?|${escaped(name)}):(\\d+)(?::(\\d+))?(?=[\\s)]|$)`, 'gm');
  // The browser reads a file's line ends as one kind; so do the lines counted here.
  const file = text.replace(/\r\n?/g, '\n');
  const fileLines = file.split('\n');
  /** @type {{ htmlLine: number, htmlCol: number, fileLine: number, fileCol: number, lines: number }[]} */
  const scripts = [];
  // The file's scripts are written between two lines of the frame's own, the inline ones in the file's order. Neither
  // line can be inside a script (host.js escapes `</script` there), so the last of each is the real one.
  const end = html.lastIndexOf(START);
  let inHtml = end === -1 ? -1 : html.lastIndexOf(ATTACH, end);
  let inFile = 0;
  for (const script of inHtml === -1 ? [] : doc.scripts) {
    if (!('code' in script)) {
      continue;
    }
    const written = `<script>${script.code.replace(/<\/(script)/gi, '<\\/$1')}</script>`;
    const at = html.indexOf(written, inHtml);
    const from = file.indexOf(script.code, inFile);
    if (at === -1 || at > end) {
      continue;
    }
    inHtml = at + written.length;
    if (from === -1) {
      continue;
    }
    inFile = from + script.code.length;
    const there = lineAt(html, at + '<script>'.length);
    const here = lineAt(file, from);
    scripts.push({ htmlLine: there.line, htmlCol: there.col, fileLine: here.line, fileCol: here.col, lines: script.code.split('\n').length });
  }

  const excerpt = (line) => (fileLines[line - 1] ?? '').trim().slice(0, 160);
  let around = '';
  try {
    around = base ? new URL(base).origin : '';
  } catch {
    // No folder that has an address: nothing is named from its root.
  }

  /**
   * A place the browser names, as a place a person can open.
   * @param {string} url `about:srcdoc` (the frame's document), or a script's address.
   * @param {number} line From 1.
   * @param {number} [col] From 1.
   * @returns {{ file: string, line: number, col?: number, own: boolean, excerpt?: string }} `own`: a line of the
   *   widget's file, or of a file beside it. Otherwise `file` says what the place is in (the runtime, the frame's
   *   document outside the file's scripts, a file by its root address, another site).
   */
  function locate(url, line, col) {
    const place = (fileName, own, more = {}) => ({ file: fileName, line, ...(col ? { col } : {}), own, ...more });
    if (url === name) {
      return place(name, true, { excerpt: excerpt(line) });
    }
    if (url === 'about:srcdoc' || url === '') {
      const script = scripts.find((s) => line >= s.htmlLine && line < s.htmlLine + s.lines);
      if (!script) {
        return place('the frame’s document', false);
      }
      const fileLine = script.fileLine + (line - script.htmlLine);
      const fileCol = col ? (line === script.htmlLine ? col - script.htmlCol + script.fileCol : col) : undefined;
      return { file: name, line: fileLine, ...(fileCol ? { col: fileCol } : {}), own: true, excerpt: excerpt(fileLine) };
    }
    if (base && url.startsWith(base)) {
      let path = url.slice(base.length).split(/[?#]/)[0];
      try {
        path = decodeURIComponent(path);
      } catch {
        // Named as it is.
      }
      return place(path, true);
    }
    if (origin && url.startsWith(`${origin}/`) && RUNTIME.test(url.slice(origin.length))) {
      return place(`${url.split('/').pop()} (the runtime)`, false);
    }
    // A file the widget names from the root, outside its folder (/vendor/…): by its path there, as the widget wrote it.
    if (around && url.startsWith(`${around}/`)) {
      return place(url.slice(around.length).split(/[?#]/)[0], false);
    }
    return place(url, false);
  }

  /** An address as a person would name the file: its path beside the widget, the runtime's name, else itself. */
  const named = (url) => locate(url, 0).file;

  const said = (place) => `${place.file}:${place.line}${place.col ? `:${place.col}` : ''}`;

  /** A place as PLACE found it. Under the file's own name it is compiled JSX: its line is the file's, its column isn't. */
  const found = (url, line, col) => locate(url, Number(line), col && url !== name ? Number(col) : undefined);

  /** Every place of a stack that is the widget's own (its file, or a file beside it), in the stack's order. */
  function own(stack) {
    return [...String(stack).matchAll(PLACE)].map(([, url, line, col]) => found(url, line, col)).filter((place) => place.own);
  }

  return {
    locate,
    excerpt,
    said,
    own,
    /** A stack, or any text holding places as the browser writes them, with each place said in the file's lines. */
    rewrite: (stack) => String(stack).replace(PLACE, (_all, url, line, col) => said(found(url, line, col))),
    /** The first place of a stack that is the widget's own, or null. */
    first: (stack) => own(stack)[0] ?? null,
    named,
    scripts,
  };
}
