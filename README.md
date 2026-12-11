# Widget studio

Where new Startside widgets are made. A widget starts in its author's sandbox and moves through stages from there.

## Stages

- **`essentials/`**: a top category, not a stage: the essential widgets, each as Startside's `main` has it
  (`essentials/weather/`). A widget is one file as it is, a folder of its own once it has more than one.
- **`sandbox/`**: the first stage. Everything in it sits in a folder: a person's (`sandbox/camille/`) or an
  initiative's (`sandbox/simon/`, Simon Willison's tools as widgets). In that folder, a widget that is one file goes as
  it is (`sandbox/camille/day-log.swa.html`), beside Markdown notes if any; once a widget has more than one file (data,
  pictures, a script), it becomes a folder of its own, named after it (`sandbox/camille/day-log/day-log.swa.html` and
  the rest).
- **`drafts/`**: a widget with a draft pull request in Startside, the PR branch's version (`drafts/salon.rwa.html`,
  #114). The PR stays the reference: the copy here follows its latest version, and goes once the PR merges or closes.
  One file as it is, a folder once it has more than one.

## `local/`

A folder for what stays on one machine: the folder is in the repository, what's in it never is (`.gitignore`).

## Getting started

Node 26 (`.nvmrc`), then `npm install`. Trying a widget in a browser needs Playwright's Chrome for Testing once:
`npx playwright-core install chromium`.

## Commands

- `npm run check`: every widget under `sandbox/` validated by its format's own package (`@startside/swa`,
  `@startside/rwa`), and the layout rule above. `npm run check -- <file|folder>` for some only.
- `npm run try -- <file> [options] [steps…]`: the widget opened on its own in a throwaway browser, acted on,
  pictured, its errors reported (`node tools/try-widget.mjs --help` lists every option and step). Pictures go to
  `shots/` (not committed).
- `npm run test-widget -- <file> [options] [steps…]`: the widget's conversation with its host, tested headless in the
  runner (below). `npm start`: the same runner in a browser.
- `node tools/inline-data.mjs <widget> <data.json|data.js>`: data put inside a widget file, so it travels with it.

## The runner

A widget on its own page (`npm run try`) doesn't talk to a host. The runner (`runner/`) is a small dashboard built
from smallside, on the published `@startside/swa` and `@startside/rwa` packages alone (their `host.md`, `host.js`,
`frame.js`): the widget runs in a sandboxed frame in a column, as any host runs it, and every message between the page
and the widget is logged, both ways. One page, two ways in.

**For agents, first**: `npm run test-widget -- <file> [options] [steps…]`, headless (Playwright's Chrome for Testing).
The file is under `sandbox/`, `drafts/` or `local/` (a widget from elsewhere: copy it to `local/`, with what it loads by root
addresses: `/vendor/x.js` is looked for at `local/vendor/x.js`). Each step is printed as it runs, each message under
it as one line (`←` from the widget, `→` to it, `⟳` a new frame); exit 0 when every assertion holds, 1 otherwise.
`--steps=<file>` reads the file, options and steps from a file, one a line; `tools/examples/*.steps` are three.
`node tools/test-widget.mjs --help` says every option and step:

- **Options**: `--features=all|none|<a,b>` (what the page offers beyond the core; all by default, as Startside),
  `--people=me:x,from:y`, `--mode=light|dark`, `--width=<px>` (the column), `--offline` (a request no rule answers is
  refused), `--both` (each picture in light and dark), `--out=<dir>`, `--quiet`.
- **Host events**: `setting:<name>=<value>`, `mode:dark`, `accent:green`, `resize:<px>`, `hidden`, `visible`,
  `tab-switch`, `reload` (a new frame, its memory, storage and settings kept), `people:me:x,from:y|none`,
  `preview:on|off` (as Add content shows it: no `add` feature), `features:<list>`, `answer:<match>[=<text>|=@<file>]`,
  `refuse:<match>[=<error>]`, `hold:<match>`, `refresh`, `action:<id>`, `focus`, `read-all`, `maximize`, `minimize`,
  `escape` (Esc on the page).
- **The widget's own**, as `npm run try`: `click:`, `clicks:`, `force-click:`, `key:`, `type:`, `text:`, `eval:`,
  `eval-file:`, `wait:`, `shot:` (the widget's box, in `shots/test/`).
- **Assertions**: `expect:<selector>` drawn, `expect:<selector>=<text>`, `expect-stored:<key>[=<value>]`,
  `expect-message:<type>`, `expect-no-message:<type>`, `expect-eval:<expression>`, `expect-no-request` (nothing past
  the page's proxy), and always, at the end, no error in the console.

```sh
npm run test-widget -- --steps=tools/examples/day-log.steps
npm run test-widget -- sandbox/camille/day-log.swa.html --offline mode:dark reload expect:.dl-add
```

**For people**: `npm start`, then http://localhost:5197/ (a free port if that one is taken, said on start). Add
content lists `sandbox/` by folder (camille, francois, simon…, widgets in their own folders too), `drafts/` and `local/`; a widget
reloads when its file, or a file beside it, changes. The host panel, on the right, has a button per host event for the
widget last used, the requests held (Answer, Refuse), and the message log. What the page keeps is in the browser's
localStorage (`studio:…`); the widgets' files (`storage.files`) only while the page is open.

How it answers what Startside's own services do: a widget's writes (`fetch` with `POST`) are refused, as by a host
that keeps no keys; `sendTo` and `share` are logged; the reader and the photo window open the item's page in a tab (a
test opens none); a widget maximizes as on Startside (the four corners in its title bar, ▾'s Maximize, a double-click
on its bar, or its own `openFull`: over the page blurred, as wide as its `maximize` and `maximizeWidth` metadata say,
600px without; Esc, the same control or a click beside it to come back); a preview is the `add` feature left out, as Startside's, since `@startside/swa` 1.0.10 has no
`environment.preview`. `node tools/runner-check.mjs` checks the page itself.

- `npm run format`, `npm run format:check`: Prettier.

## Writing a widget

- SWA, the reference format: `node_modules/@startside/swa/swa/1.0/agents.md` (SWA in 60 lines, for agents),
  `quickstart.md` beside it, then the specification, `spec.md` there or https://startside.app/swa/1.0/.
- RWA, for a widget that reads one feed: `node_modules/@startside/rwa/rwa/1.0/spec.md`, or https://startside.app/rwa/1.0/.

## Licence

The studio (the runner, the tools, the checks): MIT (`LICENSE`). Each widget: its own licence, stated in the widget;
the MIT License doesn't cover them.
