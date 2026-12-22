/**
 * Page L'association, « 03 · L'histoire » : les chapitres sont calculés depuis les exports du CMS
 * (étapes clés de js/data/histoire.js, soirées de js/data/events.js) et les seuls textes rédigés de
 * js/pages/association/histoire.js. Données de test en mémoire : rien n'est lu ni écrit dans js/data.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { chapitres, chapitresHTML, romain, traitEntre, FLYERS } from "../../js/pages/association/chapitres.js";
import { ANNEES } from "../../js/pages/association/histoire.js";

const ETAPES = [
  { date: "2023-06-01", datePrecision: "month", title: "L'idée", text: "Tout commence par une envie partagée.", visual: "decor" },
  { date: "2024-12-04", datePrecision: "day", title: "Le collectif se structure", text: "TND devient une association.", visual: "photo", image: "assets/img/cms/rig.webp" }
];
const soiree = (slug, date, extra = {}) => ({
  slug, date, title: slug.toUpperCase(), place: "Salle des fêtes, 81 rue du Rhin, Munchhausen", flyer: `assets/img/events/${slug}.webp`, ...extra
});
const APRES = Date.parse("2027-06-01T12:00:00Z");

test("chiffres romains", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 9, 12, 14, 40].map(romain), ["I", "II", "III", "IV", "V", "IX", "XII", "XIV", "XL"]);
});

test("étapes clés : date à sa précision, tampon au jour près, photo seulement si l'étape en a une", () => {
  const [i, ii] = chapitres(ETAPES, [], APRES);
  assert.equal(i.date, "Juin 2023");
  assert.equal(i.tampon, null);
  assert.equal(i.image, null);
  assert.equal(ii.date, "4 décembre 2024");
  assert.equal(ii.tampon, "4.12.2024");
  assert.equal(ii.image, "assets/img/cms/rig.webp");
  const annee = chapitres([{ date: "2022-01-01", datePrecision: "year", title: "Avant", visual: "badge" }], [], APRES)[0];
  assert.equal(annee.date, "2022");
  assert.equal(annee.texte, "");
});

test("un chapitre par année de soirées passées ; annulées, démos et à venir exclues", () => {
  const events = [
    soiree("fete-musique-wissembourg-2025", "2025-06-21", { place: "Wissembourg", practical: ["≈ 150 participant·es"] }),
    soiree("ice-boiler-v1-2025", "2025-11-22", { practical: ["200 participant·es"] }),
    soiree("annulee-2025", "2025-09-01", { cancelled: true }),
    soiree("demo-2025", "2025-10-01", { demo: true }),
    soiree("a-venir-2027", "2027-09-01")
  ];
  const liste = chapitres(ETAPES, events, APRES);
  assert.deepEqual(liste.map((c) => c.type), ["etape", "etape", "annee"]);
  const c = liste[2];
  assert.equal(c.titre, ANNEES[2025].titre);
  assert.equal(c.texte, "Juin, la Fête de la musique à Wissembourg. Novembre, la première ICE BOILER à Munchhausen.");
  assert.deepEqual(c.soirees.map((s) => s.crowd), ["150", "200"]);
  assert.match(c.soirees[0].label, /environ 150 personnes : voir la soirée$/);
});

test("une année sans texte rédigé se raconte seule, sans chiffre inventé", () => {
  assert.equal(ANNEES[2031], undefined);
  const liste = chapitres([], [soiree("nouvelle-2031", "2031-03-14"), soiree("sans-lieu-2031", "2031-05-02", { place: "" })], Date.parse("2031-12-01T12:00:00Z"));
  assert.equal(liste.length, 1);
  assert.equal(liste[0].titre, "Encore une couche");
  assert.equal(liste[0].texte, "Mars, NOUVELLE-2031 à Munchhausen. Mai, SANS-LIEU-2031.");
  assert.deepEqual(liste[0].soirees.map((s) => s.crowd), [null, null]);
  const html = chapitresHTML(liste);
  assert.doesNotMatch(html, /as-dymo/);
  assert.match(html, /Chapitre I · 2031/);
});

test("flyers : au plus FLYERS par année, une soirée sans flyer garde sa phrase", () => {
  const events = Array.from({ length: FLYERS + 2 }, (_, k) => soiree(`s${k}-2028`, `2028-0${k + 1}-10`));
  events.push(soiree("sans-flyer-2028", "2028-09-10", { flyer: "" }));
  const [c] = chapitres([], events, Date.parse("2028-12-01T12:00:00Z"));
  assert.equal(c.soirees.length, FLYERS);
  assert.equal(c.texte.split(". ").length, FLYERS + 3);
});

test("ordre, alternance et année géante imprimée une fois par année", () => {
  const liste = chapitres(
    [...ETAPES, { date: "2025-03-01", datePrecision: "month", title: "Le local", visual: "decor" }],
    [soiree("ice-boiler-v1-2025", "2025-11-22"), soiree("center-drop-2026", "2026-04-04")],
    APRES
  );
  assert.deepEqual(liste.map((c) => `${c.type}:${c.annee}`), ["etape:2023", "etape:2024", "etape:2025", "annee:2025", "annee:2026"]);
  const html = chapitresHTML(liste);
  assert.deepEqual([...html.matchAll(/as-chap--(gauche|droite)/g)].map((m) => m[1]), ["gauche", "droite", "gauche", "droite", "gauche"]);
  assert.equal([...html.matchAll(/as-chap__annee" aria-hidden="true">2025</g)].length, 1);
  assert.match(html, /Chapitre V · 2026/);
});

test("le HTML échappe les données du CMS", () => {
  const html = chapitresHTML(chapitres([{ date: "2024-01-01", datePrecision: "day", title: "<img src=x onerror=alert(1)>", text: "a & b", visual: "decor" }], [], APRES));
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /a &amp; b/);
});

test("trait de marqueur : part du bord intérieur en zigzag, du bas sinon, et finit par une flèche", () => {
  // Zigzag : feuille à gauche, feuille suivante à droite et plus bas
  const [courbe, fleche] = traitEntre({ l: 0, t: 0, r: 400, b: 200 }, { l: 700, t: 180, r: 1000, b: 400 }, { l: 700, t: 80, r: 1240, b: 420 });
  assert.match(courbe, /^M414 90C/);
  assert.match(fleche, /L684 204L/);
  // Pile (téléphone) : du bas de la feuille jusque sur le haut de la feuille suivante, à côté de son
  // année géante (texte de 0 à 200)
  const [pile] = traitEntre({ l: 0, t: 0, r: 320, b: 200 }, { l: 10, t: 330, r: 350, b: 500 }, { l: 0, t: 270, r: 354, b: 520 }, { l: 0, t: 270, r: 200, b: 330 });
  assert.match(pile, /^M224 214C/);
  assert.match(pile, / 224 318$/);
  // Année sur toute la largeur de la feuille : au-dessus de l'année, entre les chapitres
  const [cache] = traitEntre({ l: 0, t: 0, r: 320, b: 200 }, { l: 10, t: 330, r: 350, b: 500 }, { l: 0, t: 270, r: 354, b: 520 }, { l: 0, t: 270, r: 354, b: 330 });
  assert.match(cache, / 214 262$/);
  // Escalier (tablette) : la feuille suivante est plus bas, son année à gauche : arrivée sur son haut,
  // à droite de l'année, jamais un moignon au-dessus
  const [escalier] = traitEntre({ l: 400, t: 0, r: 800, b: 200 }, { l: 330, t: 480, r: 590, b: 700 }, { l: 0, t: 360, r: 1000, b: 700 }, { l: 0, t: 360, r: 340, b: 460 });
  assert.match(escalier, / 520 468$/);
  // L'année couvre l'endroit le plus proche : arrivée juste à côté d'elle
  const [cote] = traitEntre({ l: 400, t: 0, r: 800, b: 200 }, { l: 330, t: 480, r: 590, b: 700 }, { l: 0, t: 360, r: 1000, b: 700 }, { l: 0, t: 360, r: 540, b: 460 });
  assert.match(cote, / 554 468$/);
  // … et le départ passe du même côté de l'année (520 → 554), sinon la courbe couperait son coin
  assert.match(cote, /^M554 214C/);
});
