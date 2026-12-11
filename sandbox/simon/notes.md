# Simon Willison's tools as widgets: notes taken out of Startside's repository (November 15, 2026)

From `docs/decisions.md`, when the ports moved here (the user: "simon stuff to the sandbox"). Paths are as they were in
the repository; the files are in this folder now: `pomodoro.swa.html`, `timezones.swa.html`, `lightning-timer.swa.html`,
and `porting-prompt.md` (first named `simon`), the prompt for porting another. `big-words.swa.html` is one of these
ports too (moved here from François's folder on December 11, 2026).

## 2026-11-12 · Simon Willison's tools as widgets: Pomodoro Timer, Timezone Meeting Planner, Lightning Timer

- **The user:** "what do you think of https://github.com/simonw/tools/ compared to our widget work ?", then "can you
  take on of his nicest example and port it to swa widget faithfully", and a generic prompt for such ports written
  from the corrections (kept in the files' header comments, each in the user's words).
- **Chosen, for a port:** every feature and quirk kept, only what SWA forbids changed; the original's layout and its
  signature colours as a homage (Pomodoro's green Start and red Reset and End Session, "keep colors as hommage", "start
  should be green like"), neutral controls in the page's colours; compact, in the host's fonts and fields ("a bit more
  compact and with default fonts etc"); one main view, the secondary content behind a labelled link where the
  original showed it, maximizing when it wants room ("maybe use maximization to display the history, like recipe", "2
  columns kinda"; "maximized is an opportunity, not mandatory"); the original's title ("the widget name is Timezone
  Meeting Planner no ?").
- **Timezone Meeting Planner's additions:** 💼 office hours and 🌑 sleep hours by each place's time ("can we add icons
  that hint at typical office hours, sleep hours"; 🌙, 🌃 and 🌕 tried first: "not nightish enough", "the opposite, a
  dark moon"); the best hours green, those with someone asleep grey, the others neutral ("highlight the best times
  with different colors", then "yellow color looks like warning, put it neutral. then grey the one that are not
  great"); the hours shown set by the corner grip at the widget's own corner ("I should be able to grow the widget
  vertically", "the grip is bottom corner not in the widget"); the table drawn as a zone is picked, not on leaving the
  field ("inputs are a bit funky").
- **Lightning Timer, the exception:** a whole window's timer for lightning talks, so designed for it ("now that I
  understand the purpose", "exceptionally I think this one should be designed for full maximized view and have a full
  screen, and font size should fill the space"): maximized it fills the window, a full-screen button beside the gear,
  the time as big as its box lets it be, the buttons growing with it ("Buttons should grow too?") and laid over the box,
  never adding to its height ("buttons should not be below content but aside or hover, whatever (stable widget size
  rule)"); Duration in minutes and Warning in seconds as sliders ("Range settings?"): 90 seconds is gone.
- **Where:** `public/uwa/pomodoro.swa.html`, `public/uwa/timezones.swa.html`, `public/uwa/lightning-timer.swa.html`, From
  the lab; Apache License 2.0, credited in each file.

## 2026-11-12 · Local widgets stay local: Simon Willison's tools

- **The user:** "it seems we released local widgets that were not meant to be released like podomoro […], revert
  and keep them local".
- **Chosen:** `pomodoro.swa.html`, `timezones.swa.html`, `lightning-timer.swa.html` ("Simon Willison's tools as
  widgets") and another local prototype's SWA file taken out of the repository, kept on disk, untracked. Already pushed, so a commit removing them rather than a rewrite.

## 2026-11-13 · Pomodoro's JSON text box is "Download as .json" in its menu

- **The user**, of which widgets could use their own actions now that files declare them: "Ok for Pomodoro, replace
  the textarea", then "(Download)".
- **Chosen:** the read-only text box under the session log, the original's, is gone; the log's JSON is a file from
  the widget's ▾ menu, "Download as .json" (`Pomodoro sessions.json`, the same text the box showed), greyed while the
  log is empty.
- **Not done:** a "Clear log" action, proposed with it; the per-session ❌ stays as it is.
- **Where:** `public/uwa/pomodoro.swa.html` (1.1; local, as the other ports).

## Later

- 2026-11-13: Pomodoro's Start has `autofocus`, where the keyboard lands coming into the widget (SWA 6.8).
- Left from the actions' sweep, not started: Lightning Timer's Reset.
