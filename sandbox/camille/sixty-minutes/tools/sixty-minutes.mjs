// "60 minutes de classique": its list of calm, well-known recordings, chosen from Sacha's Commons candidates
// (../music-of-the-day/data/music-candidates.json, made by ../music-of-the-day/tools/commons-audio.mjs), written in the
// widget's shape to data/sixty-minutes.json, with a page to listen to them first (data/sixty-minutes.md); and the
// widget's day programmes simulated over a year. Lou, November 20, 2026.
//
//   node sandbox/camille/sixty-minutes/tools/sixty-minutes.mjs [--offline]       the list: checked, then written
//   node sandbox/camille/sixty-minutes/tools/sixty-minutes.mjs --browse=Chopin    the calm candidates of a composer, to choose from
//   node sandbox/camille/sixty-minutes/tools/sixty-minutes.mjs --simulate [--year=2027]   a year of the widget's programmes
//                                                    (its own planner, run from sixty-minutes.swa.html)
// An unknown option is refused (exit 2; lib/args.mjs since November 21, 2026).
//
// The choice (Camille's brief, from François): "les classiques du classique", calm: slow movements, piano, strings, a
// few voices; no big orchestral finales. Each entry names its Commons file; its title (French), performer and tags are
// written here by hand. Checked before anything is written: a performer named, or none for a public-domain or CC0
// recording only (a CC BY or BY-SA one must credit its author); a duration of 1:30 to 11 minutes; an MP3 on
// upload.wikimedia.org that answers as audio/mpeg (a 1 KB range request, one at a time; --offline skips it). Recordings
// published before 1963 are public domain in the EU (50 years then); Sacha's licence field is taken as it is otherwise.
//
// Tags: what the planner draws on. Instrument (one): piano, cordes, orchestre, voix, clavier (orgue, clavecin, luth),
// vents. Moments: matin, soir, nuit, dimanche, rêve. Seasons: printemps, été, automne, hiver.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { parse } from '../../../../tools/lib/args.mjs';

const camille = dirname(dirname(fileURLToPath(import.meta.url)));
const data = join(camille, 'data');
const candidatesFile = join(camille, '..', 'music-of-the-day', 'data', 'music-candidates.json');
const { values } = parse(
  import.meta.url,
  { browse: { type: 'string' }, year: { type: 'string' }, simulate: { type: 'boolean' }, offline: { type: 'boolean' } },
  { allowPositionals: false },
);
const opt = (name) => values[name] || '';

const { candidates } = JSON.parse(readFileSync(candidatesFile, 'utf8'));
const fileOf = (c) => decodeURIComponent(c.filePage.split('File:')[1] || '');

// ---------------------------------------------------------------- browse

if (opt('browse')) {
  const calm =
    /adagio|andante|largo|larghetto|lento|nocturne|pr[eé]lude|gymnop|gnossienne|clair de lune|r[eê]verie|berceuse|pavane|sarabande|\bair\b|aria|romance|impromptu|moment musical|tr[aä]umerei|ave maria|arabesque|sicilien|apr[eè]s un r[eê]ve|[eé]l[eé]gie|cantabile|s[eé]r[eé]nade|lullaby|morning|solveig|winter|autumn|spring|consolation|barcarolle|m[eé]ditation|valse|waltz|mazurka|invention|goldberg|well-tempered|kinderszenen|lyric|pastoral|dream|wiegenlied|st[aä]ndchen|moonlight|pathetique|elise|minuet|menuet|cantique|requiem|jesu/i;
  const fast = /allegro|presto|vivace|finale|scherzo|toccata|march|marche|polonaise|tarantell|galop|furioso|con fuoco|agitato|rondo/i;
  const who = opt('browse').toLowerCase();
  for (const [i, c] of candidates.entries()) {
    const text = c.title + ' ' + fileOf(c);
    if (c.composer.toLowerCase().includes(who) && c.durationSeconds >= 90 && c.durationSeconds <= 660 && calm.test(text) && !fast.test(text)) {
      console.log(`${i} | ${fileOf(c)} | ${c.performer ?? '-'} | ${c.durationSeconds} s | ${c.licence}`);
    }
  }
  process.exit(0);
}

// ---------------------------------------------------------------- simulate

if (values.simulate) {
  const html = readFileSync(join(camille, 'sixty-minutes.swa.html'), 'utf8');
  const planner = /<script id="planner">([\s\S]*?)<\/script>/.exec(html)?.[1];
  const list = JSON.parse(/<script type="application\/json" id="sm-data">([\s\S]*?)<\/script>/.exec(html)?.[1] || '[]');
  if (!planner) {
    console.error('No <script id="planner"> in the widget.');
    process.exit(1);
  }
  const ctx = vm.createContext({});
  vm.runInContext(planner + '\nthis.P = P;', ctx);
  const P = ctx.P;
  const year = Number(opt('year') || 2027);
  const counts = [];
  const minutes = [];
  const themes = {};
  const played = new Map();
  let sameInARow = 0;
  let repeats = 0;
  for (let d = new Date(year, 0, 1); d.getFullYear() === year; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const p = P.programme(list, d);
    counts.push(p.pieces.length);
    minutes.push(p.seconds / 60);
    themes[p.theme.kind] = (themes[p.theme.kind] || 0) + 1;
    p.pieces.forEach((w, i) => {
      played.set(w.url, (played.get(w.url) || 0) + 1);
      if (i && w.composer === p.pieces[i - 1].composer) sameInARow++;
    });
    if (new Set(p.pieces.map((w) => w.url)).size !== p.pieces.length) repeats++;
  }
  const range = (a) => `${Math.min(...a).toFixed(0)} to ${Math.max(...a).toFixed(0)}`;
  console.log(`${year}: ${counts.length} days`);
  console.log(`  pieces a day: ${range(counts)}; minutes a day: ${range(minutes)}`);
  console.log(`  themes: ${JSON.stringify(themes)}`);
  console.log(`  a composer twice in a row: ${sameInARow}; a piece twice in a day: ${repeats}`);
  console.log(`  pieces never played: ${list.filter((w) => !played.has(w.url)).length} of ${list.length}`);
  const top = [...played.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  console.log(`  most played: ${top.map(([u, n]) => `${list.find((w) => w.url === u).title} (${n})`).join('; ')}`);
  const today = P.programme(list, new Date());
  console.log(`\nToday: ${today.theme.title} — ${today.theme.note} (${Math.round(today.seconds / 60)} min)`);
  today.pieces.forEach((w, i) => console.log(`  ${String(i + 1).padStart(2)}. ${w.composer.split(' ').pop()} · ${w.title} · ${w.performer ?? '—'}`));
  process.exit(0);
}

// ---------------------------------------------------------------- the list

const BACH = 'Johann Sebastian Bach';
const VIVALDI = 'Antonio Vivaldi';
const MOZART = 'Wolfgang Amadeus Mozart';
const BEETHOVEN = 'Ludwig van Beethoven';
const SCHUBERT = 'Franz Schubert';
const CHOPIN = 'Frédéric Chopin';
const SCHUMANN = 'Robert Schumann';
const GRIEG = 'Edvard Grieg';
const FAURE = 'Gabriel Fauré';
const DEBUSSY = 'Claude Debussy';
const SATIE = 'Erik Satie';
const GOUNOD = 'Charles Gounod';
const ELDU = 'eldüendesüarez';
const MEYER = 'Marcelle Meyer (1956)';

// [composer, Commons file name, title, performer (null: none named), tags]
const CHOSEN = [
  // Bach
  [
    BACH,
    'Bach_-_Harpsichord_Concerto_BWV_1055_-_2._Larghetto.ogg',
    'Concerto pour clavecin, BWV 1055 : Larghetto',
    'Advent Chamber Orchestra, Matthew Ganong (clavecin)',
    ['clavier', 'dimanche'],
  ],
  [
    BACH,
    'Bach,_JS_-_Aria_(Goldberg_Variations)_(Piano_Performance_by_eldüendesüarez).wav',
    'Variations Goldberg, BWV 988 : Aria',
    ELDU,
    ['piano', 'matin', 'nuit'],
  ],
  [
    BACH,
    "Bach,_JS_-_Jesu_Joy_of_Man's_Desiring_(Piano_Performance_by_eldüendesüarez).wav",
    '« Jésus, que ma joie demeure » (piano)',
    ELDU,
    ['piano', 'dimanche', 'hiver'],
  ],
  [BACH, 'BWV_82_Aria_Ich_habe_genung_Hotter_Philharmonia.oga', 'Cantate BWV 82 : air « Ich habe genung »', 'Hans Hotter, Philharmonia', ['voix', 'dimanche']],
  [BACH, 'Goldberg_Variations_BWV_988_22_Variatio_21_Canone_alla_Settima.flac', 'Variations Goldberg, BWV 988 : variation 21', 'Kimiko Ishizaka', ['piano']],
  [BACH, 'J._S._Bach_-_Italian_Concerto,_BWV._971_-_2._Andante.ogg', 'Concerto italien, BWV 971 : Andante', null, ['clavier']],
  [BACH, 'J._S._Bach_–_Violin_Sonata_No.1_in_G_minor,_BWV_1001,_I._Adagio.ogg', 'Sonate pour violon seul nº 1, BWV 1001 : Adagio', null, ['cordes', 'nuit']],
  [BACH, 'J.S.Bach_-_Adagio_(BWV_564).ogg', 'Toccata, adagio et fugue, BWV 564 : Adagio', 'Kerstin Wolf', ['clavier', 'dimanche']],
  [
    BACH,
    'Johann_Sebastian_Bach_-_BWV_997_-_Lute_Suite_No._2_in_C_minor_-_3._Sarabande_-_Flute_and_Harpsichord.ogg',
    'Suite pour luth nº 2, BWV 997 : Sarabande (flûte et clavecin)',
    'Alex Murray, Martha Goldstein',
    ['vents', 'soir'],
  ],
  [
    BACH,
    'Johann_Sebastian_Bach_-_Suite_BWV_996,_E_Minor_-_IV_(Sarabande).ogg',
    'Suite en mi mineur, BWV 996 : Sarabande',
    'Martha Goldstein',
    ['clavier', 'automne'],
  ],
  [GOUNOD, 'JOHN_MICHEL_CELLO-BACH_AVE_MARIA.ogg', 'Ave Maria, sur le Prélude nº 1 de Bach (violoncelle)', 'John Michel', ['cordes', 'dimanche', 'hiver']],
  [BACH, 'JOHN_MICHEL_CELLO-J_S_BACH_CELLO_SUITE_1_in_G_Prelude.ogg', 'Suite pour violoncelle nº 1, BWV 1007 : Prélude', 'John Michel', ['cordes', 'matin']],
  [BACH, 'JOHN_MICHEL_CELLO-J_S_BACH_CELLO_SUITE_1_in_G_Allemande.ogg', 'Suite pour violoncelle nº 1, BWV 1007 : Allemande', 'John Michel', ['cordes']],
  [
    BACH,
    'JOHN_MICHEL_CELLO-J_S_BACH_CELLO_SUITE_3_in_C_Sarabande.ogg',
    'Suite pour violoncelle nº 3, BWV 1009 : Sarabande',
    'John Michel',
    ['cordes', 'soir', 'automne'],
  ],
  [
    BACH,
    'JS_Bach_-_Well_Tempered_Clavier_-_Prelude_in_Fugue_No.1_in_C_major.ogg',
    'Le Clavier bien tempéré, livre I : prélude et fugue nº 1',
    null,
    ['piano', 'matin'],
  ],
  [
    BACH,
    'Kimiko_Ishizaka_-_Bach_-_Well-Tempered_Clavier,_Book_1_-_17_Prelude_No._9_in_E_major,_BWV_854.ogg',
    'Le Clavier bien tempéré, livre I : prélude nº 9',
    'Kimiko Ishizaka',
    ['piano', 'printemps'],
  ],
  [
    BACH,
    'VIVALDI-BACH;_Concerto_in_D_Major_2._Larghetto,_BWV._972.ogg',
    'Concerto en ré majeur d’après Vivaldi, BWV 972 : Larghetto',
    'Wanda Landowska',
    ['clavier'],
  ],
  [
    BACH,
    'Bach-Siloti,_Prelude_in_B_minor_(J._S._Bach,_arranged_Siloti),_arrangement_of_Prelude_in_E_minor_BWV_855a.ogg',
    'Prélude en si mineur (arr. Siloti, d’après BWV 855a)',
    'Felipe Sarro',
    ['piano', 'nuit', 'hiver'],
  ],
  [
    BACH,
    'Bach,_BWV_147,_10._Jesus_bleibet_meine_Freude.ogg',
    'Cantate BWV 147 : « Jesus bleibet meine Freude »',
    'Orchestra Gli Armonici',
    ['voix', 'dimanche', 'matin'],
  ],
  // Vivaldi
  [
    VIVALDI,
    'Vivaldi_-_Four_Seasons_1_Spring_mvt_2_Largo_-_John_Harrison_violin.oga',
    'Les Quatre Saisons, « Le Printemps » : Largo',
    'John Harrison',
    ['cordes', 'printemps'],
  ],
  [
    VIVALDI,
    'Vivaldi_-_Four_Seasons_2_Summer_mvt_2_Adagio_-_John_Harrison_violin.oga',
    'Les Quatre Saisons, « L’Été » : Adagio',
    'John Harrison',
    ['cordes', 'été'],
  ],
  [
    VIVALDI,
    'Vivaldi_-_Four_Seasons_3_Autumn_mvt_2_Adagio_molto_-_John_Harrison_violin.oga',
    'Les Quatre Saisons, « L’Automne » : Adagio molto',
    'John Harrison',
    ['cordes', 'automne', 'nuit'],
  ],
  [VIVALDI, '11_-_Vivaldi_Winter_mvt_2_Largo_-_John_Harrison_violin.ogg', 'Les Quatre Saisons, « L’Hiver » : Largo', 'John Harrison', ['cordes', 'hiver']],
  [
    VIVALDI,
    'Vivaldi_-_Cello_Concerto_Gmaj_-_2._Largo.ogg',
    'Concerto pour violoncelle en sol majeur : Largo',
    'Advent Chamber Orchestra, Stephen Balderston (violoncelle)',
    ['cordes', 'soir'],
  ],
  [
    VIVALDI,
    'Antonio_Vivaldi_-_Concerto_for_Two_Violins_in_D_minor_Op._3_No._11_-_2._Largo_e_spiccato.ogg',
    'Concerto pour deux violons, op. 3 nº 11 : Largo e spiccato',
    'Advent Chamber Orchestra, David Parry, Roxana Pavel Goldstein',
    ['cordes', 'automne'],
  ],
  // Mozart
  [
    MOZART,
    'Wolfgang_Amadeus_Mozart_-_sonata_no._13_in_b_flat_major,_k.333_-_ii._andante_cantabile.ogg',
    'Sonate pour piano nº 13, K. 333 : Andante cantabile',
    null,
    ['piano', 'matin'],
  ],
  [MOZART, 'Mozart;_Concerto_No._25_in_C-_II._Andante.ogg', 'Concerto pour piano nº 25, K. 503 : Andante', null, ['orchestre']],
  [MOZART, 'Mozart;_Piano_Concerto_No._27,_2._Larghetto_in_E_Flat_Major.ogg', 'Concerto pour piano nº 27, K. 595 : Larghetto', null, ['orchestre', 'soir']],
  [
    MOZART,
    'Mozart;_Piano_Concerto_No._26_in_D_Major,_KV_537_"Coronation",_2._Larghetto.flac',
    'Concerto pour piano nº 26 « du Couronnement », K. 537 : Larghetto',
    null,
    ['orchestre', 'dimanche'],
  ],
  [
    MOZART,
    'Mozart;_Concerto_No._18_in_G-Flat-_II._Andante_un_poco_sostenuto.ogg',
    'Concerto pour piano nº 18, K. 456 : Andante un poco sostenuto',
    null,
    ['orchestre', 'automne'],
  ],
  [
    MOZART,
    'Wolfgang_Amadeus_Mozart_-_Serenade_K.375_-_4._Menuetto.ogg',
    'Sérénade pour vents, K. 375 : Menuetto',
    'Soni Ventorum Wind Quintet',
    ['vents', 'été'],
  ],
  // Beethoven
  [
    BEETHOVEN,
    'Beethoven,_Sonata_No._8_in_C_Minor_Pathetique,_Op._13_-_II._Adagio_cantabile.ogg',
    'Sonate « Pathétique », op. 13 : Adagio cantabile',
    null,
    ['piano', 'soir'],
  ],
  [
    BEETHOVEN,
    'Ludwig_van_Beethoven_-_Concerto_for_Piano_and_Orchestra_no._4_in_G_major_-_2._Andante_con_moto_(Wilhelm_Kempff,_Ferdinand_Leitner,_Berliner_Philharmoniker,_1962).flac',
    'Concerto pour piano nº 4, op. 58 : Andante con moto',
    'Wilhelm Kempff, Berliner Philharmoniker, Ferdinand Leitner (1962)',
    ['orchestre', 'hiver'],
  ],
  [
    BEETHOVEN,
    'Ludwig_van_Beethoven_-_piano_concerto_no._1_in_c_major,_op._15_-_ii._largo.ogg',
    'Concerto pour piano nº 1, op. 15 : Largo',
    null,
    ['orchestre', 'dimanche'],
  ],
  [
    BEETHOVEN,
    "Ludwig_van_Beethoven_-_sonata_no._15_in_d_major,_op._28_'pastorale'_-_ii._andante.ogg",
    'Sonate « Pastorale », op. 28 : Andante',
    null,
    ['piano', 'printemps'],
  ],
  [BEETHOVEN, 'Ludwig_van_Beethoven_-_symphony_no._4_in_b_flat_major,_op._60_-_ii._adagio.ogg', 'Symphonie nº 4, op. 60 : Adagio', null, ['orchestre']],
  [
    BEETHOVEN,
    "Ludwig_van_Beethoven_-_symphony_no._6_in_f_major_'pastoral',_op._68_-_ii._andante_molto_mosso.ogg",
    'Symphonie « Pastorale », op. 68 : Scène au bord du ruisseau',
    null,
    ['orchestre', 'printemps', 'été'],
  ],
  [BEETHOVEN, 'For_Elise_(Für_Elise)_Beethoven_JMC_Han.ogg', 'Lettre à Élise', 'Jason M. C. Han', ['piano']],
  // Schubert
  [
    SCHUBERT,
    'Franz_Schubert_-_sonata_in_b_flat,_d._960_-_ii._andante_sostenuto.ogg',
    'Sonate en si bémol, D. 960 : Andante sostenuto',
    null,
    ['piano', 'nuit', 'hiver'],
  ],
  [
    SCHUBERT,
    'Schubert_-_Ave_Maria,_arr._for_violin_and_piano_(Menuhin,_Baller).flac',
    'Ave Maria (violon et piano)',
    'Yehudi Menuhin, Adolph Baller',
    ['cordes', 'dimanche'],
  ],
  [
    SCHUBERT,
    'Schubert_-_Piano_Sonata_No._13_in_A_major,_D664_-_II._Andante_(Paul_Pitman).flac',
    'Sonate nº 13, D. 664 : Andante',
    'Paul Pitman',
    ['piano', 'printemps'],
  ],
  [SCHUBERT, 'Schubert_Gb_Impromptu_Mark_Gasser_(Live).ogg', 'Impromptu en sol bémol, D. 899 nº 3', 'Mark Gasser', ['piano', 'soir']],
  [SCHUBERT, 'Schubert_Impromptus_D899_No_4.ogg', 'Impromptu en la bémol, D. 899 nº 4', 'Bernd Krueger', ['piano', 'printemps']],
  [
    SCHUBERT,
    'Ständchen_(Schubert)-Serenade_D957_No.4,_Player_Jason,_Han.ogg',
    'Sérénade, D. 957 nº 4 (« Ständchen », piano)',
    'Jason M. C. Han',
    ['piano', 'soir'],
  ],
  [
    SCHUBERT,
    'Daniel_Blanch_-_Franz_Schubert_-_Fantasy_in_C_major_D760_op15_Wanderer_-_II_Adagio.ogg',
    'Fantaisie « Wanderer », D. 760 : Adagio',
    'Daniel Blanch',
    ['piano', 'automne'],
  ],
  // Chopin
  [CHOPIN, 'Chopin_-_Nocturne_in_E-flat_Op-9_No-2_(Piano_Performance_by_eldüendesüarez).wav', 'Nocturne en mi bémol, op. 9 nº 2', ELDU, ['piano', 'nuit']],
  [
    CHOPIN,
    'Frédéric_Chopin_-_Nocturne_in_B-flat_minor,_Op._9,_No._1.ogg',
    'Nocturne en si bémol mineur, op. 9 nº 1',
    'Florence Robineau',
    ['piano', 'nuit', 'automne'],
  ],
  [CHOPIN, 'Chopin_-_Nocturne_in_F-sharp_Op-15_No-2_(Piano_Performance_by_eldüendesüarez).wav', 'Nocturne en fa dièse, op. 15 nº 2', ELDU, ['piano', 'soir']],
  [CHOPIN, 'Chopin_-_Nocturne_in_D-flat_Op-27_No-2_(Piano_Performance_by_eldüendesüarez).wav', 'Nocturne en ré bémol, op. 27 nº 2', ELDU, ['piano', 'nuit']],
  [CHOPIN, 'Chopin,_Nocturne_op_32_no_1.ogg', 'Nocturne en si, op. 32 nº 1', 'Constantin Stephan', ['piano', 'soir']],
  [CHOPIN, 'Chopin-_Nocturne_op._37_no._1.ogg', 'Nocturne en sol mineur, op. 37 nº 1', null, ['piano', 'nuit', 'hiver']],
  [CHOPIN, 'Chopin_-_Nocturne-op-55-no-1.ogg', 'Nocturne en fa mineur, op. 55 nº 1', null, ['piano', 'nuit']],
  [CHOPIN, 'Frederic_Chopin_-_nocturne_no._1_in_b_major,_op._62.oga', 'Nocturne en si, op. 62 nº 1', 'Olga Gurevich', ['piano', 'soir']],
  [
    CHOPIN,
    'Chopin_-_Prelude_in_D-flat_Op-28_No-15_(Raindrop)_(Piano_Performance_by_eldüendesüarez).wav',
    'Prélude « La Goutte d’eau », op. 28 nº 15',
    ELDU,
    ['piano', 'automne'],
  ],
  [CHOPIN, 'Chopin_-_Prelude_in_E_Op-28_No-4_(Piano_Performance_by_eldüendesüarez).wav', 'Prélude en mi mineur, op. 28 nº 4', ELDU, ['piano', 'hiver']],
  [CHOPIN, 'Chopin-Berceuse.ogg', 'Berceuse, op. 57', null, ['piano', 'nuit', 'rêve']],
  [
    CHOPIN,
    'Frédéric_Chopin_-_Barcarolle_in_F-sharp_major,_op._60_(Martha_Argerich,_1962).flac',
    'Barcarolle, op. 60',
    'Martha Argerich (1962)',
    ['piano', 'été'],
  ],
  [CHOPIN, 'Chopin_-_Waltz_No._14_in_E_minor,_B._56_(Olga_Gurevich).flac', 'Valse en mi mineur, B. 56', 'Olga Gurevich', ['piano']],
  [CHOPIN, 'Chopin-waltz-op-64-no-2-in-c-sharp-minor.oga', 'Valse en ut dièse mineur, op. 64 nº 2', null, ['piano', 'soir']],
  [CHOPIN, 'Muriel-Nguyen-Xuan-Chopin-valse-f-minor-op70-2.flac.oga', 'Valse en fa mineur, op. 70 nº 2', 'Muriel Nguyen Xuan', ['piano', 'automne']],
  [CHOPIN, 'Chopin_-_Mazurka_No._6_in_A_minor,_Op._7_No._2_(Luis_Sarro).flac', 'Mazurka en la mineur, op. 7 nº 2', 'Luis Sarro', ['piano']],
  // Schumann
  [
    SCHUMANN,
    'Träumerei_(Kinderszenen,_Op_15_No_7)_-_Robert_Schumann.wav',
    'Scènes d’enfants, op. 15 : Rêverie (« Träumerei »)',
    'Edigarmonteiro',
    ['piano', 'rêve', 'soir'],
  ],
  [
    SCHUMANN,
    'Robert_Schumann_-_scenes_from_childhood,_op._15_-_xii._child_falling_asleep.ogg',
    'Scènes d’enfants, op. 15 : L’enfant s’endort',
    null,
    ['piano', 'nuit', 'rêve'],
  ],
  [
    SCHUMANN,
    'Robert_Schumann;_Liederkreis,_Mondnacht,_by_Elisabeth_Schumann.flac',
    'Liederkreis, op. 39 : « Mondnacht »',
    'Elisabeth Schumann',
    ['voix', 'nuit'],
  ],
  // Grieg
  [
    GRIEG,
    'Grieg_-_Peer_Gynt_Suite_No._1,_Op._46_-_I._Morning_Mood_(Musopen_Symphony).flac',
    'Peer Gynt : Au matin',
    'Musopen Symphony',
    ['orchestre', 'matin', 'printemps'],
  ],
  [
    GRIEG,
    'Grieg\'s_Suite_for_Strings,_Op._40,_"From_Holberg’s_Time"_-_IV._Air_-_Chamber_Orchestra_-_United_States_Marine_Band.mp3',
    'Suite Holberg, op. 40 : Air',
    'Orchestre de chambre de l’US Marine Band',
    ['cordes', 'dimanche'],
  ],
  [
    GRIEG,
    'Grieg\'s_Suite_for_Strings,_Op._40,_"From_Holberg’s_Time"_-_II._Sarabande_-_Chamber_Orchestra_-_United_States_Marine_Band.mp3',
    'Suite Holberg, op. 40 : Sarabande',
    'Orchestre de chambre de l’US Marine Band',
    ['cordes', 'hiver'],
  ],
  [GRIEG, 'Edvard_Grieg_-_piano_concerto_in_a_minor,_op._16_-_ii._adagio.ogg', 'Concerto pour piano, op. 16 : Adagio', null, ['orchestre', 'hiver']],
  // Fauré
  [FAURE, 'Berceuse_by_Gabriel_Fauré_op56_no1.ogg', 'Dolly, op. 56 : Berceuse', 'Brian M. Jones', ['piano', 'rêve', 'matin']],
  [FAURE, 'Faure_-_Elegie.ogg', 'Élégie, op. 24 (violoncelle et piano)', 'Hans Goldstein, Eli Kalman', ['cordes', 'automne']],
  [FAURE, 'Fauré_-_Violin_Sonata_No._1_-_II._Andante.ogg', 'Sonate pour violon nº 1, op. 13 : Andante', 'Yeh Che-Jui', ['cordes', 'soir']],
  [FAURE, 'Cantique_de_Jean_Racine_(Op._11).webm', 'Cantique de Jean Racine, op. 11', null, ['voix', 'dimanche']],
  // Debussy
  [DEBUSSY, 'Clair_de_lune_(Claude_Debussy)_Suite_bergamasque.ogg', 'Suite bergamasque : Clair de lune', null, ['piano', 'nuit', 'rêve']],
  [DEBUSSY, 'Claude_Debussy_-_Première_Arabesque_-_Patrizia_Prati.ogg', 'Première Arabesque', 'Patrizia Prati', ['piano', 'printemps', 'matin']],
  [DEBUSSY, 'Claude_Debussy_-_Deuxième_Arabesque_-_Patrizia_Prati.ogg', 'Deuxième Arabesque', 'Patrizia Prati', ['piano', 'été']],
  [
    DEBUSSY,
    'Claude_Debussy_-_Préludes_(Livre_I)_-_VIII._La_Fille_aux_cheveux_de_lin_(Marcelle_Meyer,_1956).flac',
    'Préludes, livre I : La Fille aux cheveux de lin',
    MEYER,
    ['piano', 'matin', 'été'],
  ],
  [
    DEBUSSY,
    'Claude_Debussy_-_Préludes_(Livre_I)_-_X._La_Cathédrale_engloutie_(Marcelle_Meyer,_1956).flac',
    'Préludes, livre I : La Cathédrale engloutie',
    MEYER,
    ['piano', 'dimanche'],
  ],
  [
    DEBUSSY,
    'Claude_Debussy_-_Préludes_(Livre_I)_-_VI._Des_pas_sur_la_neige_(Marcelle_Meyer,_1956).flac',
    'Préludes, livre I : Des pas sur la neige',
    MEYER,
    ['piano', 'hiver'],
  ],
  [
    DEBUSSY,
    'Claude_Debussy_-_Préludes_(Livre_II)_-_II._Feuilles_mortes_(Marcelle_Meyer,_1956).flac',
    'Préludes, livre II : Feuilles mortes',
    MEYER,
    ['piano', 'automne'],
  ],
  [
    DEBUSSY,
    'Claude_Debussy_-_Préludes_(Livre_II)_-_I._Brouillards_(Marcelle_Meyer,_1956).flac',
    'Préludes, livre II : Brouillards',
    MEYER,
    ['piano', 'automne', 'matin'],
  ],
  [
    DEBUSSY,
    "Claude_Debussy_-_Préludes_(Livre_I)_-_IV._Les_sons_et_les_parfums_tournent_dans_l'air_du_soir_(Marcelle_Meyer,_1956).flac",
    'Préludes, livre I : Les sons et les parfums tournent dans l’air du soir',
    MEYER,
    ['piano', 'soir', 'été'],
  ],
  [
    DEBUSSY,
    'Claude_Debussy_-_Préludes_(Livre_II)_-_VII._La_Terrasse_des_audiences_du_clair_de_lune_(Marcelle_Meyer,_1956).flac',
    'Préludes, livre II : La Terrasse des audiences du clair de lune',
    MEYER,
    ['piano', 'nuit'],
  ],
  [DEBUSSY, 'Claude_Debussy_-_Préludes_(Livre_I)_-_II._Voiles_(Marcelle_Meyer,_1956).flac', 'Préludes, livre I : Voiles', MEYER, ['piano', 'été', 'rêve']],
  [DEBUSSY, 'Claude_Debussy_-_Préludes_(Livre_II)_-_V._Bruyères_(Marcelle_Meyer,_1956).flac', 'Préludes, livre II : Bruyères', MEYER, ['piano', 'printemps']],
  [DEBUSSY, 'Claude_Debussy_-_Préludes_(Livre_II)_-_X._Canope_(Marcelle_Meyer,_1956).flac', 'Préludes, livre II : Canope', MEYER, ['piano', 'nuit']],
  [
    DEBUSSY,
    'Claude_Debussy_-_Rêverie_-_Arr_for_Soprano_saxophone_and_piano_-_David_Hernando_Vitores.ogg',
    'Rêverie (saxophone soprano et piano)',
    'David Hernando Vitores',
    ['vents', 'rêve'],
  ],
  [DEBUSSY, 'Debussy_-_Sarabande_from_Pour_le_piano.ogg', 'Pour le piano : Sarabande', 'La Pianista', ['piano', 'automne']],
  [DEBUSSY, 'Debussy_La_Plus_que_Lente.ogg', 'La plus que lente (arr. Kowalewski)', 'Advent Chamber Orchestra', ['cordes', 'soir']],
  [
    DEBUSSY,
    'Claude_Debussy_-_Menuet_Nº3_de_la_petite_Suite_-_David_Hernando_Vitores_-_Kayoko_Morimoto_(Wasei_Duo).ogg',
    'Petite Suite : Menuet',
    'Wasei Duo (David Hernando Vitores, Kayoko Morimoto)',
    ['vents', 'printemps'],
  ],
  [DEBUSSY, "Debussy_-_Melba_-_Romance_(L'âme_évaporée)_-_1913.ogg", 'Romance (« L’âme évaporée »)', 'Nellie Melba (1913)', ['voix', 'rêve']],
  // Satie
  [SATIE, 'Satie_Gymnopedie_No_1_performed_by_Michael_Laucke.flac', 'Gymnopédie nº 1', 'Michael Laucke', ['clavier', 'matin', 'rêve']],
  [SATIE, 'Satie_Gymnopedie_No_2_performed_by_Michael_Laucke.flac', 'Gymnopédie nº 2', 'Michael Laucke', ['clavier', 'été']],
  [SATIE, 'Satie_Gymnopedie_No_3_performed_by_Michael_Laucke.flac', 'Gymnopédie nº 3', 'Michael Laucke', ['clavier', 'automne']],
  [SATIE, 'Satie_-_Gnossienne_1.ogg', 'Gnossienne nº 1', 'La Pianista', ['piano', 'nuit']],
  [SATIE, 'Gnossienne_2_(Satie).ogg', 'Gnossienne nº 2', 'La Pianista', ['piano', 'rêve']],
  [SATIE, 'Gnossienne_3_(Satie).ogg', 'Gnossienne nº 3', 'La Pianista', ['piano', 'soir']],
  [SATIE, 'Gnossienne_4_(Satie).ogg', 'Gnossienne nº 4', 'La Pianista', ['piano', 'nuit']],
  [SATIE, 'Gnossienne_5_(Satie).ogg', 'Gnossienne nº 5', 'La Pianista', ['piano', 'printemps']],
  [
    SATIE,
    'Erik_Satie_-_Gymnopedie_No.3_-_Arr_for_soprano_saxophone_and_strings_-_David_Hernando_Vitores.ogg',
    'Gymnopédie nº 3 (saxophone soprano et cordes)',
    'David Hernando Vitores',
    ['vents', 'soir'],
  ],
];

const byFile = new Map(candidates.map((c) => [fileOf(c), c]));
const problems = [];
const free = (licence) => /^(public domain|cc0)/i.test(licence || '');
const works = [];
for (const [composer, file, title, performer, tags] of CHOSEN) {
  const c = byFile.get(file);
  if (!c) {
    problems.push(`${file}: not among the candidates`);
    continue;
  }
  works.push({
    composer,
    title,
    performer,
    url: c.mp3.split('?')[0],
    page: c.filePage,
    licence: c.licence,
    ...(c.licenceUrl && !free(c.licence) ? { licenceUrl: c.licenceUrl.replace(/^http:/, 'https:') } : {}),
    duration: c.durationSeconds,
    tags,
  });
}

// ---------------------------------------------------------------- the checks

const label = (w) => `${w.composer.split(' ').pop()}, ${w.title}`;
const INSTRUMENTS = ['piano', 'cordes', 'orchestre', 'voix', 'clavier', 'vents'];
const KNOWN = new Set([...INSTRUMENTS, 'matin', 'soir', 'nuit', 'dimanche', 'rêve', 'printemps', 'été', 'automne', 'hiver']);
for (const w of works) {
  if (!w.performer && !free(w.licence)) {
    problems.push(`${label(w)}: ${w.licence} needs its author credited, and no performer is named`);
  }
  if (!Number.isFinite(w.duration) || w.duration < 90 || w.duration > 660) {
    problems.push(`${label(w)}: ${w.duration} s, not 1:30 to 11 minutes`);
  }
  if (!/^https:\/\/upload\.wikimedia\.org\/.+\.mp3$/.test(w.url)) {
    problems.push(`${label(w)}: not an MP3 on upload.wikimedia.org`);
  }
  if (w.tags.filter((t) => INSTRUMENTS.includes(t)).length !== 1) {
    problems.push(`${label(w)}: one instrument tag expected (${w.tags.join(', ')})`);
  }
  for (const t of w.tags) {
    if (!KNOWN.has(t)) problems.push(`${label(w)}: unknown tag "${t}"`);
  }
}
if (new Set(works.map((w) => w.url)).size !== works.length) {
  problems.push('a recording listed twice');
}
if (!values.offline) {
  for (const w of works) {
    try {
      const res = await fetch(w.url, { headers: { Range: 'bytes=0-1023', 'User-Agent': 'startside/0.1' } });
      const type = res.headers.get('content-type') || '';
      await res.body?.cancel();
      const ok = (res.status === 200 || res.status === 206) && /^audio\/mpeg/.test(type);
      console.log(`  ${ok ? 'ok ' : 'BAD'} ${res.status} ${type.padEnd(10)} ${label(w)}`);
      if (!ok) problems.push(`${label(w)}: the MP3 answered ${res.status} ${type}`);
    } catch (e) {
      problems.push(`${label(w)}: the MP3 didn't answer (${e.message})`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
}
if (problems.length) {
  console.error(`${problems.length} problem${problems.length > 1 ? 's' : ''}, nothing written:\n  ` + problems.join('\n  '));
  process.exit(1);
}

const clock = (s) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
const credit = (w) =>
  `Enregistrement : ${w.performer || 'interprète non nommé'}, ${/^cc0/i.test(w.licence) ? 'CC0' : /^public domain/i.test(w.licence) ? 'domaine public' : w.licence}, via Wikimedia Commons.`;
writeFileSync(join(data, 'sixty-minutes.json'), JSON.stringify(works, null, 2) + '\n');
const counts = {};
works.forEach((w) => (counts[w.composer] = (counts[w.composer] || 0) + 1));
const total = works.reduce((s, w) => s + w.duration, 0);
writeFileSync(
  join(data, 'sixty-minutes.md'),
  [
    '# 60 minutes de classique: the list',
    '',
    `${works.length} recordings, ${Math.round(total / 60)} minutes in all (${Object.entries(counts)
      .map(([c, n]) => `${n} ${c.split(' ').pop()}`)
      .join(
        ', ',
      )}), chosen from Sacha's Commons candidates by \`tools/sixty-minutes.mjs\` (Lou, November 20, 2026). Each line links its Commons file page; the widget plays its MP3 from upload.wikimedia.org.`,
    '',
    ...works.map(
      (w, i) =>
        `${i + 1}. **${w.composer.split(' ').pop()}**, ${w.title} · ${w.performer || '—'} · ${clock(w.duration)} · ${w.licence} · ${w.tags.join(', ')} · [Commons](${w.page})  \n   ${credit(w)}`,
    ),
    '',
  ].join('\n'),
);
console.log(`${works.length} recordings, ${Math.round(total / 60)} min: ${JSON.stringify(counts)}`);
console.log('written: data/sixty-minutes.json, data/sixty-minutes.md');
