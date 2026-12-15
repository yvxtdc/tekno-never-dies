// Page association, « Le mur du local » : toute la page est le mur du local de l'asso. Tout ce qui dépend des
// données vient de js/data, pour rester juste quand une soirée, une étape ou un membre est ajouté dans le CMS.
//   - Le haut du mur : les chiffres à la bombe (équipe, DJ, soirées) et une photo du dernier album en affiche.
//   - Les affiches de l'équipe : js/components/team.js.
//   - L'histoire : les étapes clés (CMS, « Notre histoire ») et les soirées, dans l'ordre des dates ; chaque
//     année en grand pochoir, chaque soirée par son affiche.
//   - Le trait de bombe : il part d'une coulure du titre, passe derrière les affiches, entoure le titre de
//     l'équipe, souligne chaque date et finit sur le coin de mur vierge ([data-line]). Il se trace au fil du
//     défilement.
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

/* ---------- Le titre à la bombe ---------- */

// Le contour et le relief du graffiti : une copie du titre affiché (déjà traduit), posée derrière lui
const title = document.getElementById("asso-title");
if (title) {
  const shade = document.createElement("span");
  shade.className = "wall-title__shade";
  shade.setAttribute("aria-hidden", "true");
  shade.textContent = title.textContent.trim();
  title.before(shade);
}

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

function milestone(it) {
  const precision = DATE_FORMATS[it.datePrecision] ? it.datePrecision : "day";
  const label = fmt(DATE_FORMATS[precision]).format(dateOf(it.date));
  const datetime = precision === "year" ? it.date.slice(0, 4) : precision === "month" ? it.date.slice(0, 7) : it.date;
  const visual = it.visual === "photo" && it.image ? "photo" : VISUALS[it.visual] ? it.visual : "decor";
  return {
    date: it.date,
    html: (attrs, tear) => `
      <li class="wall-step wall-step--${visual}" ${attrs}>
        <span class="wall-step__art${visual === "photo" ? ` paste ${tear}` : ""}" data-line="poster"><img src="${esc(visual === "photo" ? it.image : VISUALS[visual])}" alt="" loading="lazy" decoding="async" /></span>
        <div class="wall-step__text">
          <time datetime="${esc(datetime)}" data-line="under">${esc(label)}</time>
          <h3>${esc(tr(it.title))}</h3>
          ${it.text ? `<p>${esc(tr(it.text))}</p>` : ""}
        </div>
      </li>`
  };
}

function party(ev) {
  const next = isNext(ev);
  const n = crowdOf(ev);
  const image = ev.flyer || ev.cover;
  const when = fmt(ev.datePrecision === "month" ? { month: "long", year: "numeric" } : { day: "numeric", month: "long", year: "numeric" }).format(dateOf(ev.date));
  return {
    date: ev.date,
    html: (attrs, tear) => `
      <li class="wall-step wall-step--event${next ? " is-next" : ""}" ${attrs}>
        <a class="wall-step__art paste ${tear}" href="${esc(eventPath(ev.slug))}" tabindex="-1" aria-hidden="true" data-line="poster">
          ${image ? `<img src="${esc(image)}" alt="" loading="lazy" decoding="async" />` : `<span translate="no">${esc(ev.title)}</span>`}
        </a>
        <div class="wall-step__text">
          <time datetime="${esc(ev.date)}" data-line="under">${esc(when)}${town(ev) ? ` · ${esc(town(ev))}` : ""}</time>
          ${next ? `<span class="wall-step__next">${esc(nextLabel(ev))}</span>` : ""}
          <h3><a href="${esc(eventPath(ev.slug))}" translate="no">${esc(ev.title)}</a></h3>
          ${n && !next ? `<p class="wall-step__crowd">≈ ${n} ${esc(tr("personnes"))}</p>` : ""}
        </div>
      </li>`
  };
}

const story = document.getElementById("asso-chapters");
if (story) {
  // Par date ; à date égale, l'étape clé d'abord. Une étape sur deux de l'autre côté (data-side), chacune
  // un peu penchée (--r) ; l'année en grand pochoir derrière la première étape de chaque année.
  const steps = [
    ...HISTORY.map((it) => ({ ...milestone(it), order: 0 })),
    ...events.map((ev) => ({ ...party(ev), order: 1 }))
  ].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  const tilts = [-3, 2.5, -2, 3.5, -1.5, 2];
  let year = "";
  story.innerHTML = steps.map((s, i) => {
    const y = s.date.slice(0, 4);
    const attrs = `data-side="${i % 2 ? "right" : "left"}" style="--i:${i};--r:${tilts[i % tilts.length]}deg"${y !== year ? ` data-year="${esc(y)}"` : ""}`;
    year = y;
    return s.html(attrs, `tear-${i % 4 + 1}`);
  }).join("");
  // « Chaque soirée a réuni plus de monde… » seulement si les chiffres le disent
  const crowd = past.map(crowdOf);
  const note = document.getElementById("crowd-note");
  if (note) note.hidden = !(crowd.length > 1 && crowd.every((n, i) => n && (i === 0 || n > crowd[i - 1])));
  // Les images changent la hauteur des étapes en se chargeant : le trait est retracé
  story.querySelectorAll("img").forEach((img) => img.addEventListener("load", () => schedule(), { once: true }));
  story.querySelectorAll(".wall-step").forEach((step) => reveal(step));
}

// Les affiches de l'équipe (js/components/team.js) se collent quand elles arrivent à l'écran
const crew = document.getElementById("team-posters");
if (crew) reveal(crew);

/* ---------- Le trait de bombe ---------- */

const line = document.getElementById("wall-line");

/** Position d'un élément dans le repère de la page (zoom du site compris). */
function boxOf(node, origin, zoom) {
  const r = node.getBoundingClientRect();
  return { l: (r.left - origin.left) / zoom, t: (r.top - origin.top) / zoom, r: (r.right - origin.left) / zoom, b: (r.bottom - origin.top) / zoom };
}

/**
 * Les points de passage, chacun avec sa direction (tangente) : le trait descend la page.
 *   start  : la coulure du titre ;           pass   : derrière une affiche ou un groupe d'affiches ;
 *   circle : il entoure un titre ;           under  : il souligne une date ou un titre ;
 *   poster : l'affiche de l'étape (avant sa date dans la page) : le trait y file après le soulignement ;
 *   lane   : sur téléphone seulement, il longe ce texte par la droite ;   end : l'autocollant vierge.
 * Avant chaque soulignement, il passe dans l'espace libre au-dessus du bloc, du côté d'où il va souligner,
 * pour ne jamais couper un texte.
 */
function waypoints(origin, zoom, width) {
  const pts = [];
  const narrow = width < 761;
  // Sur téléphone, les textes longs laissent à droite un couloir où le trait descend (data-line="lane")
  const nodes = [...page.querySelectorAll("[data-line]")]
    .filter((node) => node.getClientRects().length && (narrow || node.dataset.line !== "lane"));
  const edge = (x) => Math.max(14, Math.min(width - 14, x));
  nodes.forEach((node, i) => {
    const type = node.dataset.line;
    const b = boxOf(node, origin, zoom);
    const cx = (b.l + b.r) / 2;
    const cy = (b.t + b.b) / 2;
    const last = pts.at(-1);
    if (type === "start") pts.push({ x: cx, y: b.b, tx: 0, ty: 1 });
    else if (type === "lane") {
      const x = (b.r + width) / 2;
      pts.push({ x, y: b.t - 12, tx: 0, ty: 1 }, { x, y: b.b + 12, tx: 0, ty: 1 });
    }
    else if (type === "pass") pts.push({ x: cx, y: cy, tx: 0, ty: 1 });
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
      const turns = 380;
      for (let a = 0; a <= turns; a += 20) {
        const rad = (a * Math.PI) / 180;
        const k = 1 + a / turns * .06 + Math.sin(rad * 3) * .02;
        pts.push({ x: ex + Math.cos(rad) * rx * k, y: ey + Math.sin(rad) * ry * k, tx: -Math.sin(rad) * rx, ty: Math.cos(rad) * ry, loop: true });
      }
    } else if (type === "under") {
      // Le soulignement va vers l'affiche de son étape ; sans affiche, il part du côté d'où vient le trait
      const sameStep = nodes[i - 1]?.dataset.line === "poster" && nodes[i - 1].closest(".wall-step") === node.closest(".wall-step");
      const poster = sameStep ? boxOf(nodes[i - 1], origin, zoom) : null;
      const towardLeft = poster ? (poster.l + poster.r) / 2 < cx : (last ? last.x > cx : true);
      const dir = towardLeft ? -1 : 1;
      const from = towardLeft ? b.r + 4 : b.l - 4;
      const to = towardLeft ? b.l - 2 : b.r + 2;
      const y = b.b + 6;
      const block = boxOf(node.closest(".wall-step, .wall-head") || node, origin, zoom);
      // Au-dessus du bloc, côté départ, puis le crochet qui revient souligner
      pts.push({ x: edge(from - dir * (narrow ? 16 : 24)), y: block.t - 20, tx: 0, ty: 1 });
      pts.push({ x: from, y, tx: dir, ty: 0 });
      pts.push({ x: (from + to) / 2, y: y + 2, tx: dir, ty: 0 });
      pts.push({ x: to, y: y - 1, tx: dir, ty: 0 });
      if (poster) {
        // Il file sous l'affiche, puis sort par en bas, sous l'étape entière
        const px = (poster.l + poster.r) / 2;
        pts.push({ x: px, y: (poster.t + poster.b) / 2, tx: 0, ty: 1 });
        pts.push({ x: px, y: Math.max(poster.b, block.b) + 16, tx: 0, ty: 1 });
      }
    }
  });
  return pts;
}

/** Courbe de Hermite : chaque segment suit la tangente de ses deux extrémités. */
function pathOf(pts) {
  const unit = (p) => { const n = Math.hypot(p.tx, p.ty) || 1; return [p.tx / n, p.ty / n]; };
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const [ax, ay] = unit(a);
    const [bx, by] = unit(b);
    // Les tours de l'ellipse restent ronds ; un crochet horizontal ne déborde pas trop
    const loop = a.loop && b.loop;
    const ka = loop ? dist / 2.9 : Math.min(dist / 3, Math.abs(ay) < .2 ? 46 : 240);
    const kb = loop ? dist / 2.9 : Math.min(dist / 3, Math.abs(by) < .2 ? 46 : 240);
    d += `C${(a.x + ax * ka).toFixed(1)} ${(a.y + ay * ka).toFixed(1)} ${(b.x - bx * kb).toFixed(1)} ${(b.y - by * kb).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  return d;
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
  const pts = waypoints(origin, zoom, w);
  if (pts.length < 2) return;
  const d = pathOf(pts);
  const narrow = w < 761;
  const s = narrow ? 5 : 8;
  line.setAttribute("viewBox", `0 0 ${w} ${h}`);
  line.style.height = `${h}px`;
  // Couches : halo de pulvérisation, voile, trait, cœur plus clair, postillons de part et d'autre. Le tout
  // est découvert par un masque (le même tracé, en pointillé qui s'allonge).
  line.innerHTML = `<defs><mask id="wall-line-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}">
      <path id="wall-line-reveal" d="${d}" fill="none" stroke="#fff" stroke-width="${s * 5}" stroke-linecap="round" stroke-linejoin="round"/></mask></defs>
    <g mask="url(#wall-line-mask)" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path class="wall-line__halo" d="${d}" style="stroke-width:${s * 3.4}px"/>
      <path class="wall-line__mist" d="${d}" style="stroke-width:${s * 1.9}px"/>
      <path class="wall-line__paint" id="wall-line-path" d="${d}" style="stroke-width:${s}px"/>
      <path class="wall-line__core" d="${d}" style="stroke-width:${s * .3}px"/>
      <path class="wall-line__dots" d="${d}" style="stroke-width:${s * .34}px" transform="translate(${s * 1.3} ${s * .5})"/>
      <path class="wall-line__dots wall-line__dots--b" d="${d}" style="stroke-width:${s * .26}px" transform="translate(${-s * 1.2} ${-s * .7})"/>
    </g>
    <g class="wall-line__drips"></g>
    <g class="wall-line__tip"></g>`;
  const path = line.querySelector("#wall-line-path");
  length = path.getTotalLength();
  // Points d'échantillon, pour savoir jusqu'où tracer quand l'écran descend
  samples = [];
  for (let l = 0; l <= length; l += 24) samples.push([l, path.getPointAtLength(l).y]);
  // Coulures, là où le trait est presque horizontal (la peinture coule d'un trait qui traverse le mur)
  const dripGroup = line.querySelector(".wall-line__drips");
  drips = [];
  let n = 0;
  for (let l = 160; l < length; l += 37) {
    const p = path.getPointAtLength(l);
    const q = path.getPointAtLength(Math.min(length, l + 3));
    if (Math.abs(q.y - p.y) > Math.abs(q.x - p.x) * .35) continue;
    if (drips.length && l - drips.at(-1)[0] < 380) continue;
    const len = [22, 38, 14, 30][n++ % 4] * (narrow ? .7 : 1);
    const drip = document.createElementNS("http://www.w3.org/2000/svg", "path");
    drip.setAttribute("d", `M${p.x.toFixed(1)} ${(p.y + s * .3).toFixed(1)}v${len}`);
    drip.setAttribute("class", "wall-line__drip");
    drip.style.strokeWidth = `${s * .42}px`;
    drip.style.setProperty("--len", len);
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
  // Le trait part quand la bombe a fini le titre
  setTimeout(() => {
    started = true;
    aim();
    if (!raf) raf = requestAnimationFrame(paint);
  }, reducedMotion() ? 0 : 1900);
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

/* Compteurs : de 0 à leur valeur en 1,6 s (ralentit vers la fin), une seule fois, quand la bombe a fini le
   titre. Valeur finale directement si le système limite les animations. */
function countUp(numbers, duration = 1600, delay = 1200) {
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
