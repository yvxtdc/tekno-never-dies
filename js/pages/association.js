// Page association, « Le mur du local » : toute la page est le mur du local de l'asso. Tout ce qui dépend des
// données vient de js/data, pour rester juste quand une soirée, une étape ou un membre est ajouté dans le CMS.
//   - Le haut du mur : les chiffres (équipe, DJ, soirées), le flyer de la prochaine (ou dernière) soirée et une
//     photo du dernier album parmi les affiches. Le logo peint, le pochoir, le tag et les luminaires sont du décor
//     (association.html, images assets/img/decor/mur/, css/components/association.css).
//   - Les affiches de l'équipe : js/components/team.js.
//   - L'histoire : les étapes clés (CMS, « Notre histoire ») et les soirées, dans l'ordre des dates, en une
//     frise compacte ; l'année au pochoir au-dessus de la première étape de chaque année.
//   - La lumière : trois sources ; le béton, les affiches et la peinture n'apparaissent que là où elles éclairent.
import { EVENTS } from "../data/events.js";
import { TEAM } from "../data/equipe.js";
import { HISTORY } from "../data/histoire.js";
import { GALLERY } from "../data/galerie.js";
import { eventStatus, esc, eventPath } from "./helpers.js";
import { isLive } from "./ics.js";
import { collectArtists } from "../components/artists.js";
import { eventStats } from "../components/event-stats.js";
import { photoCredit } from "../components/photo-credit.js";
import { t, tr, locale } from "../i18n/i18n.js";

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const events = EVENTS
  .filter((ev) => !ev.cancelled && !ev.demo)
  .sort((a, b) => a.date.localeCompare(b.date));
const isNext = (ev) => eventStatus(ev) === "a-venir";
const past = events.filter((ev) => !isNext(ev));
// Étiquette d'une soirée à venir : « En ce moment » pendant la soirée.
const nextLabel = (ev) => tr(isLive(ev) ? "En ce moment" : "À venir");
const town = (ev) => (ev.place || "").split(",").at(-1).trim();
const crowdOf = (ev) => Number(eventStats(ev).crowd) || 0;
const fmt = (options) => new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" });
const dateOf = (date) => new Date(`${date}T12:00:00Z`);
const page = document.querySelector("main.wall");

/* ---------- Les chiffres ---------- */

const figuresList = document.getElementById("asso-figures");
if (figuresList) {
  // Les personnes de l'équipe (une fiche peut en présenter deux : « Céleste & Yelena »), les DJ, les soirées
  const people = TEAM.filter((member) => !member.demo).flatMap((member) => member.name.split(/\s+(?:&|et)\s+/)).length;
  const djs = collectArtists(events).length;
  const figures = [
    [people, tr("membres et bénévoles")],
    [djs, tr("DJ à l'affiche")],
    [past.length, t("soirées depuis {year}", { year: past[0]?.date.slice(0, 4) || "" })]
  ].filter(([n]) => n);
  // Le nombre animé est masqué aux lecteurs d'écran, qui lisent directement la valeur finale
  figuresList.innerHTML = figures.map(([n, label], i) => `
    <li style="--i:${i}"><b aria-hidden="true" data-count="${n}">${n}</b><span><span class="sr-only">${n} </span>${esc(label)}</span></li>`).join("");
  figuresList.hidden = !figures.length;
  countUp(figuresList.querySelectorAll("[data-count]"));
}

// Le collage du haut du mur, en couches : le flyer frais (prochaine soirée, sinon la dernière ; une soirée sans
// flyer est sautée) et, dessous, les restes arrachés des flyers des deux soirées précédentes
const pasteOn = (id, src) => {
  const shot = document.getElementById(id);
  if (!shot || !src) return;
  shot.querySelector("img").src = src;
  shot.hidden = false;
};
const flyers = events.filter((ev) => ev.flyer);
const fresh = flyers.find(isNext) || flyers.filter((ev) => !isNext(ev)).at(-1);
const older = flyers.filter((ev) => ev.date < (fresh?.date || "")).slice(-2).reverse();
pasteOn("hero-flyer", fresh?.flyer);
pasteOn("hero-old-1", older[0]?.flyer);
pasteOn("hero-old-2", older[1]?.flyer);

// Une affiche du haut du mur : la première photo du dernier album (galerie du CMS), le crédit imprimé dans sa marge
const heroPhoto = document.getElementById("hero-photo");
const photo = [...GALLERY].sort((a, b) => b.year - a.year)[0]?.events?.[0]?.photos?.[0];
if (heroPhoto && photo) {
  const img = heroPhoto.querySelector("img");
  img.src = photo.src;
  if (photo.w && photo.h) {
    img.width = photo.w;
    img.height = photo.h;
  }
  heroPhoto.querySelector(".poster__mention").textContent = photoCredit(photo);
  heroPhoto.hidden = false;
}

/* ---------- L'histoire ---------- */

const DATE_FORMATS = { day: { day: "numeric", month: "long", year: "numeric" }, month: { month: "long", year: "numeric" }, year: { year: "numeric" } };
// Étape clé : logo de l'association en autocollant, ou photo de la médiathèque en affiche. « decor » (sans
// image) prend l'autocollant en attendant sa bande de texte.
const VISUALS = { badge: "assets/img/badge-white.webp" };
const CUTS = ["cut-1", "cut-2", "cut-3", "cut-flap"];

/** Une affiche collée : bords francs, coin arraché ou décollé selon la coupe. */
const poster = (src, cut) => `<span class="poster"><span class="poster__sheet ${cut}"><img src="${esc(src)}" alt="" loading="lazy" decoding="async" /></span>${cut === "cut-flap" ? `<span class="poster__flap"><i></i></span>` : ""}</span>`;

function milestone(it) {
  const precision = DATE_FORMATS[it.datePrecision] ? it.datePrecision : "day";
  const label = fmt(DATE_FORMATS[precision]).format(dateOf(it.date));
  const datetime = precision === "year" ? it.date.slice(0, 4) : precision === "month" ? it.date.slice(0, 7) : it.date;
  const visual = it.visual === "photo" && it.image ? "photo" : "badge";
  return {
    date: it.date,
    html: (attrs, cut) => `
      <li class="wall-step wall-step--${visual}" ${attrs}>
        <span class="wall-step__art">${visual === "photo" ? poster(it.image, cut) : `<img class="wall-step__sticker" src="${esc(VISUALS[visual])}" alt="" loading="lazy" decoding="async" />`}</span>
        <time datetime="${esc(datetime)}">${esc(label)}</time>
        <h3>${esc(tr(it.title))}</h3>
        ${it.text ? `<p>${esc(tr(it.text))}</p>` : ""}
      </li>`
  };
}

function party(ev) {
  const next = isNext(ev);
  const n = crowdOf(ev);
  const image = ev.flyer || ev.cover;
  const when = fmt(ev.datePrecision === "month" ? { month: "long", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" }).format(dateOf(ev.date));
  return {
    date: ev.date,
    html: (attrs, cut) => `
      <li class="wall-step wall-step--event${next ? " is-next" : ""}" ${attrs}>
        <a class="wall-step__art" href="${esc(eventPath(ev.slug))}" tabindex="-1" aria-hidden="true">
          ${image ? poster(image, cut) : `<span class="wall-step__blank" translate="no">${esc(ev.title)}</span>`}
          ${next ? `<span class="wall-step__next">${esc(nextLabel(ev))}</span>` : ""}
        </a>
        <time datetime="${esc(ev.date)}">${esc(when)}${town(ev) ? ` · ${esc(town(ev))}` : ""}</time>
        <h3><a href="${esc(eventPath(ev.slug))}" translate="no">${esc(ev.title)}</a></h3>
        ${n && !next ? `<p class="wall-step__crowd">≈ ${n} ${esc(tr("personnes"))}</p>` : ""}
      </li>`
  };
}

const story = document.getElementById("asso-chapters");
if (story) {
  // Par date ; à date égale, l'étape clé d'abord. Chaque affiche un peu penchée (--r) ; l'année au pochoir
  // au-dessus de la première étape de chaque année (data-year).
  const steps = [
    ...HISTORY.map((it) => ({ ...milestone(it), order: 0 })),
    ...events.map((ev) => ({ ...party(ev), order: 1 }))
  ].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  const tilts = [-2, 1.5, -1, 2.5, -1.5, 1];
  let year = "";
  story.innerHTML = steps.map((s, i) => {
    const y = s.date.slice(0, 4);
    const attrs = `style="--i:${i};--r:${tilts[i % tilts.length]}deg"${y !== year ? ` data-year="${esc(y)}"` : ""}`;
    year = y;
    return s.html(attrs, CUTS[i % CUTS.length]);
  }).join("");
  // « Chaque soirée a réuni plus de monde… » seulement si les chiffres le disent
  const crowd = past.map(crowdOf);
  const note = document.getElementById("crowd-note");
  if (note) note.hidden = !(crowd.length > 1 && crowd.every((n, i) => n && (i === 0 || n > crowd[i - 1])));
  reveal(story);
}

// Les affiches de l'équipe (js/components/team.js) se collent quand elles arrivent à l'écran
const crew = document.getElementById("team-posters");
if (crew) reveal(crew);

/* ---------- La lumière ----------
   Trois sources pour toute la page (css/components/association.css, « La lumière ») : la baladeuse, le tube néon
   au-dessus des affiches de l'équipe (--tube-at : le bas de la réglette) et la lumière rose du dancefloor, sous
   l'appel final. Elles sont placées dans le repère de la page ;
   chaque section les ramène dans le sien (--top) pour son béton, et chaque affiche ou peinture reçoit la carte
   d'éclairage de la page (--mw, --ph) décalée de sa propre position (--ox, --oy) : elle est éclairée, ou dans l'ombre, exactement comme
   le béton derrière elle. Sans ce script, le mur reste dans une pénombre égale où tout se lit. */

const LIT = ".wall-paint, .poster, .wall-step__sticker, .wall-step__blank";
const sections = page ? [...page.children].filter((node) => node.matches("section, .wall-join")) : [];

function light() {
  if (!page) return;
  // Toutes les mesures d'abord, toutes les écritures ensuite : écrire une variable entre deux mesures forcerait
  // le navigateur à recalculer les styles à chaque élément
  const origin = page.getBoundingClientRect();
  const zoom = page.offsetWidth ? origin.width / page.offsetWidth : 1;
  const px = (n) => `${n.toFixed(1)}px`;
  const writes = [[page, "--mw", px(page.offsetWidth)], [page, "--ph", px(page.offsetHeight)]];
  const tube = page.querySelector(".wall-tube");
  if (tube?.getClientRects().length) writes.push([page, "--tube-at", px((tube.getBoundingClientRect().bottom - origin.top) / zoom)]);
  sections.forEach((section) => {
    const box = section.getBoundingClientRect();
    const top = (box.top - origin.top) / zoom;
    const height = box.height / zoom;
    writes.push([section, "--top", px(top)]);
    if (section.classList.contains("wall-join")) writes.push([page, "--join-end", px(top + height)]);
    // Dans le repère de la page. Le centre ne dépend pas de l'inclinaison (rotate tourne autour du centre) : le
    // masque, qui suit l'élément, est posé depuis son centre et sa taille sans transformation
    section.querySelectorAll(LIT).forEach((node) => {
      if (!node.getClientRects().length) return;
      const r = node.getBoundingClientRect();
      const cx = ((r.left + r.right) / 2 - origin.left) / zoom;
      const cy = ((r.top + r.bottom) / 2 - origin.top) / zoom;
      writes.push([node, "--ox", px(cx - node.offsetWidth / 2)], [node, "--oy", px(cy - node.offsetHeight / 2)]);
    });
  });
  // Une valeur inchangée n'est pas réécrite (pas de recalcul inutile)
  writes.forEach(([node, name, value]) => {
    if (node.style.getPropertyValue(name) !== value) node.style.setProperty(name, value);
  });
  page.classList.add("is-lit");
}

let pending = 0;
function relight() {
  if (pending) return;
  pending = requestAnimationFrame(() => { pending = 0; light(); });
}

if (page) {
  light();
  const ro = new ResizeObserver(relight);
  ro.observe(page);
  sections.forEach((section) => ro.observe(section));
  document.fonts?.ready.then(relight);
  // Les images en se chargeant, les affiches en se collant (animations) déplacent ce qui est éclairé
  page.addEventListener("load", relight, true);
  page.addEventListener("animationend", relight);
}

/* ---------- Apparitions ---------- */

/** Apparition, en bonus : le contenu est visible par défaut. Seul un élément encore sous l'écran est caché
    (.is-armed) en attendant son arrivée ; .is-on le montre (une seule fois). L'IntersectionObserver déclenche,
    le défilement et le redimensionnement le doublent ; un observateur qui marche répond toujours une première
    fois juste après observe() : sans réponse au bout d'une seconde, tout est montré. L'impression montre tout
    (et la règle qui cache ne vaut que pour l'écran). Rien n'est caché si les animations sont limitées ou si
    l'observateur manque. */
function reveal(node) {
  if (reducedMotion() || !("IntersectionObserver" in window)) return;
  const below = () => node.getBoundingClientRect().top > innerHeight * .92;
  if (!below()) {
    node.classList.add("is-on");
    return;
  }
  node.classList.add("is-armed");
  const show = () => {
    node.classList.add("is-on");
    io.disconnect();
    removeEventListener("scroll", check);
    removeEventListener("resize", check);
    removeEventListener("beforeprint", show);
  };
  let heard = false;
  const io = new IntersectionObserver((entries) => {
    heard = true;
    if (entries.some((e) => e.isIntersecting)) show();
  }, { threshold: .15 });
  setTimeout(() => { if (!heard) show(); }, 1000);
  let queued = 0;
  function check() {
    if (queued) return;
    queued = requestAnimationFrame(() => { queued = 0; if (!below()) show(); });
  }
  io.observe(node);
  addEventListener("scroll", check, { passive: true });
  addEventListener("resize", check);
  addEventListener("beforeprint", show);
}

/* Compteurs : de 0 à leur valeur en 1,6 s (ralentit vers la fin), une seule fois, peu après l'arrivée.
   Valeur finale directement si le système limite les animations. */
function countUp(numbers, duration = 1600, delay = 700) {
  if (!numbers.length || reducedMotion()) return;
  numbers.forEach((el) => { el.textContent = "0"; });
  setTimeout(() => {
    const start = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      numbers.forEach((el) => { el.textContent = Math.round(Number(el.dataset.count) * eased); });
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, delay);
}
