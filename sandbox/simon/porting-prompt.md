Port <tool URL, or one of your choice unlike those already in public/uwa/> from
  Simon Willison's tools (github.com/simonw/tools) to an SWA widget
  (docs/swa-quickstart.md): faithful to the original, at home on a start page.

  Start with its purpose, in one line, before building: it decides the design. A tool
  meant to fill a screen fills one (maximize, full screen); most stay compact.

  Faithful: its title, features, quirks, layout and signature colours. Change only what
  SWA or a start page forbids, and list each change in the file's header with the
  original's address, author and Apache 2.0 notice.

  A widget: the host's look and controls, a stable size, settings as its form, nothing
  lost on a reload, alive for days. Where the host can't do what the original did,
  choose the closest honest equivalent and say so. Accessible (WCAG 2.2 AA) with
  mouse, keyboard and touch, in every style and mode.

  Before showing me: screenshots light and dark in each view, contrast measured, the
  behaviour driven in a test page, and what Chrome can't check said plainly for Firefox.
  It stays local, uncommitted. Add nothing I didn't ask for; suggest it in a line.



------------------



  Port <tool URL or "a tool of your choice"> from Simon Willison's collection
  (github.com/simonw/tools) to an SWA widget (docs/swa-quickstart.md), faithfully,
  as a widget on a start page. It stays local: an untracked file in public/uwa/, never
  committed or released unless I say so.

  First, its purpose: read its .docs.md and its code, and say in one line what it's for
  and where it's used (a talk's timer, a meeting planner). The purpose decides the design:
  a tool made to fill a screen gets maximized (maximize="fill") and a full-screen button
  as its main views, its key content as big as its box lets it be; most tools stay a
  compact widget. Tell me the purpose before building.

  Keep from the original:
  - Its title, every feature and behaviour, its quirks included; change only what SWA
    forbids (storage, alerts, markup from typed text, the address, the page's title) or
    what breaks on a start page, and list each change in the file's header, with the
    original's address, author and licence (Apache 2.0: the notice stays).
  - Its layout: the same elements in the same order and rows.
  - Its signature colours, as a homage: the controls that carry meaning (go, stop, delete)
    and colours that say a state (a warning, a deadline) keep their hue, darkened only as
    far as 4.5:1 needs (3:1 for large text and icons, semi-transparent ones measured on
    every background they sit on). Neutral controls take the theme's colours (--link,
    --accent-ink for a background under white text; never --accent there). A widget whose
    colours are its content declares looks="own".

  Make it a widget:
  - Compact: the host's fonts, sizes, fields and buttons; no page padding, cards, shadows
    or headings the title bar already gives. Big type only for the one thing it's about.
  - Its size is stable: nothing appears below the content and grows the widget (a paused
    timer's buttons, a message); laid over the box or beside it instead.
  - Maximized or full screen, the controls grow with the box (cqw, cqh), never vh in a frame.
  - Its own configuration box becomes the widget's settings form, opened by its own icon
    where it had one (widget.openPreferences). Numbers with a sensible range are ranges
    (the host draws long ones as sliders), in a unit a slider can handle (minutes, not
    seconds over an hour), the change of unit listed.
  - One main view on the page. Secondary content (logs, history, details, data views) goes
    behind a visible, labelled control placed where the original showed it, saying what
    it opens and how much (a count).
  - Maximizing is an opportunity, not a rule: use it when the secondary content wants
    room, the main view kept in view, the control showing the maximize icon. Otherwise,
    or where the host can't maximize, the control swaps the views in place, with a way back.
  - A list shows a count of items that is a setting (a range), set by the corner grip at
    the widget's own corner. Only the items shown are in the DOM.
  - It lives for days: whatever depends on the time follows the clock; a countdown counts
    from its end time (timers slow down in a background tab), with one timer to the next
    change, never one ticking for nothing.
  - Fields act as the person types or picks (input events), not only on leaving the field.
  - Whatever a reload or a tab switch would lose is kept (a hidden setting): a countdown's
    end, a session in progress.
  - Colour that rates things: green for good, grey for poor, neutral otherwise; never
    yellow or orange as a rating. Never by colour alone: an icon or words too, and words
    for readers, announced as they happen, not on the first draw.
  - Icons: compare the candidates at their real size, light and dark, before choosing.

  Before showing me:
  - screenshots on the page, maximized and full screen where it has one, light and dark;
  - the contrast of text and controls measured against the widget's real background (the
    frame's is transparent: read --widget-bg, or the widget's own colours), in every style
    and mode (a fresh test page picks a random style: set one);
  - the behaviour driven in a test page: settings kept across a reload, the focus never
    lost, the grip dragged with synthetic pointer events, every state of a timer, full
    screen left by the browser with no key reaching the page (Firefox keeps Esc);
  - what couldn't be checked in Chrome, said plainly for me to try in Firefox.
  Add nothing I didn't ask for; suggest it in a line instead.
