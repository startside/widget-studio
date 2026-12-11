# Musée de Cluny Daily: notes taken out of Startside's repository (November 15, 2026)

From `docs/decisions.md` and `docs/status.md`, when the prototype moved here (the user: "remove from everywhere in the
project"). Paths are as they were in the repository; the files are in this folder now.

## 2026-10-31 · Musée de Cluny Daily, a prototype

- **The user:** "any other free art source like the met?", then of the Musée de Cluny, not in Paris
  Musées' open collections, "is there a way to use wikimedia commons to display that kind of thing in
  a daily widget", "Try a dedicated widget, local work for now, having less than a year is ok for the
  POC", "can deviate from daily art freely and be its own style".
- **Chosen:** its own widget (`public/uwa/cluny-daily.xhtml`, From the lab): the works Wikidata places
  at the museum (collection or location) with a picture on Commons under a free licence (public
  domain, CC0, CC BY, CC BY-SA), listed with each picture's credit by `scripts/commons-snapshot.mjs cluny`
  (116 works, about four months); nothing asked of Wikidata or Commons from the widget, only the
  day's picture; each picture's credit under it. A manuscript page for a look: parchment, rubric red,
  a gilt frame, an illuminated initial, the system's book serifs (no font shipped yet).
- **Turned down for now:** Commons' category tree (about 1,600 photos, uneven, needing curation), and
  a "Source:" setting on The Met Daily Art.

## Later, from other entries

- 2026-10-31: `scripts/commons-snapshot.mjs` came to make the Gemäldegalerie's list too (here: `cluny-snapshot.mjs`).
- 2026-11-01: Add content's Art panel; Musée de Cluny Daily stayed in From the lab. The picture window opens Commons'
  copy 1920px wide when the original is wider (`ow` in the list: 87 pictures).
- 2026-11-11: rewritten in SWA with the others (the user, of this file, not yet committed: "Include it").
- 2026-11-12: "it seems we released local widgets that were not meant to be released like podomoro or cluny, revert
  and keep them local": `cluny-daily.swa.html` taken out of the repository, kept on disk.
- 2026-11-13: its credit in fields (the SWA file, 0.3): the work's page, the photographer and the licence's address
  for the Commons photos that ask for them.
- 2026-11-15: moved here; `uwaRenames.ts` no longer sends `/uwa/cluny-daily.xhtml` to the SWA file.
