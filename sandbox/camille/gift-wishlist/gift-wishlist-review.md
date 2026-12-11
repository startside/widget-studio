# Gift wishlist 2.0.0: a review, and the tweak

Mika, November 30, 2026. The file received (`gift-wishlist-v2-0-0.swa.html`, read from the frame Camille saved:
`shots/db220507-…-source.html`), against our widgets' rules. The tweak: `widgets/gift-wishlist.swa.html` (3.0).

**What it is for** (clear from its code): one person's wishlist, sent to the people who give them gifts; whoever has
the list plans a wish for a birthday or Christmas, is told when to order it (a lead time before the date), marks it
ordered, and can export the order dates as a calendar file.

## What's off, each with the rule it breaks

1. **The stray "null" under the list.** `render()` hands `view.replaceChildren(…)` a `history.length ? <details> : null`;
   the DOM turns `null` into the text "null" (only the file's own `el()` helper skips nulls, and this call isn't
   through it). At the root: the whole view is rebuilt by script on each change. *Rule:* SWA 4.9 / 7.3.1, the markup
   in the file, each state shown or hidden with `hidden`, updated in place.
2. **The title three times.** The title bar says "Gift wishlist", then an `h1` "Gift wishlist", an `h2` "Wishlist",
   and the list's name in another `h2`. *Rule:* no double title (decision 2026-11-26); a widget owns its title, a
   `title` setting of its own if it wants one (2026-11-22). The tweak: a Title setting ("Julie's wishlist") shown in
   the title bar, and it travels with the widget.
3. **Buttons everywhere**: ten for a list of one wish (Refresh, Settings, Reminders; Add wish, Paste wishlist, Edit
   list, Send to…; Plan gift, Edit, Delete), three or four more for each wish (Retry image or Remove image), three for
   each plan (Mark ordered, Edit, Delete). Refresh, the settings and Send… are already the host's, in the ▾ menu (decision 2026-11-23,
   the Send… window); "Reminders" opens a dialog of help text. *Rule:* our list pattern, the To Do List and SWA
   Example 7: one field to add, a checkbox, the row's tools named for their row. The tweak: one field (a wish, a link,
   or a pasted list), a "Bought" checkbox, ✎ and × on each row, shown on hover and focus.
4. **It scrolls inside and changes size by itself.** Each list is a `max-height: 360px; overflow-y: auto` box; the
   dialogs scroll; a 4-second `setInterval` runs for as long as the widget does, and redraws it whole when a lookup
   ends. *Rule:* our
   widgets never scroll inside and never change size by themselves (CAMILLE.md "How we work", decisions 2026-11-23
   ARTE, 2026-11-27 Binge); SWA 7.3.1: nothing runs at rest, timers only for what changes on screen.
5. **Settings inside the widget.** Time zone and lead time in a "Planner settings" dialog, the birthday in "Edit
   list", none in the settings form. *Rule:* SWA 5 (settings in `<form id="preferences">`), short English labels
   (decisions.md, "Widget settings are in English"). The tweak: Title, Birthday, Order ahead in the ▾ settings; the time
   zone goes, the person's own clock is the one that counts.
6. **Modal dialogs inside a widget.** Every form is a `<dialog>` opened with `showModal()` in a frame a few hundred
   pixels tall, with its own scrolling; errors open one too ("Something went wrong"); a delete asks "Yes, continue".
   Credit where due: it never uses `window.confirm`. *Rule:* SWA 10.1 (ask in the widget's own box), a question
   about a menu action is the host's (`data-confirm`), and a row's removal in our lists is at once and announced
   (Example 7). The tweak edits a wish in its own row (Escape leaves), errors and changes are said in a `role="status"`.
7. **What travels with Send… is a copy.** All the data is in `gift-planner-data` (stays home); `wishlist-to-send`
   (data-send) is rewritten from it on each save, only while there's one list, and reading the data writes a setting.
   *Rule:* what travels is a hidden `data-send` setting (SWA 5.3): the list itself. The tweak: `wishes` (data-send and
   data-share, like the Webnote's text) and `plans` (which wish for which occasion, bought) staying home: a giver's plans
   never reach the person whose list it is.
8. **A server inside a widget.** `api()`/`mutate()` emulate a backend: revisions, 409 conflicts, a request queue,
   "members" and a "buyer" who is always "owner", "Former editor". For one person's list in one setting. *Rule:*
   quality and performance through simplicity (CAMILLE.md). 660 dense lines of script in the original, 330 in the
   tweak's, Prettier-formatted.
9. **It fetches every product page and shows the shop's photo.** Each link is fetched to scrape `og:title` and
   `og:image`, the image fetched and kept. *Rule:* a site's stated wishes are respected (AGENTS.md: each shop's robots.txt
   and terms, which the widget never reads), fetch only what the task needs, and SWA 7.12: show only pictures it may show (a shop's product photo isn't). The tweak shows the
   link and, without words, the link's own address. An uploaded photo of one's own (`storage.files`) would be fine; I
   left it out to keep the smallest thing, it can come back.
10. **A look of its own.** Its own greens and surfaces, a 15px system font, cards with 12px corners inside panels,
    a pale green ground: it ignores the page's style. *Rule:* our widgets take the page's tokens (`--text`, `--muted`,
    `--link`, `--border`, `--font-body`, the accent's ink and glow), light and dark (look.md, SWA 4.7). The tweak has no
    colour of its own.
11. **Buttons named alike.** "Edit", "Delete", "Plan gift" repeat on every card with nothing saying which wish.
    *Rule:* WCAG 2.2 (2.4.6, names); the tweak's are "Edit <wish>", "Remove <wish>", "Bought: <wish>".

## Kept, because it's good

- The pasted-list parser (`- text https://…`, `[label](url)`, numbered lines), whole: paste several lines in the field.
- The `.ics` export as the ▾ menu's own action (`data-save=".ics"`), now all-day events on the day to order, a
  reminder at 9:00, lines folded as RFC 5545 says; greyed while nothing is planned.
- Links checked (http or https, no user name in them), text set with `textContent`, the size checked before saving,
  29 February in a common year.

## Choices in the tweak, open to change

- "Gift for" (Birthday, Christmas) is in a wish's editor, not a button: planning is rarer than reading the list.
- A due wish says "Order now · Christmas, 25 Dec" on its row, in words and in the accent's ink; there's no separate
  "Order next" panel (a panel appearing on a date would change the height by itself).
- Its saved data isn't read from 2.0.0's settings (other names): a 2.0.0 copy swapped for this file starts empty.
