// Une œuvre par jour's list of works: the 30 chosen from Sacha's candidates (data/music-candidates.json, made by
// commons-audio.mjs), written in the widget's shape to data/music.json, and a page to listen to them first,
// data/music-shortlist.md. Lou, November 20, 2026.
// node sandbox/camille/music-of-the-day/tools/music-shortlist.mjs [--offline]   (an unknown option refused, exit 2: lib/args.mjs)
// Checked before anything is written (Camille, in place of listening to each): the performer is named (not the
// composer, not an uploader's handle, not "unknown"), the duration is known and 2 to 12 minutes, and the MP3 answers
// (a 1 KB range request: 200 or 206, audio/mpeg); --offline skips that last one. Any failure: listed, nothing written.
// The choice (Camille's brief): 14 Bach, 10 Debussy, 6 Satie; a named performer, 2 to 12 minutes, public domain or CC0
// first, then CC BY or BY-SA; works varied. Each is picked by its Commons file page; its title and performer are written
// here by hand (the candidates' fields often name the composer or the uploader as the performer). A file no longer among
// the candidates stops the script.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parse } from '../../../../tools/lib/args.mjs';

const { values } = parse(import.meta.url, { offline: { type: 'boolean' } }, { allowPositionals: false });
const data = join(dirname(dirname(fileURLToPath(import.meta.url))), 'data');
const BACH = 'Johann Sebastian Bach';
const DEBUSSY = 'Claude Debussy';
const SATIE = 'Erik Satie';
const file = (name) => 'https://commons.wikimedia.org/wiki/File:' + name;

// [composer, Commons file name (as in its page's address), title, performer]
const CHOSEN = [
  [BACH, 'BWV_1069_R%C3%A9jouissance_(Adolf_Busch_1937).ogg', 'Suite pour orchestre nº 4, BWV 1069 : Réjouissance', 'Adolf Busch (1937)'],
  [BACH, 'Concerto_for_two_violins_Part_1_(1915_recording).mp3', 'Concerto pour deux violons, BWV 1043 (extrait)', 'Fritz Kreisler (1915)'],
  [BACH, 'BWV_82_Aria_Ich_habe_genung_Hotter_Philharmonia.oga', 'Cantate BWV 82 : air « Ich habe genung »', 'Hans Hotter, Philharmonia'],
  [
    BACH,
    'Kimiko_Ishizaka_-_J.S._Bach,_The_Art_of_Fugue,_BWV_1080_-_08_Contrapunctus_8_a_3.flac',
    'L’Art de la fugue, BWV 1080 : Contrapunctus 8',
    'Kimiko Ishizaka',
  ],
  [BACH, 'Goldberg_Variations_BWV_988_22_Variatio_21_Canone_alla_Settima.flac', 'Variations Goldberg, BWV 988 : variation 21', 'Kimiko Ishizaka'],
  [BACH, 'VIVALDI-BACH;_Concerto_in_D_Major_2._Larghetto,_BWV._972.ogg', 'Concerto en ré majeur d’après Vivaldi, BWV 972 : Larghetto', 'Wanda Landowska'],
  [
    BACH,
    'Bach%27s_%22Little%22_Fugue_in_G_Minor,_BWV_578_-_Huffman_Winds_-_United_States_Air_Force_Band_of_Flight.mp3',
    'Petite fugue en sol mineur, BWV 578 (pour vents)',
    'Huffman Prairie Winds, US Air Force Band of Flight',
  ],
  [BACH, 'Bach,_BWV_147,_10._Jesus_bleibet_meine_Freude.ogg', 'Cantate BWV 147 : « Jesus bleibet meine Freude »', 'Orchestra Gli Armonici'],
  [
    BACH,
    'Bach-Siloti,_Prelude_in_B_minor_(J._S._Bach,_arranged_Siloti),_arrangement_of_Prelude_in_E_minor_BWV_855a.ogg',
    'Prélude en si mineur (arr. Siloti, d’après BWV 855a)',
    'Felipe Sarro',
  ],
  [
    BACH,
    'PDP-CH_-_Chicago_Symphony_Orchestra,_Frederick_Stock_-_Orchestral_Suite_No._2_in_B_minor,_BWV_1067,_Rondeau,_Sarabande,_Bourree_-_Bach_-_Hmv-d1674-6-0654.flac',
    'Suite pour orchestre nº 2, BWV 1067 : Rondeau, Sarabande, Bourrée',
    'Chicago Symphony Orchestra, Frederick Stock',
  ],
  [BACH, 'French-suite-5-gigue-BWV_816.ogg', 'Suite française nº 5, BWV 816 : Gigue', 'Joel Mayes'],
  [BACH, 'Bach,_Toccata_und_Fuge_d-moll_BWV_565,_Norbert_Schenk.mp3', 'Toccata et fugue en ré mineur, BWV 565', 'Norbert Schenk'],
  [
    BACH,
    'Johann_Sebastian_Bach_-_BWV_997_-_Lute_Suite_No._2_in_C_minor_-_3._Sarabande_-_Flute_and_Harpsichord.ogg',
    'Suite pour luth nº 2, BWV 997 : Sarabande (flûte et clavecin)',
    'Alex Murray, Martha Goldstein',
  ],
  [BACH, 'IMSLP173147-PMLP164349-Bach_BWV1007_CelloSuite1_01_darjac.ogg', 'Suite pour violoncelle nº 1, BWV 1007 : Prélude', 'Darrell Jacobi'],
  [
    DEBUSSY,
    'Claude_Debussy_-_Pr%C3%A9ludes_(Livre_I)_-_X._La_Cath%C3%A9drale_engloutie_(Marcelle_Meyer,_1956).flac',
    'Préludes, livre I : La Cathédrale engloutie',
    'Marcelle Meyer (1956)',
  ],
  [
    DEBUSSY,
    'Claude_Debussy_-_Pr%C3%A9ludes_(Livre_I)_-_VIII._La_Fille_aux_cheveux_de_lin_(Marcelle_Meyer,_1956).flac',
    'Préludes, livre I : La Fille aux cheveux de lin',
    'Marcelle Meyer (1956)',
  ],
  [DEBUSSY, 'Claude_Debussy,_Images_-_06_Poissons_d%27or_(Marcelle_Meyer,_1957).flac', 'Images, 2ᵉ série : Poissons d’or', 'Marcelle Meyer (1957)'],
  [
    DEBUSSY,
    'Claude_Debussy,_Quatuor_a_cordes,_op.10_-_I._Anim%C3%A9_et_tr%C3%A8s_d%C3%A9cid%C3%A9_(Quatuor_de_Budapest,_1940).flac',
    'Quatuor à cordes, op. 10 : Animé et très décidé',
    'Quatuor de Budapest (1940)',
  ],
  [DEBUSSY, 'Debussy;_Beau_Soir,Giuseppe_De_Luca,_Victor_64934.ogg', 'Beau Soir', 'Giuseppe De Luca'],
  [DEBUSSY, 'Debussy_-_Melba_-_Romance_(L%27%C3%A2me_%C3%A9vapor%C3%A9e)_-_1913.ogg', 'Romance (« L’âme évaporée »)', 'Nellie Melba (1913)'],
  [DEBUSSY, 'Debussy_-_Syrinx.ogg', 'Syrinx, pour flûte seule', 'Sarah Bassingthwaite'],
  [DEBUSSY, 'Claude_Debussy_-_Premi%C3%A8re_Arabesque_-_Patrizia_Prati.ogg', 'Première Arabesque', 'Patrizia Prati'],
  [DEBUSSY, 'Debussy_-_Sarabande_from_Pour_le_piano.ogg', 'Pour le piano : Sarabande', 'La Pianista'],
  [
    DEBUSSY,
    'Claude_Debussy_-_Menuet_N%C2%BA3_de_la_petite_Suite_-_David_Hernando_Vitores_-_Kayoko_Morimoto_(Wasei_Duo).ogg',
    'Petite Suite : Menuet',
    'Wasei Duo (David Hernando Vitores, Kayoko Morimoto)',
  ],
  [SATIE, 'Satie_Gymnopedie_No_1_performed_by_Michael_Laucke.flac', 'Gymnopédie nº 1', 'Michael Laucke'],
  [SATIE, 'Satie_Gymnopedie_No_2_performed_by_Michael_Laucke.flac', 'Gymnopédie nº 2', 'Michael Laucke'],
  [
    SATIE,
    'Erik_Satie_-_Gymnopedie_No.3_-_Arr_for_soprano_saxophone_and_strings_-_David_Hernando_Vitores.ogg',
    'Gymnopédie nº 3 (arr. saxophone soprano et cordes)',
    'David Hernando Vitores',
  ],
  [SATIE, 'Satie_-_Gnossienne_1.ogg', 'Gnossienne nº 1', 'La Pianista'],
  [SATIE, 'Gnossienne_3_(Satie).ogg', 'Gnossienne nº 3', 'La Pianista'],
  [SATIE, 'Gnossienne_6_(Satie).ogg', 'Gnossienne nº 6', 'La Pianista'],
];

const candidates = JSON.parse(readFileSync(join(data, 'music-candidates.json'), 'utf8')).candidates;
const same = (a, b) => decodeURIComponent(a).replace(/ /g, '_') === decodeURIComponent(b).replace(/ /g, '_');
const works = CHOSEN.map(([composer, name, title, performer], i) => {
  const c = candidates.find((x) => same(x.filePage, file(name)));
  if (!c) {
    console.error(`${i + 1}. not among the candidates: ${file(name)}`);
    process.exit(1);
  }
  if (c.composer !== composer) {
    console.error(`${i + 1}. ${c.composer}, not ${composer}: ${c.filePage}`);
    process.exit(1);
  }
  const free = /^(public domain|cc0)/i.test(c.licence);
  return {
    composer,
    title,
    performer,
    // Commons' tracking query (utm_…) off: an original MP3's address comes with it.
    url: c.mp3.split('?')[0],
    page: c.filePage,
    licence: c.licence,
    ...(c.licenceUrl && !free ? { licenceUrl: c.licenceUrl.replace(/^http:/, 'https:') } : {}),
    duration: c.durationSeconds,
  };
});

// ---------------------------------------------------------------- the checks

const problems = [];
const surname = (name) => name.split(' ').pop().toLowerCase();
// A named performer: words with a capital (a person, an ensemble), not the composer, not a handle or a placeholder.
function namedPerformer(w) {
  const p = (w.performer || '').trim();
  const plain = p.replace(/\s*\(\d{4}\)$/, '');
  if (!p || p === '-') {
    return 'no performer';
  }
  if (/user:|uploader|unknown|inconnu|exemple|anonymous|musopen/i.test(p)) {
    return `"${p}" is no performer's name`;
  }
  if (plain.toLowerCase() === w.composer.toLowerCase() || plain.toLowerCase() === surname(w.composer)) {
    return `"${p}" is the composer`;
  }
  // A handle: one word in mixed case or with digits (Mlaucke, Fopseh, NightWolf1223); a named ensemble is fine.
  if (!/\s/.test(plain) && (/\d/.test(plain) || /[a-z][A-Z]/.test(plain) || /^[A-Z][a-z]+$/.test(plain))) {
    return `"${p}" looks like a user name`;
  }
  return null;
}
const label = (w, i) => `${i + 1}. ${w.composer.split(' ').pop()}, ${w.title}`;
for (const [i, w] of works.entries()) {
  const who = namedPerformer(w);
  if (who) {
    problems.push(`${label(w, i)}: ${who}`);
  }
  if (!Number.isFinite(w.duration) || w.duration <= 0) {
    problems.push(`${label(w, i)}: no duration`);
  } else if (w.duration < 120 || w.duration > 720) {
    problems.push(`${label(w, i)}: ${w.duration} s, not 2 to 12 minutes`);
  }
  if (!/^https:\/\/upload\.wikimedia\.org\/.+\.mp3$/.test(w.url)) {
    problems.push(`${label(w, i)}: not an MP3 on upload.wikimedia.org`);
  }
}
// The MP3s answer: one at a time, a pause between (Wikimedia's servers, politely), our own User-Agent.
if (!values.offline) {
  for (const [i, w] of works.entries()) {
    try {
      const res = await fetch(w.url, { headers: { Range: 'bytes=0-1023', 'User-Agent': 'startside/0.1' } });
      const type = res.headers.get('content-type') || '';
      await res.body?.cancel();
      const ok = (res.status === 200 || res.status === 206) && /^audio\/mpeg/.test(type);
      console.log(`  ${ok ? 'ok ' : 'BAD'} ${res.status} ${type.padEnd(10)} ${label(w, i)}`);
      if (!ok) {
        problems.push(`${label(w, i)}: the MP3 answered ${res.status} ${type}`);
      }
    } catch (e) {
      problems.push(`${label(w, i)}: the MP3 didn't answer (${e.message})`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
}
if (problems.length) {
  console.error(`${problems.length} problem${problems.length > 1 ? 's' : ''}, nothing written:\n  ` + problems.join('\n  '));
  process.exit(1);
}

// The credit line, as the widget writes it (music-of-the-day.swa.html, draw()).
const credit = (w) =>
  `Enregistrement : ${w.performer}, ${/^cc0/i.test(w.licence) ? 'CC0' : /^public domain/i.test(w.licence) ? 'domaine public' : w.licence}, via Wikimedia Commons.`;
const clock = (s) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
const counts = {};
works.forEach((w) => (counts[w.composer] = (counts[w.composer] || 0) + 1));
// Days rotate the composers rather than a fortnight of Bach: each work placed at its rank within its composer's, spread
// over the whole list (Bach's 14 every other day or so, Satie's 6 every fifth), ties in Bach, Debussy, Satie order.
const order = [BACH, DEBUSSY, SATIE];
const rank = new Map();
works.forEach((w) => {
  const mine = works.filter((x) => x.composer === w.composer);
  rank.set(w, (mine.indexOf(w) + 0.5) / mine.length + order.indexOf(w.composer) * 1e-6);
});
works.sort((a, b) => rank.get(a) - rank.get(b));
writeFileSync(join(data, 'music.json'), JSON.stringify(works, null, 2) + '\n');
const md = [
  '# Une œuvre par jour: the shortlist',
  '',
  `${works.length} works (${Object.entries(counts)
    .map(([c, n]) => `${n} ${c.split(' ').pop()}`)
    .join(
      ', ',
    )}), chosen from Sacha's Commons candidates by \`tools/music-shortlist.mjs\` (Lou, November 20, 2026), each checked by it: a named performer, a known duration of 2 to 12 minutes, the MP3 answering as audio/mpeg. Each line links its Commons file page; the widget plays its MP3 from upload.wikimedia.org. The credit is the widget's line under the player.`,
  '',
  ...works.map(
    (w, i) =>
      `${i + 1}. **${w.composer.split(' ').pop()}**, ${w.title} · ${w.performer} · ${clock(w.duration)} · ${w.licence} · [Commons](${w.page})  \n   ${credit(w)}`,
  ),
  '',
];
writeFileSync(join(data, 'music-shortlist.md'), md.join('\n'));
console.log(`${works.length} works: ${JSON.stringify(counts)}`);
works.forEach((w, i) =>
  console.log(`${String(i + 1).padStart(2)}. ${w.composer.split(' ').pop()} · ${w.title} · ${w.performer} · ${clock(w.duration)} · ${w.licence}`),
);
console.log('written: data/music.json, data/music-shortlist.md');
