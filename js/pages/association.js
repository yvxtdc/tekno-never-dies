// Page L'association, « Affichage sauvage » : le mur du local court du haut au bas de la page, derrière
// les sections. Ce script pose :
//   - en haut de page, les affiches des dernières soirées (js/data/events.js, exporté par le CMS) ;
//   - une affiche de rue par membre du crew (js/data/equipe.js, exporté par le CMS ; rendu :
//     js/components/affiche.js), qui ouvre sa fiche (js/components/team.js, par data-member) ;
//   - le nombre d'années du titre de « L'histoire » (js/data/histoire.js, exporté par le CMS), et ses
//     chapitres : étapes clés du CMS, puis une année par chapitre (soirées passées), reliés par le trait
//     de marqueur (js/pages/association/chapitres.js ; textes rédigés : association/histoire.js) ;
//   - le décor de chaque section (js/pages/association/decor.js, rendu par mur.js).
// La fiche d'un membre reste celle de js/components/team.js.
// Brief et maquettes : docs/association-v3/ ; mode d'emploi pour l'équipe : docs/association.md.
import { EVENTS } from "../data/events.js";
import { HISTORY } from "../data/histoire.js";
import { TEAM } from "../data/equipe.js";
import { esc, eventPath } from "./helpers.js";
import { t, tr, lang, locale } from "../i18n/i18n.js";
import { afficheHTML } from "../components/affiche.js";
import { decor, ROTATION } from "./association/decor.js";
import { MUR_PHOTOS } from "./association/mur-photos.js";
import { renderMurs, renderChapitres, alignerParpaings, attribuerPhotos } from "./association/mur.js";
import { chapitres, chapitresHTML, tracerFil } from "./association/chapitres.js";
import { flyerImg, secoursVignettes } from "./association/flyers.js";

// Flyers en vignette (480 px) ; le flyer complet si la vignette manque
secoursVignettes(document);

/* ---------- Haut de page : les affiches des dernières soirées ----------
   Les 4 soirées les plus récentes (à venir comprises) qui ont un flyer, ni annulées ni démos. Leur place
   autour du logo suit leur rang (association.css, .as-affiche--1 à 4) : la plus récente en grand, en
   haut à droite. Une nouvelle soirée publiée dans le CMS prend donc la place de la plus ancienne. */
const AFFICHES = 4;
// Largeur maximale de chaque affiche (px), ordinateur puis téléphone : association.css, .as-affiche--N
// (largeur × --as-u, au plus 1,3 px)
const LARGEURS = [[302, 130], [232, 120], [255, 120], [195, 96]];
const liste = document.getElementById("as-affiches");
if (liste) {
  const moisAnnee = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const recentes = EVENTS
    .filter((ev) => ev.flyer && !ev.cancelled && !ev.demo)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, AFFICHES);
  liste.innerHTML = recentes.map((ev, i) => {
    const label = t("{title}, {date} : voir la soirée", { title: ev.title, date: moisAnnee.format(new Date(`${ev.date}T12:00:00Z`)) });
    return `
      <li class="as-affiche as-affiche--${i + 1}">
        <a href="${esc(eventPath(ev.slug))}" aria-label="${esc(label)}">${flyerImg(ev, `(max-width:760px) ${LARGEURS[i][1]}px, ${LARGEURS[i][0]}px`, 'decoding="async"')}</a>
        <span class="as-scotch" aria-hidden="true"></span>
      </li>`;
  }).join("");
  // Temps écoulé depuis l'ouverture de la page : l'effet d'arrivée reste calé dessus (association.css)
  liste.style.setProperty("--as-tard", `${Math.round(performance.now())}ms`);
}

/* ---------- Le crew : une affiche par membre ----------
   Même liste et même ordre que la fiche (team.js retrouve le membre par son slug). La grille se
   réorganise seule avec le nombre de membres (association.css, « 02 · Le crew »). */
const crew = document.getElementById("as-crew");
if (crew) {
  crew.innerHTML = TEAM.map((member, i) => {
    const label = t("{name}, {role} : ouvrir la fiche", { name: member.name, role: tr(member.role) });
    return `<li class="as-crew__affiche">${afficheHTML(member, i, label)}</li>`;
  }).join("");
}

/* ---------- L'histoire : « Quatre ans, couche après couche. » ----------
   Nombre d'années civiles de la première étape clé du CMS (Notre histoire) à l'année en cours, bornes
   comprises (2023 → 2026 : quatre ans), en toutes lettres de 2 à 12, en chiffres au-delà. Le texte du
   HTML (et des pages de/ et en/) n'est qu'une valeur de repli, sans script ou sans étape clé. */
const EN_LETTRES = {
  fr: ["Deux", "Trois", "Quatre", "Cinq", "Six", "Sept", "Huit", "Neuf", "Dix", "Onze", "Douze"],
  de: ["Zwei", "Drei", "Vier", "Fünf", "Sechs", "Sieben", "Acht", "Neun", "Zehn", "Elf", "Zwölf"],
  en: ["Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"]
};
const titreHistoire = document.getElementById("histoire-title");
const debut = Number(HISTORY[0]?.date?.slice(0, 4));
if (titreHistoire && debut) {
  const annees = new Date().getFullYear() - debut + 1;
  if (annees >= 2) {
    const n = EN_LETTRES[lang]?.[annees - 2] ?? String(annees);
    titreHistoire.innerHTML = `${esc(t("{n} ans, couche après couche", { n }))}<span class="as-point">.</span>`;
  }
}

/* ---------- Photos du mur : réparties une fois pour toute la page ---------- */
const photoDe = attribuerPhotos(MUR_PHOTOS, decor, { rotation: ROTATION });

/* ---------- L'histoire : les chapitres ---------- */
const listeChapitres = document.getElementById("as-chapitres");
if (listeChapitres) {
  listeChapitres.innerHTML = chapitresHTML(chapitres(HISTORY, EVENTS));
  renderChapitres(listeChapitres, decor.chapitres, photoDe);
  tracerFil(listeChapitres);
}

/* ---------- Le mur ---------- */
const main = document.getElementById("main");
if (main) {
  renderMurs(decor, main, photoDe);
  alignerParpaings(main);
}
