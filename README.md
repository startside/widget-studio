# Widget studio

This is where new Startside widgets are made. You write a widget as a single HTML file, open it on its own in the
studio's runner, watch it work, and see everything it says to the page around it. When it's good, it goes on to
Startside.

Agents working here: read [`AGENTS.md`](AGENTS.md) first.

## Getting started

You need Node 26 (`.nvmrc` has it; the studio stops on an older one and says so), then:

```sh
npm install
npm start
```

Then open http://localhost:5197/ (if that port is taken, the studio picks another and tells you which). It opens on the
studio's widgets: its folders (`essentials`, `community`, `sandbox` with everyone's folder in it, `drafts`, `local`) and
the widgets in each. Click a widget to open it on its own for testing; its address opens it again, after a reload or from a link.
Edit its file and it reloads by itself. The trail at the top left (Widgets › sandbox › you) takes you back.

To try widget files kept anywhere else (Startside's own, a project of yours, someone else's) as they are, link their
folder: `npm start -- --link=../widget/public/xwa`. They show as a folder named after it (`xwa`), read from there and
reloaded as you edit them; `--link=<name>=<folder>` names it otherwise, and the option can be given several times. When
the linked folder sits in a site's `public/` (Startside's does), the scripts its widgets load from the site's root
(`/vendor/…`) come from there. `npm run test-widget` takes the same option:
`npm run test-widget -- --link=../widget/public/xwa xwa/clock.swa.html`.

With a widget open, the bar at the top sets its width and light or dark mode, and **Reset** starts it afresh (its
settings, memory and storage forgotten). Beside the widget is what it did since it last loaded, read again each time you
save:

- whether it works: **Nothing failed**, or each failure with the line of your file it comes from;
- what its format's **validator** says;
- its **console**, each line with its level and its place in your file;
- its **requests**, how each ended and in how long;
- every **message** between the widget and the page, closed until you open it.

**Host panel**, in the bar, unfolds the host's side: buttons to do what Startside would (reload the widget, hide it as a
tab switch does, maximize it, open its settings…), and a switch to hold the widget's requests. A held request waits
beside the widget for you to answer or refuse it, the panel folded or not.

## Where things go

- **`sandbox/`**: where a widget starts. Everyone has a folder of their own (`sandbox/francois/`, `sandbox/camille/`),
  and so do bigger initiatives (`sandbox/simon/`, Simon Willison's tools as widgets). A widget is one file in that
  folder; once it needs more than one file (data, pictures), it gets a folder of its own, named after it.
- **`community/`**: widgets their makers published on Startside, a folder for each maker: `community/maky/salon/` is
  the one at `/community/maky/salon.rwa.html` there. A new version comes here by a pull request.
- **`drafts/`**: widgets with a draft pull request open in Startside, kept here at the PR's latest version until it's
  merged or closed (`npm run draft -- <PR number>` copies it).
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
