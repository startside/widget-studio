# Notes for agents

The widget studio: where new Startside widgets are made, apart from Startside's own repository (`../widget`). The
README covers the stages and the commands; this file covers what isn't obvious.

## Where a widget goes

- **Everything in the sandbox sits in a folder**, a person's (`sandbox/camille/`) or an initiative's (`sandbox/simon/`):
  never a file loose in `sandbox/` itself. Never write in someone else's folder unasked.
- **One file, or one folder**: in that folder, a widget that is one file sits as it is; the moment it has a second
  file (data, a picture, a script, a review), it becomes a folder named after it, the widget file inside. Markdown
  notes about the folder's widgets may sit beside them. `npm run check` refuses anything else loose.
- The stages after the sandbox aren't set yet: don't invent one; ask.

## The format

- **SWA is the reference format**: a new widget is SWA unless there's a reason. RWA for a widget that reads one feed.
  Read `node_modules/@startside/swa/swa/1.0/agents.md` first. A widget's specs and docs never assume access to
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
- **A widget isn't done until `npm run test-widget` passes on its conversation with the host** (README, "The runner").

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
