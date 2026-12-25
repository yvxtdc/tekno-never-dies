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
import { TEASER as PUBLISHED_TEASER } from "../data/teaser.js";
import { formatDate, formatTime, esc, eventStatus, track, trackEvent, eventPath, seeded } from "./helpers.js";
import { collectArtists, artistPhoto } from "../components/artists.js";
import { eventStats } from "../components/event-stats.js";
import { passSceneSvg } from "../components/pass-scenes.js";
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

/* ---------- Teasing de la prochaine soirée (CMS → Teasing, js/data/teaser.js) ----------
   Aperçu de test, sur un serveur local uniquement : ?teasing=1 affiche des indices d'exemple (le fichier
   publié reste à null tant que le teasing n'est pas activé dans le CMS). */
const TEASER = (() => {
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && new URLSearchParams(location.search).has("teasing")) {
    return { title: { blur: [3, 6, 2] }, date: { date: "2027-04-17", precision: "month" }, place: { text: "Munchhausen" },
      lineup: [{ name: "Dann Octa" }, { blur: [6] }, { blur: [4, 5] }], genres: { list: ["Techno", "Trance"] } };
  }
  return PUBLISHED_TEASER;
})();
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
// Visuel du billet d'une soirée passée (CMS, fiche soirée → Visuels → « Visuel du billet ») : une illustration
// choisie (passScene, js/components/pass-scenes.js), sinon une photo choisie (passPhoto), sinon la couverture
// de l'album, sinon le dessin automatique (scène de nuit, ou au soleil couchant pour une soirée de jour).
const startHourOf = (ev) => Number(String(ev.time || "").match(/(\d{1,2})h/)?.[1] ?? 21);
const passVisualOf = (ev) => {
  if (ev.passScene) return { scene: ev.passScene };
  if (ev.passPhoto) return { photo: { src: ev.passPhoto } };
  const photo = albumCoverOf(ev);
  return photo ? { photo } : { scene: "" };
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
  el.innerHTML = `<span class="ev-cover__next-dot${live ? " is-live" : ""}" aria-hidden="true"></span><span>${esc(tr(live ? "Soirée en cours" : "Prochaine soirée"))}</span> <a href="${eventPath(ev.slug)}"><b translate="no">${esc(ev.title)}</b> · <span class="ev-cover__next-when">${esc(formatDate(ev.date, ev.datePrecision))}</span> · <span class="ev-cover__next-when">${esc(when)}</span> <span aria-hidden="true">→</span></a>`;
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
// Couverture construite (photos, chiffres, titre à sa taille) : elle peut s'afficher (« Avant le script »,
// events-list.css ; utile aux navigateurs qui ignorent blocking="render", evenements.html).
cover.classList.add("is-ready");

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
        ${ev.about?.kicker ? `<p class="ev-ticket__kicker">${tr(ev.about.kicker).split(" · ").map((part) => `<span>${esc(part)}</span>`).join("")}</p>` : ""}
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

/* Sans date annoncée : le billet sort de la fente de l'imprimante, encore vierge, ou avec les premiers
   indices du teasing. Une info floutée n'a pas de texte (seulement la longueur de ses mots) : des
   lettres de remplacement, floutées, en tiennent la place ; les lecteurs d'écran entendent « encore secret ». */
const SECRET_LETTERS = "TKNVRDSEMXQLOAZB";
const secret = (shape, seed = 0, fake = shape.map((n, w) => Array.from({ length: n }, (_, k) => SECRET_LETTERS[(seed * 7 + w * 5 + k * 3) % SECRET_LETTERS.length]).join("")).join(" ")) => {
  return `<span class="ev-secret"><span class="ev-secret__fake" aria-hidden="true" translate="no">${fake}</span><span class="sr-only">${esc(tr("encore secret"))}</span></span>`;
};
const SEASONS = ["Hiver {y}", "Hiver {y}", "Printemps {y}", "Printemps {y}", "Printemps {y}", "Été {y}", "Été {y}", "Été {y}", "Automne {y}", "Automne {y}", "Automne {y}", "Hiver {y}"];
/** Date du teasing : sur le billet (court, les parties inconnues en « ?? ») et en toutes lettres. */
const teaserDate = (d) => {
  const [y, m, day] = d.date.split("-");
  if (d.precision === "season") return { short: `??.??.${y.slice(2)}`, long: t(SEASONS[Number(m) - 1], { y }) };
  if (d.precision === "month") return { short: `??.${m}.${y.slice(2)}`, long: formatDate(d.date, "month") };
  return { short: `${day}.${m}.${y.slice(2)}`, long: formatDate(d.date) };
};
function waiting({ after = false } = {}) {
  const insta = ASSOCIATION.instagram;
  const tz = TEASER || {};
  const big = tz.title?.text ? `<span translate="no">${esc(tz.title.text)}</span>` : tz.title?.blur ? secret(tz.title.blur, 1) : esc(tr("Bientôt"));
  const date = tz.date && !tz.date.blur ? teaserDate(tz.date) : null;
  const clues = [
    tz.date ? ["Quand", date ? esc(date.long) : secret([], 2, "28 SEPTEMBRE 2027")] : null,
    tz.place ? ["Où", tz.place.text ? `<span translate="no">${esc(tz.place.text)}</span>` : secret(tz.place.blur, 3)] : null,
    // Line-up : un nom par ligne (pas de séparateur orphelin en bout de ligne quand la colonne est étroite)
    tz.lineup?.length ? ["Line-up", tz.lineup.map((n, i) => `<span class="ev-printer__name">${n.name ? `<span translate="no">${esc(n.name)}</span>` : secret(n.blur, 4 + i)}</span>`).join("")] : null,
    tz.genres ? ["Styles", tz.genres.list ? `<span translate="no">${tz.genres.list.map(esc).join(" · ")}</span>` : secret(tz.genres.blur, 9)] : null
  ].filter(Boolean);
  const teasing = Boolean(TEASER);
  return `
    <div class="ev-printer${teasing ? " is-teasing" : ""}${after ? " is-after" : ""}">
      <div class="ev-printer__machine" aria-hidden="true">
        <div class="ev-printer__head">
          <span class="ev-printer__led"></span>
          <span class="ev-printer__label" translate="no">TND · ${esc(tr("Billetterie"))}</span>
          <span class="ev-printer__slot"></span>
        </div>
        <div class="ev-printer__out">
          <div class="ev-printer__paper">
            <span class="ev-printer__holo"></span>
            <span class="ev-printer__line" translate="no">Tekno Never Dies</span>
            <span class="ev-printer__line" translate="no">${esc(tr("Billet d'entrée"))}</span>
            <span class="ev-printer__line is-big">${big}</span>
            <span class="ev-printer__date" translate="no">${date ? esc(date.short) : tz.date?.blur ? secret([], 5, "28.09.27") : "??.??.??"}</span>
            <span class="ev-printer__tear">
              <span translate="no">N° ${String(chrono.length + 1).padStart(3, "0")}</span>
              ${barcode("tnd-next", 22)}
            </span>
          </div>
        </div>
      </div>
      <div class="ev-printer__body">
        <p class="ev-printer__status"><span class="ev-printer__pulse" aria-hidden="true"></span><span>${after ? "Et la suivante" : "Prochaine date en préparation"}</span></p>
        <h3 class="ev-printer__title">${teasing ? "Les premiers indices" : "La suite se prépare"}</h3>
        ${teasing && clues.length
          ? `<dl class="ev-printer__clues">${clues.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
        <p class="ev-printer__hint">Le reste se dévoile petit à petit. Abonne-toi à l'agenda : la date s'ajoutera toute seule dans ton téléphone dès son annonce.</p>`
          : `<p class="ev-printer__text">${after ? "La soirée suivante se prépare déjà : la date arrive bientôt." : "Pas de soirée annoncée pour le moment : la prochaine date arrive bientôt."}</p>
        <p class="ev-printer__hint">Abonne-toi à l'agenda : la date s'ajoutera toute seule dans ton téléphone dès son annonce.</p>`}
        <div class="ev-printer__actions">
          <a class="btn btn-solid btn-sm" href="#agenda">S'abonner à l'agenda</a>
          ${insta ? `<a class="btn btn-line btn-sm" href="${esc(insta)}" target="_blank" rel="noopener noreferrer">Suivre sur Instagram ↗</a>` : ""}
        </div>
      </div>
    </div>`;
}

const upcomingRoot = document.getElementById("upcoming-events");
const renderUpcoming = () => {
  // Le teasing ne remplace jamais le billet d'une soirée publiée : il s'affiche après, s'il est activé.
  upcomingRoot.innerHTML = upcoming.length ? upcoming.map(ticket).join("") + (TEASER ? waiting({ after: true }) : "") : waiting();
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


/* ---------- Données structurées : la liste des soirées (Google) ----------
   Chaque fiche soirée porte déjà son Event (tools/lib/event-page.mjs) ; cette page annonce la liste de ces
   fiches (ItemList), de la plus récente à la plus ancienne, dans la langue de la page. Ajoutée comme le
   JSON-LD de l'association (js/partials.js) : rien d'écrit dans le HTML, elle suit les données publiées. */
if (SITE.url && EVENTS.length) {
  const base = new URL(lang === "fr" ? "" : `${lang}/`, SITE.url);
  const list = [...EVENTS].sort((a, b) => b.date.localeCompare(a.date));
  const script = document.createElement("script");
  script.type = "application/ld+json";
  script.textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: document.title,
    numberOfItems: list.length,
    itemListElement: list.map((ev, i) => ({ "@type": "ListItem", position: i + 1, url: new URL(eventPath(ev.slug), base).href, name: ev.title }))
  });
  document.head.append(script);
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
  const { photo, scene } = passVisualOf(ev);
  const bars = waveBars(night, 64, `${ev.slug}-pass`)
    .map(({ h, seg }) => `<i class="${seg % 2 ? "is-alt" : ""}" style="--h:${h.toFixed(3)}"></i>`).join("");
  const [y, m, d] = ev.date.split("-");
  return `
    <a class="ev-pass__art${photo ? "" : " is-drawn"}" href="${eventPath(ev.slug)}" tabindex="-1" aria-hidden="true" translate="no">
      ${photo ? `<img src="${esc(photo.thumb || photo.src)}" alt="" loading="lazy" decoding="async" />` : sceneOf(ev, scene)}
      <span class="ev-pass__day">${esc(ev.datePrecision === "month" ? m : d)}<small>${esc(ev.datePrecision === "month" ? y : `${m}.${y}`)}</small></span>
      ${ev.time ? `<span class="ev-pass__hours">${esc(formatTime(ev.time))}</span>` : ""}
      <span class="ev-pass__wave">${bars}</span>
      ${night ? `<span class="ev-pass__sets">${night.slots.map((s) => `<span style="--from:${s.from.toFixed(4)}"></span>`).join("")}</span>` : ""}
    </a>`;
}

/* Illustration d'un billet sans photo (js/components/pass-scenes.js) : choisie dans le CMS, ou automatique (la
   scène de la nuit, dessinée d'après ses données). Toujours le même dessin pour la même soirée. */
function sceneOf(ev, scene) {
  const { djs, crowd } = eventStats(ev);
  return passSceneSvg(scene, { seed: ev.slug, djs, crowd, startHour: startHourOf(ev) });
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
    <li class="ev-pass${i % 2 ? " is-right" : ""}${ev.cancelled ? " is-cancelled" : ""}${ev.audio ? " has-audio" : ""}"${ev.audio ? ` data-audio="${esc(ev.slug)}"` : ""} style="--tilt:${(i % 2 ? 1 : -1) * (0.8 + (i % 3) * 0.4)}deg">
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
            ${ev.audio ? `<button class="ev-listen" type="button" data-listen="${esc(ev.slug)}" aria-pressed="false"><span class="ev-listen__icon" aria-hidden="true"><i></i><i></i><i></i></span><span>Écouter un extrait</span></button>` : ""}
          </p>
        </div>
        <div class="ev-pass__stub" aria-hidden="true" translate="no">
          <span class="ev-pass__stub-text"><span>${esc(tr("Billet d'entrée"))}</span><span class="ev-pass__stub-sep"> · </span><span>N° ${serialOf(ev)}</span></span>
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

/* =====================================================================
   02 quater. Le câble et la lumière de chaque nuit
   Un câble XLR arrive du bord de l'écran (côté tiré au hasard), passe derrière chaque billet, ressort
   en boucle entre deux nuits et se termine par sa fiche XLR, posée à droite du titre de la section suivante
   (« L'agenda TND… », dans l'espace libre), pendue vers le bas : les deux parties sont reliées. Sans place
   à côté de ce titre, la fiche reste posée sous le dernier billet. Le temps écoulé est
   écrit au-dessus de chaque billet. Au défilement, le signal parcourt le câble et allume les billets
   qu'il atteint, puis la fiche.
   Derrière, la lumière de la nuit au centre de l'écran baigne toute la largeur de la section :
   couleurs mesurées sur la photo du billet, ou celles de son illustration (coucher de soleil, nuit).
   Positions de mise en page (offsetTop…) : ni l'arrivée animée des billets ni le zoom des grands
   écrans ne faussent le tracé.
   ===================================================================== */
const nightsSection = document.querySelector(".ev-nights");
const nightsWrap = nightsSection?.querySelector(".ev-wrap");
const passItems = [...pastRoot.querySelectorAll(".ev-pass")];
if (nightsWrap && passItems.length) {
  const SVG = "http://www.w3.org/2000/svg";
  const cable = document.createElementNS(SVG, "svg");
  cable.setAttribute("class", "ev-cable");
  cable.setAttribute("aria-hidden", "true");
  nightsWrap.prepend(cable);
  const ambient = document.createElement("div");
  ambient.className = "ev-ambient";
  ambient.setAttribute("aria-hidden", "true");
  ambient.innerHTML = passItems.map(() => `<span></span>`).join("");
  nightsSection.prepend(ambient);
  const glows = [...ambient.children];

  // Couleurs de chaque nuit : deux teintes dominantes de la photo (mesurées sur une vignette réduite),
  // sinon la palette de l'illustration générée.
  const BRAND = ["#4226b6", "#b6269a"];
  const paint = (i, [a, b]) => { glows[i].style.setProperty("--a1", a); glows[i].style.setProperty("--a2", b); };
  const sample = (img) => {
    const c = document.createElement("canvas");
    c.width = 24; c.height = 16;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, c.width, c.height);
    const bins = new Array(24).fill(0);
    const data = g.getImageData(0, 0, c.width, c.height).data;
    for (let k = 0; k < data.length; k += 4) {
      const r = data[k] / 255, gr = data[k + 1] / 255, b = data[k + 2] / 255;
      const max = Math.max(r, gr, b), min = Math.min(r, gr, b), l = (max + min) / 2, d = max - min;
      if (d < 0.08 || l < 0.1 || l > 0.9) continue;
      const s = d / (1 - Math.abs(2 * l - 1));
      if (s < 0.3) continue;
      const h = max === r ? ((gr - b) / d + 6) % 6 : max === gr ? (b - r) / d + 2 : (r - gr) / d + 4;
      bins[Math.floor((h * 60) / 15) % 24] += s * (1 - Math.abs(l - 0.5));
    }
    const order = bins.map((w, k) => [w, k]).sort((x, y) => y[0] - x[0]);
    if (!order[0][0]) return BRAND;
    const first = order[0][1];
    const second = order.find(([w, k]) => w > 0 && Math.min(Math.abs(k - first), 24 - Math.abs(k - first)) >= 3)?.[1] ?? (first + 8) % 24;
    return [first, second].map((k) => `hsl(${k * 15 + 7} 80% 52%)`);
  };
  // couleurs des illustrations (pass-scenes.js) : soleil couchant, froid du givre, sinon la palette TND
  const SCENE_GLOW = { aube: ["#ff7a3d", "#de5cc4"], horizon: ["#de5cc4", "#4226b6"], givre: ["#96e2ff", "#4226b6"] };
  past.forEach((ev, i) => {
    const { photo, scene } = passVisualOf(ev);
    if (!photo) {
      const drawn = scene || (startHourOf(ev) >= 8 && startHourOf(ev) < 19 ? "aube" : "nuit");
      paint(i, SCENE_GLOW[drawn] || BRAND);
      return;
    }
    paint(i, BRAND);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => { try { paint(i, sample(img)); } catch { /* vignette illisible : on garde la palette TND */ } };
    img.src = photo.thumb || photo.src;
  });

  // Durées en toutes lettres dans la langue du visiteur : « 4 mois », « 12 days »…
  const dayNumber = (iso) => Date.UTC(...iso.slice(0, 10).split("-").map((v, k) => Number(v) - (k === 1 ? 1 : 0))) / 864e5;
  const todayIso = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(now())); // AAAA-MM-JJ
  const spanOf = (from, to) => {
    const days = Math.round(dayNumber(from) - dayNumber(to));
    const [n, unit] = days < 45 ? [days, "day"] : [Math.max(1, Math.round(days / 30.44)), "month"];
    return { n, unit, text: new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(n) };
  };
  const ago = (date) => {
    const { n, unit } = spanOf(todayIso, date);
    return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-n, unit);
  };

  // Position d'un élément dans le conteneur du câble (en remontant les parents positionnés)
  const offsetIn = (el) => {
    let x = 0, y = 0;
    for (let n = el; n && n !== nightsWrap; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    return { x, y };
  };
  // Un câble posé autrement à chaque visite (côté d'arrivée, boucles), mais stable pendant la visite
  const startSide = Math.random() < 0.5 ? -1 : 1;
  const jitter = passItems.map(() => [Math.random() * 2 - 1, Math.random() * 2 - 1]);
  const f = (v) => v.toFixed(1);
  // Courbe lisse (Catmull-Rom) passant par tous les points : l'allure d'un câble posé, sans angle
  const spline = (p) => {
    let d = `M${f(p[0].x)} ${f(p[0].y)}`;
    for (let k = 0; k < p.length - 1; k++) {
      const a = p[k - 1] || p[k], b = p[k], c = p[k + 1], e = p[k + 2] || c;
      d += `C${f(b.x + (c.x - a.x) / 6)} ${f(b.y + (c.y - a.y) / 6)} ${f(c.x - (e.x - b.x) / 6)} ${f(c.y - (e.y - b.y) / 6)} ${f(c.x)} ${f(c.y)}`;
    }
    return d;
  };
  let geometry = null;
  // Où la fiche vient se poser : dans l'espace libre à droite du titre suivant (lignes mesurées sur le texte
  // lui-même), en coordonnées du conteneur du câble. La fiche pend vers le bas (≈ 30 px au-dessus de son point
  // d'attache, 40 px en dessous). null s'il n'y a nulle part la place.
  const agendaTitle = document.querySelector("#agenda-title > span:last-child");
  const landingOf = (wrapRect, scale, pageRight) => {
    if (!agendaTitle) return null;
    const range = document.createRange();
    range.selectNodeContents(agendaTitle);
    const lines = [];
    for (const r of range.getClientRects()) {
      if (r.width < 2) continue;
      const line = lines.find((l) => Math.abs(l.top - r.top) < r.height / 2);
      if (line) { line.right = Math.max(line.right, r.right); line.bottom = Math.max(line.bottom, r.bottom); }
      else lines.push({ top: r.top, bottom: r.bottom, right: r.right });
    }
    const at = lines.sort((a, b) => a.top - b.top).map((l) => ({
      x: (l.right - wrapRect.left) * scale, top: (l.top - wrapRect.top) * scale, bottom: (l.bottom - wrapRect.top) * scale
    }));
    // La fiche pend juste au-dessus d'une ligne (ses broches descendent jusqu'au haut des lettres), à droite
    // de cette ligne et de toutes celles du dessus, que le câble longe en arrivant ; elle reste dans la page.
    // Retenue : la plus proche du texte (à égalité, la plus basse).
    let best = null;
    at.forEach((line, k) => {
      const above = Math.max(0, ...at.slice(0, k).map((l) => l.x));
      const x = Math.max(line.x + 30, above + 22);
      if (x > pageRight - 20) return;
      if (!best || x <= best.x) best = { x, y: line.top - 22 };
    });
    return best;
  };
  // Place gardée sous le dernier billet pour la fiche XLR quand elle y reste (sinon, sur téléphone, elle mord
  // sur le titre suivant)
  const basePad = parseFloat(getComputedStyle(nightsWrap).paddingBottom) || 0;
  let room = 0;
  const draw = () => {
    const W = nightsWrap.offsetWidth;
    const rect = nightsWrap.getBoundingClientRect();
    const scale = W / rect.width || 1;
    const cs = getComputedStyle(nightsWrap);
    const left = parseFloat(cs.paddingLeft), right = W - parseFloat(cs.paddingRight);
    const pageLeft = -rect.left * scale, pageRight = (document.documentElement.clientWidth - rect.left) * scale;
    const boxes = passItems.map((li) => {
      const ticket = li.querySelector(".ev-pass__ticket");
      const { x, y } = offsetIn(ticket);
      return { x, y, w: ticket.offsetWidth, h: ticket.offsetHeight, isRight: li.classList.contains("is-right") };
    });
    const free = (b) => (b.isRight ? b.x - left : right - (b.x + b.w));
    const wide = boxes.every((b) => free(b) >= 180);
    // Le câble arrive du bord de l'écran, passe derrière chaque billet ; entre deux billets il ressort
    // en boucle (dans l'espace libre sur ordinateur, dans l'interstice sur téléphone), puis se termine
    // par sa fiche XLR, posée sous le dernier billet.
    const pts = [{ x: startSide < 0 ? pageLeft - 40 : pageRight + 40, y: boxes[0].y - 60 }];
    boxes.forEach((b, i) => {
      const [jx, jy] = jitter[i];
      pts.push({ x: b.x + b.w * (0.5 + jx * 0.14), y: b.y + b.h * (0.5 + jy * 0.12) });
      const next = boxes[i + 1];
      if (wide) {
        const out = Math.min(free(b) * (0.5 + jy * 0.12), 190);
        pts.push({ x: b.isRight ? b.x - out : b.x + b.w + out, y: b.y + b.h * (0.86 + jx * 0.06) });
      } else if (next) {
        pts.push({ x: left + (right - left) * (i % 2 ? 0.84 : 0.16) + jx * 14, y: (b.y + b.h + next.y) / 2 });
      }
    });
    const last = boxes[boxes.length - 1];
    // Téléphone et écrans étroits : la fiche se pose à droite du titre suivant. Ordinateur (boucles dans l'espace
    // libre) : elle reste sous le dernier billet, comme avant.
    const landing = wide ? null : landingOf(rect, scale, pageRight);
    let end;
    if (landing) {
      // sous le dernier billet, le câble descend en douceur et se pose à droite du titre, fiche vers le bas
      end = landing;
      const lastBottom = last.y + last.h;
      const before = { x: end.x + 16, y: Math.max(lastBottom + 24, end.y - 64) };
      pts.push({ x: (last.x + last.w * 0.5 + before.x) / 2, y: lastBottom + (before.y - lastBottom) * 0.4 }, before, end);
    } else if (wide) {
      // sortie de la dernière boucle : le câble retombe sous le billet en une courbe douce, la fiche pend vers le bas
      // en revenant un peu vers le billet (pas de crochet)
      const out = pts[pts.length - 1];
      const side = last.isRight ? -1 : 1;
      end = { x: last.x + last.w * (last.isRight ? 0.22 : 0.78), y: last.y + last.h + 56 };
      pts.push({ x: out.x - side * 10, y: last.y + last.h + 22 }, end);
    } else {
      end = { x: last.x + last.w * (last.isRight ? 0.35 : 0.65), y: last.y + last.h + 64 };
      pts.push(end);
    }
    const d = spline(pts);
    const prev = pts[pts.length - 2];
    const angle = (Math.atan2(end.y - prev.y, end.x - prev.x) * 180) / Math.PI;
    // Fiche XLR mâle, orientée dans le prolongement du câble
    const plug =
      `<g class="ev-cable__plug" transform="translate(${f(end.x)} ${f(end.y)}) rotate(${f(angle)})">` +
      `<path class="ev-cable__boot" d="M-30 -4.5L-14 -8.5H-12V8.5H-14L-30 4.5Z"/>` +
      `<rect class="ev-cable__body" x="-12" y="-11" width="38" height="22" rx="4"/>` +
      `<path class="ev-cable__grip" d="M-6 -11V11M-1 -11V11M4 -11V11"/>` +
      `<rect class="ev-cable__latch" x="12" y="-13.5" width="9" height="3" rx="1.5"/>` +
      `<rect class="ev-cable__ring" x="26" y="-10" width="5" height="20" rx="1.5"/>` +
      `<path class="ev-cable__pins" d="M31 -5H40M31 0H40M31 5H40"/></g>`;
    // Les durées : au-dessus de chaque billet, du côté où rien ne les recouvre
    const labels = boxes.map((b, i) => {
      const text = i === 0 ? ago(past[0].date) : t("{d} plus tôt", { d: spanOf(past[i - 1].date, past[i].date).text });
      let atRight = !wide || b.isRight || i === 0; // le premier : « Soirées passées » occupe la gauche
      // L'année posée au-dessus du billet (écrans moyens et téléphones) : la durée va de l'autre côté
      const year = passItems[i].querySelector(".ev-pass__year");
      const yearStyle = year && getComputedStyle(year);
      if (yearStyle?.position === "static") atRight = yearStyle.textAlign !== "right";
      return `<text class="ev-cable__when" x="${f(atRight ? b.x + b.w - 4 : b.x + 4)}" y="${f(b.y - 10)}" text-anchor="${atRight ? "end" : "start"}">${esc(text)}</text>`;
    }).join("");
    const H = end.y + 40;
    // La fiche (jusqu'à ~45 px autour de son point d'arrivée) reste dans la section : marge ajoutée en bas
    // seulement si besoin, sans déplacer les billets (le nouveau tracé retrouve la même valeur)
    const need = landing ? 0 : Math.max(0, Math.ceil(end.y + 48 - (nightsWrap.offsetHeight - room)));
    if (need !== room) {
      room = need;
      nightsWrap.style.paddingBottom = room ? `${basePad + room}px` : "";
    }
    // Fiche sous le dernier billet (ordinateur) : la place qu'elle réserve suffit, la section n'ajoute pas sa
    // marge du bas en plus (sinon un grand vide avant « L'agenda »)
    nightsSection.classList.toggle("is-plug-below", !landing);
    cable.setAttribute("viewBox", `0 0 ${W} ${H}`);
    cable.setAttribute("width", W);
    cable.setAttribute("height", H);
    cable.innerHTML =
      `<defs><linearGradient id="ev-cable-lit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#de5cc4"/><stop offset="1" stop-color="#956aff"/></linearGradient></defs>` +
      `<path class="ev-cable__rim" d="${d}"/><path class="ev-cable__wire" d="${d}"/><path class="ev-cable__glow" d="${d}"/><path class="ev-cable__lit" d="${d}" stroke="url(#ev-cable-lit)"/>` +
      plug + labels + `<circle class="ev-cable__head" r="4" cx="${f(pts[0].x)}" cy="${f(pts[0].y)}"/>`;
    const lit = cable.querySelector(".ev-cable__lit");
    const glow = cable.querySelector(".ev-cable__glow");
    const total = lit.getTotalLength();
    // table longueur → point, pour retrouver où en est le signal au niveau du centre de l'écran
    const samples = [];
    for (let l = 0; l <= total; l += 6) samples.push([l, lit.getPointAtLength(l)]);
    samples.push([total, lit.getPointAtLength(total)]);
    lit.style.strokeDasharray = glow.style.strokeDasharray = `${total} ${total}`;
    // position des lueurs, dans la section (pleine largeur) : chaque lueur reste assez loin des bords pour
    // s'éteindre avant eux (son dégradé est transparent à un tiers de sa hauteur de son centre), plus loin en
    // bas, avant la section suivante
    const top = nightsWrap.offsetTop;
    const height = nightsSection.offsetHeight;
    boxes.forEach((b, i) => {
      const reach = glows[i].offsetHeight * 0.34;
      const y = Math.min(height - reach - 200, Math.max(reach + 20, top + b.y + b.h / 2));
      glows[i].style.top = `${y.toFixed(0)}px`;
    });
    geometry = { lit, glow, total, samples, boxes, end, head: cable.querySelector(".ev-cable__head"), plug: cable.querySelector(".ev-cable__plug") };
    update();
  };

  // Au défilement : le signal suit le centre de l'écran ; le billet le plus proche du centre éclaire
  // la section. Sans animations : câble allumé d'un bout à l'autre, chaque nuit garde sa lumière.
  let active = -1;
  const update = () => {
    if (!geometry) return;
    const { lit, glow, total, samples, boxes, end, head, plug } = geometry;
    if (!motion) {
      lit.style.strokeDashoffset = glow.style.strokeDashoffset = "0";
      head.style.display = "none";
      passItems.forEach((li) => li.classList.add("is-lit"));
      plug.classList.add("is-lit");
      glows.forEach((g) => g.classList.add("is-on"));
      return;
    }
    const rect = nightsWrap.getBoundingClientRect();
    const scale = nightsWrap.offsetWidth / rect.width || 1;
    const target = (innerHeight * 0.55 - rect.top) * scale;
    let k = samples.findIndex(([, p]) => p.y > target);
    if (k === -1) k = samples.length - 1;
    const [len, point] = samples[k];
    lit.style.strokeDashoffset = glow.style.strokeDashoffset = String(total - len);
    head.setAttribute("cx", point.x.toFixed(1));
    head.setAttribute("cy", point.y.toFixed(1));
    head.style.opacity = len > 2 && len < total - 2 ? "1" : "0";
    boxes.forEach((b, i) => passItems[i].classList.toggle("is-lit", target >= b.y + b.h / 2));
    plug.classList.toggle("is-lit", len >= total - 2);
    let best = -1, dist = Infinity;
    boxes.forEach((b, i) => {
      const dd = Math.abs(b.y + b.h / 2 - target);
      if (dd < dist) { dist = dd; best = i; }
    });
    if (dist > (boxes[best]?.h ?? 0) * 1.4) best = -1;
    if (best !== active) {
      active = best;
      glows.forEach((g, i) => g.classList.toggle("is-on", i === best));
    }
  };

  let frame = 0;
  const schedule = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; update(); }); };
  let visible = false;
  // le câble va jusque dans la section de l'agenda (la fiche) : suivi tant que l'une des deux est à l'écran
  const shown = new Set();
  const watch = new IntersectionObserver((entries) => {
    entries.forEach((e) => shown[e.isIntersecting ? "add" : "delete"](e.target));
    visible = shown.size > 0;
    if (visible) schedule();
  });
  [nightsSection, document.getElementById("agenda")].filter(Boolean).forEach((el) => watch.observe(el));
  addEventListener("scroll", () => { if (visible) schedule(); }, { passive: true });
  let redraw = 0;
  const redrawSoon = () => { cancelAnimationFrame(redraw); redraw = requestAnimationFrame(draw); };
  const resized = new ResizeObserver(redrawSoon);
  [nightsWrap, agendaTitle].filter(Boolean).forEach((el) => resized.observe(el));
  document.fonts?.ready.then(redrawSoon);
  draw();
}

/* ---------- Reflet holographique (souris seulement, animations autorisées) ----------
   La position du pointeur sur un billet (--mx, --my, de 0 à 1) incline légèrement le billet et
   déplace un éclat irisé sur le papier, comme la feuille de sécurité d'un vrai billet (CSS). */
if (motion && finePointer) {
  const foilRoot = document.querySelector(".ev-nights");
  foilRoot?.addEventListener("pointermove", (e) => {
    const el = e.target.closest(".ev-pass__ticket, .ev-ticket, .ev-printer__machine");
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)).toFixed(3));
    el.style.setProperty("--my", Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)).toFixed(3));
  }, { passive: true });
}

/* ---------- Reflet holographique : un seul éclat pour tout le billet ----------
   Chaque morceau du billet (papier, souche ; au toucher aussi le visuel) dessine l'éclat à l'échelle du billet
   entier (css : --foil-x/-y, position du morceau dans le billet, --foil-w/-h, taille du billet), pour que la
   feuille irisée traverse les pointillés sans décalage. Mesuré seulement quand un billet change de taille. Sans script : chaque morceau a son propre éclat. */
{
  const pieces = ".ev-pass__art, .ev-pass__paper, .ev-pass__stub, .ev-ticket__flyer, .ev-ticket__main, .ev-ticket__stub";
  const fitFoil = (ticket) => {
    const w = ticket.offsetWidth, h = ticket.offsetHeight;
    ticket.querySelectorAll(pieces).forEach((el) => {
      el.style.setProperty("--foil-x", `${el.offsetLeft}px`);
      el.style.setProperty("--foil-y", `${el.offsetTop}px`);
      el.style.setProperty("--foil-w", `${w}px`);
      el.style.setProperty("--foil-h", `${h}px`);
    });
  };
  const foilSize = new ResizeObserver((entries) => entries.forEach((e) => fitFoil(e.target)));
  document.querySelectorAll(".ev-pass__ticket, .ev-ticket").forEach((el) => foilSize.observe(el));
}

/* ---------- Le son des nuits (facultatif : extraits saisis dans le CMS) ----------
   Sans aucun extrait publié (ev.audio, js/data/events.js), rien n'est ajouté : la page reste telle quelle.
   Sinon : un bouton « Écouter un extrait » sur le billet de chaque soirée qui en a un (clavier, tactile),
   et, à la souris, un interrupteur « Son au survol », coupé par défaut, qui fait entendre l'extrait d'un
   billet tant qu'il est survolé. Un seul lecteur pour toute la page ; fondu à l'entrée et à la sortie ;
   arrêt quand l'onglet est masqué. Animations autorisées : la forme d'onde du billet suit le son. */
const audioOf = new Map(past.filter((ev) => ev.audio).map((ev) => [ev.slug, ev]));
if (audioOf.size) {
  const player = new Audio();
  player.preload = "none";
  let graph = null; // { ctx, gain, analyser, data } : créé au premier geste (exigence des navigateurs)
  let current = null; // { slug, li, fromHover }
  let hoverOn = false;
  let frame = 0;
  let fadeTimer = 0;

  const makeGraph = () => {
    if (graph !== null) return;
    graph = false;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(player);
      const gain = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.7;
      source.connect(gain).connect(analyser).connect(ctx.destination);
      graph = { ctx, gain, analyser, data: new Uint8Array(analyser.frequencyBinCount) };
    } catch { graph = false; }
  };
  // Volume : par le gain quand il existe (iOS ignore audio.volume), sinon par l'élément
  const setLevel = (to, seconds) => {
    if (graph) {
      const g = graph.gain.gain, at = graph.ctx.currentTime;
      g.cancelScheduledValues(at);
      g.setValueAtTime(g.value, at);
      g.linearRampToValueAtTime(to, at + seconds);
    } else player.volume = to;
  };

  const bars = (li) => li.querySelectorAll(".ev-pass__wave i");
  const meter = () => {
    frame = 0;
    if (!current || !graph || !motion) return;
    graph.analyser.getByteFrequencyData(graph.data);
    const list = bars(current.li), n = list.length, bins = graph.data.length * 0.7;
    list.forEach((bar, k) => {
      const v = graph.data[Math.floor((k / n) * bins)] / 255;
      bar.style.setProperty("--live", (0.25 + v * 1.05).toFixed(2));
    });
    frame = requestAnimationFrame(meter);
  };

  const mark = (li, on) => {
    li.classList.toggle("is-playing", on);
    li.querySelector(".ev-listen")?.setAttribute("aria-pressed", String(on));
    if (!on) bars(li).forEach((bar) => bar.style.removeProperty("--live"));
  };

  const stop = (fade = true) => {
    if (!current) return;
    const was = current;
    current = null;
    mark(was.li, false);
    cancelAnimationFrame(frame);
    clearTimeout(fadeTimer);
    if (!fade) { player.pause(); return; }
    setLevel(0, 0.25);
    fadeTimer = setTimeout(() => { if (!current) player.pause(); }, 260);
  };

  const play = (slug, fromHover) => {
    const ev = audioOf.get(slug);
    const li = pastRoot.querySelector(`.ev-pass[data-audio="${CSS.escape(slug)}"]`);
    if (!ev || !li || current?.slug === slug) return;
    stop(false);
    makeGraph();
    graph?.ctx.resume?.();
    clearTimeout(fadeTimer);
    current = { slug, li, fromHover };
    if (player.getAttribute("src") !== ev.audio) player.src = ev.audio;
    player.currentTime = 0;
    setLevel(0, 0);
    mark(li, true);
    player.play().then(() => {
      if (current?.slug !== slug) return;
      setLevel(1, fromHover ? 0.6 : 0.25);
      if (graph && motion && !frame) frame = requestAnimationFrame(meter);
    }).catch(() => { if (current?.slug === slug) stop(false); });
  };

  player.addEventListener("ended", () => stop(false));
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(false); });

  pastRoot.addEventListener("click", (e) => {
    const btn = e.target.closest(".ev-listen");
    if (!btn) return;
    const slug = btn.dataset.listen;
    if (current?.slug === slug) { stop(); return; }
    play(slug, false);
    trackEvent("Écouter un extrait", audioOf.get(slug));
  });

  // Souris : l'interrupteur « Son au survol », à côté de « Soirées passées »
  if (finePointer) {
    const label = document.getElementById("past-title");
    const row = document.createElement("div");
    row.className = "ev-flow-row";
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "ev-sound";
    toggle.setAttribute("aria-pressed", "false");
    toggle.title = "Survolez un billet pour entendre un extrait de la soirée";
    toggle.innerHTML = `<span class="ev-sound__icon" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span>Son au survol</span>`;
    label.before(row);
    row.append(label, toggle);
    toggle.addEventListener("click", () => {
      hoverOn = !hoverOn;
      toggle.setAttribute("aria-pressed", String(hoverOn));
      // Le clic débloque la lecture pour les survols suivants (règles de lecture automatique)
      makeGraph();
      graph?.ctx.resume?.();
      if (!hoverOn && current?.fromHover) stop();
      track(hoverOn ? "Son au survol · activé" : "Son au survol · coupé");
    });
    pastRoot.addEventListener("pointerover", (e) => {
      if (!hoverOn || e.pointerType !== "mouse") return;
      const li = e.target.closest(".ev-pass.has-audio");
      if (li && !li.contains(e.relatedTarget)) play(li.dataset.audio, true);
    });
    pastRoot.addEventListener("pointerout", (e) => {
      const li = e.target.closest(".ev-pass.has-audio");
      if (li && current?.li === li && current.fromHover && !li.contains(e.relatedTarget)) stop();
    });
  }
}

/* ---------- Transition vers la fiche : le billet cliqué devient l'en-tête de la fiche ----------
   Transition entre pages du navigateur (@view-transition, events-list.css et event-page.css) : le billet
   et son titre reçoivent les noms que porte l'en-tête de la fiche (ev-ticket, ev-title), seulement le
   temps de la transition. Au retour, même chose pour le billet de la soirée quittée. Navigateurs sans
   cette fonction : changement de page habituel. */
const ticketFor = (url) => {
  if (!url) return null;
  const target = new URL(url, location.href);
  const link = [...document.querySelectorAll(".ev-pass__title a, .ev-ticket__title a")]
    .find((a) => a.href.split("#")[0] === target.href.split("#")[0]);
  const ticket = link?.closest(".ev-pass__ticket, .ev-ticket");
  return ticket ? { ticket, title: link.closest("h3") } : null;
};
const nameTicket = (found, transition) => {
  if (!found || !transition) return;
  found.ticket.style.viewTransitionName = "ev-ticket";
  found.title.style.viewTransitionName = "ev-title";
  transition.finished.finally(() => {
    found.ticket.style.viewTransitionName = "";
    found.title.style.viewTransitionName = "";
  });
};
addEventListener("pageswap", (e) => {
  if (e.viewTransition) nameTicket(ticketFor(e.activation?.entry?.url), e.viewTransition);
});
addEventListener("pagereveal", (e) => {
  if (e.viewTransition) nameTicket(ticketFor(navigation?.activation?.from?.url), e.viewTransition);
});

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
    // photo glissée devant le nom au survol : à la souris seulement (au toucher, elle serait téléchargée pour rien)
    const photo = artistPhoto(artist.name);
    const style = `--o:${Math.max(0.38, 1 - distance * 0.17).toFixed(2)};--dy:${Math.round((rand() - 0.5) * 10)}px;--i:${order.indexOf(word)}`;
    // le point qui suit reste collé au nom : jamais de « · » en début de ligne
    return `<span class="ev-credits__name is-t${tier(artist.sets.length)}" style="${style}">${photo && finePointer ? `<img src="${esc(photo)}" alt="" loading="lazy" decoding="async" />` : ""}${esc(artist.name)}${word.last ? "" : `<i>·</i>`}</span>`;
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
