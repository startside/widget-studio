# Widget studio

This is where new Startside widgets are made. You write a widget as a single HTML file, open it in the studio's
runner (a small dashboard, like Startside), watch it work, and see everything it says to the page around it. When it's
good, it goes on to Startside.

Agents working here: read [`AGENTS.md`](AGENTS.md) first.

## Getting started

You need Node 26 (`.nvmrc` has it), then:

```sh
npm install
npm start
```

Then open http://localhost:5197/ (if that port is taken, the studio picks another and tells you which). Click **Add
content** to pick a widget and put it on the page. Edit its file and it reloads by itself.

The bar at the top sets the columns' width and light or dark mode. The panel on the right plays the host: buttons to
do what Startside would (reload the widget, hide it as a tab switch does, maximize it, open its settings…), a switch to
hold the widget's requests so you can answer or refuse each by hand, and a log of every message between the widget and
the page.

## Where things go

- **`sandbox/`**: where a widget starts. Everyone has a folder of their own (`sandbox/francois/`, `sandbox/camille/`),
  and so do bigger initiatives (`sandbox/simon/`, Simon Willison's tools as widgets). A widget is one file in that
  folder; once it needs more than one file (data, pictures), it gets a folder of its own, named after it.
- **`drafts/`**: widgets with a draft pull request open in Startside, kept here at the PR's latest version until it's
  merged or closed.
- **`essentials/`**: the essential widgets, as Startside has them today (Weather, for one), to start from or compare
  with.
- **`local/`**: your own corner, never committed. Put a widget from elsewhere here to try it.

## Writing a widget

Widgets are written in **SWA** (the Startside Widget API), an open format: one HTML file with its title, settings
and code. Start with the quickstart in `node_modules/@startside/swa/swa/1.0/quickstart.md`, or read the specification
at https://startside.app/swa/1.0/. A widget that shows a feed can be written in **RWA** instead, with React:
https://startside.app/rwa/1.0/.

## Checking a widget

- `npm run check`: makes sure every widget in the sandbox is a valid SWA or RWA file, and sits where it should.
- `npm run try -- sandbox/you/my-widget.swa.html`: opens the widget on its own in a throwaway browser and takes a
  picture of it in `shots/`, reporting any error. The first time, install the browser it uses:
  `npx playwright-core install chromium`.
- `npm run test-widget -- sandbox/you/my-widget.swa.html`: the same runner as `npm start`, without a window, for
  scripted tests (`AGENTS.md` has the details).
- `npm run format`: tidies the files with Prettier.

## Licence

The studio itself (the runner, the tools, the checks) is MIT-licensed (`LICENSE`). Each widget states its own licence;
the MIT License doesn't cover them.
