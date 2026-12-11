# Notes for agents

The widget studio: where new Startside widgets are made, apart from Startside's own repository (`../widget`). The
README is for people (what the studio is, how to start); this file is what an agent needs to work here.

## Setup

Node 26 (`.nvmrc`), then `npm install` (it also turns on the `commit-msg` hook). `npm run try` and
`npm run test-widget` need Playwright's Chrome for Testing once: `npx playwright-core install chromium`.

## Where a widget goes

- **`essentials/`**: a top category, not a stage: the essential widgets as Startside's `main` has them
  (`essentials/weather/`). One file as it is, a folder of its own once it has more than one.
- **`sandbox/`**: the first stage.
- **`drafts/`**: a widget with a draft pull request in Startside, the PR branch's version (`drafts/salon.rwa.html`,
  #114). The PR stays the reference: the copy here follows its latest version, and goes once the PR merges or closes.
  One file as it is, a folder once it has more than one.
- **`local/`**: what stays on one machine: the folder is in the repository, what's in it never is (`.gitignore`). A
  widget from elsewhere is tried from here.
- **Everything in the sandbox sits in a folder**, a person's (`sandbox/camille/`) or an initiative's (`sandbox/simon/`):
  never a file loose in `sandbox/` itself. Never write in someone else's folder unasked.
- **One file, or one folder**: in that folder, a widget that is one file sits as it is; the moment it has a second
  file (data, a picture, a script, a review), it becomes a folder named after it, the widget file inside. Markdown
  notes about the folder's widgets may sit beside them. `npm run check` refuses anything else loose.
- The stages after the sandbox aren't set yet: don't invent one; ask.

## The format

- **SWA is the reference format**: a new widget is SWA unless there's a reason. RWA for a widget that reads one feed.
  Read `node_modules/@startside/swa/swa/1.0/agents.md` first (SWA in 60 lines), then `quickstart.md` beside it, then
  the specification, `spec.md` there or https://startside.app/swa/1.0/. RWA: `node_modules/@startside/rwa/rwa/1.0/spec.md`,
  or https://startside.app/rwa/1.0/. A widget's specs and docs never assume access to
  Startside's source code: the package's spec is the reference.
- **Never `localStorage`, cookies or IndexedDB inside a widget**: the runtime's storage and settings.
- In RWA, JSX scripts are `text/jsx`.

## How our widgets look and behave

- **A widget never scrolls inside, and never changes size by itself**: text fits its space (smaller, fewer sentences, a
  link for the rest); views switching inside it keep its height.
- **A picture, a camera, a device fills the widget edge to edge**, no padding around it: the widget is the thing.
- **Startside's own widgets are the design reference**; the Netvibes blog is only context.
- **Accessibility**: WCAG 2.2 AA and WAI-ARIA's Authoring Practices: everything works with the keyboard alone, with a
  visible focus; controls have names and say their state; text reads at 4.5:1; motion honours
  `prefers-reduced-motion`; nothing is told by colour alone.
- **Settings are in English, labels short and worded alike**: "Label:", "Show …" for a checkbox showing part of the
  widget, "List", "Show", "Sort", "Items" last.
- **A widget, never a module**, in everything people read.
- **A data source's licence credit stays where its data shows** (Open-Meteo's CC BY, for one).

## Data and sites

- **Use an API as it's designed**; ask before any workaround (bulk fetching, local copies of its data, getting around a
  limit). A site's robots.txt and stated wishes are respected.
- **Fetch only what the task needs**; ask before fetching a site nobody pointed you to.
- **Requests name the app**: a User-Agent of "startside/0.1"; where a contact is required, contact@startside.app.

## Working here

- **Node for every script**, kept in `tools/` and grown rather than thrown away; never Python. Long scripts print each
  item and a count as they go, then a summary.
- Code, comments and committed files are in **English**.
- **Checks before calling a widget done**: `npm run check`, `npm run format:check`, and `npm run try` with a picture in
  light and dark (`--hash=mode=dark`); say plainly what couldn't be checked.
- **A widget isn't done until `npm run test-widget` passes on its conversation with the host** (below).

## Commands

- `npm run check`: every widget under `sandbox/` validated by its format's own package (`@startside/swa`,
  `@startside/rwa`), and the layout rules above. `npm run check -- <file|folder>` for some only.
- `npm run try -- <file> [options] [steps…]`: the widget opened on its own in a throwaway browser, acted on,
  pictured, its errors reported (`node tools/try-widget.mjs --help` lists every option and step). Pictures go to
  `shots/` (not committed).
- `npm run test-widget -- <file> [options] [steps…]`: the widget's conversation with its host, tested headless in the
  runner (below). `npm start`: the same runner in a browser, for people.
- `node tools/inline-data.mjs <widget> <data.json|data.js>`: data put inside a widget file, so it travels with it.
- `npm run format`, `npm run format:check`: Prettier (only your own files while another session works here).
- `node tools/runner-check.mjs`: checks the runner page itself.

## The runner and `test-widget`

A widget on its own page (`npm run try`) doesn't talk to a host. The runner (`runner/`) is a small dashboard built
from smallside, on the published `@startside/swa` and `@startside/rwa` packages alone (their `host.md`, `host.js`,
`frame.js`): the widget runs in a sandboxed frame in a column, as any host runs it, and every message between the page
and the widget is logged, both ways.

`npm run test-widget -- <file> [options] [steps…]` drives it headless. The file is under `sandbox/`, `drafts/` or
`local/` (a widget from elsewhere: copy it to `local/`, with what it loads by root addresses: `/vendor/x.js` is looked
for at `local/vendor/x.js`). Each step is printed as it runs, each message under it as one line (`←` from the widget,
`→` to it, `⟳` a new frame); exit 0 when every assertion holds, 1 otherwise. `--steps=<file>` reads the file, options
and steps from a file, one a line (`tools/examples/*.steps`). `node tools/test-widget.mjs --help` says every option and
step:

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

In the browser (`npm start`, http://localhost:5197/ or the free port it says): Add content lists `sandbox/` by folder,
`drafts/` and `local/`; a widget reloads when its file, or a file beside it, changes. The host panel has a button per
host event for the widget last used, the requests held (Answer, Refuse), and the message log. What the page keeps is in
the browser's localStorage (`studio:…`); the widgets' files (`storage.files`) only while the page is open.

How it answers what Startside's own services do: a widget's writes (`fetch` with `POST`) are refused, as by a host
that keeps no keys; `sendTo` and `share` are logged; the reader and the photo window open the item's page in a tab (a
test opens none); a widget maximizes as on Startside (the four corners in its title bar, ▾'s Maximize, a double-click
on its bar, or its own `openFull`: over the page blurred, as wide as its `maximize` and `maximizeWidth` metadata say,
600px without; Esc, the same control or a click beside it to come back); a preview is the `add` feature left out, as
Startside's, since `@startside/swa` 1.0.10 has no `environment.preview`.

## Git

- **Commits only when asked, in Conventional Commits 1.0**: a subject `type(scope): summary`, the type one of feat,
  fix, docs, style, refactor, perf, test, build, ci, chore, revert; the scope one word, the widget or the area
  (`day-log`, `runner`, `sandbox`); lower case after the colon, no full stop, no issue number; 72 characters as a
  guideline, 100 at most; a blank line, then a body saying why. A breaking change: `!` before the colon and a
  `BREAKING CHANGE:` footer. A pull request's title follows the same form.
- **The `commit-msg` hook refuses a message out of form** (`.githooks/commit-msg`, on by `npm install`'s `prepare`, or
  `git config core.hooksPath .githooks`); `npm run commit-message -- --range=origin/main..HEAD` checks a branch.
- **Never mentioning Claude**: no Co-Authored-By line, no "Generated with" line.
- Another session may be working here: `git status` first, stage only your own files.
