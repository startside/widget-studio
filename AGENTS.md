# Notes for agents

The widget studio: where new Startside widgets are made, apart from Startside's own repository (`../widget`). The
README is for people (what the studio is, how to start); this file is what an agent needs to work here.

## Setup

Node 26 (`.nvmrc`), then `npm install` (it also turns on the `commit-msg` hook). `npm run try` and
`npm run test-widget` need Playwright's Chrome for Testing once: `npx playwright-core install chromium`.

The runner and every tool stop at once on an older Node ("Node 26 needed"). An agent's shell may start on another one
and forgets a `nvm use` between commands: begin each command with `source ~/.nvm/nvm.sh && nvm use >/dev/null && …`.

## Where a widget goes

- **`essentials/`**: a top category, not a stage: the essential widgets as Startside's `main` has them
  (`essentials/weather/`). One file as it is, a folder of its own once it has more than one.
- **`community/`**: widgets published on Startside by their makers, `community/<maker>/<widget>/`, as their address there
  (`/community/maky/salon.rwa.html`); laid out as the sandbox is. It holds the published version, the file unchanged, its
  `version` metadata included. A new version comes by a pull request, and may be published before it merges. Its test
  data is made up, or under a licence that lets it be here; no file quotes the people who asked for it.
- **`sandbox/`**: the first stage.
- **`drafts/`**: a widget with a draft pull request in Startside, the PR branch's version
  (`drafts/nin-live.rwa.html`). The PR stays the reference: the copy here follows its latest version, and goes once the
  PR merges or closes. One file as it is, a folder once it has more than one.
- **`local/`**: what stays on one machine: the folder is in the repository, what's in it never is (`.gitignore`). A
  widget from elsewhere is tried from here.
- **Everything in the sandbox sits in a folder**, a person's (`sandbox/camille/`) or an initiative's (`sandbox/simon/`):
  never a file loose in `sandbox/` itself. Never write in someone else's folder unasked.
- **One file, or one folder**: in that folder, a widget that is one file sits as it is; the moment it has a second
  file (data, a picture, a script, a review), it becomes a folder named after it, the widget file inside. Markdown
  notes about the folder's widgets may sit beside them. `npm run check` refuses anything else loose.
- **A widget's file name** is `<name>.swa.html` (or `.rwa.html`), `<name>` lowercase letters, digits and `-` only: no
  dot, so no version in it (`tic-tac-toe-1.2.swa.html` is refused; the version is the file's `version` metadata).
- **A widget's test steps and fixtures sit in its own folder**: `sandbox/mika/track/` holds `track.swa.html`,
  `track.steps` and `fixtures/` (what `answer:` steps give it). A steps file names the widget and its fixtures from its
  own folder (`track.swa.html`, `@fixtures/cover.jpg`): `npm run test-widget -- --steps=sandbox/mika/track/track.steps`.
  Steps about the studio itself stay in `tools/examples/`.
- No other stage after the sandbox is set yet: don't invent one; ask.

## The format

- **SWA is the reference format**: a new widget is SWA unless there's a reason. RWA for a widget that reads one feed.
  Read `node_modules/@startside/swa/swa/1.0/quickstart.md` first (SWA in 60 lines), then `agents.md` beside it (the
  quickstart again, the style guide, the craft of a good widget; long, read it in parts), then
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
- **Requests name the app**: a User-Agent of "startside/0.1"; where a contact is required, contact@startside.app. A
  widget can't set its User-Agent: the runner's proxy (`runner/proxy.mjs`, behind `widget.fetch` and `fetchFeed`)
  sends `startside/0.1 ( contact@startside.app )` with every request, the form MusicBrainz asks for, and a GET only.

## Working here

- **Node for every script**, kept in `tools/` and grown rather than thrown away; never Python. Long scripts print each
  item and a count as they go, then a summary.
- Code, comments and committed files are in **English**.
- **Checks before calling a widget done**: `npm run check`, `npm run format:check`, and `npm run try` with a picture in
  light and dark (`--hash=mode=dark`); say plainly what couldn't be checked.
- **A widget isn't done until `npm run test-widget` passes on its conversation with the host** (below).

## Commands

- `npm run check`: every widget but `local/`'s validated by its format's own package (`@startside/swa`,
  `@startside/rwa`), and the layout rules above. `npm run check -- <file|folder>` for some only.
- `npm run try -- <file> [options] [steps…]`: the widget opened on its own in a throwaway browser, acted on,
  pictured, its errors reported (`node tools/try-widget.mjs --help` lists every option and step). Pictures go to
  `shots/` (not committed).
- `npm run test-widget -- <file> [options] [steps…]`: the widget's conversation with its host, tested headless in the
  runner (below). `npm start`: the same runner in a browser, for people.
- `npm run fixture -- <address> <file> [--feed]`: what an address answers, saved as a fixture for `answer:…=@<file>`,
  fetched as the runner's proxy fetches (its User-Agent, limits, the internet only); `--feed` saves what
  `widget.fetchFeed` gets (JSON Feed). One request a run: no curl, no throwaway script.
- `npm run draft -- <pr number> [<path>…]`: `drafts/` filled from a Startside pull request, each widget file as it is
  on the PR's branch (`gh` signed in; `<branch> <path>…` for a branch). Run again as the PR moves.
- `node tools/inline-data.mjs <widget> <data.json|data.js>`: data put inside a widget file, so it travels with it.
- `npm run format`, `npm run format:check`: Prettier (only your own files while another session works here).
- `node tools/runner-check.mjs`: checks the runner page itself, the report included (`tools/checks/report.mjs`, on
  `tools/examples/report-probe/`; `tools/checks/lines.test.mjs`).

## The runner and `test-widget`

A widget on its own page (`npm run try`) doesn't talk to a host. The runner (`runner/`) is about widgets, not a
dashboard: built from smallside, on the published `@startside/swa` and `@startside/rwa` packages alone (their
`host.md`, `host.js`, `frame.js`), it opens one widget at a time in a sandboxed frame, as any host runs it, and logs
every message between the page and the widget, both ways.

**It serves only files inside the studio's folders and the `--link` ones, links followed** (`runner/inside.mjs`, the one
helper for every read), and a file opened by its own address runs without the runner's origin.

`npm run test-widget -- <file> [options] [steps…]` drives it headless. The file is under `community/`, `sandbox/`,
`drafts/` or `local/` (a widget from elsewhere: copy it to `local/`, with what it loads by root addresses: `/vendor/x.js` is looked
for at `local/vendor/x.js`). Each step is printed as it runs, each message under it as one line (`←` from the widget,
`→` to it, `⟳` a new frame); exit 0 when every assertion holds, 1 otherwise. `--steps=<file>` reads the file, options
and steps from a file, one a line (a widget's own beside it, `sandbox/mika/track/track.steps`; the studio's in
`tools/examples/`); a path in it is read from the steps file's folder first. `node tools/test-widget.mjs --help` says
every option and step:

- **Options**: `--features=all|none|<a,b>` (what the page offers beyond the core; all by default, as Startside),
  `--people=me:x,from:y`, `--mode=light|dark`, `--width=<px>` (the widget's, as a Startside column's), `--offline` (a
  request no rule answers is refused, the frame's own stopped in the browser), `--stub=<file.json>` (try's stub file,
  as rules), `--both` (each picture in light and dark), `--out=<dir>`, `--quiet`.
- **Requests**: `answer:<match>[=<text>|=@<file>]`, `refuse:<match>[=<error>]`, `hold:<match>` reach **every** request
  the widget makes: through the host (`widget.fetch`, `fetchFeed`, `fetchImage`) and its frame's own (an `<img>`, a
  fetch of its own, printed `↗`). The rule steps a list starts with are in place before the widget loads; later ones
  from their step on. A picture file answers `fetchImage` as a `data:` address and an `<img>` with its bytes.
  `npm run fixture` makes the files.
- **Host events**: `setting:<name>=<value>`, `settings:{"a":"x","b":"y"}` (several at once, one `settingsChanged`, as
  a settings dialog saves them: two `setting:` steps make a request in between that a person never makes), `mode:dark`,
  `accent:green`, `resize:<px>`, `hidden`, `visible`, `tab-switch`, `reload` (a new frame, its memory, storage and
  settings kept), `people:me:x,from:y|none`, `preview:on|off` (as Add content shows it: no `add` feature),
  `features:<list>`, `refresh`, `action:<id>`, `focus`, `read-all`, `maximize`, `minimize`, `escape` (Esc on the page).
- **The widget's own**, as `npm run try`: `click:`, `clicks:`, `force-click:`, `key:`, `type:`, `text:`, `eval:`,
  `eval-file:`, `wait:`, `shot:` (the widget's box, in `shots/test/`). Their selectors look in the widget's content,
  never in its hidden settings form (`#preferences`), whose fields often share names with the widget's own.
- **Assertions**: `mark` (the counts start again there), `expect:<selector>` drawn, `expect:<selector>=<text>` (split at
  the first `=` outside brackets and quotes: `expect:.tr[data-state=found]` is a selector), `expect-stored:<key>[=<value>]`,
  `expect-message:<type>` and `expect-no-message:<type>` (since the mark), `expect-requests:<match>=<n>` (exactly n
  requests to addresses containing `<match>` since the mark, the host's and the frame's own: "a reload asks nothing"
  is `mark`, `reload`, `expect-requests:musicbrainz.org=0`), `expect-eval:<expression>`, `expect-no-request` (nothing
  sent past the page's proxy), and always, at the end, no error in the console. A request that failed (the proxy's 502,
  an `<img>` refused) is the widget's to handle: listed apart, not an error.

```sh
npm run test-widget -- --steps=tools/examples/day-log.steps
npm run test-widget -- --steps=sandbox/mika/track/track.steps
npm run test-widget -- sandbox/camille/day-log.swa.html --offline mode:dark reload expect:.dl-add
```

In the browser (`npm start`, http://localhost:5197/ or the free port it says): the page opens on a browser of the
studio's folders (`essentials/`, `community/`, `sandbox/` and each folder in them, `drafts/`, `local/`) and the widgets in each; a
widget alone in a folder named after it is listed as that widget. Its addresses: `/?folder=<path>` a folder,
`/?widget=<path>` that widget open (a reload or a link reopens it), Back and Forward between them. A widget opens alone
on the bench, beside what it did (below) and the host panel, folded until asked for (a button per host event, the accent,
the people, the features, holding requests); the bar sets its width and mode, Reset starts it afresh (asked first), ▾'s
Remove forgets it and goes back to its folder; it reloads when its file, or a file beside it, changes. A widget's
`addWidget` is logged, not done.

**The report** (`runner/public/report.js`, `report.css`) says what the widget did since its last load: works or failed,
the validator (`/api/validate`, `runner/validate.mjs`), the console, the requests; then the messages, closed at first. A
held request shows there, never in the fold. `window.studio.report()` is the same as data.

- **A failure** is: a file that could not be run, an error nobody caught or one the runtime caught (it writes `[XWA] …` or
  `RWA: …` in the console, all a host is told), a script or stylesheet that did not load, an error of the validator's, a
  widget not up after 15 s. A request that failed is not: it is the widget's to handle.
- **`tap.js`** is the one thing in the frame that a host doesn't put there: a script that tells the page the console, the
  errors and what the frame loads. It must not show from inside: keep it out of the document once run, wrap nothing but
  the console's functions (in proxies), send the widget nothing. A test's page (`test-widget`) runs without it.
- **`lines.js`** says a place of the frame's document as the widget file's own line. In RWA's JSX the line is right and the
  browser's column is the compiled code's, so none is said. A place in a script beside the file has its line, not its text.
- **Everything a widget says is anyone's**: only strings are read, cut and counted, drawn as text, within a share of the
  page's time. Lists keep one height and add rows: nothing moves under a reader, nothing takes the focus.

The bench is a list of widgets on screen holding one (`bench` in `runner/public/app.js`), and each copy of a widget is
kept in the store with its own id, settings and memory: room for a second copy, or another widget, beside it later
(duplicate, clone, send between copies), not built yet. What the page keeps is in the browser's localStorage
(`studio:…`): every copy opened, so a widget opened again comes back as it was left; the widgets' files
(`storage.files`) only while it is open.

How it answers what Startside's own services do: a widget's writes (`fetch` with `POST`) are refused, as by a host
that keeps no keys; `fetchImage` answers with the picture's own address, unchanged (the frame then loads it itself:
a widget's "once more through the host" can't be told from a second direct try here; an `answer:` rule with a picture
file gives a `data:` address instead); `sendTo` and `share` are logged; the reader and the photo window open the item's page in a tab (a
test opens none); a widget maximizes as on Startside (the four corners in its title bar, ▾'s Maximize, a double-click
on its bar, or its own `openFull`: over the page blurred, as wide as its `maximize` and `maximizeWidth` metadata say,
600px without; Esc, the same control or a click beside it to come back); a preview is the `add` feature left out and
`environment.preview` true, as Startside's.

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
