# SimCity All Time High Scores: notes taken out of Startside's repository (November 15, 2026)

From `docs/decisions.md`, `docs/status.md` and `docs/specs/02-widgets.md` (WIDGET-99, an id left unused there), when the widget moved here. Paths are as they were in the repository;
the files are in this folder now.

## 2026-10-29 · SimCity All Time High Scores, the code screen's answers
- **Chosen:** a widget where you draw the three marks SimCity's code screen shows and get the city and the
  population to type (WIDGET-99). The marks drawn as the game draws them, squares of four quarters (the request
  said 4×4; the game's marks and the sheets are 2×2), the page mark holding one black quarter.
- **The user:** "can you create a widget that let you draw black pixels in 3 4x4 pixel squares, only one in the
  first (clicking erase the others). clicking on a black pixel erase it. if a code is known, it gove you the
  answer from ~/Downloads/SimCity_Protection_*".
- **Named** after the sheets: "name it simcit all time high scores" (the user), not "SimCity Code".
- **Where:** `public/uwa/simcity-code.rwa.html`, WIDGET-99. In From the lab; not decided whether it ships with the
  website (it carries Maxis's printed answers).

## Its specification (WIDGET-99)

- **WIDGET-99** **SimCity All Time High Scores** (named after the sheets, the user; From the lab, `simcity-code.rwa.html`; the user, October 2026: "a widget that let
  you draw black pixels in 3 … squares, only one in the first (clicking erase the others). clicking on a black pixel
  erase it. if a code is known, it give you the answer"): the answer to SimCity's code screen (Maxis, 1989: "Please
  enter city population", a page mark and two city marks). Three marks of four quarters each, buttons that turn
  black or white (named, `aria-pressed`); the page mark keeps one black quarter, a click on another moving it there.
  Held and moved, a press paints the quarters it crosses as it turned its own, across both city marks, the page
  mark's black following on the page mark *(the user: "I should be able to draw 2 squares by clicking/tapping and
  holding moving")*; mouse and touch alike, a key toggling the focused quarter.
  Drawn marks the sheets know give the city, where it is on the sheets (page, column, line) and its population with
  American comma separators, as printed (the user; the game takes the digits only), and beside it its last four digits under
  ENTER (first PIN; the user: "instead of PIN, say ENTER"), which the user heard are all the game needs *("while still showing the answer from the book")*; marks no city has say so. The 352 cities and populations as printed on the four
  "SimCity All Time High Scores" sheets, misprints included; a city's row is 12 × its first mark's place + its
  second's, among twelve marks in a fixed order, the same on each page. The marks survive a reload (hidden setting
  "marks"); Clear empties them. One height whatever it shows (the user: "widget should have constant
  height"): the answer keeps its two lines' place, Clear its line while hidden, a long line is cut, not wrapped. Black and white as the Mac's screen, the marks staying black on white in the dark
  mode. **Before it's a website**: it publishes a game's copy-protection answers, Maxis's printed sheets; whether it
  ships is the user's to decide.

## Status

- **SimCity All Time High Scores** (WIDGET-99), main checkout, since October 29: uncommitted.
  - Its own: `public/uwa/simcity-code.rwa.html` and `.svg`.
  - Shared: `docs/specs/02-widgets.md` (WIDGET-99), `docs/decisions.md` (its entry).
- Left from the actions' sweep, not started: Clear in its menu.
- Its marks are a hidden setting read with `pref()`, since RWA dropped UWA's `getValue`.
