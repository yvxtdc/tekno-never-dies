/* =====================================================================
   Page Événements (evenements.html) : « sous la poursuite ».
   01 la couverture dans le noir, éclairée par un projecteur de poursuite (souris, ou balayage tout
   seul sur écran tactile) ; 02 les soirées en une ligne du temps : le billet de chaque soirée à
   venir et son programme (la nuit comme la forme d'onde d'un morceau, en direct pendant la soirée),
   la ligne « Aujourd'hui », puis les billets des nuits passées, chacun avec un visuel tiré de sa
   soirée ; 03 l'agenda dans le téléphone, en conclusion.
   Styles : css/components/events-list.css. Animations seulement sous .ev-anim (posée ici si le
   visiteur accepte les animations) : sans elle, tout est affiché et éclairé.
   ===================================================================== */
import { EVENTS } from "../data/events.js";
import { GALLERY } from "../data/galerie.js";
import { SITE } from "../data/site.js";
import { ASSOCIATION } from "../data/association.js";
import { formatDate, formatTime, esc, eventStatus, track, eventPath } from "./helpers.js";
import { collectArtists, artistPhoto } from "../components/artists.js";
import { eventStats } from "../components/event-stats.js";
import { eventRange, isLive, onEventStart } from "./ics.js";
import { ticketingUrl } from "../components/tickets.js";
import { t, tr, plural, locale, lang } from "../i18n/i18n.js";

const motion = matchMedia("(prefers-reduced-motion: no-preference)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
if (motion) document.getElementById("main")?.classList.add("ev-anim");

/* ---------- Heure de référence ----------
   Aperçu de test, sur un serveur local uniquement (Live Server, npm start) : ?maintenant=2026-11-28T23:40
   (heure de Paris) affiche la page comme à ce moment-là (billet, compte à rebours, soirée en cours).
   Sans ce paramètre, ou en ligne, c'est l'heure réelle et la règle commune eventStatus(). */
const simulated = (() => {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return null;
  const value = new URLSearchParams(location.search).get("maintenant");
  if (!value || !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(value)) return null;
  const [date, time = "12:00"] = value.split("T");
  const hour = time.replace(":", "h");
  // Heure de Paris → instant réel : même calcul que les horaires des soirées
  return eventRange({ date, time: `${hour} – ${hour}` })?.start.getTime() ?? null;
})();
const now = () => simulated ?? Date.now();
const statusOf = (ev) => {
  if (simulated == null) return eventStatus(ev);
  const range = eventRange(ev);
  if (range) return simulated < range.end.getTime() ? "a-venir" : "passe";
  return ev.date >= new Date(simulated).toISOString().slice(0, 10) ? "a-venir" : "passe";
};

const upcoming = EVENTS.filter((ev) => statusOf(ev) === "a-venir").sort((a, b) => a.date.localeCompare(b.date));
const past = EVENTS.filter((ev) => statusOf(ev) === "passe").sort((a, b) => b.date.localeCompare(a.date));

/* ---------- Petits outils ---------- */
const flyerOf = (ev) => ev.flyer || ev.cover;
// Ville : dernier morceau de l'adresse (« Salle polyvalente, 81 rue du Rhin, Munchhausen » → « Munchhausen »)
const cityOf = (ev) => String(ev.place || "").split(",").pop().trim();
// Numéro de série du billet : rang de la soirée dans l'histoire de TND (la plus ancienne = 001)
const chrono = [...EVENTS].sort((a, b) => a.date.localeCompare(b.date));
const serialOf = (ev) => String(chrono.indexOf(ev) + 1).padStart(3, "0");
// Compte à rebours court : « J-12 » en français, « 12 Tage » / « 12 days » sinon
const countdown = (days) => (lang === "fr" ? `J-${days}` : t("{n} jours", { n: days }));
const daysUntil = (ev) => {
  const range = eventRange(ev);
  return range ? Math.ceil((range.start.getTime() - now()) / 864e5) : null;
};
const shortDate = (ev) => {
  const [y, m, d] = ev.date.split("-");
  return ev.datePrecision === "month" ? `${m}.${y}` : `${d}.${m}.${y.slice(2)}`;
};
// Graine stable tirée d'un texte (code-barres, forme d'onde) : la même soirée a toujours le même dessin
function seeded(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
// Heure de Paris d'un instant : « 1h45 » (français), « 1:45 » (allemand, anglais)
const parisParts = (ms) => Object.fromEntries(
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "numeric", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(ms)).map((p) => [p.type, p.value])
);
const hourLabel = (ms) => {
  const p = parisParts(ms);
  return formatTime(`${Number(p.hour)}h${p.minute}`);
};
// Photo d'une soirée passée : la couverture de son album (choisie dans le CMS, Galerie ; la première photo
// sinon), comme sur la page Galerie. Sans album, pas de photo : le billet reçoit une illustration générée.
const albumCoverOf = (ev) => {
  const album = GALLERY.flatMap((y) => y.events).find((a) => ev.gallerySlug && a.eventSlug === ev.gallerySlug);
  const photo = album && (album.photos[(album.cover || 1) - 1] || album.photos[0]);
  return typeof photo === "string" ? { src: photo } : photo || null;
};

/* ---------- La nuit en forme d'onde ----------
   Une soirée avec des passages horodatés devient une forme d'onde : chaque set en est un segment
   (largeur = durée réelle), l'énergie monte au fil de la nuit, avec un creux à chaque enchaînement.
   Sert au programme de la prochaine soirée (02) et au visuel des billets passés (04). */
function nightOf(ev) {
  const range = ev && !ev.cancelled ? eventRange(ev) : null;
  if (!range) return null;
  const total = range.end.getTime() - range.start.getTime();
  const slots = (ev.lineup || []).map((slot) => {
    const r = slot.time ? eventRange(ev, slot.time) : null;
    if (!r) return null;
    const from = Math.max(0, (r.start.getTime() - range.start.getTime()) / total);
    const to = Math.min(1, (r.end.getTime() - range.start.getTime()) / total);
    return to > from ? { name: slot.name, time: slot.time, from, to } : null;
  });
  if (!slots.length || slots.some((s) => !s)) return null;
  return { ev, range, total, slots };
}
function waveBars(night, count, seedText) {
  const rand = seeded(seedText);
  const slots = night?.slots || [{ from: 0, to: 1 }];
  return Array.from({ length: count }, (_, i) => {
    const x = (i + 0.5) / count;
    const seg = slots.findIndex((s) => x >= s.from && x < s.to);
    const s = slots[seg];
    const edge = s ? Math.min(x - s.from, s.to - x) * count : 9;
    const energy = 0.38 + 0.5 * Math.sin(Math.min(1, x * 1.25) * Math.PI / 2);
    const h = Math.max(0.08, Math.min(1, energy * (0.55 + 0.45 * rand()) * (edge < 1.2 ? 0.45 : 1)));
    return { h, seg };
  });
}

/* =====================================================================
   01. La couverture sous la poursuite
   ===================================================================== */
const cover = document.getElementById("ev-cover");

// Photos de la couverture : des nuits TND, posées en désordre. Les vues préférées si elles existent
// encore dans la galerie (sinon d'autres photos des albums), au format attendu par chaque place.
// Deux tas qui se chevauchent (places : css/components/events-list.css, .ev-cover__photo--1 à --9),
// posés sur un mur de vignettes au hasard (.ev-cover__mass).
const COVER_PICKS = ["ice-boiler-095-", "ice-boiler-023-", "ice-boiler-001-", "ice-boiler-037-", "ice-boiler-047-",
  "ice-boiler-015-", "ice-boiler/photo-46.", "ice-boiler/photo-57.", "ice-boiler-066-"];
const COVER_SLOTS = ["land", "port", "land", "port", "land", "land", "port", "port", "port"];
{
  const all = GALLERY.flatMap((y) => y.events.flatMap((a) => a.photos)).filter((p) => p.w && p.h);
  const used = new Set();
  const pick = (shape, wanted) => {
    const fits = (p) => !used.has(p) && (shape === "land" ? p.w > p.h : p.w <= p.h);
    const photo = all.find((p) => fits(p) && p.src.includes(wanted)) || all.find(fits);
    if (photo) used.add(photo);
    return photo;
  };
  const photos = COVER_SLOTS.map((shape, i) => pick(shape, COVER_PICKS[i]));
  document.getElementById("ev-cover-photos").innerHTML = photos.map((p, i) => p
    ? `<img class="ev-cover__photo ev-cover__photo--${i + 1}" src="${esc(i < 2 ? p.src : p.thumb || p.src)}" width="${p.w}" height="${p.h}" alt="" decoding="async"${i ? "" : ` fetchpriority="high"`} />`
    : "").join("");

  // Derrière, la masse des souvenirs : un mur de vignettes tirées au hasard à chaque visite, qui bouche
  // tous les trous entre les tirages (assez pour remplir les colonnes, plus serrées sur téléphone).
  // Tirées seulement dans une sélection faite à l'œil, pour vendre l'émotion et le son : la danse, la
  // foule, la lumière, les DJ en action (un ou deux clichés par DJ). Écartées : rafales et doublons
  // d'une même personne, poses face à l'objectif, bouches ouvertes et grimaces, salle vide ou en
  // montage, panneaux, noir et blanc. Une photo ajoutée dans le CMS n'y entre qu'en l'ajoutant ici.
  // album ICE BOILER v2 : ice-boiler-NNN-…
  const MASS_V2 = [
    "004", "012", "013", "014", "016", "018", "020", "021", "022", "025", "029", "031", "032", "034", "035", "036",
    "040", "041", "042", "043", "044", "045", "046", "048", "049", "050", "051", "055", "059", "060", "063", "064",
    "067", "068", "069", "070", "071", "072", "074", "075", "077", "078", "079", "080", "082", "084", "086", "088",
    "089", "090", "092", "093", "094", "096", "097", "098", "100", "101", "102", "103", "104", "107", "109", "113",
    "114", "115", "118", "119", "120"
  ];
  // album ICE BOILER v1 : …/ice-boiler/photo-NN.…
  const MASS_V1 = [
    "01", "06", "07", "12", "13", "14", "17", "18", "19", "23", "26", "31", "34", "36", "44", "45",
    "50", "51", "53", "62", "70", "72", "75", "79", "80", "81", "82", "83", "84", "102", "103", "106"
  ];
  const inMass = new Set([...MASS_V2.map((n) => `ice-boiler-${n}-`), ...MASS_V1.map((n) => `ice-boiler/photo-${n}.`)]);
  const massKey = (p) => p.src.match(/ice-boiler-\d+-|ice-boiler\/photo-\d+\./)?.[0];
  const rest = all.filter((p) => !used.has(p) && inMass.has(massKey(p)));
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  const count = window.matchMedia("(max-width: 760px)").matches ? 60 : 46;
  document.getElementById("ev-cover-mass").innerHTML = rest.slice(0, count).map((p, i) => {
    const r = ((Math.random() * 2 - 1) * 3.2).toFixed(2);
    const dx = ((Math.random() * 2 - 1) * 9).toFixed(1);
    return `<img src="${esc(p.thumb || p.src)}" width="${p.w}" height="${p.h}" alt="" decoding="async" fetchpriority="low" style="--r:${r}deg;--dx:${dx}px;--i:${i}" />`;
  }).join("");
}

// Chiffres de TND, tirés des soirées passées
{
  const stats = past.map(eventStats);
  const hours = stats.reduce((n, s) => n + (s.hours || 0), 0);
  const djs = collectArtists(EVENTS).length;
  const items = [
    [past.length, plural(past.length, "nuit", "nuits")],
    djs ? [djs, "DJ"] : null,
    hours ? [Math.round(hours), plural(hours, "heure de son", "heures de son")] : null
  ].filter(Boolean);
  document.getElementById("ev-cover-stats").innerHTML = items
    .map(([n, label]) => `<li><b translate="no">${esc(n)}</b> <span>${esc(label)}</span></li>`).join("");
}

// La prochaine soirée, en une ligne sous le titre
function renderCoverNext() {
  const ev = upcoming[0];
  const el = document.getElementById("ev-cover-next");
  if (!ev) {
    el.innerHTML = `<span class="ev-cover__next-dot" aria-hidden="true"></span><span>${esc(tr("Prochaine date en préparation"))}</span> <a href="#agenda">${esc(tr("S'abonner à l'agenda"))} <span aria-hidden="true">↓</span></a>`;
    return;
  }
  const live = isLive(ev, now());
  const days = daysUntil(ev);
  const when = live ? tr("En ce moment") : ev.cancelled ? tr("Annulée") : days > 1 ? countdown(days) : days === 1 ? tr("Demain") : days != null ? tr("Ce soir") : tr("Bientôt");
  el.innerHTML = `<span class="ev-cover__next-dot${live ? " is-live" : ""}" aria-hidden="true"></span><span>${esc(tr(live ? "Soirée en cours" : "Prochaine soirée"))}</span> <a href="${eventPath(ev.slug)}"><b translate="no">${esc(ev.title)}</b> · ${esc(formatDate(ev.date, ev.datePrecision))} · ${esc(when)} <span aria-hidden="true">→</span></a>`;
}
renderCoverNext();

// Le titre occupe toute la largeur, quelle que soit la langue (« ÉVÉNEMENTS », « EVENTS »)
const title = cover.querySelector(".ev-cover__title");
function fitTitle() {
  const base = title.querySelector(".ev-cover__title-base");
  title.style.fontSize = "100px";
  const ratio = title.clientWidth / base.scrollWidth;
  title.style.fontSize = `${Math.min(100 * ratio, 260).toFixed(2)}px`;
}
fitTitle();
document.fonts?.ready.then(fitTitle);
addEventListener("resize", fitTitle);

/* Le projecteur de poursuite : un disque de lumière (--sx, --sy, en px dans la couverture) qui suit
   la souris avec un peu de retard, ou balaie la scène tout seul (écran tactile, souris immobile).
   Le titre plein n'apparaît que dans la lumière ; ailleurs, il reste au trait. */
if (motion) {
  cover.classList.add("is-spot");
  let target = null;
  let x = 0, y = 0, running = false, visible = true, lastMove = 0;
  // Position du titre dans la couverture (le titre plein est éclairé par le même disque)
  const place = () => {
    const r = title.getBoundingClientRect();
    const c = cover.getBoundingClientRect();
    const zoom = cover.offsetWidth / c.width || 1;
    cover.style.setProperty("--tx", `${(r.left - c.left) * zoom}px`);
    cover.style.setProperty("--ty", `${(r.top - c.top) * zoom}px`);
  };
  place();
  addEventListener("resize", place);
  document.fonts?.ready.then(place);
  const frame = (time) => {
    const w = cover.clientWidth, h = cover.clientHeight;
    // Balayage : une courbe lente qui passe sur le titre et les photos
    const auto = { x: w * (0.5 + 0.38 * Math.sin(time / 2600)), y: h * (0.42 + 0.22 * Math.sin(time / 1700 + 1)) };
    const goal = target && time - lastMove < 2500 ? target : auto;
    x += (goal.x - x) * 0.08;
    y += (goal.y - y) * 0.08;
    cover.style.setProperty("--sx", `${x.toFixed(1)}px`);
    cover.style.setProperty("--sy", `${y.toFixed(1)}px`);
    running = visible;
    if (running) requestAnimationFrame(frame);
  };
  if (finePointer) {
    cover.addEventListener("pointermove", (e) => {
      const c = cover.getBoundingClientRect();
      // getBoundingClientRect et clientX sont en pixels d'écran ; les styles, en pixels de mise en page
      const zoom = cover.offsetWidth / c.width || 1;
      target = { x: (e.clientX - c.left) * zoom, y: (e.clientY - c.top) * zoom };
      lastMove = performance.now();
    });
  }
  new IntersectionObserver(([item]) => {
    visible = item.isIntersecting;
    if (visible && !running) { running = true; requestAnimationFrame(frame); }
  }).observe(cover);
  x = cover.clientWidth / 2;
  y = cover.clientHeight * 0.4;
}

/* =====================================================================
   02. Le billet : papier imprimé, flyer à gauche, souche détachable à droite
   Soirée annulée : reste annoncée (pour les personnes qui avaient la date), tamponnée, sans
   billetterie. Billetterie seulement si la vente en ligne est ouverte (ticketingUrl, comme la fiche).
   ===================================================================== */
// Code-barres : des traits tirés du nom de la soirée (décoratif)
function barcode(seedText, count = 34) {
  const rand = seeded(seedText);
  return `<span class="ev-barcode" aria-hidden="true">${Array.from({ length: count }, () =>
    `<i style="--w:${1 + ((rand() * 3) | 0)}"></i>`).join("")}</span>`;
}

function ticket(ev) {
  const ticketUrl = ticketingUrl(ev);
  const live = isLive(ev, now());
  const days = daysUntil(ev);
  const visual = flyerOf(ev);
  const fields = [
    ["Date", formatDate(ev.date, ev.datePrecision)],
    ["Horaires", formatTime(ev.time)],
    ["Lieu", ev.place],
    ["Âge", ev.age]
  ].filter(([, value]) => value);
  const count = ev.cancelled
    ? `<p class="ev-stub-count is-cancelled"><span class="ev-stub-count__big">${esc(tr("Annulée"))}</span></p>`
    : live
    ? `<p class="ev-stub-count is-live"><span class="ev-stub-count__dot" aria-hidden="true"></span><span class="ev-stub-count__big">${esc(tr("En cours"))}</span></p>`
    : days > 1
    ? `<p class="ev-stub-count"><span class="ev-stub-count__big" translate="no">${esc(countdown(days))}</span><span class="ev-stub-count__label">${esc(t("dans {n} jours", { n: days }))}</span></p>`
    : `<p class="ev-stub-count"><span class="ev-stub-count__big">${esc(tr(days === 1 ? "Demain" : days != null ? "Ce soir" : "Bientôt"))}</span></p>`;
  return `
    <article class="ev-ticket${ev.cancelled ? " is-cancelled" : ""}${live ? " is-live" : ""}" aria-labelledby="ticket-${esc(ev.slug)}">
      ${visual ? `<a class="ev-ticket__flyer" href="${eventPath(ev.slug)}" tabindex="-1" aria-hidden="true" style="--bg:url('${esc(new URL(visual, document.baseURI).href)}')"><img src="${esc(visual)}" alt="" decoding="async" /></a>` : ""}
      <div class="ev-ticket__main">
        <p class="ev-ticket__top" aria-hidden="true" translate="no"><span>Tekno Never Dies</span><span>${esc(tr("Billet d'entrée"))} · N° ${serialOf(ev)}</span></p>
        ${ev.about?.kicker ? `<p class="ev-ticket__kicker">${esc(tr(ev.about.kicker))}</p>` : ""}
        <h3 class="ev-ticket__title" id="ticket-${esc(ev.slug)}"><a href="${eventPath(ev.slug)}" translate="no">${esc(ev.title)}</a></h3>
        ${ev.about?.title ? `<p class="ev-ticket__tagline">${esc(tr(ev.about.title))}</p>` : ""}
        <dl class="ev-ticket__fields">
          ${fields.map(([label, value]) => `<div><dt>${esc(tr(label))}</dt><dd>${esc(value)}</dd></div>`).join("")}
        </dl>
        <p class="ev-ticket__foot">
          ${ev.genres?.length ? `<span class="ev-ticket__genres" translate="no">${ev.genres.map(esc).join(" · ")}</span>` : ""}
          <a class="ev-ticket__more" href="${eventPath(ev.slug)}${live ? "#lineup-title" : ""}">${live ? "Voir le line-up en direct" : "Découvrir la soirée →"}</a>
        </p>
      </div>
      <div class="ev-ticket__stub">
        ${count}
        ${ticketUrl ? `<a class="btn btn-solid ev-ticket__buy" href="${esc(ticketUrl)}" target="_blank" rel="noopener">Prendre ma place ↗</a>` : ""}
        <p class="ev-ticket__stub-meta" aria-hidden="true" translate="no"><span>${esc(shortDate(ev))}</span><span>${esc(cityOf(ev).toUpperCase())}</span></p>
        ${barcode(ev.slug)}
      </div>
      ${ev.cancelled ? `<span class="ev-ticket__stamp" aria-hidden="true">${esc(tr("Annulée"))}</span>` : ""}
    </article>`;
}

/* Sans date annoncée : le billet sort de la fente de l'imprimante, encore vierge */
function waiting() {
  const insta = ASSOCIATION.instagram;
  return `
    <div class="ev-printer">
      <div class="ev-printer__machine" aria-hidden="true">
        <div class="ev-printer__head">
          <span class="ev-printer__led"></span>
          <span class="ev-printer__label" translate="no">TND · ${esc(tr("Billetterie"))}</span>
          <span class="ev-printer__slot"></span>
        </div>
        <div class="ev-printer__out">
          <div class="ev-printer__paper">
            <span class="ev-printer__holo"></span>
            <span class="ev-printer__line" translate="no">Tekno Never Dies · ${esc(tr("Billet d'entrée"))}</span>
            <span class="ev-printer__line is-big">${esc(tr("Bientôt"))}</span>
            <span class="ev-printer__date" translate="no">??.??.??</span>
            <span class="ev-printer__tear">
              <span translate="no">N° ${String(chrono.length + 1).padStart(3, "0")}</span>
              ${barcode("tnd-next", 22)}
            </span>
          </div>
        </div>
      </div>
      <div class="ev-printer__body">
        <p class="ev-printer__status"><span class="ev-printer__pulse" aria-hidden="true"></span><span>Prochaine date en préparation</span></p>
        <h3 class="ev-printer__title">La suite se prépare</h3>
        <p class="ev-printer__text">Pas de soirée annoncée pour le moment : la prochaine date arrive bientôt.</p>
        <p class="ev-printer__hint">Abonne-toi à l'agenda : la date s'ajoutera toute seule dans ton téléphone dès son annonce.</p>
        <div class="ev-printer__actions">
          <a class="btn btn-solid btn-sm" href="#agenda">S'abonner à l'agenda</a>
          ${insta ? `<a class="btn btn-line btn-sm" href="${esc(insta)}" target="_blank" rel="noopener noreferrer">Suivre sur Instagram ↗</a>` : ""}
        </div>
      </div>
    </div>`;
}

const upcomingRoot = document.getElementById("upcoming-events");
const renderUpcoming = () => {
  upcomingRoot.innerHTML = upcoming.length ? upcoming.map(ticket).join("") : waiting();
};
renderUpcoming();
// Page ouverte avant le début de la prochaine soirée : « En cours » et billetterie à jour à l'heure dite.
if (simulated == null) onEventStart(upcoming.find((ev) => !ev.cancelled), () => { renderUpcoming(); renderCoverNext(); renderNight(); });

/* =====================================================================
   02 bis. Le programme : la prochaine soirée comme un morceau sur une platine
   La tête de lecture est au début avant la soirée, à l'heure réelle pendant (« En ce moment »,
   mise à jour chaque minute). Au survol (souris), on parcourt la nuit : heure et DJ sous le curseur.
   Seulement pour une soirée à venir dont les passages ont des horaires.
   ===================================================================== */
const nightRoot = document.getElementById("ev-night");
const BARS = 140;
let nightTimer = 0;

function renderNight() {
  clearTimeout(nightTimer);
  const night = nightOf(upcoming.find((ev) => nightOf(ev)));
  nightRoot.hidden = !night;
  if (!night) return;
  const { ev, range, total, slots } = night;
  const live = isLive(ev, now());
  const segOf = (x) => slots.findIndex((s) => x >= s.from && x < s.to);
  const bars = waveBars(night, BARS, ev.slug + ev.time)
    .map(({ h, seg }) => `<i class="ev-wave__bar${seg % 2 ? " is-alt" : ""}" style="--h:${h.toFixed(3)}"></i>`).join("");

  // Repères d'heures pleines
  const ticks = [];
  const first = Math.ceil(range.start.getTime() / 36e5) * 36e5;
  for (let ms = first; ms <= range.end.getTime(); ms += 36e5) {
    const h = Number(parisParts(ms).hour);
    ticks.push(`<span class="ev-wave__tick" style="--x:${((ms - range.start.getTime()) / total).toFixed(4)}">${lang === "fr" ? `${h}h` : `${h}:00`}</span>`);
  }

  nightRoot.innerHTML = `
    <div class="ev-night__head">
      <div>
        <p class="ev-night__kicker">${esc(tr("Le déroulé"))}</p>
        <h3 class="ev-night__title">${esc(tr("La nuit, set par set"))}</h3>
        <p class="ev-night__sub">${esc(t("{title}, de {from} à {to} : chaque set à sa place dans la nuit.", { title: ev.title, from: hourLabel(range.start.getTime()), to: hourLabel(range.end.getTime()) }))}</p>
      </div>
      <div class="ev-deck" aria-hidden="true" translate="no">
        <span class="ev-deck__cell"><small>TIME</small><b class="ev-deck__clock">${esc(hourLabel(range.start.getTime()))}</b></span>
        <span class="ev-deck__cell"><small>REMAIN</small><b class="ev-deck__remain">-${esc(duration(total))}</b></span>
      </div>
    </div>
    <div class="ev-wave">
      <div class="ev-wave__track" aria-hidden="true">
        ${slots.map((s, i) => `<span class="ev-wave__seg${i % 2 ? " is-alt" : ""}" style="--from:${s.from.toFixed(4)};--to:${s.to.toFixed(4)}"></span>`).join("")}
        <span class="ev-wave__bars">${bars}</span>
        <span class="ev-wave__played"></span>
        <span class="ev-wave__head"><span class="ev-wave__head-label"></span></span>
        <span class="ev-wave__ghost"><span class="ev-wave__ghost-label"></span></span>
      </div>
      <div class="ev-wave__ticks" aria-hidden="true" translate="no">${ticks.join("")}</div>
      <ol class="ev-wave__sets">
        ${slots.map((s, i) => `
          <li class="ev-wave__set${i % 2 ? " is-alt" : ""}" style="--from:${s.from.toFixed(4)};--to:${s.to.toFixed(4)}">
            <span class="ev-wave__set-time">${esc(formatTime(s.time))}</span>
            <span class="ev-wave__set-name" translate="no">${esc(s.name)}</span>
            <span class="ev-wave__set-live">${esc(tr("En ce moment"))}</span>
          </li>`).join("")}
      </ol>
    </div>`;

  const wave = nightRoot.querySelector(".ev-wave");
  const trackEl = nightRoot.querySelector(".ev-wave__track");
  const sets = [...nightRoot.querySelectorAll(".ev-wave__set")];
  const segs = [...nightRoot.querySelectorAll(".ev-wave__seg")];
  // Set survolé (forme d'onde ou liste) : son segment et son nom s'éclairent ensemble
  const hover = (i) => [segs, sets].forEach((list) => list.forEach((el, j) => el.classList.toggle("is-hover", j === i)));

  // Tête de lecture : position (0 → 1), set allumé, afficheur du lecteur
  const place = (x, liveNow) => {
    x = Math.max(0, Math.min(1, x));
    const seg = segOf(Math.min(x, 0.9999));
    wave.style.setProperty("--p", x.toFixed(4));
    sets.forEach((el, i) => {
      el.classList.toggle("is-on", liveNow && i === seg);
      el.classList.toggle("is-live", liveNow && i === seg);
    });
    nightRoot.querySelector(".ev-deck__clock").textContent = hourLabel(range.start.getTime() + x * total);
    nightRoot.querySelector(".ev-deck__remain").textContent = `-${duration((1 - x) * total)}`;
    nightRoot.querySelector(".ev-wave__head-label").textContent = liveNow && seg >= 0 ? slots[seg].name : "";
  };
  if (live) {
    wave.classList.add("is-live");
    const follow = () => {
      place((now() - range.start.getTime()) / total, true);
      if (simulated == null && isLive(ev)) nightTimer = setTimeout(follow, 60000);
    };
    follow();
  } else {
    place(0, false);
  }

  // Parcourir la nuit à la souris : heure et DJ sous le curseur (fantôme), sans bouger la tête
  if (finePointer) {
    const ghost = nightRoot.querySelector(".ev-wave__ghost-label");
    trackEl.addEventListener("pointermove", (e) => {
      const rect = trackEl.getBoundingClientRect();
      const x = Math.max(0, Math.min(0.9999, (e.clientX - rect.left) / rect.width));
      const seg = segOf(x);
      wave.style.setProperty("--g", x.toFixed(4));
      wave.classList.add("is-scrub");
      hover(seg);
      ghost.textContent = `${hourLabel(range.start.getTime() + x * total)}${seg >= 0 ? ` · ${slots[seg].name}` : ""}`;
    });
    trackEl.addEventListener("pointerleave", () => {
      wave.classList.remove("is-scrub");
      hover(-1);
    });
  }
  sets.forEach((el, i) => {
    el.addEventListener("pointerenter", () => hover(i));
    el.addEventListener("pointerleave", () => hover(-1));
  });
}

// Durée « 07:00:00 » (heures:minutes:secondes) pour l'afficheur du lecteur
function duration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

renderNight();

// La ligne « Aujourd'hui », entre les soirées à venir et les passées
document.getElementById("ev-today").textContent = `${tr("Aujourd'hui")} · ${new Intl.DateTimeFormat(locale, { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(now()))}`;

/* =====================================================================
   03. L'agenda : le téléphone verrouillé (heure, date) et ses notifications
   ===================================================================== */
const phoneTime = document.getElementById("ev-phone-time");
const phoneDate = document.getElementById("ev-phone-date");
const nextOne = upcoming.find((ev) => !ev.cancelled && ev.datePrecision !== "month");
{
  // L'écran verrouillé affiche le jour de la prochaine soirée et son heure de début ; sinon, l'heure actuelle
  const at = nextOne && eventRange(nextOne) ? eventRange(nextOne).start.getTime() : Date.now();
  const p = parisParts(at);
  phoneTime.textContent = `${p.hour.padStart(2, "0")}:${p.minute}`;
  phoneDate.textContent = new Intl.DateTimeFormat(locale, { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" }).format(new Date(at));
}
if (nextOne) {
  const when = [formatDate(nextOne.date, nextOne.datePrecision), formatTime(nextOne.time)].filter(Boolean).join(" · ");
  document.getElementById("ev-notif-date").textContent = `${nextOne.title} · ${when}`;
  document.getElementById("ev-notif-reminder").textContent = t("{title} dans 7 jours. Prépare-toi.", { title: nextOne.title });
}


/* =====================================================================
   02 ter. Les nuits passées : un billet par soirée, en cascade
   Le visuel du billet est tiré de la soirée : la couverture de son album en bichromie (ou, sans album,
   une illustration générée d'après la soirée), la forme d'onde de son line-up (un segment par set) et
   sa date en grand. La souche, déchirée, porte le tampon d'entrée. L'année apparaît en filigrane
   à côté du premier billet de chaque année (pas de découpage de la liste).
   ===================================================================== */
function passArt(ev) {
  const night = nightOf(ev);
  const photo = albumCoverOf(ev);
  const bars = waveBars(night, 64, `${ev.slug}-pass`)
    .map(({ h, seg }) => `<i class="${seg % 2 ? "is-alt" : ""}" style="--h:${h.toFixed(3)}"></i>`).join("");
  const [y, m, d] = ev.date.split("-");
  return `
    <a class="ev-pass__art${photo ? "" : " is-drawn"}" href="${eventPath(ev.slug)}" tabindex="-1" aria-hidden="true" translate="no">
      ${photo ? `<img src="${esc(photo.thumb || photo.src)}" alt="" loading="lazy" decoding="async" />` : sceneArt(ev)}
      <span class="ev-pass__day">${esc(ev.datePrecision === "month" ? m : d)}<small>${esc(ev.datePrecision === "month" ? y : `${m}.${y}`)}</small></span>
      ${ev.time ? `<span class="ev-pass__hours">${esc(formatTime(ev.time))}</span>` : ""}
      <span class="ev-pass__wave">${bars}</span>
      ${night ? `<span class="ev-pass__sets">${night.slots.map((s) => `<span style="--from:${s.from.toFixed(4)}"></span>`).join("")}</span>` : ""}
    </a>`;
}

/* Illustration générée pour une soirée sans photos : la scène de la nuit, dessinée d'après ses données.
   Une structure alu au trait, un faisceau par DJ, les stacks du sound system de chaque côté, le public en
   ombres (plus nombreux si la fréquentation est connue), un ciel de nuit étoilé, ou un coucher de soleil
   pour une soirée qui commence avant 19h. Toujours le même dessin pour la même soirée (graine : l'adresse). */
function sceneArt(ev) {
  const rand = seeded(`${ev.slug}-scene`);
  const { djs, crowd } = eventStats(ev);
  const start = Number(String(ev.time || "").match(/(\d{1,2})h/)?.[1] ?? 21);
  const day = start >= 8 && start < 19;
  const id = `sc-${ev.slug}`;
  const W = 300, H = 230, truss = 40;
  const beams = Math.max(3, Math.min(8, djs || 5));
  const beamSvg = Array.from({ length: beams }, (_, i) => {
    const x = 30 + (i + 0.5) * ((W - 60) / beams);
    const dx = (rand() - 0.5) * 220, w = 16 + rand() * 18;
    return `<polygon points="${x.toFixed(1)},${truss + 4} ${(x + dx - w).toFixed(1)},${H} ${(x + dx + w).toFixed(1)},${H}" fill="url(#${id}-b${i % 2})"/><circle cx="${x.toFixed(1)}" cy="${truss + 5}" r="3" fill="#fff"/>`;
  }).join("");
  // Structure alu : deux tubes et leurs croisillons
  const lattice = Array.from({ length: Math.ceil(W / 12) }, (_, i) => `M${i * 12} ${truss - 10}L${i * 12 + 6} ${truss}L${i * 12 + 12} ${truss - 10}`).join("");
  // Stacks du sound system, de chaque côté
  const stack = (x) => [0, 1, 2].map((k) => `<rect x="${x}" y="${132 + k * 26}" width="34" height="24" rx="2"/><circle cx="${x + 17}" cy="${144 + k * 26}" r="8"/>`).join("");
  // Le public : têtes, épaules, quelques bras levés
  const people = Math.round(Math.min(34, Math.max(16, (Number(crowd) || 160) / 7)));
  const crowdSvg = Array.from({ length: people }, (_, i) => {
    const x = (i + 0.2 + rand() * 0.6) * (W / people);
    const y = 192 + rand() * 18, r = 6 + rand() * 3.5;
    const arm = rand() < 0.22 ? `<path d="M${(x + (rand() < 0.5 ? -7 : 7)).toFixed(1)} ${(y + 10).toFixed(1)}l${((rand() - 0.5) * 14).toFixed(1)} -${(26 + rand() * 12).toFixed(1)}" stroke="#07051a" stroke-width="4.5" stroke-linecap="round"/>` : "";
    return `${arm}<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/><path d="M${(x - r * 2.2).toFixed(1)} ${H}Q${x.toFixed(1)} ${(y + r * 0.6).toFixed(1)} ${(x + r * 2.2).toFixed(1)} ${H}Z"/>`;
  }).join("");
  const stars = day ? "" : Array.from({ length: 26 }, () =>
    `<circle cx="${(rand() * W).toFixed(1)}" cy="${(truss + 8 + rand() * 90).toFixed(1)}" r="${(0.5 + rand() * 1.1).toFixed(2)}"/>`).join("");
  const sun = day ? `<circle cx="${W * 0.68}" cy="128" r="52" fill="url(#${id}-sun)" mask="url(#${id}-stripes)"/>` : "";
  return `
    <svg class="ev-scene" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1">
          ${day ? `<stop offset="0" stop-color="#3a1fa6"/><stop offset=".55" stop-color="#a3268f"/><stop offset="1" stop-color="#f0a6d8"/>`
                : `<stop offset="0" stop-color="#0b0726"/><stop offset=".6" stop-color="#2b1580"/><stop offset="1" stop-color="#6b1e7c"/>`}
        </linearGradient>
        <linearGradient id="${id}-b0" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c1b1ff" stop-opacity=".85"/><stop offset="1" stop-color="#956aff" stop-opacity="0"/></linearGradient>
        <linearGradient id="${id}-b1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb8ee" stop-opacity=".8"/><stop offset="1" stop-color="#de5cc4" stop-opacity="0"/></linearGradient>
        <linearGradient id="${id}-sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe3f6"/><stop offset="1" stop-color="#de5cc4"/></linearGradient>
        <mask id="${id}-stripes"><rect width="${W}" height="${H}" fill="#fff"/>${[0, 1, 2, 3, 4].map((k) => `<rect y="${134 + k * 9}" width="${W}" height="${2 + k}" fill="#000"/>`).join("")}</mask>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#${id}-sky)"/>
      <g fill="#fff" opacity=".7">${stars}</g>
      ${sun}
      <g style="mix-blend-mode:screen">${beamSvg}</g>
      <g fill="none" stroke="rgba(255,255,255,.7)" stroke-width="1"><path d="M0 ${truss - 10}H${W}M0 ${truss}H${W}${lattice}"/></g>
      <g fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1">${stack(6)}${stack(W - 40)}</g>
      <g fill="#07051a">${crowdSvg}</g>
    </svg>`;
}

function pass(ev, i, list) {
  const { djs, crowd } = eventStats(ev);
  const year = ev.date.slice(0, 4);
  const firstOfYear = i === 0 || list[i - 1].date.slice(0, 4) !== year;
  const facts = [
    crowd ? t("≈ {n} personnes", { n: crowd }) : "",
    djs ? `${djs} ${plural(djs, "DJ", "DJ")}` : "",
    ev.genres?.length ? ev.genres.slice(0, 3).join(" · ") : ""
  ].filter(Boolean);
  return `
    <li class="ev-pass${i % 2 ? " is-right" : ""}${ev.cancelled ? " is-cancelled" : ""}" style="--tilt:${(i % 2 ? 1 : -1) * (0.8 + (i % 3) * 0.4)}deg">
      ${firstOfYear ? `<span class="ev-pass__year" aria-hidden="true" translate="no">${esc(year)}</span>` : ""}
      <article class="ev-pass__ticket" aria-labelledby="pass-${esc(ev.slug)}">
        ${passArt(ev)}
        <div class="ev-pass__paper">
          <p class="ev-pass__meta"><span aria-hidden="true" translate="no">N° ${serialOf(ev)}</span> <span>${esc(formatDate(ev.date, ev.datePrecision))}</span></p>
          <h3 class="ev-pass__title" id="pass-${esc(ev.slug)}"><a href="${eventPath(ev.slug)}" translate="no">${esc(ev.title)}</a></h3>
          ${ev.about?.title ? `<p class="ev-pass__tagline">${esc(tr(ev.about.title))}</p>` : ""}
          ${ev.place ? `<p class="ev-pass__place">${esc(ev.place)}</p>` : ""}
          ${facts.length ? `<p class="ev-pass__facts">${facts.map((f) => `<span>${esc(f)}</span>`).join("")}</p>` : ""}
          <p class="ev-pass__links">
            <a href="${eventPath(ev.slug)}">Revoir la soirée <span aria-hidden="true">→</span></a>
            ${ev.gallerySlug ? `<a href="galerie.html#${encodeURIComponent(ev.gallerySlug)}">${esc(tr("Les photos"))} <span aria-hidden="true">↗</span></a>` : ""}
          </p>
        </div>
        <div class="ev-pass__stub" aria-hidden="true" translate="no">
          <span class="ev-pass__stub-text">${esc(tr("Billet d'entrée"))} · N° ${serialOf(ev)}</span>
          ${barcode(`${ev.slug}-stub`, 18)}
        </div>
        <span class="ev-pass__stamp" aria-hidden="true" translate="no">
          <span>${esc(ev.cancelled ? tr("Annulée") : tr("Entrée"))}</span>
          <b>${esc(shortDate(ev))}</b>
          <span>TND6TEM</span>
        </span>
      </article>
    </li>`;
}

const pastRoot = document.getElementById("past-events");
pastRoot.innerHTML = past.length
  ? past.map(pass).join("")
  : `<li class="empty-state">Les soirées passées apparaîtront ici.</li>`;

/* ---------- Apparitions au défilement : billet, imprimante, programme, téléphone, billets passés ---------- */
if (motion && "IntersectionObserver" in window) {
  const seen = new IntersectionObserver((items) => {
    items.forEach((item) => {
      if (!item.isIntersecting) return;
      item.target.classList.add("is-in");
      seen.unobserve(item.target);
    });
  }, { rootMargin: "0px 0px -10% 0px" });
  document.querySelectorAll(".ev-ticket, .ev-printer, .ev-phone, .ev-pass, .ev-wave, .ev-today, .ev-credits__poster").forEach((el) => seen.observe(el));
}

/* =====================================================================
   04. Le nuage du line-up : tous les DJ passés chez TND, les plus fidèles au centre, les autres tout
   autour ; plus un nom est loin du centre, plus il est petit et pâle. Photo de l'artiste au survol.
   Rangées en partant du centre (une au-dessus, une en dessous…) ; dans chaque rangée, le plus
   important au milieu et les suivants de part et d'autre.
   ===================================================================== */
{
  const artists = collectArtists(EVENTS);
  const most = Math.max(1, ...artists.map((artist) => artist.sets.length));
  const tier = (n) => (n === most ? 1 : n > 1 ? 2 : 3);
  // en ellipse : les rangées proches du centre plus longues, autant au-dessus qu'en dessous
  const rows = [{ offset: 0, items: artists.slice(0, 3) }];
  const rest = artists.length - 3;
  const pairs = Math.max(1, Math.round(rest / 6));
  const weights = Array.from({ length: pairs * 2 }, (_, k) => pairs - Math.floor(k / 2));
  const total = weights.reduce((a, b) => a + b, 0);
  let next = 3;
  weights.forEach((weight, k) => {
    const size = k === weights.length - 1 ? artists.length - next : Math.round((rest * weight) / total);
    const offset = (Math.floor(k / 2) + 1) * (k % 2 ? 1 : -1);
    if (size > 0) rows[k % 2 ? "push" : "unshift"]({ offset, items: artists.slice(next, next + size) });
    next += size;
  });
  const placed = rows.map(({ offset, items }) => {
    const row = [];
    items.forEach((artist, j) => row[j % 2 ? "push" : "unshift"](artist));
    const middle = row.indexOf(items[0]);
    return row.map((artist, j) => ({ artist, last: j === row.length - 1, distance: Math.abs(offset) + Math.abs(j - middle) * 0.6 }));
  });
  // l'affiche s'allume en partant du centre
  const order = placed.flat().sort((x, y) => x.distance - y.distance);
  const rand = seeded("ev-credits");
  document.getElementById("ev-credits-names").innerHTML = placed.map((row) => `<span class="ev-credits__row">${row.map((word) => {
    const { artist, distance } = word;
    const photo = artistPhoto(artist.name);
    const style = `--o:${Math.max(0.38, 1 - distance * 0.17).toFixed(2)};--dy:${Math.round((rand() - 0.5) * 10)}px;--i:${order.indexOf(word)}`;
    // le point qui suit reste collé au nom : jamais de « · » en début de ligne
    return `<span class="ev-credits__name is-t${tier(artist.sets.length)}" style="${style}">${photo ? `<img src="${esc(photo)}" alt="" loading="lazy" decoding="async" />` : ""}${esc(artist.name)}${word.last ? "" : `<i>·</i>`}</span>`;
  }).join(" ")}</span>`).join("");
  document.querySelector(".ev-credits__sub").textContent = t("{n} DJ passés chez TND", { n: artists.length });
}


/* =====================================================================
   Abonnement à l'agenda
   Un bouton par type de téléphone : webcal:// ouvre l'app Calendrier sur iPhone, iPad et Mac, mais
   Android ne sait pas l'ouvrir (lien sans effet). Sur Android, on passe par Google Agenda, avec le
   fichier .ics en https en second choix (Samsung Calendar, Outlook…).
   ===================================================================== */
const subscribeLink = document.getElementById("download-agenda");
const isAndroid = /Android/i.test(navigator.userAgent);
if (subscribeLink) {
  subscribeLink.href = isAndroid ? SITE.agenda.google : SITE.agenda.webcal;
  if (isAndroid) {
    subscribeLink.target = "_blank";
    subscribeLink.rel = "noopener";
    subscribeLink.textContent = "S'abonner avec Google Agenda";
    const other = document.createElement("a");
    other.className = "events-agenda__alt";
    other.href = SITE.agenda.https;
    other.textContent = "Autre agenda : fichier .ics";
    other.addEventListener("click", () => track("Agenda · fichier .ics"));
    subscribeLink.parentElement.append(other);
  }
}
// Arrivée par le QR code (…/evenements.html#agenda) ou par un lien « S'abonner à l'agenda » de la
// page : le bloc est mis en avant.
const highlightAgenda = () => { if (location.hash === "#agenda") document.getElementById("agenda")?.classList.add("is-target"); };
highlightAgenda();
addEventListener("hashchange", highlightAgenda);

async function copyToClipboard(text) {
  // Méthode moderne (nécessite https:// ou localhost)
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // on retente avec la méthode de repli ci-dessous
    }
  }
  // Méthode de repli : fonctionne aussi en file:// et sur d'anciens navigateurs
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  textarea.remove();
  return ok;
}

document.getElementById("copy-events-link")?.addEventListener("click", async (event) => {
  const button = event.currentTarget;
  const ok = await copyToClipboard(SITE.agenda.https);
  track("Agenda · lien copié");
  button.textContent = ok ? "Lien copié" : "Copie indisponible";
  setTimeout(() => { button.textContent = "Partager l'agenda"; }, 1800);
});

/* Sur ordinateur, on affiche un QR code à scanner avec le téléphone, avec en dessous les liens pour
   s'abonner sur l'ordinateur lui-même. Le QR code mène en https à cette page (SITE.agenda.page) :
   iPhone et Android l'ouvrent tous les deux, et le bouton ci-dessus s'adapte au téléphone.
   Le QR code est un fichier local (assets/img/agenda-qr.svg) : aucune requête vers un service tiers. */
if (subscribeLink && !isAndroid && matchMedia("(pointer: fine)").matches) {
  subscribeLink.textContent = "S'abonner (QR code)";
  subscribeLink.addEventListener("click", (event) => {
    event.preventDefault();
    openAgendaQrModal();
  });
}

function openAgendaQrModal() {
  const modal = document.createElement("div");
  modal.className = "agenda-qr-modal";
  modal.innerHTML = `
    <div class="agenda-qr-modal__box" role="dialog" aria-modal="true" aria-label="S'abonner à l'agenda depuis un téléphone">
      <button type="button" class="agenda-qr-modal__close" aria-label="Fermer">✕</button>
      <img src="assets/img/agenda-qr.svg" alt="QR code d'abonnement à l'agenda TND" width="260" height="260" />
      <p>Scanne ce code avec l'appareil photo de ton téléphone (iPhone ou Android), puis appuie sur « S'abonner ».</p>
      <p class="agenda-qr-modal__here" translate="no">${esc(tr("Sur cet ordinateur :"))} <a href="${esc(SITE.agenda.google)}" target="_blank" rel="noopener">Google Agenda</a> · <a href="${esc(SITE.agenda.webcal)}">${esc(tr("Apple Calendrier, Outlook"))}</a></p>
    </div>`;
  document.body.appendChild(modal);
  const focusables = [...modal.querySelectorAll("button, a[href]")];
  focusables[0].focus();

  const close = () => {
    modal.remove();
    document.removeEventListener("keydown", onKey);
    subscribeLink.focus();
  };
  function onKey(event) {
    if (event.key === "Escape") close();
    // Le focus reste dans la fenêtre (Fermer, puis les deux liens)
    if (event.key === "Tab") {
      const i = focusables.indexOf(document.activeElement);
      event.preventDefault();
      focusables[(i + (event.shiftKey ? -1 : 1) + focusables.length) % focusables.length].focus();
    }
  }
  modal.addEventListener("click", (event) => {
    if (event.target === modal || event.target.closest(".agenda-qr-modal__close")) close();
  });
  document.addEventListener("keydown", onKey);
}
