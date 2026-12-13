# What the studio taught Mika while building Track (#536)

Asked for after the round was done (December 13, 2026): these lines are written from the round's own log, right
after it, not as it happened. Each: what happened, what it cost, what would have helped.

## Slowed down or misled

- `expect:<selector>=<text>` splits at the first `=`, so `expect:.tr[data-state=found]` failed as "`.tr[data-state` is
  not drawn". Cost: one run (~3 min). Would have helped: split at the first `=` outside brackets, or say so in
  `--help`.
- `expect-message:<type>` counts since the start, with no way to say "nothing new since the last step". To prove a
  reload and a tab switch ask MusicBrainz nothing, I read the count in each passing line (1×, 1×, then 2×) and held
  MusicBrainz with `hold:` so a stray request would leave the widget loading. Cost: ~10 min. Would have helped:
  `expect-requests:<match>=<n>` (requests to that address so far) or `mark` plus `expect-no-message-since-mark:fetch`.
- `type:` and `click:` look the selector up in the whole widget document, including the hidden settings form, so
  `type:input[name=artist]` typed into the hidden `<form id="preferences">` input with the same name. The fields
  stayed empty and nothing said why. Cost: one try run (~3 min). Would have helped: an error when the matched element
  isn't visible, or skipping `#preferences`.
- A widget's `fetch` through the runner goes out as `startside/0.1`, without the contact that MusicBrainz (and
  Startside's own `server/coverArt.ts`) uses. A widget can't set it, and AGENTS.md says only "a User-Agent of
  startside/0.1; where a contact is required, contact@startside.app", which a widget author can't act on. Cost:
  ~5 min reading `runner/proxy.mjs` and Startside's server. Would have helped: the proxy sending the contact always,
  or a note in AGENTS.md on what the proxy sends.
- MusicBrainz's 503s ("currently busy") made it into the run as the page's own console errors ("Failed to load
  resource: 502" from `/api/proxy`), so the final "no error in the console" failed on a retry the widget handled
  correctly. Cost: one live run's verdict unclear. Would have helped: not counting the proxy's upstream failures as
  console errors, or listing them apart.
- The runner's `fetchImage` answers with the picture's own address, unchanged, so the widget's "retry through the host"
  path can't be told from a second direct try. Not a bug for the studio, but nothing says it. Cost: ~5 min, while a
  cover failed for another reason (the wrong recording). Would have helped: a line in AGENTS.md on what each host
  service does in the runner.
- Seeing what an API answers meant a throwaway script, and `node -e` (and a `jq` filter with `>=`) were refused by the
  shell hook; I used `jq` and `curl` with a slow retry loop. Cost: ~10 min across several calls. Would have helped: a
  studio tool that fetches an address through the runner's own proxy (its User-Agent, its limits) and saves the body
  as a fixture, for `answer:…=@file` and `--stub`.
- Fixtures had to live outside the studio (my intern folder), since a second file beside the widget turns it into a
  folder. Cost: little, but the steps file carries long absolute paths. Would have helped: a `fixtures/` place that the
  layout check allows, or `--steps` resolving `@file` relative to the steps file.
- `setting:` sends one setting at a time, so changing Artist and then Title made a lookup for the new artist with the
  old title in between: a real request to MusicBrainz that a person in the settings dialog never makes. Cost: one wasted
  request, then a workaround (clear the title first). Would have helped: `settings:artist=…,track=…` applied as one.

## Went well and quickly

- `npm run check` and Prettier on one folder: instant, clear.
- `answer:` and `hold:` with `@file` bodies, images included: the whole conversation tested offline in one file.
- `--stub` on `npm run try` printed each `stubbed:` address, which is how I learned which release group was chosen.
- The message log under each step (`← fetch`, `→ fetchResult`, the 503s and their retries) showed the retry policy
  working without any logging in the widget.

# December 13, 2026, round 1 of the studio's issues (#1 to #14)

Written as the round went.

- **I was wrong above**: "`answer:` with `@file` bodies, images included: the whole conversation tested offline". It
  wasn't offline. Track's cover is an `<img>` the frame loads itself; no rule reached it, `--offline` only refused the
  host's requests, and `expect-no-request` counted fetches, not pictures. Every "offline" run of Track asked the real
  Cover Art Archive for the cover. And the `@cover.jpg` rule, had it reached a `fetchImage`, would have handed the
  widget the JPEG's bytes read as UTF-8 as a picture address. Learned: a passing test of "offline" needs a check that
  something was stopped, not only that nothing failed. The probe now has one (`--offline` stops the frame's own
  picture: asked once, never loaded).
- #1 turned out bigger than "add `--stub`": the rules themselves now reach the frame's own requests (Playwright routes
  in the test's browser, the same rule list as the page's), so one vocabulary covers both, and `--stub` is only try's
  file read as rules. Rule steps at the top of a list go in before the widget loads: before, an `answer:` as first
  step came after the widget's first request.
- Track's rewritten steps passed on their first run (60 lines, offline for real now). The probe
  (`tools/examples/steps-probe/`) passed first time too; runner-check runs it after its own browser closes, so there's
  only ever one test browser.
- `npm run fixture` against MusicBrainz: one request, 8 kB, written, the `answer:` line printed. Under a minute,
  against ten with curl and jq this morning.
- The shell hook refused `tee -a .prettierignore`: an edit to a file goes through the Edit tool, even two lines.
- `zsh` doesn't split an unquoted `$c`: my loop over "tool + argument" pairs ran `node "tools/check.mjs sandbox/mika"`
  and I first read the loader's error as Node 24 failing to load the tool. Single words, or a list, in zsh.
- #13 needed no code: the validator already says "`<name>` lowercase letters, digits and `-` (4.1)". What was missing
  was the rule in AGENTS.md before naming a file.
