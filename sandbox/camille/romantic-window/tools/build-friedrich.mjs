#!/usr/bin/env node
// "Fenêtre romantique"'s paintings: data/friedrich.json (Sacha, November 20, 2026).
//
//   node sandbox/camille/romantic-window/tools/build-friedrich.mjs
//
// Caspar David Friedrich (1774–1840) is in the public domain; so, on Commons, are faithful photographs of his
// paintings (PD-Art). The list below is written by hand: which paintings, their titles in three languages, year,
// museum and city, when each fits (time of day, season), the point a slow zoom goes to, and two or three sentences in
// French and in German (Sacha's own words). Wikidata only helped find each painting's Commons file; its labels and
// dates were not trusted as they are (a vandalised English title, a "1900" Monk by the Sea).
//
// For each painting the tool asks Commons for: the original's size, a thumbnail URL 1600px wide (or the original when
// it's narrower), the licence as the file page states it (its PD templates, e.g. PD-Art|PD-old-100; a museum's own
// photograph may carry a licence too, Licensed-PD-Art|…|cc-by-4.0, and then its photoCredit shows), and the museum
// the file's Artwork template names (to compare with ours). It checks that each image URL loads (HTTP 200, an image),
// says what differs, and writes the JSON.
//
// time: dawn, morning, day, dusk, night, moonlight (several may apply). season: winter, spring, summer, autumn, any.
// focus: [x, y] in 0–1 of the picture, the detail a slow zoom moves toward (looked at on each image by Sacha).
// Commons' API: one request every two seconds, waiting when told (429), the project's User-Agent.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { helpIfAsked } from '../../../../tools/lib/args.mjs';

helpIfAsked(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, '..', 'data', 'friedrich.json');
const UA = 'startside/0.1';
const WIDTH = 1600;

const BERLIN = ['Alte Nationalgalerie', 'Berlin'];
const HAMBURG = ['Hamburger Kunsthalle', 'Hamburg'];
const DRESDEN = ['Galerie Neue Meister, Staatliche Kunstsammlungen Dresden', 'Dresden'];
const HANNOVER = ['Landesmuseum Hannover', 'Hannover'];
const HERMITAGE = ['State Hermitage Museum', 'Saint Petersburg'];

const P = [
  {
    id: 'morgen-im-riesengebirge',
    file: 'Friedrich, Caspar David - Morgen im Riesengebirge.jpg',
    title: { de: 'Morgen im Riesengebirge', fr: 'Matin dans le Riesengebirge', en: 'Morning in the Riesengebirge' },
    year: '1810–1811',
    museum: ['Schloss Charlottenburg, Stiftung Preußische Schlösser und Gärten', 'Berlin'],
    time: ['dawn', 'morning'],
    season: ['summer', 'any'],
    focus: [0.64, 0.49],
    fr: 'Les crêtes du Riesengebirge sortent une à une de la brume, sous un ciel qui s’éclaire. Au sommet d’un rocher se dresse une croix, vers laquelle une femme tend la main à un homme qui monte. Friedrich avait parcouru ces montagnes à pied l’été 1810.',
    de: 'Die Kämme des Riesengebirges tauchen nacheinander aus dem Morgennebel auf, der Himmel wird hell. Auf dem Gipfel eines Felsens steht ein Kreuz, zu dem eine Frau einem aufsteigenden Mann die Hand reicht. Friedrich war im Sommer 1810 durch dieses Gebirge gewandert.',
  },
  {
    id: 'schwaene-im-schilf',
    file: 'Schwaene im Schilf (C D Friedrich).jpg',
    title: {
      de: 'Schwäne im Schilf beim ersten Morgenrot',
      fr: 'Cygnes dans les roseaux aux premières lueurs de l’aube',
      en: 'Swans in the Reeds at First Light',
    },
    year: 'vers / um 1820',
    museum: ['Freies Deutsches Hochstift – Frankfurter Goethe-Museum', 'Frankfurt am Main'],
    time: ['dawn'],
    season: ['summer'],
    focus: [0.47, 0.5],
    fr: 'Deux cygnes glissent sur l’eau sombre, entre de hauts roseaux. Derrière eux, le ciel pâlit à peine et un mince croissant de lune brille avec l’étoile du matin. Un petit tableau tout en silence, presque sans horizon.',
    de: 'Zwei Schwäne gleiten über dunkles Wasser zwischen hohem Schilf. Dahinter wird der Himmel eben erst heller, eine schmale Mondsichel leuchtet neben dem Morgenstern. Ein kleines, stilles Bild, fast ohne Horizont.',
  },
  {
    id: 'ostermorgen',
    file: 'Caspar David Friedrich - Ostermorgen.jpg',
    title: { de: 'Ostermorgen', fr: 'Matin de Pâques', en: 'Easter Morning' },
    year: '1828–1835',
    museum: ['Museo Nacional Thyssen-Bornemisza', 'Madrid'],
    time: ['dawn'],
    season: ['spring'],
    focus: [0.55, 0.75],
    fr: 'Trois femmes marchent sur un chemin bordé d’arbres encore nus, le matin de Pâques. La lune pâlit dans un ciel rosé, d’autres silhouettes vont dans le même sens au loin. Les premiers bourgeons annoncent le printemps.',
    de: 'Drei Frauen gehen am Ostermorgen einen Weg entlang, gesäumt von noch kahlen Bäumen. Der Mond verblasst am rosigen Himmel, in der Ferne gehen weitere Gestalten in dieselbe Richtung. Die ersten Knospen kündigen den Frühling an.',
  },
  {
    id: 'tageszeiten-morgen',
    file: 'Caspar David Friedrich - Tageszeitenzyklus, Der Morgen (1821-22).jpg',
    title: { de: 'Der Morgen', fr: 'Le Matin', en: 'Morning' },
    year: '1821–1822',
    museum: HANNOVER,
    time: ['dawn', 'morning'],
    season: ['any'],
    focus: [0.75, 0.86],
    fr: 'Premier tableau d’un cycle des heures du jour conservé à Hanovre. Le brouillard se lève entre les sapins, un pêcheur pousse sa barque sur l’eau calme et le ciel se teinte de rose. Une maison fume déjà dans la brume.',
    de: 'Das erste Bild eines Tageszeiten-Zyklus, der in Hannover hängt. Zwischen den Tannen hebt sich der Nebel, ein Fischer stakt sein Boot über das stille Wasser, der Himmel färbt sich rosa. Im Dunst raucht schon ein Haus.',
  },
  {
    id: 'der-einsame-baum',
    file: 'Der einsame Baum - Caspar David Friedrich - Alte Nationalgalerie W.S. 52.jpg',
    title: { de: 'Der einsame Baum', fr: 'L’Arbre solitaire', en: 'The Lonely Tree' },
    year: '1822',
    museum: BERLIN,
    time: ['morning', 'day'],
    season: ['summer'],
    focus: [0.51, 0.78],
    fr: 'Au milieu d’une plaine verte se dresse un vieux chêne à la cime morte, devant des montagnes bleutées. Un berger s’appuie contre son tronc, ses moutons paissent autour d’une mare. Le tableau fait pendant au « Lever de lune sur la mer », commandés ensemble par un collectionneur berlinois.',
    de: 'Mitten in einer grünen Ebene steht eine alte Eiche mit abgestorbener Krone vor bläulichen Bergen. Ein Hirte lehnt am Stamm, seine Schafe weiden um einen Tümpel. Das Bild ist das Gegenstück zum „Mondaufgang am Meer“; beide bestellte ein Berliner Sammler.',
  },
  {
    id: 'kreidefelsen-auf-ruegen',
    file: 'Caspar David Friedrich - Kreidefelsen auf Rügen (1818).jpg',
    title: { de: 'Kreidefelsen auf Rügen', fr: 'Falaises de craie sur l’île de Rügen', en: 'Chalk Cliffs on Rügen' },
    year: '1818',
    museum: ['Museum Oskar Reinhart', 'Winterthur'],
    time: ['day'],
    season: ['summer'],
    focus: [0.87, 0.72],
    fr: 'Encadrées par deux arbres, les falaises blanches de Rügen s’ouvrent sur une mer immense où passent deux voiliers. Trois personnages sont au bord du vide : une femme en rouge, un homme à genoux, un autre debout contre un tronc. Friedrich peint ce tableau l’année de son mariage, après un voyage sur l’île.',
    de: 'Zwischen zwei Bäumen öffnen sich die weißen Kreidefelsen von Rügen auf ein weites Meer mit zwei Segelbooten. Drei Menschen stehen am Abgrund: eine Frau in Rot, ein kniender Mann, ein anderer an einen Stamm gelehnt. Friedrich malte das Bild im Jahr seiner Hochzeit, nach einer Reise auf die Insel.',
  },
  {
    id: 'wanderer-ueber-dem-nebelmeer',
    file: 'Friedrich, Caspar David - Wanderer über dem Nebelmeer.jpg',
    title: { de: 'Der Wanderer über dem Nebelmeer', fr: 'Le Voyageur contemplant une mer de nuages', en: 'Wanderer above the Sea of Fog' },
    year: 'vers / um 1817',
    museum: HAMBURG,
    time: ['morning', 'day'],
    season: ['any'],
    focus: [0.5, 0.36],
    fr: 'Un homme vu de dos, debout sur un rocher, domine une mer de brume d’où émergent des sommets. Le paysage réunit des motifs des montagnes de grès de l’Elbe, au sud de Dresde. C’est devenu l’image la plus connue du romantisme allemand.',
    de: 'Ein Mann in Rückenansicht steht auf einem Felsen über einem Nebelmeer, aus dem Gipfel ragen. Die Landschaft setzt Motive aus dem Elbsandsteingebirge südlich von Dresden zusammen. Es ist das bekannteste Bild der deutschen Romantik geworden.',
  },
  {
    id: 'der-watzmann',
    file: 'Caspar David Friedrich - The Watzmann (1824-25).jpg',
    title: { de: 'Der Watzmann', fr: 'Le Watzmann', en: 'The Watzmann' },
    year: '1824–1825',
    museum: BERLIN,
    time: ['day'],
    season: ['summer'],
    focus: [0.55, 0.14],
    fr: 'Le sommet enneigé du Watzmann, dans les Alpes bavaroises, domine des collines rocheuses et vertes. Friedrich n’est jamais allé dans les Alpes : il a peint la montagne d’après une aquarelle de son élève August Heinrich. Les rochers du premier plan viennent de ses propres études.',
    de: 'Der schneebedeckte Gipfel des Watzmanns in den Berchtesgadener Alpen überragt felsige, grüne Hügel. Friedrich war nie in den Alpen: Er malte den Berg nach einem Aquarell seines Schülers August Heinrich. Die Felsen im Vordergrund stammen aus seinen eigenen Studien.',
  },
  {
    id: 'frau-am-fenster',
    file: 'Caspar David Friedrich - Frau am Fenster - Google Art Project.jpg',
    title: { de: 'Frau am Fenster', fr: 'Femme à la fenêtre', en: 'Woman at a Window' },
    year: '1822',
    museum: BERLIN,
    time: ['morning', 'day'],
    season: ['spring', 'summer'],
    focus: [0.45, 0.42],
    fr: 'Une femme, de dos, se penche à la fenêtre de l’atelier du peintre à Dresde. Par le volet ouvert on aperçoit des peupliers sur l’autre rive de l’Elbe et le mât d’un bateau. On y reconnaît Caroline, l’épouse de Friedrich.',
    de: 'Eine Frau in Rückenansicht lehnt am Fenster von Friedrichs Atelier in Dresden. Durch den geöffneten Flügel sieht man Pappeln am anderen Elbufer und den Mast eines Schiffes. Dargestellt ist wohl Caroline, Friedrichs Frau.',
  },
  {
    id: 'moench-am-meer',
    file: 'Friedrich, Caspar David - Mönch am Meer - Alte Nationalgalerie in Berlin.jpg',
    title: { de: 'Der Mönch am Meer', fr: 'Le Moine au bord de la mer', en: 'The Monk by the Sea' },
    year: '1808–1810',
    museum: BERLIN,
    time: ['day'],
    season: ['any'],
    focus: [0.36, 0.85],
    fr: 'Un minuscule moine se tient sur une dune, face à une mer presque noire et à un ciel immense. Des examens du tableau ont montré que Friedrich avait d’abord peint des bateaux, puis les a effacés. Exposé à Berlin en 1810 avec « L’Abbaye dans une forêt de chênes », il fut acheté par le roi de Prusse.',
    de: 'Ein winziger Mönch steht auf einer Düne vor einem fast schwarzen Meer und einem riesigen Himmel. Untersuchungen zeigten, dass Friedrich zuerst Schiffe gemalt und sie dann übermalt hatte. 1810 in Berlin zusammen mit der „Abtei im Eichwald“ ausgestellt, wurde es vom preußischen König erworben.',
  },
  {
    id: 'das-eismeer',
    file: 'Friedrich, Caspar David - Eismeer.jpg',
    title: { de: 'Das Eismeer', fr: 'La Mer de glace', en: 'The Sea of Ice' },
    year: '1823–1824',
    museum: HAMBURG,
    time: ['day'],
    season: ['winter'],
    focus: [0.82, 0.47],
    fr: 'Des plaques de glace se sont dressées en un amas pointu sous un ciel gris. À droite, à peine visible, l’arrière d’un navire écrasé disparaît sous les glaces. Le tableau ne trouva pas d’acheteur du vivant du peintre.',
    de: 'Eisschollen haben sich unter grauem Himmel zu einem spitzen Haufen aufgetürmt. Rechts, kaum sichtbar, versinkt das Heck eines zerdrückten Schiffes im Eis. Zu Friedrichs Lebzeiten fand das Bild keinen Käufer.',
  },
  {
    id: 'wiesen-bei-greifswald',
    file: 'Wiesen bei Greifswald (1821-1822) - Caspar David Friedrich (Hamburger Kunsthalle).jpg',
    title: { de: 'Wiesen bei Greifswald', fr: 'Prés près de Greifswald', en: 'Meadows near Greifswald' },
    year: '1821–1822',
    museum: HAMBURG,
    time: ['morning', 'day'],
    season: ['spring', 'summer'],
    focus: [0.55, 0.52],
    fr: 'La silhouette de Greifswald, la ville natale de Friedrich, se dessine au loin derrière de vastes prés. Des chevaux y courent, deux moulins tournent à gauche. Un ciel clair occupe plus de la moitié du tableau.',
    de: 'Hinter weiten Wiesen zeichnet sich die Silhouette von Greifswald ab, Friedrichs Heimatstadt. Pferde laufen über das Gras, links stehen zwei Windmühlen. Ein heller Himmel nimmt mehr als die Hälfte des Bildes ein.',
  },
  {
    id: 'huegel-und-bruchacker',
    file: 'Hill and Ploughed Field near Dresden by Caspar David Friedrich.jpg',
    title: { de: 'Hügel und Bruchacker bei Dresden', fr: 'Colline et champ labouré près de Dresde', en: 'Hill and Ploughed Field near Dresden' },
    year: 'vers / um 1824',
    museum: HAMBURG,
    time: ['dusk'],
    season: ['spring'],
    focus: [0.43, 0.53],
    fr: 'Des arbres aux premières feuilles couronnent une colline, devant un champ fraîchement labouré où se posent des corneilles. Entre les troncs apparaissent les tours de Dresde, dont le dôme de la Frauenkirche. Le ciel se teinte de jaune vers le soir.',
    de: 'Bäume mit ersten Blättern stehen auf einem Hügel vor einem frisch gepflügten Acker, auf dem Krähen landen. Zwischen den Stämmen erscheinen die Türme Dresdens, darunter die Kuppel der Frauenkirche. Gegen Abend färbt sich der Himmel gelb.',
  },
  {
    id: 'tageszeiten-mittag',
    file: 'Caspar David Friedrich - Tageszeitenzyklus, Der Mittag (1821-22).jpg',
    title: { de: 'Der Mittag', fr: 'Le Midi', en: 'Noon' },
    year: '1821–1822',
    museum: HANNOVER,
    time: ['day'],
    season: ['summer'],
    focus: [0.79, 0.63],
    fr: 'Deuxième tableau du cycle de Hanovre. Un bouquet de grands pins se dresse au bord d’un chemin, sous un ciel gris et doux. Un berger marche au loin dans la prairie, un autre personnage attend près des arbres.',
    de: 'Das zweite Bild des Hannoveraner Zyklus. Eine Gruppe hoher Kiefern steht an einem Feldweg unter einem milden, grauen Himmel. In der Ferne geht ein Hirte über die Wiese, ein weiterer Mensch wartet bei den Bäumen.',
  },
  {
    id: 'tageszeiten-nachmittag',
    file: 'Caspar David Friedrich - Tageszeitenzyklus, Der Nachmittag (1821-22).jpg',
    title: { de: 'Der Nachmittag', fr: 'L’Après-midi', en: 'Afternoon' },
    year: '1821–1822',
    museum: HANNOVER,
    time: ['day'],
    season: ['summer', 'autumn'],
    focus: [0.52, 0.71],
    fr: 'Troisième tableau du cycle de Hanovre. Un champ de blé mûr et une terre labourée mènent vers une rangée de pins, au pied de collines. Une charrette de foin passe au loin, sous un ciel où la pluie menace.',
    de: 'Das dritte Bild des Hannoveraner Zyklus. Ein reifes Kornfeld und ein gepflügter Acker führen zu einer Reihe Kiefern vor Hügeln. In der Ferne fährt ein Heuwagen, unter einem Himmel, an dem Regen droht.',
  },
  {
    id: 'auf-dem-segler',
    file: 'On a Sailing Ship by Caspar David Friedrich.jpg',
    title: { de: 'Auf dem Segler', fr: 'Sur le voilier', en: 'On the Sailing Boat' },
    year: '1818–1819',
    museum: HERMITAGE,
    time: ['dawn', 'dusk'],
    season: ['summer'],
    focus: [0.4, 0.66],
    fr: 'Un homme et une femme, assis à la proue d’un voilier, se tiennent la main et regardent vers une ville aux clochers gothiques. Les voiles et les cordages encadrent la scène dans une lumière dorée. On y voit souvent une évocation du voyage de noces du peintre en 1818.',
    de: 'Ein Mann und eine Frau sitzen am Bug eines Segelschiffs, halten sich an der Hand und blicken auf eine Stadt mit gotischen Türmen. Segel und Taue rahmen die Szene in goldenem Licht. Oft sieht man darin eine Erinnerung an Friedrichs Hochzeitsreise von 1818.',
  },
  {
    id: 'frau-vor-untergehender-sonne',
    file: 'Caspar David Friedrich - Frau vor untergehender Sonne.jpg',
    title: { de: 'Frau vor untergehender Sonne', fr: 'Femme devant le soleil couchant', en: 'Woman before the Setting Sun' },
    year: 'vers / um 1818',
    museum: ['Museum Folkwang', 'Essen'],
    time: ['dawn', 'dusk'],
    season: ['summer'],
    focus: [0.49, 0.35],
    fr: 'Une femme, de dos, ouvre les bras face au soleil bas, au bout d’un chemin entre des rochers. Le ciel orangé recouvre des collines lointaines. On ne sait pas si le soleil se lève ou se couche : le tableau porte les deux titres.',
    de: 'Eine Frau in Rückenansicht breitet am Ende eines Weges zwischen Felsen die Arme vor der tiefstehenden Sonne aus. Orangefarbenes Licht liegt über fernen Hügeln. Ob die Sonne auf- oder untergeht, bleibt offen: Das Bild trägt beide Titel.',
  },
  {
    id: 'die-lebensstufen',
    file: 'Caspar David Friedrich - Die Lebensstufen (ca. 1834).jpg',
    title: { de: 'Die Lebensstufen', fr: 'Les Âges de la vie', en: 'The Stages of Life' },
    year: 'vers / um 1834',
    museum: ['Museum der bildenden Künste', 'Leipzig'],
    time: ['dusk'],
    season: ['summer', 'any'],
    focus: [0.32, 0.7],
    fr: 'Sur un rivage près de Greifswald, un vieil homme de dos, un homme en chapeau haut, une jeune femme et deux enfants regardent la mer au crépuscule. Cinq bateaux répondent aux cinq personnages, plus ou moins proches du rivage. C’est une œuvre tardive du peintre.',
    de: 'An einer Küste bei Greifswald blicken ein alter Mann in Rückenansicht, ein Mann mit Zylinder, eine junge Frau und zwei Kinder in der Dämmerung aufs Meer. Fünf Schiffe antworten den fünf Menschen, unterschiedlich nah am Ufer. Es ist ein spätes Werk des Malers.',
  },
  {
    id: 'greifswalder-hafen',
    file: 'Friedrich, Caspar David - Der Greifswalder Hafen.jpg',
    title: { de: 'Der Greifswalder Hafen', fr: 'Le Port de Greifswald', en: 'Greifswald Harbour' },
    year: '1818–1820',
    museum: BERLIN,
    time: ['dusk'],
    season: ['any'],
    focus: [0.48, 0.62],
    fr: 'Le port de Greifswald, la ville natale de Friedrich, au soir : un grand trois-mâts est à l’ancre, une barque à voile rentre. Au premier plan, des pêcheurs s’occupent de leurs filets dans la pénombre. Un mince croissant de lune paraît à gauche.',
    de: 'Der Hafen von Greifswald, Friedrichs Heimatstadt, am Abend: Ein großes Segelschiff liegt vor Anker, ein Segelboot kehrt zurück. Im Vordergrund kümmern sich Fischer im Halbdunkel um ihre Netze. Links zeigt sich eine schmale Mondsichel.',
  },
  {
    id: 'abtei-im-eichwald',
    file: 'Caspar David Friedrich - Abtei im Eichwald - Google Art Project.jpg',
    title: { de: 'Abtei im Eichwald', fr: 'L’Abbaye dans une forêt de chênes', en: 'The Abbey in the Oakwood' },
    year: '1809–1810',
    museum: BERLIN,
    time: ['dusk'],
    season: ['winter'],
    focus: [0.48, 0.62],
    fr: 'Dans la neige, au crépuscule, des moines portent un cercueil vers le portail d’une église gothique en ruine, entourée de chênes nus. La ruine rappelle celle de l’abbaye d’Eldena, près de Greifswald. Le tableau fut exposé avec « Le Moine au bord de la mer » et acheté avec lui.',
    de: 'In der winterlichen Dämmerung tragen Mönche einen Sarg zum Portal einer gotischen Kirchenruine zwischen kahlen Eichen. Die Ruine erinnert an das Kloster Eldena bei Greifswald. Das Bild wurde zusammen mit dem „Mönch am Meer“ ausgestellt und mit ihm erworben.',
  },
  {
    id: 'rabenbaum',
    file: 'Caspar David Friedrich - Rabenbaum (ca. 1822).jpg',
    title: { de: 'Der Rabenbaum', fr: 'L’Arbre aux corbeaux', en: 'The Tree of Crows' },
    year: 'vers / um 1822',
    museum: ['Musée du Louvre', 'Paris'],
    time: ['dusk'],
    season: ['autumn'],
    focus: [0.42, 0.42],
    fr: 'Un vieux chêne tordu, aux dernières feuilles, se dresse sur un tertre au bord de la mer, au soleil couchant. Des corbeaux tournent autour de ses branches et s’envolent au loin. C’est l’un des rares tableaux de Friedrich conservés en France.',
    de: 'Eine alte, verkrümmte Eiche mit letzten Blättern steht im Abendlicht auf einem Hügel am Meer. Raben umkreisen ihre Äste und fliegen davon. Es ist eines der wenigen Bilder Friedrichs in Frankreich.',
  },
  {
    id: 'tageszeiten-abend',
    file: 'Caspar David Friedrich - Tageszeitenzyklus, Der Abend (1821-22).jpg',
    title: { de: 'Der Abend', fr: 'Le Soir', en: 'Evening' },
    year: '1821–1822',
    museum: HANNOVER,
    time: ['dusk'],
    season: ['any'],
    focus: [0.48, 0.75],
    fr: 'Dernier tableau du cycle de Hanovre. Dans une forêt de pins assombrie, deux promeneurs avancent vers une lueur orangée, entre les troncs. Le ciel gris s’éteint au-dessus des arbres.',
    de: 'Das letzte Bild des Hannoveraner Zyklus. In einem dunkler werdenden Kiefernwald gehen zwei Spaziergänger auf einen orangefarbenen Lichtstreif zwischen den Stämmen zu. Über den Bäumen erlischt der graue Himmel.',
  },
  {
    id: 'sonnenuntergang-brueder',
    file: 'Sunset by Caspar David Friedrich.jpg',
    title: { de: 'Sonnenuntergang (Brüder)', fr: 'Coucher de soleil (Les Frères)', en: 'Sunset (Brothers)' },
    year: '1830–1835',
    museum: HERMITAGE,
    time: ['dusk'],
    season: ['any'],
    focus: [0.33, 0.56],
    fr: 'Deux hommes vêtus du costume « vieil-allemand », de dos, regardent le soleil se coucher sur une plaine et la mer. Ce costume était alors un signe d’attachement aux idées patriotiques. Le tableau appartient à l’Ermitage, qui conserve plusieurs œuvres du peintre.',
    de: 'Zwei Männer in altdeutscher Tracht sehen in Rückenansicht die Sonne über einer Ebene und dem Meer untergehen. Die Tracht galt damals als Zeichen patriotischer Gesinnung. Das Bild gehört der Eremitage, die mehrere Werke des Malers besitzt.',
  },
  {
    id: 'huenengrab-im-schnee',
    file: 'Caspar David Friedrich - Cairn in Snow - Google Art Project.jpg',
    title: { de: 'Hünengrab im Schnee', fr: 'Dolmen sous la neige', en: 'Dolmen in the Snow' },
    year: '1807',
    museum: DRESDEN,
    time: ['day'],
    season: ['winter'],
    focus: [0.48, 0.78],
    fr: 'Un dolmen, tombe préhistorique, repose sous la neige entre trois vieux chênes. Le ciel froid pâlit derrière les branches nues. Friedrich a souvent peint ces tombes de l’âge de pierre, nombreuses en Poméranie.',
    de: 'Ein Hünengrab, ein Grab aus der Steinzeit, liegt im Schnee zwischen drei alten Eichen. Hinter den kahlen Ästen wird der kalte Himmel blass. Friedrich malte diese in Pommern häufigen Steingräber oft.',
  },
  {
    id: 'tetschener-altar',
    file: 'Caspar David Friedrich - Das Kreuz im Gebirge.jpg',
    title: {
      de: 'Das Kreuz im Gebirge (Tetschener Altar)',
      fr: 'La Croix dans la montagne (Retable de Tetschen)',
      en: 'The Cross in the Mountains (Tetschen Altar)',
    },
    year: '1807–1808',
    museum: DRESDEN,
    time: ['dusk'],
    season: ['any'],
    focus: [0.6, 0.36],
    fr: 'Un crucifix se dresse au sommet d’un rocher couvert de sapins, à contre-jour, tandis que des rayons fendent un ciel du soir. Friedrich en fit un retable pour la chapelle du château de Tetschen, en Bohême. Un paysage à la place d’une scène religieuse : le choix fit polémique.',
    de: 'Ein Kruzifix steht im Gegenlicht auf einem tannenbewachsenen Felsen, Strahlen durchziehen den Abendhimmel. Friedrich schuf es als Altarbild für die Kapelle von Schloss Tetschen in Böhmen. Eine Landschaft anstelle einer religiösen Szene: Die Wahl löste einen Streit aus.',
  },
  {
    id: 'zwei-maenner-mond',
    file: 'Caspar David Friedrich - Two Men Contemplating the Moon - Google Art Project.jpg',
    title: { de: 'Zwei Männer in Betrachtung des Mondes', fr: 'Deux hommes contemplant la lune', en: 'Two Men Contemplating the Moon' },
    year: '1819–1820',
    museum: DRESDEN,
    time: ['dusk', 'moonlight'],
    season: ['autumn'],
    focus: [0.27, 0.45],
    fr: 'Deux hommes, de dos, se tiennent l’un contre l’autre sur un chemin de forêt et regardent un croissant de lune. Un chêne déraciné aux branches nues encadre le ciel. Friedrich reprit ce sujet plusieurs fois, avec un homme et une femme.',
    de: 'Zwei Männer stehen in Rückenansicht nebeneinander auf einem Waldweg und betrachten eine Mondsichel. Eine halb entwurzelte Eiche mit kahlen Ästen rahmt den Himmel. Friedrich griff das Motiv mehrmals auf, auch mit Mann und Frau.',
  },
  {
    id: 'mann-und-frau-mond',
    file: 'Caspar David Friedrich - Mann und Frau in Betrachtung des Mondes (ca. 1824).jpg',
    title: { de: 'Mann und Frau in Betrachtung des Mondes', fr: 'Homme et femme contemplant la lune', en: 'Man and Woman Contemplating the Moon' },
    year: 'vers / um 1824',
    museum: BERLIN,
    time: ['moonlight', 'night'],
    season: ['autumn'],
    focus: [0.27, 0.5],
    fr: 'Une femme s’appuie sur l’épaule d’un homme ; tous deux, de dos, regardent la lune se lever derrière un grand chêne. Des sapins se perdent dans la brume à droite. C’est l’une des variantes du tableau de Dresde, avec un couple.',
    de: 'Eine Frau stützt sich auf die Schulter eines Mannes; beide sehen in Rückenansicht den Mond hinter einer großen Eiche aufgehen. Rechts verlieren sich Tannen im Nebel. Es ist eine der Fassungen des Dresdner Bildes, mit einem Paar.',
  },
  {
    id: 'mondaufgang-am-meer',
    file: 'Caspar David Friedrich - Mondaufgang am Meer (1822).jpg',
    title: { de: 'Mondaufgang am Meer', fr: 'Lever de lune sur la mer', en: 'Moonrise over the Sea' },
    year: '1822',
    museum: BERLIN,
    time: ['dusk', 'moonlight'],
    season: ['any'],
    focus: [0.45, 0.48],
    fr: 'Deux femmes et un homme, assis sur de gros rochers au bord de l’eau, regardent la lune se lever sur la mer. Deux voiliers rentrent vers la côte. Le tableau forme une paire avec « L’Arbre solitaire ».',
    de: 'Zwei Frauen und ein Mann sitzen auf großen Steinen am Ufer und sehen den Mond über dem Meer aufgehen. Zwei Segelschiffe kehren zur Küste zurück. Das Bild bildet ein Paar mit dem „Einsamen Baum“.',
  },
  {
    id: 'meeresufer-im-mondschein',
    file: 'Caspar David Friedrich - Küste bei Mondschein 2.jpg',
    title: { de: 'Meeresufer im Mondschein', fr: 'Rivage au clair de lune', en: 'Seashore by Moonlight' },
    year: '1835–1836',
    museum: HAMBURG,
    time: ['night', 'moonlight'],
    season: ['any'],
    focus: [0.48, 0.55],
    fr: 'Une nuit presque noire au bord de la mer : la lune, cachée par les nuages, trace un chemin de lumière sur l’eau. Deux bateaux à voile se découpent dans ce reflet, des pierres affleurent au premier plan. C’est l’une des dernières peintures à l’huile de Friedrich.',
    de: 'Eine fast schwarze Nacht am Meer: Der von Wolken verdeckte Mond zieht eine Lichtbahn über das Wasser. Zwei Segelboote heben sich gegen den Widerschein ab, im Vordergrund ragen Steine auf. Es ist eines der letzten Ölbilder Friedrichs.',
  },
  {
    id: 'nacht-im-hafen',
    file: 'Caspar David Friedrich 034.jpg',
    title: {
      de: 'Nacht im Hafen (Schwestern auf dem Söller)',
      fr: 'Nuit au port (Les Sœurs sur le balcon)',
      en: 'Night in a Harbour (Sisters on the Balcony)',
    },
    year: 'vers / um 1820',
    museum: HERMITAGE,
    time: ['night'],
    season: ['any'],
    focus: [0.43, 0.66],
    fr: 'Deux femmes, de dos, se tiennent sur un balcon au-dessus d’un port, la nuit. Devant elles se dressent les flèches d’une église gothique et les mâts des navires. Une seule étoile brille dans le ciel brun.',
    de: 'Zwei Frauen stehen nachts in Rückenansicht auf einem Söller über einem Hafen. Vor ihnen ragen die Türme einer gotischen Kirche und die Masten der Schiffe auf. Ein einzelner Stern leuchtet am bräunlichen Himmel.',
  },
  {
    id: 'greifswald-im-mondschein',
    file: 'Caspar David Friedrich - Greifswald in Moonlight - NG.M.00387 - National Museum of Art, Architecture and Design.jpg',
    title: { de: 'Greifswald im Mondschein', fr: 'Greifswald au clair de lune', en: 'Greifswald in Moonlight' },
    year: '1816–1817',
    museum: ['Nasjonalmuseet', 'Oslo'],
    // The museum's photograph is CC BY 4.0 where a photograph of a painting has rights of its own (Licensed-PD-Art).
    photoCredit: 'Photo : Nasjonalmuseet, Oslo (CC BY 4.0)',
    time: ['night', 'moonlight'],
    season: ['any'],
    focus: [0.51, 0.5],
    fr: 'La silhouette de Greifswald se détache dans une lumière pâle, au-delà d’une baie où sèchent des filets de pêche. Une barque glisse sur l’eau, des voiliers sont amarrés à gauche. Le tableau est aujourd’hui à Oslo.',
    de: 'Die Silhouette von Greifswald hebt sich in fahlem Licht hinter einer Bucht ab, in der Fischernetze trocknen. Ein Boot gleitet über das Wasser, links liegen Segelboote. Das Bild hängt heute in Oslo.',
  },
  {
    id: 'winterlandschaft-mit-kirche',
    file: 'Caspar David Friedrich - Winterlandschaft mit Kirche (Dortmund).jpg',
    title: { de: 'Winterlandschaft mit Kirche', fr: 'Paysage d’hiver avec église', en: 'Winter Landscape with Church' },
    year: '1811',
    museum: ['Museum für Kunst und Kulturgeschichte', 'Dortmund'],
    time: ['day'],
    season: ['winter'],
    focus: [0.58, 0.62],
    fr: 'Dans la neige, un homme a laissé ses béquilles pour prier, adossé à un rocher, devant un crucifix entouré de sapins. Derrière lui, la façade d’une église gothique se dessine dans le brouillard. Friedrich en peignit une autre version, aujourd’hui à Londres.',
    de: 'Im Schnee hat ein Mann seine Krücken liegen lassen und betet, an einen Felsen gelehnt, vor einem Kruzifix zwischen Tannen. Dahinter erscheint im Nebel die Fassade einer gotischen Kirche. Eine zweite Fassung des Bildes hängt heute in London.',
  },
  {
    id: 'nordische-landschaft-fruehling',
    file: 'Caspar David Friedrich - Nordische Landschaft, Frühling.jpg',
    title: { de: 'Nordische Landschaft, Frühling', fr: 'Paysage nordique, printemps', en: 'Northern Landscape, Spring' },
    year: 'vers / um 1825',
    museum: ['National Gallery of Art', 'Washington'],
    time: ['day'],
    season: ['spring'],
    focus: [0.6, 0.66],
    fr: 'La neige fond par plaques sur une lande vallonnée, sous un ciel bleu-gris très sombre. Deux minuscules personnages se tiennent au bord d’une étendue d’eau encore pâle. Le dégel annonce un printemps du Nord, lent et froid.',
    de: 'Auf einer hügeligen Heide schmilzt der Schnee in Flecken, unter einem dunklen, blaugrauen Himmel. Zwei winzige Gestalten stehen am Rand einer noch blassen Wasserfläche. Das Tauwetter kündigt einen langsamen, kalten Frühling im Norden an.',
  },
  {
    id: 'eichbaum-im-schnee',
    file: 'Friedrich, Caspar David - Eichbaum im Schnee.jpg',
    title: { de: 'Eichbaum im Schnee', fr: 'Chêne dans la neige', en: 'Oak Tree in the Snow' },
    year: '1829',
    museum: BERLIN,
    time: ['day'],
    season: ['winter'],
    focus: [0.55, 0.4],
    fr: 'Un vieux chêne à la cime brisée se dresse seul dans un champ enneigé, quelques feuilles sèches encore accrochées. À ses pieds gît une souche arrachée. Le ciel d’hiver, clair et rosé, laisse voir chaque branche.',
    de: 'Eine alte Eiche mit abgebrochener Krone steht allein auf einem verschneiten Feld, ein paar trockene Blätter hängen noch daran. An ihrem Fuß liegt ein ausgerissener Stumpf. Der klare, rosige Winterhimmel lässt jeden Ast erkennen.',
  },
];

let last = 0;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, { json = true, method = 'GET' } = {}) {
  for (let attempt = 0; attempt < 6; attempt++) {
    await pause(Math.max(0, last + 2000 - Date.now()));
    last = Date.now();
    const r = await fetch(url, { method, headers: { 'User-Agent': UA } });
    if (r.ok) {
      if (!json) return r;
      const t = await r.text();
      try {
        return JSON.parse(t);
      } catch {
        // an HTML "too many requests" page
      }
    } else if (r.status !== 429 && r.status < 500) {
      return r;
    }
    const wait = (Number(r.headers.get('retry-after')) || 20 * (attempt + 1)) * 1000;
    console.log(`  (Commons asks to wait; ${wait / 1000}s)`);
    await pause(wait);
  }
  throw new Error(`${url}: refused`);
}
const api = (params) => get('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params }));

// A year as the widget words it in each language: "1810–1811" → { from: 1810, to: 1811 }; "vers / um 1817" →
// { from: 1817, circa: true } (vers 1817, um 1817, c. 1817).
function yearOf(text) {
  const m = /(\d{4})(?:\s*[–-]\s*(\d{4}))?/.exec(text);
  if (!m) throw new Error(`year "${text}": no year`);
  return { from: Number(m[1]), ...(m[2] ? { to: Number(m[2]) } : {}), ...(/vers|um|c\./.test(text) ? { circa: true } : {}) };
}
// A city in each language (the museum keeps its own name).
const CITY = {
  Berlin: { fr: 'Berlin', de: 'Berlin', en: 'Berlin' },
  Hamburg: { fr: 'Hambourg', de: 'Hamburg', en: 'Hamburg' },
  Dresden: { fr: 'Dresde', de: 'Dresden', en: 'Dresden' },
  Hannover: { fr: 'Hanovre', de: 'Hannover', en: 'Hanover' },
  'Frankfurt am Main': { fr: 'Francfort-sur-le-Main', de: 'Frankfurt am Main', en: 'Frankfurt am Main' },
  Winterthur: { fr: 'Winterthour', de: 'Winterthur', en: 'Winterthur' },
  Madrid: { fr: 'Madrid', de: 'Madrid', en: 'Madrid' },
  Paris: { fr: 'Paris', de: 'Paris', en: 'Paris' },
  Essen: { fr: 'Essen', de: 'Essen', en: 'Essen' },
  Leipzig: { fr: 'Leipzig', de: 'Leipzig', en: 'Leipzig' },
  Oslo: { fr: 'Oslo', de: 'Oslo', en: 'Oslo' },
  Dortmund: { fr: 'Dortmund', de: 'Dortmund', en: 'Dortmund' },
  Washington: { fr: 'Washington', de: 'Washington', en: 'Washington' },
  'Saint Petersburg': { fr: 'Saint-Pétersbourg', de: 'Sankt Petersburg', en: 'Saint Petersburg' },
};

const out = [];
const notes = [];
for (const [i, p] of P.entries()) {
  const title = 'File:' + p.file;
  const j = await api({
    action: 'query',
    titles: title,
    prop: 'imageinfo|templates|revisions',
    iiprop: 'url|size|mime',
    iiurlwidth: String(WIDTH),
    tlnamespace: '10',
    tllimit: 'max',
    rvprop: 'content',
    rvslots: 'main',
  });
  const page = j.query.pages[0];
  if (page.missing) throw new Error(`${p.id}: ${title} is not on Commons`);
  const ii = page.imageinfo[0];
  const pd = (page.templates ?? []).map((t) => t.title.replace(/^Template:/, '')).filter((t) => /^(PD|CC|Public domain)/i.test(t));
  // The file page's own licence templates, as written in its source (e.g. {{PD-Art|PD-old-100}}).
  const text = page.revisions?.[0]?.slots?.main?.content ?? '';
  const licTemplates = [...text.matchAll(/\{\{\s*((?:Licensed-)?(?:PD|CC)[^{}]*?)\}\}/gi)].map((m) => m[1].trim());
  const institution = /\|\s*institution\s*=\s*\{\{\s*Institution:([^}|]+)/i.exec(text)?.[1]?.trim() ?? null;
  // Commons rounds a thumbnail up to its own standard widths (1600 asked, 1920 served).
  // Its tracking parameters (utm_…) are left off the URLs.
  const clean = (u) => u.replace(/\?utm_[^#]*$/, '');
  const thumb = ii.width > WIDTH && ii.thumburl;
  const image = clean(thumb ? ii.thumburl : ii.url);
  // The API's thumbwidth says 1600 while the file served is 1920 (measured): the width is the URL's own "1920px-".
  const served = thumb ? Number(/\/(\d+)px-[^/]*$/.exec(image)?.[1]) || ii.thumbwidth : ii.width;
  const imageSize = { width: served, height: Math.round((served * ii.height) / ii.width) };
  const head = await get(image, { json: false, method: 'HEAD' });
  const ok = head.ok && /^image\//.test(head.headers.get('content-type') ?? '');
  const licence = licTemplates.length ? licTemplates.join('; ') : pd.join(', ') || 'unknown';
  const isPdArt = /PD-Art|PD-scan|PD-old|PD-1923|PD-100|PD-US-expired/i.test(licence);
  if (!isPdArt) notes.push(`${p.id}: licence "${licence}"`);
  // A photograph with a licence of its own (Licensed-PD-Art|…|cc-by…): its credit must show.
  if (/^Licensed-|\bcc-by/i.test(licence) && !p.photoCredit) notes.push(`${p.id}: the photograph is licensed ("${licence}"): add a photoCredit`);
  if (!ok) notes.push(`${p.id}: image did not load (${head.status})`);
  if (ii.width < WIDTH) notes.push(`${p.id}: original only ${ii.width}px wide`);
  if (institution && !p.museum[0].toLowerCase().includes(institution.toLowerCase().split(/[ ,(]/)[0]))
    notes.push(`${p.id}: Commons says institution "${institution}", ours "${p.museum[0]}"`);
  out.push({
    id: p.id,
    title: p.title,
    artist: 'Caspar David Friedrich',
    year: yearOf(p.year),
    museum: p.museum[0],
    city:
      CITY[p.museum[1]] ??
      (() => {
        throw new Error(`${p.id}: no city names for "${p.museum[1]}"`);
      })(),
    time: p.time,
    season: p.season,
    focus: { x: p.focus[0], y: p.focus[1] },
    image: { url: image, ...imageSize },
    original: { url: clean(ii.url), width: ii.width, height: ii.height },
    filePage: ii.descriptionurl,
    licence,
    ...(p.photoCredit ? { photoCredit: p.photoCredit } : {}),
    text: { fr: p.fr, de: p.de },
  });
  console.log(
    `[${i + 1}/${P.length}] ${p.title.de}: ${ii.width}×${ii.height}, ${licence}, image ${ok ? 'loads' : 'FAILS'}${institution ? `, Commons: ${institution}` : ''}`,
  );
}

// Which hours and seasons are covered.
const times = ['dawn', 'morning', 'day', 'dusk', 'night', 'moonlight'];
const seasons = ['winter', 'spring', 'summer', 'autumn'];
console.log('\nCoverage (paintings per slot; "any" season counts everywhere):');
console.log('            ' + seasons.map((s) => s.padEnd(8)).join(''));
for (const t of times)
  console.log(
    t.padEnd(12) +
      seasons.map((s) => String(out.filter((p) => p.time.includes(t) && (p.season.includes(s) || p.season.includes('any'))).length).padEnd(8)).join(''),
  );

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(
  OUT,
  JSON.stringify(
    {
      made: new Date().toISOString().slice(0, 10),
      by: 'tools/build-friedrich.mjs',
      credit: 'Caspar David Friedrich (1774–1840), via Wikimedia Commons',
      paintings: out,
    },
    null,
    2,
  ) + '\n',
);
console.log(`\n${out.length} paintings → ${OUT}`);
if (notes.length) console.log('To look at:\n  ' + notes.join('\n  '));
