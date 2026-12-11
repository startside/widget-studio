// Musée de Cluny Daily's list of works (daily-cluny-works.js, beside this file), from Wikidata and Wikimedia Commons:
// the works Wikidata places in the museum (its collection, P195, or its location, P276) that have a picture on Commons
// (P18), each with what its label needs and the picture's credit, read from Commons: its author, its licence and their
// links. Only free licences that allow it to be shown as it is: public domain, CC0, CC BY, CC BY-SA, each credited under
// the picture. The widget (cluny-daily.swa.html) loads the file with <script src> and then asks nothing of Wikidata or
// Commons, only the day's picture from Wikimedia's image servers.
//
// A copy of Startside's scripts/commons-snapshot.mjs, taken out with the prototype (November 15, 2026), which still
// makes the Gemäldegalerie's list: the branches for that museum's options (walls, extras, tour, first…) are still
// here, unused.
//
//   node cluny-snapshot.mjs    (a few requests, a second apart)
//
// Run it again now and then: Wikidata gains works, pictures change.

import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const MUSEUMS = {
  cluny: {
    name: 'Musée de Cluny',
    qid: 'Q1124095',
    out: 'daily-cluny-works.js',
    global: 'DailyCluny',
    titles: ['fr', 'en'],
    // Not works: the museum's exhibitions, and the garden's fountain (Wikidata places them there too).
    notWork: /exhibition|fountain/i,
  },
};
const key = 'cluny';
const MUSEUM = MUSEUMS[key];
const OUT = join(import.meta.dirname, MUSEUM.out);
// Wikimedia asks for a User-Agent naming the tool and where it comes from; never a person's address (the user).
const UA = 'startside/0.1 (https://startside.app)';
/** The picture's width in the widget: Commons makes it (a thumbnail), the original only when opened full size. */
const THUMB = 800;
/** The picture window's width at most: one of Commons' standard thumbnail widths, so its copy is made once and kept. */
const LARGE = 1920;

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
let last = 0;
async function get(url, init = {}) {
  const wait = last + 1000 - Date.now();
  if (wait > 0) await sleep(wait);
  last = Date.now();
  const r = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...init.headers } });
  if (!r.ok) throw new Error(`${r.status} for ${url}`);
  return r.json();
}

// The works with a picture: the title in the museum's languages (MUSEUM.titles, first found), the kind, the maker and the
// materials in English (the widget's language; another where Wikidata has none), the date's year.
const [L1, L2] = MUSEUM.titles;
// With walls: the painter's countries (P27) and the painting's country of origin (P495), for its school.
const countries = MUSEUM.walls
  ? `(GROUP_CONCAT(DISTINCT ?p1; separator="|") AS ?painterCountries) (GROUP_CONCAT(DISTINCT ?o1; separator="|") AS ?origins) (GROUP_CONCAT(DISTINCT ?b1; separator="|") AS ?births)`
  : '';
const countryJoins = MUSEUM.walls
  ? `OPTIONAL { ?item wdt:P170 ?pc . ?pc wdt:P27 ?pcc . ?pcc rdfs:label ?p1 . FILTER(LANG(?p1) = "en") }
  OPTIONAL { ?item wdt:P495 ?oc . ?oc rdfs:label ?o1 . FILTER(LANG(?o1) = "en") }
  OPTIONAL { ?item wdt:P1071 ?lc . ?lc rdfs:label ?o1 . FILTER(LANG(?o1) = "en") }
  OPTIONAL { ?item wdt:P170 ?pb . ?pb wdt:P19 ?bp . ?bp wdt:P17 ?bpc . ?bpc rdfs:label ?b1 . FILTER(LANG(?b1) = "en") }`
  : '';
const query = `
SELECT ?item ?title ?image (SAMPLE(?k1) AS ?kind) (SAMPLE(?c1) AS ?maker) (MIN(?d) AS ?made)
       (GROUP_CONCAT(DISTINCT ?m1; separator=", ") AS ?materials) ${countries} WHERE {
  { ?item wdt:P195 wd:${MUSEUM.qid} } UNION { ?item wdt:P276 wd:${MUSEUM.qid} }
  ?item wdt:P18 ?image .
  OPTIONAL { ?item rdfs:label ?t1 . FILTER(LANG(?t1) = "${L1}") }
  OPTIONAL { ?item rdfs:label ?t2 . FILTER(LANG(?t2) = "${L2}") }
  BIND(COALESCE(?t1, ?t2) AS ?title)
  OPTIONAL { ?item wdt:P31 ?k . ?k rdfs:label ?k1 . FILTER(LANG(?k1) = "en") }
  # "mul": the name for every language, which Wikidata now gives many painters instead of an English one (Dürer).
  OPTIONAL { ?item wdt:P170 ?c . ?c rdfs:label ?c1 . FILTER(LANG(?c1) IN ("en", "mul", "${L1}", "${L2}")) }
  OPTIONAL { ?item wdt:P571 ?d }
  OPTIONAL { ?item wdt:P186 ?m . ?m rdfs:label ?m1 . FILTER(LANG(?m1) = "en") }
  ${countryJoins}
}
GROUP BY ?item ?title ?image`;

/**
 * A painting's wall at the Gemäldegalerie when its room isn't known (roomOf), by school and period, as the museum hangs
 * them (the user, October 2026, with the museum's colour scheme: "could you do something based on this information?";
 * the tones and the rooms then measured in the museum's virtual tour: "do 1. 2. and 3."): grey for early German and
 * Netherlandish painting, olive for Dutch and Flemish, coral for Italian and Spanish from 1500 to 1650, beige for early
 * Italian, for French, British and German painting from the 17th century and later Italian, and for anything unknown.
 * Read from the painter's birthplace's country (many old masters have no citizenship on Wikidata, and some a
 * misleading one: Raphael's is "Holy Roman Empire"), else their citizenship, else the painting's country of origin or
 * where it was made; and its year (none: taken as 1550).
 */
function wallOf(countryText, year) {
  const c = countryText.toLowerCase();
  // No date: taken as mid-16th-century, the middle of the collection.
  const y = Number(year) || 1550;
  const italySpain =
    /ital|venice|florence|milan|papal|naples|genoa|siena|mantua|ferrara|urbino|lucca|savoy|sicily|tuscany|bologna|correggio|parma|modena|verona|padua|rome|spain|castile|aragon|portugal/;
  const west = /france|french|lorraine|england|great britain|united kingdom|scotland|ireland|united states/;
  const lowlands =
    /netherland|low countries|dutch|flanders|flemish|brabant|holland|belgi|burgund|liège|utrecht|seventeen provinces|antwerp|bruges|ghent|haarlem|amsterdam|leiden|delft/;
  const german =
    /german|holy roman|bavaria|saxony|swabia|austria|switzerland|swiss|three leagues|basel|prussia|brandenburg|hesse|brunswick|frankfurt|strasbourg|cologne|nuremberg|augsburg|habsburg|denmark|sweden|polish|poland|estonia/;
  // The Low Countries, then the south, then the German lands ("Holy Roman Empire" also covered northern Italy).
  if (lowlands.test(c)) return y < 1580 ? 'grey' : 'olive';
  if (italySpain.test(c)) return y < 1500 ? 'beige' : y < 1650 ? 'coral' : 'beige';
  if (west.test(c)) return 'beige';
  if (german.test(c)) return y < 1600 ? 'grey' : 'beige';
  return 'beige';
}

/**
 * A painting's room in the museum's index (the tour's), matched by the painter's name and the title's words; else the
 * room where most of its painter's works in the index hang (their other works likely there, or kept in store); '' when
 * the painter isn't in it. Titles too common for one painter ("Portrait of a Young Man" twice) aren't matched one to one.
 */
const plain = (t) =>
  String(t ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const STOP = new Set('the a an of and with in on at to his her its st saint der die das des von van de del della di da le la et und mit portrait'.split(' '));
const titleWords = (t) => (plain(t).match(/[a-z]+/g) ?? []).filter((x) => x.length > 2 && !STOP.has(x));
const surnames = (a) => (plain(a.includes(',') ? a.split(',')[0] : a).match(/[a-z]+/g) ?? []).filter((x) => x.length > 2);
function roomOf(w) {
  if (!register.length || !w.maker) return '';
  const mine = new Set(surnames(w.maker));
  const theirs = register.filter((r) => surnames(r.artist).some((x) => mine.has(x)));
  if (!theirs.length) return '';
  const words = new Set(titleWords(w.title));
  let best = null;
  let score = 0;
  for (const r of theirs) {
    const rw = titleWords(r.title);
    if (!rw.length || !words.size) continue;
    const s = rw.filter((x) => words.has(x)).length / Math.min(rw.length, words.size);
    if (s > score) [score, best] = [s, r];
  }
  if (best && score >= 0.6 && theirs.filter((r) => r.title === best.title).length === 1) return best.room;
  const count = {};
  for (const r of theirs) count[r.room] = (count[r.room] ?? 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
}
const rows = (
  await get('https://query.wikidata.org/sparql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json' },
    body: new URLSearchParams({ query }),
  })
).results.bindings;

// The extras, asked apart (the main question would grow too heavy): the painting's inventory number in this museum
// (P217, its collection qualifier this museum's or none), and its painter's birth and death, year and place.
const inventory = new Map();
const lives = new Map();
// Its object in the museum's online collection (SMB-digital, P8923): the label's title links to it (the user, October
// 2026: "could we link to SMB from wikidata data", in English: search.smb.museum/en/object/obj-<id>).
const smb = new Map();
const register = [];
if (MUSEUM.extras) {
  const sparql = async (q) =>
    (
      await get('https://query.wikidata.org/sparql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json' },
        body: new URLSearchParams({ query: q }),
      })
    ).results.bindings;
  for (const b of await sparql(`SELECT ?item (SAMPLE(?inv) AS ?number) WHERE {
    ?item wdt:P195 wd:${MUSEUM.qid} ; p:P217 ?st . ?st ps:P217 ?inv .
    OPTIONAL { ?st pq:P195 ?col } FILTER(!BOUND(?col) || ?col = wd:${MUSEUM.qid})
  } GROUP BY ?item`))
    inventory.set(b.item.value.split('/').pop(), b.number.value);
  for (const b of await sparql(`SELECT ?item (MIN(?b) AS ?born) (MIN(?d) AS ?died) (SAMPLE(?bp1) AS ?bornAt) (SAMPLE(?dp1) AS ?diedAt) WHERE {
    ?item wdt:P195 wd:${MUSEUM.qid} ; wdt:P170 ?p .
    OPTIONAL { ?p wdt:P569 ?b }
    OPTIONAL { ?p wdt:P570 ?d }
    OPTIONAL { ?p wdt:P19 ?bp . ?bp rdfs:label ?bp1 . FILTER(LANG(?bp1) = "en") }
    OPTIONAL { ?p wdt:P20 ?dp . ?dp rdfs:label ?dp1 . FILTER(LANG(?dp1) = "en") }
  } GROUP BY ?item`)) {
    const year = (v) =>
      /^(-?)0*(\d{1,4})/
        .exec(v ?? '')
        ?.slice(1)
        .reverse()
        .join('') ?? '';
    const end = (y, at) => [y, at].filter(Boolean).join(' ');
    const born = end(year(b.born?.value), b.bornAt?.value);
    const died = end(year(b.died?.value), b.diedAt?.value);
    // As the museum's labels have it: "1430 Venice – 1516 Venice".
    if (born || died) lives.set(b.item.value.split('/').pop(), `${born || '?'} – ${died || '?'}`);
  }
  for (const b of await sparql(`SELECT ?item (SAMPLE(?id) AS ?smb) WHERE { ?item wdt:P195 wd:${MUSEUM.qid} ; wdt:P8923 ?id } GROUP BY ?item`))
    if (/^\d+$/.test(b.smb.value)) smb.set(b.item.value.split('/').pop(), b.smb.value);
  console.log(`${inventory.size} inventory numbers, ${lives.size} painters' lives, ${smb.size} SMB-digital objects`);
  // The museum's own index of the paintings on show, with their rooms (its virtual tour, photographed 2020–2022: the
  // user, October 2026: "look what I found https://storage.smb.museum/Virtueller_Rundgang/Rundgang_Gemaeldegalerie/"),
  // one file: "Aachen, Hans von" then "→ Laughing Man with a Glass of Wine (Room 11)".
  if (MUSEUM.tour) {
    const r = await fetch(MUSEUM.tour, { headers: { 'User-Agent': UA } });
    const xml = r.ok ? await r.text() : '';
    let artist = '';
    for (const line of xml.split(/\r?\n/)) {
      const m = /">→\s*(.*?)<\/a>\s*\(Room ([^)]+)\)/.exec(line);
      if (m) register.push({ artist, title: m[1].replace(/&amp;/g, '&').trim(), room: m[2] });
      else {
        const a = line.replace(/<[^>]+>/g, '').trim();
        if (a && !a.startsWith('→') && a.length < 80 && !line.includes('<div')) artist = a.replace(/&amp;/g, '&');
      }
    }
    console.log(`${register.length} paintings in the museum's index`);
  }
}

// One picture a work (the first), the work once.
const byItem = new Map();
for (const b of rows) {
  const id = b.item.value.split('/').pop();
  if (byItem.has(id) || !b.title) continue;
  byItem.set(id, {
    id,
    title: b.title.value,
    kind: b.kind?.value ?? '',
    maker: b.maker?.value ?? '',
    year: /^(-?\d{1,4})/.exec(b.made?.value ?? '')?.[1]?.replace(/^0+(?=\d)/, '') ?? '',
    materials: b.materials?.value ?? '',
    // The birthplace's country first: Wikidata's citizenships can mislead (Raphael's is "Holy Roman Empire").
    ...(MUSEUM.walls ? { countries: b.births?.value || b.painterCountries?.value || b.origins?.value || '' } : {}),
    ...(inventory.has(id) ? { inv: inventory.get(id) } : {}),
    ...(lives.has(id) ? { life: lives.get(id) } : {}),
    ...(smb.has(id) ? { smb: smb.get(id) } : {}),
    file: decodeURIComponent(b.image.value.split('/Special:FilePath/')[1]).replace(/_/g, ' '),
  });
}
console.log(`${byItem.size} works with a picture`);

// Each picture's credit and sizes, ten at a time, following Commons' "continue" (asked for fifty with their details,
// it answered for a dozen and left the rest for later).
const text = (html) =>
  String(html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
// The author as a credit says it: Commons' "No machine-readable author provided. X assumed" is X; "own work" in any of
// its languages says nothing (the file's page, linked, says who).
const who = (t) =>
  t
    .replace(/^No machine-readable author provided\.\s*(.+?) assumed.*$/i, '$1')
    .replace(/^©\s*/, '')
    .replace(/^(own work|travail personnel|photo(g?rp?ahie)? personnelle|eigenes werk)$/i, '')
    .slice(0, 120)
    .trim();
const files = [...new Set([...byItem.values()].map((w) => w.file))];
const info = new Map();
/** A picture as the list needs it, from Commons' answer about it. */
function describe(ii) {
  const m = ii.extmetadata ?? {};
  return {
    thumb: ii.thumburl,
    full: ii.url,
    page: ii.descriptionurl,
    width: ii.thumbwidth,
    height: ii.thumbheight,
    // The original's width: past LARGE, the picture window shows Commons' copy of that width instead (ow).
    originalWidth: ii.width,
    // Who to credit: the attribution the author asked for, else the author.
    author: who(text(m.Attribution?.value || m.Artist?.value)),
    licence: text(m.LicenseShortName?.value),
    // A visitor's photograph, not a museum's or an archive's scan: often with its frame in it (the user, October
    // 2026: "some art is photographied framed, can we remove the frame in this case?"), so the widget adds none.
    // Read from its credit and author: museums and archives (the SMB's own, Google Arts & Culture, Bildindex, bpk,
    // RKD, the Yorck Project) scan the painting alone; "own work", "self-photographed" and the photographers who
    // upload their visits (Sailko, Dosseman, anagoria…) mostly don't.
    photo: (() => {
      const said = `${text(m.Credit?.value)} ${text(m.Artist?.value)}`.toLowerCase();
      if (/staatliche museen|smb\.museum|google|bildindex|bpk|rkd|yorck|web gallery|historisches museum|wga\.hu/.test(said)) return false;
      return /own work|self-photographed|selbst fotografiert|eigenes werk|anagoria|sailko|dosseman|oursana|photograph(ed)? by/.test(said);
    })(),
    // The museum's own photograph (the Staatliche Museen zu Berlin's, given to Commons since 2022) or Google Arts &
    // Culture's (the Google Art Project's): the usual high quality (museumOnly).
    museum: /staatliche museen|smb\.museum|google/.test(`${text(m.Credit?.value)} ${text(m.Artist?.value)} ${text(m.Attribution?.value)}`.toLowerCase()),
    licenceUrl: m.LicenseUrl?.value ?? '',
  };
}
for (let i = 0; i < files.length; i += 10) {
  const base = {
    action: 'query',
    titles: files
      .slice(i, i + 10)
      .map((f) => `File:${f}`)
      .join('|'),
    prop: 'imageinfo',
    iiprop: 'url|size|extmetadata',
    iiurlwidth: String(THUMB),
    format: 'json',
    formatversion: '2',
  };
  let more = {};
  for (;;) {
    const r = await get(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ ...base, ...more })}`);
    const norm = new Map((r.query.normalized ?? []).map((n) => [n.to, n.from]));
    for (const p of r.query.pages) {
      const ii = p.imageinfo?.[0];
      if (!ii?.thumburl) continue;
      info.set((norm.get(p.title) ?? p.title).replace(/^File:/, ''), describe(ii));
    }
    if (!r.continue) break;
    more = r.continue;
  }
}

// Free to show as it is, credited: public domain, CC0, CC BY, CC BY-SA (any version, ported ones too).
const free = (l) => /^(public domain|pd\b|cc0|cc[ -]by(-sa)?[ -]\d)/i.test(l);

// A visitor's photograph replaced by a scan of the same painting (the user, October 2026: "can we filter things that are
// professionally done by the museum team and skip visitor's photos?"): another file on Commons saying it represents the
// work (P6243), from a museum, an archive or an image library; none, the painting is left out. With museumOnly, any
// picture not the museum's or Google's is replaced the same way, by one of theirs.
const dropped = {};
const good = (d) => !d.photo && (!MUSEUM.museumOnly || d.museum);
if (MUSEUM.scansOnly) {
  for (const w of byItem.values()) {
    const i = info.get(w.file);
    if (!i || good(i)) continue;
    const found = await get(
      `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: 'query', list: 'search', srsearch: `haswbstatement:P6243=${w.id}`, srnamespace: '6', srlimit: '10', format: 'json', formatversion: '2' })}`,
    );
    const others = (found.query?.search ?? []).map((x) => x.title).filter((t) => t.replace(/^File:/, '') !== w.file);
    let scan = null;
    if (others.length) {
      const r = await get(
        `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: 'query', titles: others.join('|'), prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: String(THUMB), format: 'json', formatversion: '2' })}`,
      );
      for (const p of r.query?.pages ?? []) {
        const ii = p.imageinfo?.[0];
        if (!ii?.thumburl) continue;
        const d = describe(ii);
        if (good(d) && free(d.licence)) {
          scan = [p.title.replace(/^File:/, ''), d];
          break;
        }
      }
    }
    if (scan) {
      info.set(scan[0], scan[1]);
      w.file = scan[0];
    } else w.drop = i.photo ? "a visitor's photo only" : "not the museum's or Google's picture";
  }
}

// Black and white photographs left out: paintings lost in 1945, Wikidata still listing them in the collection with an old
// photograph (the user, October 2026: "we can remove the lost in 1945 stuff"; neither Wikidata nor Commons marks them).
// Each picture's small thumbnail looked at in a browser (its colour: almost none), grisailles excepted, the answers kept
// for the next run (node_modules/.cache).
/** Colour photographs of nearly colourless paintings, which the measure below takes for black and white. */
const COLOUR_ANYWAY = new Set(['Balthasar van der Ast (1593-94 - 1657) - Quince blossom branch and snail shells - 934B - Gemäldegalerie.jpg']);
if (MUSEUM.colourOnly) {
  /* global createImageBitmap, OffscreenCanvas -- run in the browser's page (page.evaluate) */
  const { chromium } = await import('playwright-core');
  const cacheFile = join(import.meta.dirname, `.commons-colour-${key}.json`);
  let cache = {};
  try {
    cache = JSON.parse(await readFile(cacheFile, 'utf8'));
  } catch {
    // None yet.
  }
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  let n = 0;
  for (const w of byItem.values()) {
    if (w.drop || /grisaille/i.test(w.kind)) continue;
    const i = info.get(w.file);
    if (!i?.thumb) continue;
    if (!(w.file in cache)) {
      const small = i.thumb.replace(/\/(\d+)px-/, '/120px-');
      // Fetched here, with our User-Agent; only decoded in the browser.
      const bytes = await fetch(small, { headers: { 'User-Agent': UA } })
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null);
      cache[w.file] = bytes
        ? await page
            .evaluate(async (b64) => {
              const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
              const c = new OffscreenCanvas(bmp.width, bmp.height);
              const g = c.getContext('2d');
              g.drawImage(bmp, 0, 0);
              const d = g.getImageData(0, 0, bmp.width, bmp.height).data;
              let chroma = 0;
              for (let k = 0; k < d.length; k += 4) chroma += Math.max(d[k], d[k + 1], d[k + 2]) - Math.min(d[k], d[k + 1], d[k + 2]);
              return chroma / (d.length / 4);
            }, Buffer.from(bytes).toString('base64'))
            .catch(() => -1)
        : -1;
      if (++n % 100 === 0) {
        console.log(`${n} pictures looked at`);
        await writeFile(cacheFile, JSON.stringify(cache));
      }
      await sleep(250);
    }
    // Under 6.5 of 255 on average between a pixel's strongest and weakest channel: a black and white photograph (a sepia
    // one too). Looked at, November 2026: 432 under 2, the paintings burnt in the Friedrichshain flak tower; the black and
    // white ones up to 6.2, the colour ones from 6.7 (dark Dutch portraits and still lifes), but one under.
    if (cache[w.file] >= 0 && cache[w.file] < 6.5 && !COLOUR_ANYWAY.has(w.file)) w.drop = 'black and white';
  }
  await writeFile(cacheFile, JSON.stringify(cache));
  await browser.close();
}

const works = [];
const refused = [];
for (const w of byItem.values()) {
  if (MUSEUM.notWork.test(w.kind)) continue;
  if (w.drop) {
    dropped[w.drop] = (dropped[w.drop] ?? 0) + 1;
    continue;
  }
  const i = info.get(w.file);
  // Wikimedia's own image servers only (thumbnails come from either).
  if (!i?.thumb || !/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(i.thumb)) continue;
  if (!free(i.licence)) {
    refused.push(`${w.id} ${i.licence || '(no licence)'}`);
    continue;
  }
  const pd = /^(public domain|pd\b|cc0)/i.test(i.licence);
  // Compact (the Gemäldegalerie's list was 2 MB with three long addresses a work): the file's path on Commons
  // ("3/3d/Name.jpg") and the thumbnail's width, from which the widget makes the thumbnail's address, the original's and
  // the file's page (commonsUrls in the widgets); `th`, the thumbnail's own name, only where it isn't "<tw>px-<name>"
  // (a TIFF's or a PDF's thumbnail is a JPEG: "960px-Name.tif.jpg"; a long name's is "960px-thumbnail.jpg"). A picture
  // smaller than THUMB has no thumbnail, its original given instead: no `tw`, the widget shows the original.
  const t = /\/thumb\/(.+?)\/(\d+)px-([^/?]+)/.exec(i.thumb) ?? /\/commons\/([0-9a-f]\/[0-9a-f]{2}\/[^/?]+)/.exec(i.thumb);
  if (!t) {
    refused.push(`${w.id} (picture address: ${i.thumb.slice(0, 60)})`);
    continue;
  }
  const name = t[1].split('/').pop();
  const { file: _file, countries: _countries, ...label } = w;
  if (MUSEUM.walls) label.wall = wallOf(w.countries ?? '', w.year);
  const room = roomOf(w);
  if (room) label.room = room;
  works.push({
    ...label,
    img: t[1],
    ...(t[2] ? { tw: Number(t[2]) } : {}),
    ...(t[2] && t[3] !== name ? { th: `${t[2]}px-${t[3]}` } : {}),
    w: i.width,
    h: i.height,
    // Wider than LARGE: the picture window opens Commons' copy LARGE wide, not the original (the user, October 2026, of
    // originals of 10 MB and more); narrower, the original itself.
    ...(t[2] && i.originalWidth > LARGE ? { ow: i.originalWidth } : {}),
    ...(pd ? {} : { author: i.author, licenceUrl: i.licenceUrl }),
    licence: i.licence,
    ...(i.photo ? { photo: 1 } : {}),
  });
}
// In Wikidata's order (its ids): the same list on every run but for what changed there.
works.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
console.log(`${works.length} kept, ${refused.length} left out:${refused.length ? ` ${refused.join(', ')}` : ''}`, JSON.stringify(dropped));

// The days already shown never change (the user, November 2026: "Pictures in the past should be immmutable, we'll reserve
// the right to edit the one in the future"): `days`, each day's work id from the first day to today. The days the list
// before this one fixed stay; the days since then are what it showed (the widget's own choice, index, over its works);
// a work they show that this list no longer has stays in `kept`. Today and the days after: the widget's choice over this
// list (the user, November 2026, of the day's painting in a poor scan: today may still change, as the Rijksmuseum's did).
let days;
let kept;
if (MUSEUM.first) {
  const DAY = 24 * 60 * 60 * 1000;
  const dayOf = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2000, 0, 1)) / DAY);
  const now = new Date();
  const first = dayOf(...MUSEUM.first);
  const today = dayOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
  // The widget's index: the works in a stride prime to their number, a day apart.
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const pick = (list, day) => {
    let stride = 769;
    while (gcd(stride, list.length) !== 1) stride++;
    return list[(((day * stride) % list.length) + list.length) % list.length];
  };
  let before = null;
  try {
    const text = await readFile(OUT, 'utf8');
    before = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch {
    // The first list.
  }
  const shown = before?.works?.length ? before.works : works;
  const beforeDays = Array.isArray(before?.days) ? before.days : [];
  const known = new Map([...(before?.kept ?? []), ...(before?.works ?? []), ...works].map((w) => [w.id, w]));
  days = [];
  for (let d = first; d < today; d++) days.push(beforeDays[d - first] ?? pick(shown, d).id);
  const listed = new Set(works.map((w) => w.id));
  kept = [...new Set(days)].filter((id) => !listed.has(id)).map((id) => known.get(id));
  console.log(`${days.length} days fixed, ${kept.length} of their works no longer listed`);
}

const made = new Date().toISOString().slice(0, 10);
const body =
  `// Made by scripts/commons-snapshot.mjs ${key} on ${made}: do not edit by hand.\n` +
  `// The ${MUSEUM.name}'s works on Wikidata with a free picture on Wikimedia Commons, each with its credit.\n` +
  `window.${MUSEUM.global} = ${JSON.stringify({ made, works, ...(days ? { days, kept } : {}) })};\n`;
await writeFile(`${OUT}.tmp`, body);
await rename(`${OUT}.tmp`, OUT);
console.log(`Written: ${OUT}`);
