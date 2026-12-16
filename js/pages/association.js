// Page association, « Le mur du local » : toute la page est le mur du local de l'asso. Tout ce qui dépend des
// données vient de js/data, pour rester juste quand une soirée, une étape ou un membre est ajouté dans le CMS.
//   - Le haut du mur : les chiffres (équipe, DJ, soirées) et une photo du dernier album parmi les affiches.
//     Le logo peint et le graffeur sont du décor (association.html, css/components/association.css).
//   - Les affiches de l'équipe : js/components/team.js.
//   - L'histoire : les étapes clés (CMS, « Notre histoire ») et les soirées, dans l'ordre des dates, en une
//     frise compacte ; l'année au pochoir au-dessus de la première étape de chaque année.
//   - Les traits de bombe : ils partent d'une coulure du logo peint, passent derrière les affiches, entourent
//     le titre de l'équipe, soulignent la ligne des dates et finissent sur le coin de mur vierge ([data-line]).
//     Ils se tracent au fil du défilement.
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

// Une affiche du haut du mur : la première photo du dernier album (galerie du CMS), avec son crédit
const heroPhoto = document.getElementById("hero-photo");
const photo = [...GALLERY].sort((a, b) => b.year - a.year)[0]?.events?.[0]?.photos?.[0];
if (heroPhoto && photo) {
  const img = heroPhoto.querySelector("img");
  img.src = photo.src;
  if (photo.w && photo.h) {
    img.width = photo.w;
    img.height = photo.h;
  }
  heroPhoto.querySelector("figcaption").textContent = photoCredit(photo);
  heroPhoto.hidden = false;
}

/* ---------- L'histoire ---------- */

const DATE_FORMATS = { day: { day: "numeric", month: "long", year: "numeric" }, month: { month: "long", year: "numeric" }, year: { year: "numeric" } };
// Étape clé : étincelles ou logo de l'association en autocollant, ou photo de la médiathèque en affiche
const VISUALS = { decor: "assets/img/decor/sparkles-lavender.webp", badge: "assets/img/badge-white.webp" };
const CUTS = ["cut-1", "cut-2", "cut-3", "cut-flap"];

/** Une affiche collée : bords francs, coin arraché ou décollé selon la coupe. */
const poster = (src, cut) => `<span class="poster"><span class="poster__sheet ${cut}"><img src="${esc(src)}" alt="" loading="lazy" decoding="async" /></span>${cut === "cut-flap" ? `<span class="poster__flap"><i></i></span>` : ""}</span>`;

function milestone(it) {
  const precision = DATE_FORMATS[it.datePrecision] ? it.datePrecision : "day";
  const label = fmt(DATE_FORMATS[precision]).format(dateOf(it.date));
  const datetime = precision === "year" ? it.date.slice(0, 4) : precision === "month" ? it.date.slice(0, 7) : it.date;
  const visual = it.visual === "photo" && it.image ? "photo" : VISUALS[it.visual] ? it.visual : "decor";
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
  // Les images changent la hauteur des étapes en se chargeant : les traits sont retracés
  story.querySelectorAll("img").forEach((img) => img.addEventListener("load", () => schedule(), { once: true }));
  reveal(story);
}

// Les affiches de l'équipe (js/components/team.js) se collent quand elles arrivent à l'écran
const crew = document.getElementById("team-posters");
if (crew) reveal(crew);

/* ---------- Les traits de bombe ---------- */

const line = document.getElementById("wall-line");

/** Position d'un élément dans le repère de la page (zoom du site compris). */
function boxOf(node, origin, zoom) {
  const r = node.getBoundingClientRect();
  return { l: (r.left - origin.left) / zoom, t: (r.top - origin.top) / zoom, r: (r.right - origin.left) / zoom, b: (r.bottom - origin.top) / zoom };
}

/**
 * Les points de passage du trait principal, chacun avec sa direction (tangente) : le trait descend la page.
 *   start  : une coulure du logo peint ;     pass   : derrière une affiche ou un groupe d'affiches ;
 *   circle : il entoure un titre ;           under  : il souligne un titre (crochet par-dessus, du côté
 *            d'où il arrive, pour ne couper aucun texte) ;
 *   row    : il passe sous les affiches de la frise, au-dessus des dates, rangée après rangée, en demi-tour
 *            sur le côté (sur téléphone, la première rangée seulement, puis le bord droit) ;
 *   lane   : sur téléphone seulement, il longe ce texte par la droite ;   end : l'autocollant vierge.
 */
function waypoints(origin, zoom, width) {
  const pts = [];
  const narrow = width < 761;
  const nodes = [...page.querySelectorAll("[data-line]")]
    .filter((node) => node.getClientRects().length && (narrow || node.dataset.line !== "lane"));
  const edge = (x) => Math.max(12, Math.min(width - 12, x));
  nodes.forEach((node) => {
    const type = node.dataset.line;
    const b = boxOf(node, origin, zoom);
    const cx = (b.l + b.r) / 2;
    const cy = (b.t + b.b) / 2;
    const last = pts.at(-1);
    if (type === "start") pts.push({ x: cx, y: b.b, tx: 0, ty: 1 });
    else if (type === "pass") pts.push({ x: cx, y: cy, tx: 0, ty: 1 });
    else if (type === "lane") {
      const x = (b.r + width) / 2;
      pts.push({ x, y: b.t - 12, tx: 0, ty: 1 }, { x, y: b.b + 12, tx: 0, ty: 1 });
    }
    // Le trait finit en flèche, juste au-dessus de l'autocollant
    else if (type === "end") pts.push({ x: cx - (b.r - b.l) * .18, y: b.t - 16, tx: 0, ty: 1 });
    else if (type === "circle") {
      // Ellipse un peu tremblée autour du titre et de son texte voisin, un tour et quart (le trait repasse à
      // côté de lui-même) : il entre par la droite en descendant et ressort par la droite, vers le bas
      const text = node.nextElementSibling ? boxOf(node.nextElementSibling, origin, zoom) : b;
      const left = edge(b.l - 22);
      const right = edge(Math.max(b.r + 26, text.r + 18));
      const top = b.t - 16;
      const bottom = b.b + 12;
      const ex = (left + right) / 2;
      const ey = (top + bottom) / 2;
      // Le second passage s'écarte de 6 % : le rayon en tient compte pour rester dans l'écran
      const rx = (right - left) / 2 / 1.08;
      const ry = (bottom - top) / 2;
      for (let a = 0; a <= 380; a += 20) {
        const rad = (a * Math.PI) / 180;
        const k = 1 + a / 380 * .06 + Math.sin(rad * 3) * .02;
        pts.push({ x: ex + Math.cos(rad) * rx * k, y: ey + Math.sin(rad) * ry * k, tx: -Math.sin(rad) * rx, ty: Math.cos(rad) * ry, loop: true });
      }
    } else if (type === "under") {
      // Il part du côté d'où vient le trait : crochet au-dessus du bloc, puis le soulignement
      const dir = last && last.x > cx ? -1 : 1;
      const from = dir < 0 ? b.r + 4 : b.l - 4;
      const to = dir < 0 ? b.l - 2 : b.r + 2;
      const y = b.b + 6;
      const block = boxOf(node.closest(".wall-head") || node, origin, zoom);
      pts.push({ x: edge(from - dir * (narrow ? 16 : 24)), y: block.t - 20, tx: 0, ty: 1 });
      pts.push({ x: from, y, tx: dir, ty: 0 }, { x: (from + to) / 2, y: y + 2, tx: dir, ty: 0 }, { x: to, y: y - 1, tx: dir, ty: 0 });
    } else if (type === "row") {
      // Les dates de la frise, rangée par rangée (une seule sur grand écran) : un trait sous toute la rangée,
      // demi-tour sur le côté, rangée suivante dans l'autre sens
      const items = [...node.children].filter((li) => li.getClientRects().length).map((li) => ({ li: boxOf(li, origin, zoom), time: li.querySelector("time") }))
        .filter((it) => it.time).map((it) => ({ ...it, time: boxOf(it.time, origin, zoom) }));
      const rows = [];
      items.forEach((it) => {
        const row = rows.find((r) => Math.abs(r.top - it.time.t) < 14);
        if (row) row.items.push(it);
        else rows.push({ top: it.time.t, items: [it] });
      });
      let dir = last && last.x > cx ? -1 : 1;
      // Sur téléphone, la première rangée seulement : le trait descend ensuite le long du bord droit
      if (narrow) rows.splice(1);
      rows.forEach((row, i) => {
        const l = Math.min(...row.items.map((it) => it.li.l)) - 8;
        const r = Math.max(...row.items.map((it) => it.li.r)) + 8;
        // Entre les affiches et les dates : le trait ne passe sur aucun texte
        const y = Math.min(...row.items.map((it) => it.time.t)) - (narrow ? 11 : 14);
        const from = dir > 0 ? l : r;
        const to = dir > 0 ? r : l;
        if (i === 0) pts.push({ x: edge(from - dir * (narrow ? 14 : 24)), y: row.top - 22, tx: 0, ty: 1 });
        pts.push({ x: edge(from), y, tx: dir, ty: 0, hook: i > 0 }, { x: (from + to) / 2, y: y + 2, tx: dir, ty: 0 }, { x: edge(to), y: y - 1, tx: dir, ty: 0 });
        dir = -dir;
      });
      // Sortie par le côté, sous la frise (sur téléphone, toujours par la droite, dans la marge)
      const out = pts.at(-1);
      if (out && narrow) pts.push({ x: width - 9, y: (b.t + b.b) / 2, tx: 0, ty: 1 }, { x: width - 9, y: b.b + 24, tx: 0, ty: 1 });
      else if (out) pts.push({ x: edge(out.x - dir * 30), y: b.b + 24, tx: 0, ty: 1 });
    }
  });
  return pts;
}

/** Courbe de Hermite : chaque segment suit la tangente de ses deux extrémités. */
function pathOf(pts, narrow) {
  const unit = (p) => { const n = Math.hypot(p.tx, p.ty) || 1; return [p.tx / n, p.ty / n]; };
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const [ax, ay] = unit(a);
    const [bx, by] = unit(b);
    // Les tours de l'ellipse restent ronds ; un crochet horizontal ne déborde pas trop (moins sur téléphone)
    const loop = a.loop && b.loop;
    const flat = narrow ? 22 : 46;
    const ka = loop ? dist / 2.9 : Math.min(dist / 3, Math.abs(ay) < .2 ? flat : 240);
    const kb = loop ? dist / 2.9 : Math.min(dist / 3, Math.abs(by) < .2 ? flat : 240);
    d += `C${(a.x + ax * ka).toFixed(1)} ${(a.y + ay * ka).toFixed(1)} ${(b.x - bx * kb).toFixed(1)} ${(b.y - by * kb).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  return d;
}

/*
 * Les traits : le principal (rose) suit le parcours ; les autres s'enroulent autour de lui, chacun à son
 * rythme (deux ondulations superposées, pour que l'entrelacs ne paraisse pas mécanique).
 */
const STROKES = [
  { name: "pink", width: 1, amp: 0 },
  { name: "lav", width: .62, amp: 1, p1: 190, p2: 71, phase: 0 }
];

/** Tracé parallèle au trait principal, décalé selon sa normale. */
function braid(path, length, amp, p1, p2, phase) {
  let d = "";
  const step = 6;
  for (let l = 0; l <= length; l += step) {
    const p = path.getPointAtLength(l);
    const q = path.getPointAtLength(Math.min(length, l + 1));
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const n = Math.hypot(dx, dy) || 1;
    // Le trait secondaire naît du principal et s'en écarte peu à peu
    const fade = Math.min(1, l / 260);
    const off = amp * fade * (Math.sin(l / p1 + phase) * .72 + Math.sin(l / p2 + phase * 1.7) * .28);
    d += `${l ? "L" : "M"}${(p.x - (dy / n) * off).toFixed(1)} ${(p.y + (dx / n) * off).toFixed(1)}`;
  }
  return d;
}

/** Une coulure : large au trait, col étroit, goutte au bout. */
function dripShape(x, y, w, len) {
  const r = w * .58;
  return `M${(x - w / 2).toFixed(1)} ${y.toFixed(1)}C${(x - w * .4).toFixed(1)} ${(y + len * .35).toFixed(1)} ${(x - w * .2).toFixed(1)} ${(y + len * .55).toFixed(1)} ${(x - w * .2).toFixed(1)} ${(y + len - r * 1.5).toFixed(1)}A${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(x + w * .2).toFixed(1)} ${(y + len - r * 1.5).toFixed(1)}C${(x + w * .2).toFixed(1)} ${(y + len * .5).toFixed(1)} ${(x + w * .42).toFixed(1)} ${(y + len * .3).toFixed(1)} ${(x + w / 2).toFixed(1)} ${y.toFixed(1)}Z`;
}

let length = 0;
let shown = 0;
let target = 0;
let started = false;
let samples = [];
let drips = [];

function draw() {
  if (!line || !page) return;
  const origin = page.getBoundingClientRect();
  const zoom = page.offsetWidth ? origin.width / page.offsetWidth : 1;
  const w = page.offsetWidth;
  const h = page.offsetHeight;
  const narrow = w < 761;
  const pts = waypoints(origin, zoom, w);
  if (pts.length < 2) return;
  const d = pathOf(pts, narrow);
  const s = narrow ? 5 : 8;
  const spread = narrow ? 8 : 15;
  line.setAttribute("viewBox", `0 0 ${w} ${h}`);
  line.style.height = `${h}px`;
  // Le principal d'abord, pour mesurer son tracé ; les autres en dépendent
  line.innerHTML = `<path id="wall-line-path" d="${d}" fill="none" stroke="none"/>`;
  const main = line.querySelector("#wall-line-path");
  length = main.getTotalLength();
  const layers = STROKES.map((st) => {
    const sd = st.amp ? braid(main, length, st.amp * spread, st.p1, st.p2, st.phase) : d;
    const sw = s * st.width;
    // Couches : halo de pulvérisation, voile, trait, postillons de part et d'autre
    return `<g class="wall-line__stroke wall-line__stroke--${st.name}">
        <path class="wall-line__halo" d="${sd}" style="stroke-width:${sw * 3.2}px"/>
        <path class="wall-line__mist" d="${sd}" style="stroke-width:${sw * 1.8}px"/>
        <path class="wall-line__paint" d="${sd}" style="stroke-width:${sw}px"/>
        <path class="wall-line__dots" d="${sd}" style="stroke-width:${sw * .36}px" transform="translate(${sw * 1.3} ${sw * .5})"/>
        <path class="wall-line__dots wall-line__dots--b" d="${sd}" style="stroke-width:${sw * .28}px" transform="translate(${-sw * 1.2} ${-sw * .7})"/>
      </g>`;
  }).join("");
  // Le tout est découvert par un masque : le tracé principal, élargi pour couvrir les traits voisins, en
  // pointillé qui s'allonge
  line.innerHTML = `<defs><mask id="wall-line-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}">
      <path id="wall-line-reveal" d="${d}" fill="none" stroke="#fff" stroke-width="${s * 5 + spread * 2.4}" stroke-linecap="round" stroke-linejoin="round"/></mask></defs>
    <path id="wall-line-path" d="${d}" fill="none" stroke="none"/>
    <g mask="url(#wall-line-mask)" fill="none" stroke-linecap="round" stroke-linejoin="round">${layers}</g>
    <g class="wall-line__drips"></g>
    <g class="wall-line__tip"></g>`;
  const path = line.querySelector("#wall-line-path");
  // Points d'échantillon, pour savoir jusqu'où tracer quand l'écran descend
  samples = [];
  for (let l = 0; l <= length; l += 24) samples.push([l, path.getPointAtLength(l).y]);
  // Coulures, là où le trait est presque horizontal (la peinture coule d'un trait qui traverse le mur)
  const dripGroup = line.querySelector(".wall-line__drips");
  drips = [];
  let n = 0;
  for (let l = 160; l < length; l += 29) {
    const p = path.getPointAtLength(l);
    const q = path.getPointAtLength(Math.min(length, l + 3));
    if (Math.abs(q.y - p.y) > Math.abs(q.x - p.x) * .3) continue;
    if (drips.length && l - drips.at(-1)[0] < (narrow ? 420 : 300)) continue;
    const len = [26, 44, 17, 34, 22][n % 5] * (narrow ? .7 : 1);
    const width = s * [.62, .78, .55, .7, .6][n++ % 5];
    const drip = document.createElementNS("http://www.w3.org/2000/svg", "path");
    drip.setAttribute("d", dripShape(p.x, p.y, width, len));
    drip.setAttribute("class", "wall-line__drip");
    dripGroup.append(drip);
    drips.push([l, drip]);
  }
  // Le bout du trait : une flèche vers l'autocollant
  const tip = path.getPointAtLength(length);
  const back = path.getPointAtLength(Math.max(0, length - 30));
  const angle = Math.atan2(tip.y - back.y, tip.x - back.x) * 180 / Math.PI;
  line.querySelector(".wall-line__tip").innerHTML = `<path class="wall-line__arrow" d="M${-s * 3} ${-s * 2.4}L0 0L${-s * 3} ${s * 2.4}" style="stroke-width:${s}px" transform="translate(${tip.x.toFixed(1)} ${tip.y.toFixed(1)}) rotate(${angle.toFixed(1)})"/>`;
  shown = reducedMotion() ? length : Math.min(shown, length);
  aim();
  paint();
}

/** Jusqu'où tracer : jusqu'au premier point qui passe sous les 85 % de l'écran (tout, sans animation). */
function aim() {
  if (!page) return;
  if (reducedMotion()) { target = length; return; }
  if (!started) { target = 0; return; }
  const origin = page.getBoundingClientRect();
  const zoom = page.offsetWidth ? origin.width / page.offsetWidth : 1;
  const limit = (innerHeight * .85 - origin.top) / zoom;
  const first = samples.find(([, y]) => y > limit);
  target = first ? first[0] : length;
}

/** Applique la longueur tracée ; le trait rattrape la cible à la vitesse d'un geste de bombe. */
let raf = 0;
let then = 0;
function paint(now) {
  raf = 0;
  const mask = line?.querySelector("#wall-line-reveal");
  if (!mask) return;
  if (reducedMotion()) shown = target;
  else if (now && then && shown < target) shown = Math.min(target, shown + Math.max(700, (target - shown) * 2.4) * Math.min(.05, (now - then) / 1000));
  then = now || 0;
  mask.style.strokeDasharray = `${shown.toFixed(1)} ${length + 10}`;
  drips.forEach(([at, drip]) => drip.classList.toggle("is-on", shown >= at));
  line.classList.toggle("is-done", shown >= length - 1);
  if (shown < target) raf = requestAnimationFrame(paint);
  else then = 0;
}

let pending = 0;
function schedule() {
  if (pending) return;
  pending = requestAnimationFrame(() => { pending = 0; draw(); });
}

if (line && page) {
  draw();
  new ResizeObserver(schedule).observe(page);
  document.fonts?.ready.then(schedule);
  addEventListener("scroll", () => {
    aim();
    if (!raf) raf = requestAnimationFrame(paint);
  }, { passive: true });
  // Le trait part quand le graffeur a fini le logo
  setTimeout(() => {
    started = true;
    aim();
    if (!raf) raf = requestAnimationFrame(paint);
  }, reducedMotion() ? 0 : 4300);
}

/* ---------- Apparitions ---------- */

/** Ajoute .is-on à l'élément à son arrivée à l'écran (une seule fois) ; tout de suite si les animations sont limitées. */
function reveal(node) {
  if (reducedMotion() || !("IntersectionObserver" in window)) {
    node.classList.add("is-on");
    return;
  }
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    node.classList.add("is-on");
    io.disconnect();
  }, { threshold: .15 });
  io.observe(node);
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
