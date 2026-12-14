/**
 * Fiche d'une soirée : construit tout le contenu visible de #event-detail depuis js/data/events.js.
 * Les fiches evenement-<slug>.html sont des copies du modèle evenement.html générées par
 * tools/event-pages.mjs (tools/lib/event-page.mjs) : titre, aperçus sociaux et JSON-LD y sont écrits en
 * dur pour les robots, le slug sur <body data-slug>. Ce script réécrit titre et description dans la langue
 * de la page et construit le reste. L'aperçu du CMS sert la même page.
 *
 * Mise en page « la page, c'est la nuit » (css/components/event-page.css) : faire défiler la fiche, c'est
 * traverser la soirée de l'ouverture à la fermeture (le ciel change de couleur).
 * Le décor commun, « la salle » (setupRoom) : sous l'en-tête, le rig d'un festival (poutre, line arrays,
 * lyres) dont les deux émetteurs laser éclairent « La soirée » ; sous le line-up, une machine à fumée
 * accrochée au bord droit de l'écran, dont le panache monte à travers le line-up et « La soirée » ; plus bas, des
 * rayons venus des murs visent les billets ; ailleurs, la nuit étoilée. La foule en contre-jour sépare les
 * infos pratiques de la suite.
 *   en-tête plein écran : la photo sous les faisceaux, le nom en très grand (rempli par la photo), quand et
 *     où sur une ligne d'affiche, puis la forme d'onde de la nuit (un segment par set, heure et DJ) ;
 *   01 La soirée : accroche, texte, chiffres de la nuit composés comme une affiche ; les photos sortent de
 *     la brume (bords fondus, double exposition), crédit à la verticale ; extrait audio ;
 *   02 Line-up : le programme de la nuit, set par set (heure, fil de lumière, nom, durée, style) ;
 *   La nuit en images (soirée passée avec album) ; 03 Billets ; 04 Y aller (C'était ici) : le plan fondu
 *   dans la page ; 05 Infos pratiques (un seul texte) ; Et ensuite : la prochaine soirée, puis le lecteur
 *   des soirées avec le lien vers toutes les soirées (précédés de la foule).
 * Couleurs d'ambiance tirées du flyer (--fx-a, --fx-b). Animations seulement si le visiteur les accepte.
 */
import { EVENTS, EVENT_REDIRECTS } from "../data/events.js";
import { GALLERY } from "../data/galerie.js";
import { TEASER } from "../data/teaser.js";
import { splitB2B, artistsOf, artistUrl, artistPhoto, slotStyle, visibleLineup } from "../components/artists.js";
import { photoCredit as creditOf } from "../components/photo-credit.js";
import { SITE } from "../data/site.js";
import { formatDate, formatTime, readParam, eventStatus, safeUrl, trackEvent, eventPath, albumPath, seeded } from "./helpers.js";
import { t, tr, plural, locale, lang } from "../i18n/i18n.js";
import { downloadICS, eventRange, googleCalendarUrl } from "./ics.js";
import { eventStats } from "../components/event-stats.js";
import { eventPreview } from "../components/event-preview.js";
import { sortedTickets, ticketState, formatPrice, priceSummary, ticketingUrl, parisToday } from "../components/tickets.js";

// Fiche statique (evenement-….html) : le slug est écrit sur <body data-slug>.
// Ancienne adresse evenement.html?slug=… (liens déjà partagés) : on passe sur la fiche statique.
// Ancienne adresse d'une soirée renommée dans le CMS (EVENT_REDIRECTS) : même redirection.
const legacySlug = !document.body.dataset.slug && readParam("slug");
const legacyTarget = legacySlug && (EVENTS.some((event) => event.slug === legacySlug) ? legacySlug : EVENT_REDIRECTS[legacySlug]);
if (legacyTarget && EVENTS.some((event) => event.slug === legacyTarget)) {
  const params = new URLSearchParams(location.search);
  params.delete("slug");
  // Adresse relative à la page (et non à <base>) : de/evenement.html?slug=… reste en allemand.
  location.replace(new URL(eventPath(legacyTarget), location.href) + (params.size ? `?${params}` : "") + location.hash);
}

const motion = matchMedia("(prefers-reduced-motion: no-preference)").matches;

// Arrivée depuis un billet de la page Événements (transition entre pages) : le billet devient l'en-tête,
// le nom ne rejoue pas en plus son entrée.
addEventListener("pagereveal", (event) => {
  if (event.viewTransition) document.documentElement.classList.add("fs-via-ticket");
});

/* ---------- Heure de référence ----------
   Aperçu de test, sur un serveur local uniquement (Live Server, npm start) : ?maintenant=2026-11-28T23:40
   (heure de Paris) affiche la fiche comme à ce moment-là (compte à rebours, soirée en cours, billetterie),
   et l'heure avance ensuite normalement. Même paramètre que la page Événements. En ligne : l'heure réelle. */
const simulated = (() => {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return null;
  const value = new URLSearchParams(location.search).get("maintenant");
  if (!value || !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(value)) return null;
  const [date, time = "12:00"] = value.split("T");
  const hour = time.replace(":", "h");
  const at = eventRange({ date, time: `${hour} – ${hour}` })?.start.getTime();
  return at == null ? null : at - Date.now();
})();
const now = () => Date.now() + (simulated || 0);
const isLiveAt = (ev, at = now()) => {
  const range = !ev.cancelled && eventRange(ev);
  return Boolean(range) && at >= range.start.getTime() && at < range.end.getTime();
};

const root = document.getElementById("event-detail");
const ev = EVENTS.find((event) => event.slug === (document.body.dataset.slug || legacyTarget));

const escapeHTML = (value = "") =>
  String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
// Adresse complète d'une image pour une variable CSS (une url() relative serait résolue depuis le fichier CSS).
// Résolue depuis <base> : les pages de/ et en/ utilisent les mêmes images que les pages françaises.
const cssUrl = (src) => `url('${new URL(src, document.baseURI).href.replace(/['()\\]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}')`;

const timeToMinutes = (value = "") => {
  const match = value.match(/(\d{1,2})h(\d{2})/i);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

// Petit logo Instagram blanc + main « clic » collés au nom, pour montrer qu'on peut appuyer dessus.
const IG_HINT = `<span class="lineup-row__ig" aria-hidden="true">`
  + `<svg class="lineup-row__ig-logo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>`
  + `<svg class="lineup-row__ig-tap" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M12 10.5V9a1.5 1.5 0 0 1 3 0v2"/><path d="M15 10.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.2a5 5 0 0 1-3.9-1.9L4.6 16a1.6 1.6 0 0 1 2.4-2.1L9 15.5"/></svg>`
  + `</span>`;
// Photos de profil du cercle (js/data/artistes-photos.js) : une par artiste, un deuxième cercle pour un B2B.
const artistPhotos = (artist) => artistsOf(artist.name).map(artistPhoto).filter(Boolean);
/* Nom d'artiste -> lien Instagram (js/data/artistes.js). Un B2B donne un lien par artiste. */
const artistName = (name, contest = false) =>
  contest
    ? `<button type="button" class="lineup-row__contest js-contest" aria-haspopup="dialog">${escapeHTML(name)}<span class="lineup-row__contest-hint" aria-hidden="true">?</span></button>`
    : splitB2B(name)
    .map((part, i) => {
      const url = i % 2 ? null : artistUrl(part);
      return url
        ? `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHTML(t("{name} sur Instagram", { name: part }))}">${escapeHTML(part)}${IG_HINT}</a>`
        : escapeHTML(part);
    })
    .join("");

// Ordre chronologique des passages dans la nuit : une heure antérieure au début de la soirée est le
// lendemain (+24 h : « 1h00 » après « 22h00 »). Passages sans horaire à la fin, dans l'ordre de saisie.
const orderedLineup = (lineup = [], eventStart = "") => {
  const start = timeToMinutes(eventStart) ?? 0;
  return lineup
    .map((artist, index) => ({ ...artist, _index: index }))
    .sort((a, b) => {
      const aTime = timeToMinutes(a.time);
      const bTime = timeToMinutes(b.time);
      if (aTime === null && bTime === null) return a._index - b._index;
      if (aTime === null) return 1;
      if (bTime === null) return -1;
      const aRel = aTime < start ? aTime + 1440 : aTime;
      const bRel = bTime < start ? bTime + 1440 : bTime;
      return aRel - bRel;
    });
};

// Heure et minute à Paris d'un instant
const parisHM = (ms) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "numeric", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(ms)).map((part) => [part.type, part.value]));
  return { h: Number(p.hour), m: Number(p.minute) };
};
// Heure de Paris d'un instant, dans le format de la page (« 1h45 », « 1:45 »)
const hourLabel = (ms) => {
  const { h, m } = parisHM(ms);
  return formatTime(`${h}h${String(m).padStart(2, "0")}`);
};
// Date courte : « 28.11.26 »
const shortDate = (event) => {
  const [y, m, d] = event.date.split("-");
  return event.datePrecision === "month" ? `${m}.${y}` : `${d}.${m}.${y.slice(2)}`;
};
const cityOf = (event) => String(event.place || "").split(",").pop().trim();
// Numéro de la soirée dans l'histoire de TND (la plus ancienne = 001), comme ses billets sur la page Événements.
const chrono = [...EVENTS].sort((a, b) => a.date.localeCompare(b.date));
const serialOf = (event) => String(chrono.indexOf(event) + 1).padStart(3, "0");
// Nombre à la française (« 7,5 ») ou à l'anglaise (« 7.5 »)
const decimal = (n) => String(n).replace(".", lang === "en" ? "." : ",");

/* Le nom en très grand, découpé en lignes. Renvoie l'indice du mot qui commence chaque ligne et le nombre de
   signes de la plus longue (pour régler la taille). Au plus `max` signes par ligne (plus si un mot est plus
   long) et au plus `maxLines` lignes : au-delà, le plafond monte. Ordinateur (`balanced` faux) : lignes
   remplies de gauche à droite (« ICE BOILER / V2 »). Téléphone : même nombre de lignes, mais réparties au plus
   égal, pour ne jamais laisser un petit mot seul sur sa ligne (« FÊTE / DE LA / MUSIQUE »). */
const titleBreaks = (words, max, maxLines, balanced = false) => {
  const len = (from, to) => [...words.slice(from, to).join(" ")].length;
  let cap = Math.max(max, ...words.map((word) => [...word].length));
  const fill = (c) => {
    const starts = [0];
    words.forEach((_, k) => { if (k && len(starts.at(-1), k + 1) > c) starts.push(k); });
    return starts;
  };
  let starts = fill(cap);
  while (starts.length > maxLines) starts = fill(++cap);
  if (balanced && starts.length > 1) {
    // Toutes les coupures possibles en autant de lignes (peu de mots) : la plus longue ligne la plus courte,
    // puis les longueurs les plus proches.
    let best = null;
    const tryFrom = (from, left, acc) => {
      if (left === 1) {
        const cut = [...acc, from];
        const lens = cut.map((start, i) => len(start, cut[i + 1] ?? words.length));
        const score = [Math.max(...lens), lens.reduce((sum, l) => sum + (Math.max(...lens) - l) ** 2, 0)];
        if (!best || score[0] < best.score[0] || (score[0] === best.score[0] && score[1] < best.score[1])) best = { cut, score };
        return;
      }
      for (let k = from + 1; k <= words.length - left + 1; k++) tryFrom(k, left - 1, [...acc, from]);
    };
    tryFrom(0, starts.length, []);
    starts = best.cut;
  }
  return { starts, longest: Math.max(...starts.map((start, i) => len(start, starts[i + 1] ?? words.length))) };
};

if (!root) {
  console.error('TND : conteneur "#event-detail" introuvable.');
} else if (!ev) {
  root.innerHTML = `
    <section class="event-not-found">
      <p class="event-eyebrow">TND / ARCHIVES</p>
      <h1>Événement introuvable<span>.</span></h1>
      <p>Cette page n'existe pas ou n'est plus disponible.</p>
      <a class="btn btn-line" href="evenements.html">Retour aux événements</a>
    </section>
  `;
} else {
  renderEvent(ev);
}
// Fiche construite : fin du repli des navigateurs qui ignorent blocking="render" (css/components/event-page.css).
document.getElementById("main")?.classList.add("is-ready");

function renderEvent(ev) {
  const status = simulated == null ? eventStatus(ev) : eventStatus(ev, now());
  const upcoming = status === "a-venir" && !ev.cancelled;
  const range = eventRange(ev);
  const live = isLiveAt(ev);
  // Billetterie réellement ouverte : même règle que le header, le menu, l'accueil et la liste des événements.
  const openTicketUrl = ticketingUrl(ev, now());
  const ticketUrl = ev.cancelled ? "" : safeUrl(ev.ticketUrl);
  const state = ev.cancelled ? "cancelled" : live ? "live" : upcoming ? "upcoming" : "past";

  /* ---------- Titre et aperçus dans la langue de la page ----------
     Mêmes règles que la page générée (tools/lib/event-page.mjs, tools/langues.mjs) : ceux saisis dans le CMS
     (Référencement), sinon l'aperçu factuel de event-preview.js. JSON-LD : écrit dans la page par event-pages.mjs. */
  const preview = eventPreview(ev, { tr, locale, time: formatTime });
  const pageTitle = ev.seo?.title || `${ev.title} — Tekno Never Dies`;
  const shareTitle = ev.seo?.title || preview.title;
  const summary = ev.seo?.description ? tr(ev.seo.description) : preview.description;
  const visual = ev.flyer || ev.cover;
  const flyerAlt = ev.flyerAlt ? tr(ev.flyerAlt) : t("Flyer de {title}", { title: ev.title });
  document.title = pageTitle;
  const setMeta = (selector, value) => document.head.querySelector(selector)?.setAttribute("content", value);
  setMeta('meta[name="description"]', summary);
  setMeta('meta[property="og:title"]', shareTitle);
  setMeta('meta[property="og:description"]', summary);
  setMeta('meta[name="twitter:title"]', shareTitle);
  setMeta('meta[name="twitter:description"]', summary);
  if (visual) {
    const visualUrl = new URL(visual, SITE.url).href;
    setMeta('meta[property="og:image"]', visualUrl);
    setMeta('meta[name="twitter:image"]', visualUrl);
    setMeta('meta[property="og:image:alt"]', flyerAlt);
    document.head.querySelectorAll('meta[property="og:image:width"], meta[property="og:image:height"]').forEach((m) => m.remove());
  }

  /* ---------- Données communes ---------- */
  const [placeName, ...placeRest] = (ev.place || "").split(",").map((part) => part.trim()).filter(Boolean);
  const town = placeRest.at(-1) || placeName || "";
  const venueName = placeRest.length ? placeName : "";
  const street = placeRest.length > 1 ? placeRest.slice(0, -1).join(", ") : "";
  const { hours, djs, crowd } = eventStats(ev);
  const lineup = orderedLineup(visibleLineup(ev), ev.time);
  const about = ev.about || {};
  const year = ev.date.slice(0, 4);
  // La nuit (début → fin) et la place de chaque set : bandeau de l'en-tête, cadran et cartes du line-up.
  const night = range && range.end > range.start ? range : null;
  const slots = lineup.map((artist) => (night && artist.time ? eventRange(ev, artist.time) : null));
  const timed = lineup.length > 0 && slots.every((slot, i) => slot && slot.end > slot.start && (i === 0 || slot.start >= slots[i - 1].start));
  const nightSpan = night ? night.end - night.start : 0;
  const share = (slot) => ({
    from: Math.max(0, (slot.start - night.start) / nightSpan),
    to: Math.min(1, (slot.end - night.start) / nightSpan)
  });
  // Album de la soirée (js/data/galerie.js) : une planche de cinq photos dès qu'il en a assez, sinon un lien.
  const album = ev.gallerySlug ? GALLERY.flatMap((y) => y.events).find((a) => a.eventSlug === ev.gallerySlug) : null;
  const albumPhotos = album ? (() => {
    const list = album.photos.map((p) => (typeof p === "string" ? { src: p } : p));
    const cover = list[(album.cover || 1) - 1] || list[0];
    const step = Math.max(1, Math.floor(list.length / 5));
    const picks = [cover, ...Array.from({ length: 6 }, (_, k) => list[(k + 1) * step]).filter((p) => p && p !== cover)];
    return picks.slice(0, 5);
  })() : [];
  const showAlbum = albumPhotos.length === 5;

  // Titre de section : un numéro cerclé, une petite ligne, puis le titre en grand
  let sectionIndex = 0;
  const sectionHead = (id, kicker, title) => `
      <header class="fs-head">
        <p class="fs-kick"><span class="fs-kick__num" aria-hidden="true" translate="no">${String(++sectionIndex).padStart(2, "0")}</span><span>${kicker}</span></p>
        <h2 id="${id}">${title}<span class="event-title__dot">.</span></h2>
      </header>`;

  /* =====================================================================
     En-tête plein écran : la photo sous les faisceaux, le nom en très grand (rempli par la photo), les infos
     écrites comme sur une affiche, puis la forme d'onde de la nuit (un segment par set)
     ===================================================================== */
  const daysLeft = range ? Math.ceil((range.start.getTime() - now()) / 864e5) : null;
  const statusLabel = tr({ cancelled: "Soirée annulée", live: "Soirée en cours", upcoming: "Prochaine soirée", past: "Soirée passée" }[state]);
  const statusLine = `
      <p class="fs-status is-${state}">
        <span class="fs-status__led" aria-hidden="true"></span>
        <span class="fs-status__label">${escapeHTML(statusLabel)}</span>
        <span class="fs-status__count" translate="no">${state === "upcoming" && daysLeft > 1 ? escapeHTML(lang === "fr" ? `J-${daysLeft}` : t("{n} jours", { n: daysLeft })) : `N° ${serialOf(ev)}<span class="fs-status__year"> · ${escapeHTML(year)}</span>`}</span>
      </p>`;

  const longDate = (() => {
    const [y, m, d] = ev.date.split("-").map(Number);
    const options = ev.datePrecision === "month" ? { month: "long", year: "numeric" } : { weekday: "long", day: "numeric", month: "long", year: "numeric" };
    const text = new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
    return text.charAt(0).toUpperCase() + text.slice(1);
  })();
  const priceText = priceSummary(ev);
  // Première impression : seulement quand et où, sur une ligne d'affiche (date · salle et ville · horaires).
  // Le prix est dans les billets, l'âge dans les infos pratiques, l'adresse dans « Y aller ».
  const whenParts = [
    `<span class="fs-when__date">${escapeHTML(longDate)}</span>`,
    `<span translate="no">${escapeHTML(ev.place ? [venueName, town].filter(Boolean).join(", ") : tr("Lieu à confirmer"))}</span>`,
    ev.time ? `<span>${escapeHTML(formatTime(ev.time))}</span>` : ""
  ].filter(Boolean);
  const whenLine = `
        <p class="fs-when">${whenParts.join(`<i aria-hidden="true"></i>`)}</p>
        ${upcoming && ev.doors ? `<p class="fs-when__doors">${escapeHTML(t("Ouverture des portes : {time}", { time: formatTime(ev.doors) }))}</p>` : ""}`;

  const genres = ev.genres?.length
    ? `<ul class="fs-genres" aria-label="${escapeHTML(tr("Styles musicaux"))}" translate="no">${ev.genres.map((genre) => `<li>${escapeHTML(genre)}</li>`).join("")}</ul>`
    : "";

  // Compte à rebours jusqu'au début (soirée à venir, date précise), « ON AIR » pendant la soirée.
  const clockContent = state === "upcoming" && range && ev.datePrecision !== "month"
    ? `<div class="fs-clock" role="timer" aria-label="${escapeHTML(tr("Compte à rebours jusqu'au début de la soirée"))}">
        <span class="fs-clock__label">${escapeHTML(tr("Début dans"))}</span>
        <span class="fs-clock__digits" translate="no">${[["d", "jours"], ["h", "heures"], ["m", "min"], ["s", "s"]].map(([unit, label]) =>
          `<span class="fs-clock__cell"><b data-unit="${unit}">00</b><small>${escapeHTML(tr(label))}</small></span>`).join("")}</span>
      </div>`
    : state === "live"
    ? `<a class="fs-onair" href="#lineup-title">
        <span class="fs-onair__sign" translate="no">ON AIR</span>
        <span class="fs-onair__now"><small>${escapeHTML(tr("En ce moment"))}</small><b class="fs-onair__name" translate="no"></b></span>
      </a>`
    : "";

  // Itinéraire (soirées à venir) : ouvre l'appli GPS du téléphone sur l'adresse de la salle.
  const destination = encodeURIComponent(ev.place || "");
  // Waze : la recherche texte (q=) peut retenir une rue homonyme d'un village voisin (ICE BOILER v2 envoyé
  // à Mothern au lieu de Munchhausen) ; avec une adresse exacte connue, on lui donne les coordonnées de la salle.
  const hasCoords = ev.venue && ev.venue.precise !== false && Number.isFinite(ev.venue.lat) && Number.isFinite(ev.venue.lon);
  const wazeTarget = hasCoords ? `ll=${ev.venue.lat},${ev.venue.lon}` : `q=${destination}`;
  const routes = ev.place && upcoming
    ? [
        ["Waze", `https://waze.com/ul?${wazeTarget}&navigate=yes`],
        ["Google Maps", `https://www.google.com/maps/dir/?api=1&destination=${destination}`],
        ...(/iPhone|iPad|Macintosh/.test(navigator.userAgent) ? [["Plans", `https://maps.apple.com/?daddr=${destination}`]] : [])
      ]
    : [];

  // Boutons du haut : l'action principale d'abord (billetterie ouverte ; pendant la soirée, le line-up en
  // direct ; les photos d'une soirée passée). « Ajouter à l'agenda » n'a plus de sens une fois la soirée commencée.
  const mainAction = openTicketUrl
    ? `<a class="btn btn-solid event-main-action" href="${escapeHTML(openTicketUrl)}" target="_blank" rel="noopener">Prendre ma place ↗</a>`
    : live && lineup.length ? `<a class="btn btn-solid event-main-action" href="#lineup-title">Voir le line-up en direct</a>`
    : ev.gallerySlug ? `<a class="btn btn-solid event-main-action" href="${escapeHTML(albumPath(ev.gallerySlug))}">Voir les photos ↗</a>` : "";
  // Téléphone : les boutons secondaires tiennent sur une ligne, chacun avec son icône ; « Ajouter à l'agenda »
  // s'y affiche « Agenda » (le libellé complet reste celui lu par les lecteurs d'écran).
  const icon = (paths) => `<svg class="fs-actions__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths}</svg>`;
  const heroActions = `
      <div class="fs-actions">
        ${mainAction}
        ${upcoming && !live ? `<button type="button" class="btn btn-hero-line" id="add-to-calendar">${icon('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>')}<span class="fs-actions__long">Ajouter à l'agenda</span><span class="fs-actions__short" aria-hidden="true">Agenda</span></button>` : ""}
        ${ev.venue ? `<a class="btn btn-hero-line" href="#access-title">${icon('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>')}<span>${upcoming ? "Y aller" : "Le lieu"}</span></a>` : ""}
        <button type="button" class="btn btn-hero-line js-share">${icon('<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 13v6.5h14V13"/>')}<span>Partager</span></button>
      </div>`;

  /* La forme d'onde de la nuit : de l'ouverture à la fermeture, une barre par tranche de temps ; chaque set
     a sa couleur et sa largeur réelle, son heure de début et le nom du ou de la DJ dessous. L'énergie monte au fil de la nuit. */
  const waveRand = seeded(`${ev.slug}-night`);
  const BARS = 96;
  const segments = timed ? slots.map(share) : [];
  const waveBars = Array.from({ length: BARS }, (_, k) => {
    const x = (k + 0.5) / BARS;
    const set = segments.findIndex((seg) => x >= seg.from && x < seg.to);
    const energy = 0.3 + 0.45 * Math.pow(Math.sin(Math.min(1, x * 1.15) * Math.PI * 0.62), 1.4) + waveRand() * 0.32;
    const t = segments.length > 1 && set >= 0 ? set / (segments.length - 1) : x;
    return `<i style="--h:${Math.min(1, energy).toFixed(2)};--t:${t.toFixed(2)};--k:${k}"${timed && set < 0 ? ` class="is-gap"` : ""}></i>`;
  }).join("");
  const nightWave = night
    ? `<div class="fs-night" aria-hidden="true" translate="no">
        <div class="fs-night__wave">${waveBars}<span class="fs-night__head" hidden></span></div>
        <div class="fs-night__sets">${timed
          ? lineup.map((artist, i) => {
              const { from, to } = segments[i];
              return `<span class="fs-night__set" style="--from:${from.toFixed(3)};--to:${to.toFixed(3)};--t:${segments.length > 1 ? (i / (segments.length - 1)).toFixed(2) : 0}"><b>${escapeHTML(hourLabel(slots[i].start.getTime()))}</b><span>${escapeHTML(artist.name || "?")}</span></span>`;
            }).join("")
          : ""}</div>
        <div class="fs-night__ends"><span>${escapeHTML(hourLabel(night.start.getTime()))}</span><span class="fs-night__cue">${escapeHTML(tr("La nuit"))}<i aria-hidden="true"></i></span><span>${escapeHTML(hourLabel(night.end.getTime()))}</span></div>
      </div>`
    : "";

  // Le nom en très grand : les premiers mots remplis par la photo de la soirée, le dernier en dégradé. Deux
  // découpages : ordinateur (lignes d'une dizaine de signes) et téléphone (lignes plus courtes, équilibrées) ;
  // chaque retour à la ligne n'est affiché que pour le sien (css : .fs-br--d, .fs-br--m).
  const titleWords = String(ev.title).trim().split(/\s+/).filter(Boolean);
  const wide = titleBreaks(titleWords, 10, 3);
  const narrow = titleBreaks(titleWords, 7, 4, true);
  // Largeur en signes de la plus longue ligne, point final compris (taille du nom : css)
  const longest = wide.longest + 0.6;
  const longestNarrow = narrow.longest + 0.6;
  const titleHTML = titleWords.map((word, k) => {
    const last = k === titleWords.length - 1;
    const breaks = [wide.starts.includes(k) && "fs-br--d", narrow.starts.includes(k) && "fs-br--m"].filter(Boolean);
    return `${k ? " " : ""}${k && breaks.length ? `<br class="${breaks.join(" ")}" />` : ""}<span class="fs-w${last ? " fs-w--grad" : ""}" style="--i:${k}"><span>${escapeHTML(word)}${last ? `<span class="event-title__dot">.</span>` : ""}</span></span>`;
  }).join("");
  const heroCover = ev.cover || ev.flyer;
  const sideText = ["TEKNO NEVER DIES", `N° ${serialOf(ev)}`, cityOf(ev), shortDate(ev)].filter(Boolean).join("  —  ");
  const hero = `
    <section class="event-hero fs-hero is-${state}${heroCover ? " has-cover" : ""}" aria-labelledby="event-title"${heroCover ? ` style="--event-cover:${escapeHTML(cssUrl(heroCover))}"` : ""}>
      <div class="fs-hero__stage" aria-hidden="true">
        <span class="fs-hero__photo"></span>
        <span class="fs-beam"></span><span class="fs-beam"></span><span class="fs-beam"></span><span class="fs-beam"></span>
        <span class="fs-hero__haze"></span>
      </div>
      <p class="fs-hero__side" aria-hidden="true" translate="no">${escapeHTML(sideText.toUpperCase())}</p>
      <span class="fs-hero__probe" aria-hidden="true"></span>
      <div class="fs-hero__inner">
        <div class="fs-hero__first">
          <div class="fs-hero__top">
            <a class="event-back" href="evenements.html"><span aria-hidden="true">←</span> <span class="fs-back__label">Retour aux événements</span></a>
            ${statusLine}
          </div>
          <div class="fs-hero__title" style="--chars:${longest};--chars-m:${longestNarrow}">
            ${about.kicker ? `<p class="fs-kicker"><span class="fs-kicker__parts">${tr(about.kicker).split(" · ").map((part) => `<span>${escapeHTML(part)}</span>`).join("")}</span></p>` : ""}
            <h1 id="event-title" translate="no">${titleHTML}</h1>
          </div>
          ${whenLine}
          ${clockContent}
          <div class="fs-hero__foot">
            ${genres}
            ${heroActions}
          </div>
          ${nightWave}
        </div>
        <p class="hero-scroll fs-hero__scroll" aria-hidden="true">scroll<i></i></p>
      </div>
    </section>`;

  /* =====================================================================
     01 La soirée : l'accroche en très grand, le texte, puis les chiffres de la nuit écrits dans une phrase.
     À côté, les photos sortent de la brume de la salle : sans cadre, bords fondus, projetées en lumière
     (mode écran : leurs noirs disparaissent dans le fond). Sans photo : la photo de couverture, sinon
     l'année en contour. Puis l'extrait audio.
     ===================================================================== */
  const aboutPhotos = (about.photos || []).slice(0, 2).map((photo) => ({ src: photo.src, alt: photo.alt ? tr(photo.alt) : "", caption: photo.caption ? tr(photo.caption) : "", credit: creditOf(photo) }));
  if (!aboutPhotos.length && ev.cover) aboutPhotos.push({ src: ev.cover, alt: "", caption: "", credit: "" });
  const photoCredit = aboutPhotos.map((photo) => photo.credit).find(Boolean) || "";
  const aboutText = tr(about.text || ev.description || "");
  const hazeContent = aboutPhotos.length
    ? `<div class="fs-haze" data-photos="${aboutPhotos.length}">${aboutPhotos.map((photo, i) => `
        <figure class="fs-haze__photo fs-haze__photo--${i + 1}">
          <img src="${escapeHTML(photo.src)}" alt="${escapeHTML(photo.alt)}" loading="lazy" decoding="async" />
          ${photo.caption ? `<figcaption class="fs-fig"><span class="fs-fig__num" translate="no">FIG. ${String(i + 1).padStart(2, "0")}</span><span>${escapeHTML(photo.caption)}</span></figcaption>` : ""}
        </figure>`).join("")}
      </div>`
    : `<div class="fs-haze is-empty" aria-hidden="true"><p class="fs-haze__year" translate="no">${escapeHTML(year)}</p></div>`;

  // Les chiffres de la nuit, écrits comme une phrase : un grand nombre (qui défile jusqu'à sa valeur à
  // l'écran) suivi de ce qu'il compte, les uns à la suite des autres
  const stats = [
    hours ? [hours, decimal(hours), plural(hours, "heure de son", "heures de son")] : null,
    djs ? [djs, String(djs), plural(djs, "DJ au line-up", "DJ au line-up")] : null,
    ev.genres?.length ? [ev.genres.length, String(ev.genres.length), plural(ev.genres.length, "style", "styles")] : null,
    crowd ? [crowd, `≈ ${crowd}`, tr("personnes")] : null
  ].filter(Boolean);
  const statsContent = stats.length
    ? `<ul class="fs-tally">${stats.map(([n, text, label]) => `<li><b translate="no" data-n="${n}"${String(text).startsWith("≈") ? ` data-prefix="≈ "` : ""}>${escapeHTML(text)}</b> <span>${escapeHTML(label)}</span></li>`).join("")}</ul>`
    : "";

  // L'extrait audio (CMS → fiche soirée → Extrait audio) : une forme d'onde qui se remplit pendant l'écoute.
  const audio = /^assets\/audio\/[\w./-]+\.mp3$/.test(ev.audio || "") ? ev.audio : "";
  const audioRand = seeded(`${ev.slug}-wave`);
  const audioBars = Array.from({ length: 72 }, (_, i) => {
    const swell = Math.sin((i / 71) * Math.PI) * 0.45 + 0.35;
    return `<i style="--h:${Math.min(1, swell + audioRand() * 0.4).toFixed(2)}"></i>`;
  }).join("");
  const audioContent = audio
    ? `<div class="fs-audio">
        <button type="button" class="fs-audio__play" aria-pressed="false">
          <span class="fs-audio__icon" aria-hidden="true"></span><span class="fs-audio__text">Écouter un extrait</span>
        </button>
        <div class="fs-audio__body">
          <p class="fs-audio__title"><span>${escapeHTML(tr("Le son de la nuit"))}</span><b translate="no">${escapeHTML(ev.title)} · ${escapeHTML(year)}</b></p>
          <span class="fs-wave" aria-hidden="true"><span class="fs-wave__base">${audioBars}</span><span class="fs-wave__fill">${audioBars}</span></span>
        </div>
      </div>`
    : "";

  const aboutContent = `
    <section class="fs-section fs-about" aria-labelledby="about-title">
      <div class="fs-about__body">
        <div class="fs-about__words">
          ${sectionHead("about-title", escapeHTML(tr("La soirée")), escapeHTML(tr(about.title || "Une nuit signée Tekno Never Dies.")).replace(/[.!]$/, ""))}
          ${aboutText ? `<p class="fs-about__text">${escapeHTML(aboutText)}</p>` : ""}
          ${statsContent}
          ${ev.gallerySlug && !showAlbum ? `<a class="event-gallery-link" href="${escapeHTML(albumPath(ev.gallerySlug))}"><span>Voir les images de la nuit</span><span aria-hidden="true">↗</span></a>` : ""}
        </div>
        ${hazeContent}
        ${photoCredit ? `<p class="fs-about__credit">${escapeHTML(photoCredit)}</p>` : ""}
      </div>
      ${audioContent}
    </section>`;

  /* =====================================================================
     02 Line-up : le programme de la nuit. Une ligne par passage, dans l'ordre : l'heure à gauche (début en
     grand, fin dessous), un fil de lumière qui relie les sets, le nom, sa durée, son style et sa place dans
     la nuit (petite barre). Le nom passe du contour au plein quand il arrive au milieu de l'écran ; pendant
     la soirée, les sets joués s'éteignent sur le fil, le set en cours reste allumé en rose.
     ===================================================================== */
  const lengthOf = (slot) => {
    const minutes = Math.round((slot.end - slot.start) / 6e4);
    return `${Math.floor(minutes / 60)}h${minutes % 60 ? String(minutes % 60).padStart(2, "0") : ""}`;
  };
  const actRow = (artist, i) => {
    const photosOf = artist.contest
      ? `<span class="fs-act__photo fs-act__photo--contest"><img src="assets/img/artistes/dj-contest.webp" alt="" loading="lazy" /></span>`
      : artist.mystery ? `<span class="fs-act__photo fs-act__photo--mystery">?</span>`
      : artistPhotos(artist).slice(0, 2).map((src) => `<span class="fs-act__photo"><img src="${escapeHTML(src)}" alt="" loading="lazy" /></span>`).join("");
    const style = artist.contest
      ? `<p class="fs-act__style fs-act__style--contest">${escapeHTML(tr(upcoming ? "Ta place est à gagner" : "Place gagnée au DJ Contest"))}</p>`
      : (artist.style || slotStyle(artist.name)) ? `<p class="fs-act__style" translate="no">${escapeHTML(artist.style || slotStyle(artist.name))}</p>` : "";
    const [from, to] = artist.time ? formatTime(artist.time).split(/\s*[–-]\s*/) : [];
    const num = String(i + 1).padStart(2, "0");
    const part = timed ? share(slots[i]) : null;
    return `
        <li class="fs-act${artist.contest ? " fs-act--contest" : ""}" data-slot="${escapeHTML(artist.time || "")}" data-i="${i}" style="--i:${i}">
          <p class="fs-act__when">${from
            ? `<b translate="no">${escapeHTML(from)}</b>${to ? `<small translate="no"><span class="sr-only">–</span>${escapeHTML(to)}</small>` : ""}`
            : `<b aria-hidden="true" translate="no">${num}</b>${upcoming ? `<small>Horaire à confirmer</small>` : ""}`}</p>
          <span class="fs-act__dot" aria-hidden="true"></span>
          ${photosOf ? `<span class="fs-act__photos" aria-hidden="true">${photosOf}</span>` : `<span class="fs-act__photos is-empty" aria-hidden="true"></span>`}
          <div class="fs-act__body">
            <p class="fs-act__meta">
              ${from ? `<span class="fs-act__num" aria-hidden="true" translate="no">${num}</span>` : ""}
              ${slots[i] && slots[i].end > slots[i].start ? `<span class="fs-act__len" translate="no">${escapeHTML(lengthOf(slots[i]))}</span>` : ""}
              <span class="fs-act__live">En ce moment</span>
              <span class="fs-act__left" translate="no"></span>
            </p>
            <h3 class="fs-act__name" translate="no">${artist.name ? artistName(artist.name, artist.contest) : escapeHTML(tr("Artiste à renseigner"))}</h3>
            ${style}
            ${part ? `<span class="fs-act__bar" aria-hidden="true" style="--from:${part.from.toFixed(3)};--to:${part.to.toFixed(3)}"><i></i></span>` : ""}
          </div>
        </li>`;
  };
  const lineupContent = lineup.length
    ? `<ol class="fs-acts">${lineup.map(actRow).join("")}</ol>`
    : `<div class="fs-acts is-empty">
        <ul class="fs-ghosts" aria-hidden="true">${[0, 1, 2].map((i) => `<li style="--i:${i}">${"?".repeat(4 + i * 2)}</li>`).join("")}</ul>
        <div class="fs-ghosts__text">
          <p class="event-eyebrow">Programmation</p>
          <h3>Le line-up arrive bientôt.</h3>
          <p>Les artistes, leurs styles et leurs horaires seront ajoutés ici.</p>
        </div>
      </div>`;
  const lineupSection = `
    <section class="fs-section fs-lineup" aria-labelledby="lineup-title">
      ${sectionHead("lineup-title", escapeHTML(tr(upcoming ? "L'ordre de passage, set par set." : state === "live" ? "La nuit en direct, set par set." : "Ils ont joué cette nuit-là.")), `Line<span>-</span>up`)}
      ${lineupContent}
    </section>`;

  /* =====================================================================
     La nuit en images (soirée passée avec un album publié) : une planche de cinq photos
     ===================================================================== */
  const albumSection = showAlbum
    ? `<section class="fs-section fs-album" aria-labelledby="album-title">
        <div class="fs-album__head">
          <p class="event-eyebrow">${escapeHTML(tr("La nuit en images"))}</p>
          <h2 id="album-title">${escapeHTML(tr("Revivre la soirée"))}<span class="event-title__dot">.</span></h2>
        </div>
        <a class="fs-album__sheet" href="${escapeHTML(albumPath(ev.gallerySlug))}" aria-label="${escapeHTML(t("Voir l'album : {n} photos", { n: album.photos.length }))}">
          ${albumPhotos.map((photo, i) => `<span class="fs-album__photo" style="--i:${i}"><img src="${escapeHTML(i === 0 ? photo.src : photo.thumb || photo.src)}" alt="" loading="lazy" decoding="async" /></span>`).join("")}
          <span class="fs-album__more" aria-hidden="true"><b translate="no">${album.photos.length}</b><span>${escapeHTML(tr("photos"))}</span><span class="fs-album__go">${escapeHTML(tr("Voir l'album"))} ↗</span></span>
        </a>
        ${creditOf(albumPhotos[0]) ? `<p class="fs-album__credit">${escapeHTML(creditOf(albumPhotos[0]))}</p>` : ""}
      </section>`
    : "";

  /* =====================================================================
     03 Billets : les tarifs en tickets de couleur (caisse du soir en dernier)
     ===================================================================== */
  const tickets = sortedTickets(ev);
  // Soirée finie (ou annulée) : plus rien n'est en vente, caisse du soir comprise. Tous les tarifs passent
  // en « Terminé », sauf ceux déjà « Épuisé » (prix barré), gardés pour l'historique.
  const today = parisToday(now());
  const ticketStates = tickets.map((ticket) => {
    const s = ticketState(ticket, today);
    return upcoming ? s : s === "soldout" ? "soldout" : "closed";
  });
  // Tarif mis en avant : le premier en vente en prévente (sinon la caisse du soir).
  const currentIndex = (() => {
    const i = tickets.findIndex((ticket, j) => !ticket.door && ticketStates[j] === "available");
    return i >= 0 ? i : tickets.findIndex((ticket, j) => ticket.door && ticketStates[j] === "available");
  })();
  const STATE_LABELS = { available: "En vente", soldout: "Épuisé", soon: "Bientôt", closed: "Terminé" };
  const presaleOpen = tickets.some((ticket, i) => !ticket.door && ticketStates[i] === "available");
  const presaleSoon = tickets.some((ticket, i) => !ticket.door && ticketStates[i] === "soon");
  const doorOpen = tickets.some((ticket, i) => ticket.door && ticketStates[i] === "available");
  const ticketDate = (iso) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
  // Bouton de la section : actif seulement si la billetterie est ouverte (ticketingUrl) ; sinon la raison,
  // sans lien : prévente pas encore ouverte, lien pas encore saisi, ou caisse du soir.
  const ticketFoot = () => {
    if (openTicketUrl) {
      return `<a class="btn btn-solid fs-tickets__cta" href="${escapeHTML(openTicketUrl)}" target="_blank" rel="noopener">Prendre ma place ↗</a>
          ${/helloasso\./i.test(openTicketUrl) ? `<p class="fs-tickets__hint">Paiement sécurisé sur HelloAsso.</p>` : ""}`;
    }
    const reason = ev.cancelled ? "Soirée annulée"
      : !upcoming ? "Billetterie fermée"
      : !live && presaleSoon ? "Prévente bientôt ouverte"
      : !live && !ticketUrl && presaleOpen ? "Billetterie bientôt en ligne"
      : doorOpen ? "Prévente terminée : rendez-vous à la caisse du soir"
      : !live && !ticketUrl ? "Billetterie bientôt en ligne"
      : "Prévente terminée";
    return `<p class="fs-tickets__closed${/bientôt|caisse du soir/.test(reason) ? " is-soon" : ""}"><span class="fs-tickets__led" aria-hidden="true"></span>${escapeHTML(tr(reason))}</p>`;
  };
  // Billetterie ouverte : le bouton sous les billets. Fermée : la raison, discrète, à côté du titre (pas de
  // bloc sous les billets)
  const ticketsHead = sectionHead("tickets-title", escapeHTML(tr("Les tarifs de la soirée")), "Billets");
  const ticketsContent = tickets.length
    ? `<section class="fs-section fs-tickets${upcoming ? "" : " is-past"}" aria-labelledby="tickets-title">
        ${openTicketUrl ? ticketsHead : `<div class="fs-tickets__top">${ticketsHead}${ticketFoot()}</div>`}
        <ol class="fs-roll" style="--count:${tickets.length}">${tickets.map((ticket, i) => {
          const s = ticketStates[i];
          const current = upcoming && i === currentIndex;
          const price = formatPrice(ticket.price);
          return `
          <li class="fs-tk is-${s}${ticket.door ? " fs-tk--door" : ""}${current ? " is-current" : ""}" style="--i:${i}">
            <span class="fs-tk__head">
              <span class="fs-tk__num" aria-hidden="true" translate="no">${ticket.door ? "✦" : `N° ${String(i + 1).padStart(2, "0")}`}</span>
              <span class="fs-tk__label">${escapeHTML(tr(ticket.label))}</span>
            </span>
            <span class="fs-tk__price${price.length > 5 ? " is-long" : ""}">${s === "soldout" ? `<s>${escapeHTML(price)}</s>` : escapeHTML(price)}</span>
            ${ticket.note ? `<span class="fs-tk__note">${escapeHTML(tr(ticket.note))}</span>` : ""}
            ${ticket.until && s !== "soldout" && s !== "closed" ? `<span class="fs-tk__until">${escapeHTML(t("Jusqu'au {date}", { date: ticketDate(ticket.until) }))}</span>` : ""}
            ${current ? `<span class="fs-tk__badge">${escapeHTML(tr("En vente"))}</span>`
              : s !== "available" ? `<span class="fs-tk__badge fs-tk__badge--${s}">${escapeHTML(tr(STATE_LABELS[s]))}</span>`
              : ticket.door && upcoming ? `<span class="fs-tk__badge fs-tk__badge--door">${escapeHTML(tr("Sur place"))}</span>` : ""}
            <span class="fs-tk__stub" aria-hidden="true" translate="no"><span>ADMIT ONE</span><span>${escapeHTML(`${shortDate(ev)} · N° ${serialOf(ev)}`)}</span></span>
          </li>`;
        }).join("")}</ol>
        ${openTicketUrl ? `<div class="fs-tickets__foot">
          ${ticketFoot()}
        </div>` : ""}
      </section>`
    : "";

  /* =====================================================================
     04 Y aller (C'était ici) : le plan du village en fond de section, fondu dans la page et dévoilé depuis la
     salle à l'arrivée à l'écran ; le zoom sur la salle dans son cadre (tools/maps.mjs) ; par-dessus, le nom de
     la salle, l'adresse, les itinéraires et l'adresse à copier
     ===================================================================== */
  const precise = ev.venue && ev.venue.precise !== false;
  const fullAddress = [venueName, street, town].filter(Boolean).join(", ");
  const accessContent = ev.venue
    ? `<section class="fs-section fs-access" aria-labelledby="access-title">
        ${sectionHead("access-title", escapeHTML(tr(precise ? "Le lieu" : "Lieu exact non renseigné")), escapeHTML(tr(upcoming ? "Y aller" : "C'était ici")))}
        <div class="fs-access__scene${precise ? "" : " is-single"}">
          <div class="event-mapstage" role="img" aria-label="${escapeHTML(t("Plan : {place}", { place: [venueName, town].filter(Boolean).join(", ") }))}" data-span="${ev.venue.span || 2.5}">
            <img class="event-mapstage__village" src="assets/img/maps/${escapeHTML(ev.slug)}-village.svg" alt="" loading="lazy" decoding="async" />
            <span class="event-mapstage__town" translate="no">${escapeHTML(town)}</span>
            ${precise ? `
            <span class="event-map__pin event-mapstage__pin" aria-hidden="true"></span>
            <span class="event-mapstage__zoom" aria-hidden="true"></span>
            <svg class="event-mapstage__links" aria-hidden="true"><line /><line /></svg>
            <span class="event-mapstage__inset">
              <img src="assets/img/maps/${escapeHTML(ev.slug)}-lieu.svg" alt="" loading="lazy" decoding="async" />
              <span class="event-map__pin" aria-hidden="true"></span>
              <span class="event-mapstage__label">${escapeHTML(tr("Zoom sur la salle"))}</span>
            </span>` : ""}
          </div>
          <div class="fs-access__inner">
            <div class="fs-access__info">
              <p class="fs-access__venue" translate="no">${escapeHTML(venueName || town)}</p>
              ${street || venueName ? `<p class="fs-access__address" translate="no">${escapeHTML([street, town].filter(Boolean).join(", "))}</p>` : ""}
              ${upcoming && ev.doors ? `<p class="fs-access__doors">${escapeHTML(t("Ouverture des portes : {time}", { time: formatTime(ev.doors) }))}</p>` : ""}
              ${routes.length ? `<div class="fs-access__links">${routes.map(([label, url]) => `<a href="${escapeHTML(url)}" target="_blank" rel="noopener">${label} <span aria-hidden="true">↗</span></a>`).join("")}</div>` : ""}
              ${upcoming && precise ? `<button type="button" class="fs-access__copy" data-address="${escapeHTML(fullAddress)}"><span>Copier l'adresse</span></button><span class="sr-only fs-access__status" role="status"></span>` : ""}
              <p class="event-maps__credit">Plans : © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">les contributeurs d'OpenStreetMap</a></p>
            </div>
          </div>
        </div>
      </section>`
    : "";

  /* =====================================================================
     05 Infos pratiques : le titre et le contact, puis toutes les infos à la suite dans un même texte (comme
     le dos d'un flyer) ; chacune commence par son numéro en contour, son sujet en gras
     ===================================================================== */
  // Sans répéter ce qui est déjà en haut ou dans les chiffres (heure de début, nombre de participants)
  // L'âge n'est plus dans l'en-tête : champ « age » en tête de liste, sauf si une info dit déjà cet âge.
  const ageYears = String(ev.age || "").match(/\d+/)?.[0];
  const ageSaid = (ev.practical || []).some((item) => item === ev.age || (ageYears && new RegExp(`\\b${ageYears}\\s*ans\\b`).test(item)));
  const practicalItems = [...(ev.age && !ageSaid ? [ev.age] : []), ...(ev.practical || [])]
    .filter((item) => !/^Début\s*:/i.test(item) && !/\d+\s*participant/i.test(item));
  // Liens complémentaires saisis dans le CMS (événement Facebook, page partenaire…) : à la suite.
  const links = (ev.links || []).map((link) => ({ label: link.label, url: safeUrl(link.url) })).filter((link) => link.url);
  // Le sujet sur sa ligne, en blanc : le début de la phrase jusqu'au premier « : » ou « ? » (sinon la première
  // virgule) ; le détail dessous, sans la ponctuation qui les reliait, avec une majuscule.
  const practicalLine = (item) => {
    const text = tr(item);
    const lead = text.match(/^.{6,70}?(?:(?=\s?:\s)|\s?\?(?=\s))/)?.[0] || text.match(/^.{6,45}?(?=,\s)/)?.[0];
    if (!lead) return `<strong>${escapeHTML(text)}</strong>`;
    const rest = text.slice(lead.length).replace(/^\s*[:,]\s*|^\s+/, "");
    return `<strong>${escapeHTML(lead)}</strong>${rest ? `<span>${escapeHTML(rest.charAt(0).toLocaleUpperCase(locale) + rest.slice(1))}</span>` : ""}`;
  };
  const contactLink = `<p class="fs-contact"><a class="event-gallery-link" href="contact.html?type=evenement&evenement=${encodeURIComponent(ev.title)}">
          <span>Une question ? Contacter l'équipe</span><span aria-hidden="true">↗</span>
        </a></p>`;
  const practicalContent = practicalItems.length || links.length
    ? `<section class="fs-section fs-practical" aria-labelledby="practical-title">
        <div class="fs-practical__top">
          ${sectionHead("practical-title", escapeHTML(tr("À savoir avant de venir")), "Infos pratiques")}
          ${contactLink}
        </div>
        <ol class="fs-practical__list">${practicalItems.map((item, i) => `
          <li class="fs-practical__item" translate="no"><span class="fs-practical__num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><p class="fs-practical__text">${practicalLine(item)}</p></li>`).join("")}${links.map((link, i) => `
          <li class="fs-practical__item"><span class="fs-practical__num" aria-hidden="true">${String(practicalItems.length + i + 1).padStart(2, "0")}</span><p class="fs-practical__text"><a href="${escapeHTML(link.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(link.label)} <span aria-hidden="true">↗</span></a></p></li>`).join("")}</ol>
      </section>`
    : `<div class="fs-section">${contactLink}</div>`;

  /* =====================================================================
     Et ensuite : la prochaine soirée (ou la suite qui se prépare) ; puis, comme les boutons d'un lecteur,
     la soirée précédente et la suivante de part et d'autre du fil de toutes les soirées, avec, sous le fil,
     le lien discret vers la page de tous les événements
     ===================================================================== */
  const statusAt = (event) => (simulated == null ? eventStatus(event) : eventStatus(event, now()));
  const nextEvent = EVENTS.filter((event) => event !== ev && !event.cancelled && statusAt(event) === "a-venir").sort((a, b) => a.date.localeCompare(b.date))[0];
  const pos = chrono.indexOf(ev);
  const [prevEv, nextInOrder] = [chrono[pos - 1], chrono[pos + 1]];
  // Soirée précédente / suivante, de part et d'autre du fil de toutes les soirées (un point par soirée)
  const skipLink = (event, dir) => {
    if (!event) return `<span class="fs-skip__btn is-${dir} is-empty" aria-hidden="true"></span>`;
    const thumb = event.flyer || event.cover;
    return `<a class="fs-skip__btn is-${dir}" href="${escapeHTML(eventPath(event.slug))}">
        <span class="fs-skip__icon" aria-hidden="true"></span>
        ${thumb ? `<img src="${escapeHTML(thumb)}" alt="" loading="lazy" decoding="async" />` : ""}
        <span class="fs-skip__text">
          <small>${escapeHTML(tr(dir === "prev" ? "Soirée précédente" : "Soirée suivante"))}</small>
          <b translate="no">${escapeHTML(event.title)}</b>
          <span translate="no">N° ${serialOf(event)} · ${escapeHTML(formatDate(event.date, event.datePrecision))}</span>
        </span>
      </a>`;
  };
  const skipTrack = `
      <ol class="fs-skip__track" style="--count:${chrono.length};--at:${pos}">${chrono.map((event, i) => event === ev
        ? `<li class="is-current"><span aria-current="page" title="${escapeHTML(event.title)}"><span class="sr-only">${escapeHTML(event.title)}</span></span></li>`
        : `<li${i < pos ? " class=\"is-before\"" : ""}><a href="${escapeHTML(eventPath(event.slug))}" title="${escapeHTML(`N° ${serialOf(event)} · ${event.title}`)}"><span class="sr-only" translate="no">${escapeHTML(`N° ${serialOf(event)} · ${event.title}`)}</span></a></li>`).join("")}</ol>`;
  const nextVisual = nextEvent && (nextEvent.flyer || nextEvent.cover);
  const nextBlock = nextEvent
    ? `<a class="fs-next__up" href="${escapeHTML(eventPath(nextEvent.slug))}"${nextVisual ? ` style="--next:${escapeHTML(cssUrl(nextVisual))}"` : ""}>
        ${nextVisual ? `<img src="${escapeHTML(nextVisual)}" alt="" loading="lazy" decoding="async" />` : ""}
        <span class="fs-next__text">
          <small>${escapeHTML(tr("Prochaine soirée"))}</small>
          <b translate="no">${escapeHTML(nextEvent.title)}</b>
          <span>${escapeHTML([formatDate(nextEvent.date, nextEvent.datePrecision), cityOf(nextEvent)].filter(Boolean).join(" · "))}</span>
        </span>
        <span class="fs-next__go" aria-hidden="true">→</span>
      </a>`
    : `<div class="fs-next__up is-waiting">
        <span class="fs-next__led" aria-hidden="true"></span>
        <span class="fs-next__text">
          <small>${escapeHTML(tr(TEASER ? "Les premiers indices sont tombés" : "La suite se prépare"))}</small>
          <b>${escapeHTML(tr("La prochaine date arrive bientôt."))}</b>
          <span>${escapeHTML(tr("Abonne-toi à l'agenda : elle s'ajoutera toute seule dans ton téléphone."))}</span>
        </span>
        <a class="btn btn-hero-line" href="evenements.html#agenda">S'abonner à l'agenda</a>
      </div>`;
  const nextSection = `
    <section class="fs-section fs-next" aria-labelledby="next-title">
      <h2 class="sr-only" id="next-title">Et ensuite</h2>
      ${nextBlock}
      <nav class="fs-skip" aria-label="${escapeHTML(tr("Autres soirées"))}">
        ${skipLink(prevEv, "prev")}
        <div class="fs-skip__mid">
          ${skipTrack}
          <a class="fs-skip__all" href="evenements.html">${escapeHTML(tr("Tous les événements"))} <span aria-hidden="true">→</span></a>
        </div>
        ${skipLink(nextInOrder, "next")}
      </nav>
    </section>`;

  // Barre d'achat : en bas de l'écran quand la billetterie est ouverte et que les boutons d'achat sont hors de vue
  const buyBar = openTicketUrl
    ? `<div class="fs-buybar" hidden>
        <span class="fs-buybar__text"><b translate="no">${escapeHTML(ev.title)}</b><span>${escapeHTML([shortDate(ev), priceText].filter(Boolean).join(" · "))}</span></span>
        <a class="btn btn-solid" href="${escapeHTML(openTicketUrl)}" target="_blank" rel="noopener">Prendre ma place ↗</a>
      </div>`
    : "";

  // La foule : entre la soirée et la suite, les gens en contre-jour, tournés vers la lueur de la prochaine
  // soirée (deux rangs, bras levés, quelques téléphones). Silhouettes propres à chaque soirée (tirage fixe).
  const crowdLine = (() => {
    const rand = seeded(`${ev.slug}-crowd`);
    const VW = 1600, VH = 180;
    const f = (n) => n.toFixed(1);
    const row = (step, s, phones) => {
      let bodies = "", arms = "", lights = "";
      for (let x = -20 + rand() * step; x < VW + 20; x += step * (0.7 + rand() * 0.6)) {
        const k = s * (0.88 + rand() * 0.24), lift = rand() * 10 * s;
        const top = VH - 46 * k - lift, head = top - 11 * k;
        bodies += `<path d="M${f(x - 21 * k)} ${VH}L${f(x - 19 * k)} ${f(top + 14 * k)}Q${f(x - 18 * k)} ${f(top)} ${f(x - 7 * k)} ${f(top - 1)}H${f(x + 7 * k)}Q${f(x + 18 * k)} ${f(top)} ${f(x + 19 * k)} ${f(top + 14 * k)}L${f(x + 21 * k)} ${VH}Z"/><ellipse cx="${f(x + (rand() - 0.5) * 3 * k)}" cy="${f(head)}" rx="${f(9.5 * k)}" ry="${f(11 * k)}"/>`;
        const pose = rand();
        const arm = (side, high) => {
          const sx = x + side * 15 * k, sy = top + 6 * k;
          const ex = sx + side * (8 + rand() * 8) * k, ey = sy - (22 + rand() * 8) * k;
          const hx = ex - side * rand() * 10 * k, hy = ey - (high ? 30 : 20) * k;
          arms += `<polyline points="${f(sx)},${f(sy)} ${f(ex)},${f(ey)} ${f(hx)},${f(hy)}" stroke-width="${f(8 * k)}"/>`;
          return [hx, hy];
        };
        if (pose < 0.22) { arm(-1, true); arm(1, true); }
        else if (pose < 0.5) {
          const [hx, hy] = arm(rand() < 0.5 ? -1 : 1, true);
          if (phones.left > 0 && rand() < 0.3) {
            phones.left--;
            lights += `<circle class="fs-crowd__halo" cx="${f(hx)}" cy="${f(hy - 9 * k)}" r="${f(14 * k)}"/><rect class="fs-crowd__phone" x="${f(hx - 3.5 * k)}" y="${f(hy - 15 * k)}" width="${f(7 * k)}" height="${f(12 * k)}" rx="${f(1.5 * k)}"/>`;
          }
        }
      }
      return { bodies, arms, lights };
    };
    const phones = { left: 5 };
    const back = row(30, 0.72, phones), front = row(46, 1, phones);
    return `
    <div class="fs-crowd" aria-hidden="true">
      <svg viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">
        <g class="fs-crowd__back">${back.bodies}<g class="fs-crowd__arms">${back.arms}</g></g>${back.lights}
        <g class="fs-crowd__front">${front.bodies}<g class="fs-crowd__arms">${front.arms}</g></g>${front.lights}
      </svg>
    </div>`;
  })();

  root.innerHTML = `
    <div class="fs-sky" aria-hidden="true"><i></i><i></i><i></i><i class="fs-sky__stars"></i></div>
    <div class="fs-room" aria-hidden="true"><span class="fs-room__fog"></span><svg class="fs-room__lasers" xmlns="http://www.w3.org/2000/svg"></svg></div>
    ${hero}
    <div class="fs-rig" aria-hidden="true"><svg class="fs-rig__svg" xmlns="http://www.w3.org/2000/svg"></svg></div>
    ${aboutContent}
    ${lineupSection}
    ${albumSection}
    ${ticketsContent}
    ${accessContent}
    ${practicalContent}
    ${crowdLine}
    ${nextSection}
    ${buyBar}
  `;
  const page = root.closest(".event-page");
  page?.classList.remove("is-upcoming", "is-live", "is-past", "is-cancelled");
  page?.classList.add(`is-${state}`);
  if (motion) page?.classList.add("fs-anim");

  layoutMap(root.querySelector(".event-mapstage"));
  setupContest(root, ev, upcoming);
  setupHero(root);
  setupSpotlight(root);
  setupNight(root);
  setupRoom(root, ev);
  setupAudio(root, ev, audio);
  setupBuyBar(root);
  setupReveal(root);
  ambientFrom(visual, page);

  // Lien vers une section (« Voir le line-up en direct » de l'accueil : #lineup-title) : la fiche est
  // construite après le chargement, le navigateur n'a pas pu y défiler tout seul.
  if (location.hash.length > 1) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();

  // Android : Google Agenda n'importe pas un .ics téléchargé, on ouvre sa fiche d'ajout à la place.
  // Ailleurs (iPhone, ordinateur) : le fichier .ics, compris par tous les agendas.
  document.getElementById("add-to-calendar")?.addEventListener("click", () => {
    if (/Android/i.test(navigator.userAgent)) window.open(googleCalendarUrl(ev), "_blank", "noopener");
    else downloadICS([ev], `tnd-${ev.slug}.ics`);
    trackEvent("Ajouter à l'agenda", ev);
  });

  // Partager : menu de partage du téléphone (Insta, WhatsApp, SMS…), sinon copie du lien.
  const shareData = {
    title: pageTitle,
    text: `${ev.title} — ${[formatDate(ev.date, ev.datePrecision), ev.place].filter(Boolean).join(" · ")}`,
    url: location.href
  };
  const flash = (label, text) => {
    const original = label.dataset.original || label.textContent;
    label.dataset.original = original;
    label.textContent = text;
    setTimeout(() => { label.textContent = original; }, 2200);
  };
  root.querySelectorAll(".js-share").forEach((button) => {
    const label = button.querySelector("span") || button;
    button.addEventListener("click", async () => {
      trackEvent("Partager", ev);
      if (navigator.share) {
        try { await navigator.share(shareData); } catch { /* partage annulé */ }
        return;
      }
      try {
        await navigator.clipboard.writeText(shareData.url);
        flash(label, tr("Lien copié ✓"));
      } catch {
        flash(label, tr("Copie impossible"));
      }
    });
  });
  // Copier l'adresse de la salle (pour un GPS ou un message)
  // Confirmation bien visible (le bouton s'allume 2 s) et annoncée aux lecteurs d'écran (zone role="status")
  const copyButton = root.querySelector(".fs-access__copy");
  const copyStatus = copyButton?.parentElement.querySelector(".fs-access__status");
  copyButton?.addEventListener("click", async () => {
    const label = copyButton.querySelector("span");
    let text;
    try {
      await navigator.clipboard.writeText(copyButton.dataset.address);
      text = tr("Adresse copiée ✓");
      copyButton.classList.add("is-done");
      setTimeout(() => copyButton.classList.remove("is-done"), 2200);
    } catch {
      text = tr("Copie impossible");
    }
    flash(label, text);
    if (copyStatus) {
      copyStatus.textContent = text;
      setTimeout(() => { copyStatus.textContent = ""; }, 2200);
    }
  });

  /* ---------- Compte à rebours et direct ----------
     Avant la soirée : le compte à rebours, chaque seconde. À l'heure de début, la fiche passe en
     « soirée en cours » (reconstruite, même calcul qu'au premier affichage). Pendant la soirée : le set en
     cours reste allumé sur l'affiche du line-up, la tête de lecture avance sur la forme d'onde de la nuit,
     l'enseigne ON AIR donne son nom. */
  const clock = root.querySelector(".fs-clock");
  if (clock && range) {
    const cells = Object.fromEntries([...clock.querySelectorAll("[data-unit]")].map((el) => [el.dataset.unit, el]));
    const tick = () => {
      const left = range.start.getTime() - now();
      if (left <= 0) {
        clearInterval(timer);
        renderEvent(ev);
        return;
      }
      const s = Math.floor(left / 1000);
      const values = { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
      Object.entries(values).forEach(([unit, value]) => { cells[unit].textContent = String(value).padStart(2, "0"); });
    };
    const timer = setInterval(tick, 1000);
    tick();
  }
  if (state === "live") {
    const rows = [...root.querySelectorAll(".fs-act[data-slot]")]
      .map((row) => ({ row, slot: row.dataset.slot && eventRange(ev, row.dataset.slot) }))
      .filter(({ slot }) => slot);
    const head = root.querySelector(".fs-night__head");
    const onAirName = root.querySelector(".fs-onair__name");
    const updateLive = () => {
      const at = now();
      if (!isLiveAt(ev, at)) {
        clearInterval(timer);
        renderEvent(ev);
        return;
      }
      let current = null;
      // Le set en cours : le temps qu'il lui reste, puis le nom du suivant
      const left = (ms) => {
        const m = Math.max(1, Math.ceil(ms / 60_000));
        return m < 60 ? `${m} min` : formatTime(`${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`);
      };
      rows.forEach(({ row, slot }) => {
        const on = at >= slot.start.getTime() && at < slot.end.getTime();
        row.classList.toggle("is-live", on);
        row.classList.toggle("is-done", at >= slot.end.getTime());
        // Avancement du set en cours (barre de sa place dans la nuit)
        row.style.setProperty("--p", on ? ((at - slot.start) / (slot.end - slot.start)).toFixed(3) : at >= slot.end.getTime() ? "1" : "0");
        root.querySelector(`.fs-night__set:nth-child(${Number(row.dataset.i) + 1})`)?.classList.toggle("is-live", on);
        const label = row.querySelector(".fs-act__left");
        if (label) {
          const next = on ? rows.find((other) => other.slot.start.getTime() >= slot.end.getTime()) : null;
          const nextName = next?.row.querySelector(".fs-act__name")?.textContent.trim();
          label.textContent = on
            ? `${t("Encore {time}", { time: left(slot.end - at) })}${nextName ? ` · ${t("puis {name}", { name: nextName })}` : ""}`
            : "";
        }
        if (on) current = row;
      });
      if (onAirName) onAirName.textContent = current ? current.querySelector(".fs-act__name")?.textContent.trim() || "" : "Tekno Never Dies";
      if (head && night) {
        head.hidden = false;
        head.style.setProperty("--at", Math.min(1, Math.max(0, (at - night.start) / nightSpan)).toFixed(4));
      }
    };
    const timer = setInterval(updateLive, 15_000);
    updateLive();
  }
}


/* ---------- En-tête : profondeur au défilement ----------
   En descendant, la photo s'enfonce et le nom s'éloigne un peu. Seulement si le visiteur accepte les animations. */
function setupHero(root) {
  const hero = root.querySelector(".fs-hero");
  fitTitle(hero?.querySelector("h1"));
  if (!hero || !motion) return;
  let frame = 0;
  const update = () => {
    frame = 0;
    const h = hero.offsetHeight || 1;
    const p = Math.min(1, Math.max(0, scrollY / h));
    hero.style.setProperty("--scroll", p.toFixed(3));
  };
  addEventListener("scroll", () => { if (!frame) frame = requestAnimationFrame(update); }, { passive: true });
  update();
}

/* ---------- Le nom tient sur ses lignes ----------
   Sa taille est calculée en css d'après le nombre de signes ; des lettres larges (W, M) peuvent faire passer
   un mot à la ligne. On vérifie : s'il y a plus de lignes que de retours à la ligne affichés, la taille baisse
   par petits pas (--fit). Téléphone : le premier écran (du retour aux boutons, .fs-hero__first) doit aussi
   tenir au-dessus de « scroll », quelle que soit la hauteur de l'écran ; sinon le nom rapetisse encore.
   Revérifié quand la taille change et quand la police est chargée. */
function fitTitle(h1) {
  if (!h1) return;
  const hero = h1.closest(".fs-hero");
  const first = h1.closest(".fs-hero__first");
  const probe = hero?.querySelector(".fs-hero__probe");
  const cue = hero?.querySelector(".fs-hero__scroll");
  // Le nom tient sur ses lignes prévues (un mot par ligne au téléphone) : il rapetisse s'il le faut
  const fitWidth = () => {
    h1.style.removeProperty("--fit");
    const expected = [...h1.querySelectorAll("br")].filter((br) => getComputedStyle(br).display !== "none").length + 1;
    const lines = () => new Set([...h1.querySelectorAll(".fs-w")].map((word) => word.offsetTop)).size;
    for (let k = 0.97; lines() > expected && k > 0.5; k -= 0.03) h1.style.setProperty("--fit", k.toFixed(2));
  };
  // Téléphone : le premier écran est mis à l'échelle d'un bloc (--hs, css), la plus grande échelle pour laquelle
  // « scroll » finit au bas de la partie visible de l'écran (.fs-hero__probe) ; ce qui reste de place passe
  // au-dessus du nom, la hauteur gagnée ou perdue par l'échelle est rendue en bas (marge négative).
  // Ailleurs (.fs-hero__first en display:contents), rien de tout cela.
  const inner = first?.parentElement;
  const fit = () => {
    if (!first || !probe || !cue || getComputedStyle(first).display === "contents") {
      hero?.style.removeProperty("--hs");
      first?.style.removeProperty("min-height");
      inner?.style.removeProperty("margin-bottom");
      fitWidth();
      return;
    }
    first.style.minHeight = "";
    const target = probe.getBoundingClientRect().height;
    const bottom = (hs) => {
      hero.style.setProperty("--hs", hs.toFixed(3));
      fitWidth();
      return cue.getBoundingClientRect().bottom - hero.getBoundingClientRect().top;
    };
    let lo = 0.6, hi = 1.15;
    if (bottom(hi) <= target) lo = hi;
    else if (bottom(lo) < target) {
      for (let i = 0; i < 9; i++) {
        const mid = (lo + hi) / 2;
        if (bottom(mid) <= target) lo = mid; else hi = mid;
      }
    }
    const left = target - bottom(lo);
    if (left > 1) {
      // (getBoundingClientRect compte l'échelle et le zoom du site, pas la hauteur css : on convertit)
      const box = first.getBoundingClientRect().height;
      if (box) first.style.minHeight = `${first.offsetHeight + left * (first.offsetHeight / box)}px`;
    }
    inner.style.marginBottom = `${-(1 - lo) * inner.offsetHeight}px`;
  };
  // Ajusté à l'image suivante (pas dans le rappel de ResizeObserver : changer la taille du nom pendant
  // l'observation déclenche une boucle signalée par Safari)
  let width = 0, height = innerHeight, frame = 0;
  const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); };
  new ResizeObserver(([entry]) => {
    if (Math.abs(entry.contentRect.width - width) < 1) return;
    width = entry.contentRect.width;
    later();
  }).observe(hero || h1.parentElement); // (largeur de l'écran : pas celle du bloc mis à l'échelle)
  // Hauteur de l'écran (téléphone tourné, fenêtre redimensionnée) ; pas la barre d'adresse qui se replie
  addEventListener("resize", () => {
    if (Math.abs(innerHeight - height) < 120) return;
    height = innerHeight;
    later();
  }, { passive: true });
  document.fonts?.ready.then(later);
}

/* ---------- Projecteur : la ligne du line-up qui passe au milieu de l'écran s'allume ----------
   Les chiffres de la nuit défilent jusqu'à leur valeur quand ils arrivent à l'écran. Animations réduites :
   tout est allumé et affiché d'emblée. */
function setupSpotlight(root) {
  const acts = [...root.querySelectorAll(".fs-act")];
  const numbers = [...root.querySelectorAll(".fs-tally b[data-n]")];
  if (!motion || !("IntersectionObserver" in window)) {
    acts.forEach((el) => el.classList.add("is-lit"));
    return;
  }
  const spot = new IntersectionObserver((items) => {
    items.forEach((item) => item.target.classList.toggle("is-lit", item.isIntersecting));
  }, { rootMargin: "-42% 0px -42% 0px" });
  acts.forEach((el) => spot.observe(el));
  // Chiffres de la nuit : décompte à l'arrivée à l'écran
  const count = new IntersectionObserver((items) => {
    items.forEach((item) => {
      if (!item.isIntersecting) return;
      count.unobserve(item.target);
      countUp(item.target);
    });
  }, { rootMargin: "0px 0px -15% 0px" });
  numbers.forEach((el) => count.observe(el));
}

// Décompte : de 0 à la valeur en 1,4 s (au dixième près pour 7,5 heures), une seule fois
function countUp(el) {
  const end = Number(el.dataset.n);
  const text = el.textContent;
  const step = Number.isInteger(end) ? 1 : 0.1;
  const t0 = performance.now();
  const frame = (t) => {
    const k = Math.min(1, (t - t0) / 1400);
    const value = Math.round((end * (1 - (1 - k) ** 3)) / step) * step;
    el.textContent = k < 1 ? `${el.dataset.prefix || ""}${decimal(Number(value.toFixed(1)))}` : text;
    if (k < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}



/* La salle : le décor de toute la fiche, derrière les sections (sous l'en-tête).
   - la machine à fumée, sur un bras de structure sorti du bord droit, sous le line-up (ou sous « La soirée ») ;
     son panache (un bruit lissé, propre à chaque soirée), épais à la buse, monte en s'allégeant jusqu'au rig
     et sert de masque à un dégradé aux couleurs de la soirée (css .fs-room__fog) ; il respire lentement si
     les animations sont acceptées ; le reste de la page garde la nuit ;
   - le rig (.fs-rig, entre l'en-tête et « La soirée ») : poutre de structure, line arrays, lyres, et un
     émetteur laser à chaque bout ;
   - les lasers, là où ils servent seulement : les deux nappes du rig sur « La soirée » (effacées avant le
     line-up), et des rayons venus des murs qui visent les billets. Rien sur le line-up, l'album, le plan,
     les infos pratiques ni la suite.
   Rien ne bouge : le décor est fixe, la page défile dedans. Redessiné quand la largeur change ou qu'une
   section bouge (photos chargées, rotation). */
function setupRoom(root, ev) {
  const room = root.querySelector(".fs-room");
  const fog = room?.querySelector(".fs-room__fog");
  const lasers = room?.querySelector(".fs-room__lasers");
  const hero = root.querySelector(".fs-hero");
  const rig = root.querySelector(".fs-rig");
  if (!room || !fog || !lasers) return;
  const CELL = 9; // un point de la brume = 9 px d'écran (lissé à l'affichage)
  let frame = 0;

  // Le panache de la machine à fumée : un jet dense qui sort de la buse vers la gauche, puis une colonne qui
  // monte en s'élargissant et en s'allégeant, à travers le line-up et « La soirée », jusqu'au rig. Dessiné sur
  // cette bande seulement : plus bas, la nuit reste visible.
  const drawFog = (W, plume) => {
    const rand = seeded(`${ev.slug}-fog`);
    const top = Math.max(0, plume.top), bottom = plume.y + 200;
    const cols = Math.ceil(W / CELL), rows = Math.ceil((bottom - top) / CELL);
    // Bruit de valeur lissé, à trois échelles (nappes, volutes, filaments)
    const layer = (cell) => {
      const cw = Math.ceil(cols / cell) + 2;
      const ch = Math.ceil(rows / cell) + 2;
      const v = Float32Array.from({ length: cw * ch }, () => rand());
      return (x, y) => {
        const gx = x / cell, gy = y / cell;
        const ix = Math.floor(gx), iy = Math.floor(gy);
        const fx = gx - ix, fy = gy - iy;
        const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const a = v[iy * cw + ix], b = v[iy * cw + ix + 1], c = v[(iy + 1) * cw + ix], d = v[(iy + 1) * cw + ix + 1];
        return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
      };
    };
    const big = layer(34), mid = layer(13), small = layer(5);
    const canvas = document.createElement("canvas");
    canvas.width = cols;
    canvas.height = rows;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(cols, rows);
    const narrow = W < 760;
    // Portée du jet. Téléphone : la colonne reste au milieu de l'écran, sur tout le line-up (comme au grand
    // écran, où elle couvre sa partie droite) ; seul le jet s'adapte, de la buse jusqu'à elle
    const reach = W * (narrow ? 0.4 : 0.42);
    const climb = Math.max(1, plume.y - top);
    for (let y = 0; y < rows; y++) {
      const py = top + y * CELL;
      for (let x = 0; x < cols; x++) {
        const px = x * CELL;
        const n = big(x, y) * 0.55 + mid(x, y) * 0.3 + small(x, y) * 0.15;
        const wob = (big(x, y) - 0.5);
        // Le jet : sort de la buse, se gonfle et commence à monter (vers la gauche ; vers la droite quand la
        // machine est à gauche, au téléphone : plume.dir)
        const d = (plume.x - px) * (plume.dir || 1);
        let jet = 0;
        if (d > -8) {
          const u = Math.min(1.6, Math.max(0, d / reach));
          // (téléphone : le jet monte moins et s'épaissit plus tôt, la fumée se répand dès la sortie de la machine)
          const cy = plume.y - (narrow ? 80 : 150) * u * u + wob * (4 + 66 * u);
          const thick = narrow ? 8 + 120 * Math.pow(u, 0.8) : 5 + 95 * Math.pow(u, 1.05); // resserré à la sortie de la buse
          const k = (py - cy) / thick;
          jet = Math.exp(-k * k * 1.3) * Math.max(0, 1 - 0.5 * u) * Math.min(1, 0.55 + d / 30) * 1.15;
        }
        // La colonne : au-dessus du jet, elle monte en s'élargissant et s'allège vers le rig
        const v = (plume.y - py) / climb; // 0 à la machine, 1 en haut
        let column = 0;
        if (py < plume.y + 120) {
          const vc = Math.max(0, v);
          const xc = narrow ? W * (0.55 + 0.05 * vc) + wob * W * 0.1 : plume.x - reach * (0.75 + 0.35 * vc) + wob * W * 0.12;
          const hw = W * (narrow ? 0.4 + 0.3 * vc : 0.2 + 0.34 * vc);
          const g = (px - xc) / hw;
          // Pied de la colonne : fondu sur quelques centaines de pixels au-dessus du jet (pas de bord net), le
          // jet reste le plus dense près de la machine
          const rise = plume.y - py;
          const foot = Math.min(1, Math.max(0, narrow ? (rise + 140) / 220 : (rise + 60) / 380));
          column = Math.exp(-g * g) * (0.14 + 0.8 * Math.pow(1 - vc, 1.15)) * foot * foot;
        }
        // La nappe lourde qui retombe juste sous la buse
        const fall = (py - (plume.y + 26)) / 34, low = d > 0 ? Math.exp(-fall * fall) * 0.4 * Math.max(0, 1 - d / (reach * 0.8)) : 0;
        const t = Math.min(1, Math.max(0, (jet + column + low) * (0.3 + n * 1.1) - 0.07));
        const i = (y * cols + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(t * t * (3 - 2 * t) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    fog.style.top = `${top}px`;
    fog.style.height = `${bottom - top}px`;
    // La dérive (css) part de la buse : le panache reste accroché à la machine
    fog.style.transformOrigin = `${plume.x}px ${plume.y - top}px`;
    if (baked) { fogShape = canvas; paintFog(); return; }
    const url = `url("${canvas.toDataURL("image/png")}")`;
    fog.style.webkitMaskImage = url;
    fog.style.maskImage = url;
  };

  // Écrans tactiles : pas de masque. Un masque sur un calque animé haut de plusieurs écrans faisait fermer
  // l'onglet par Safari sur iPhone ; la forme du panache est donc « cuite » avec ses couleurs dans une petite
  // image (une cellule = 9 px, lissée à l'affichage), immobile (event-page.css).
  const baked = !matchMedia("(hover:hover) and (pointer:fine)").matches;
  let fogShape = null;
  const rgbOf = (value) => {
    fog.style.color = value;
    const rgb = getComputedStyle(fog).color.match(/[\d.]+/g)?.slice(0, 3).map(Number) || [149, 106, 255];
    fog.style.color = "";
    return rgb;
  };
  const mix = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v * k + b[i] * (1 - k))).join(",")})`;
  const paintFog = () => {
    if (!fogShape) return;
    const a = rgbOf("var(--fx-a)"), b = rgbOf("var(--fx-b)");
    const canvas = document.createElement("canvas");
    canvas.width = fogShape.width;
    canvas.height = fogShape.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(fogShape, 0, 0);
    // Les couleurs du dégradé de .fs-room__fog (css), posées seulement là où la fumée existe
    ctx.globalCompositeOperation = "source-in";
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, mix(a, [255, 255, 255], 0.7));
    grad.addColorStop(0.28, mix(a, a, 1));
    grad.addColorStop(0.58, mix(b, b, 1));
    grad.addColorStop(1, mix(a, [121, 184, 255], 0.45));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    fog.style.backgroundImage = `url("${canvas.toDataURL("image/png")}")`;
  };
  if (baked) {
    fog.classList.add("is-baked");
    // Les couleurs du flyer arrivent après coup (ambientFrom) : la brume est recolorée
    root.closest(".event-page")?.addEventListener("fs:ambient", paintFog);
  }

  // La machine à fumée : posée sur un bras de structure qui sort du bord droit de l'écran (contrefiche, platine
  // de fixation, embout du treillis), sa buse vers la page. Dessinée côté gauche puis retournée. Renvoie la
  // sortie de la buse (repère du panache).
  const drawFogger = (W, y) => {
    const narrow = W < 760;
    const s = narrow ? 0.7 : 1;
    const f = (n) => n.toFixed(1);
    const arm = 132 * s, a0 = y + 16 * s, a1 = y + 32 * s;
    let lace = "";
    for (let x = 0, k = 0; x + 0.1 < arm - 4 * s; x += 14 * s, k++) {
      const x2 = Math.min(arm - 4 * s, x + 14 * s);
      lace += `<line x1="${f(x)}" y1="${f(k % 2 ? a1 : a0)}" x2="${f(x2)}" y2="${f(k % 2 ? a0 : a1)}"/>`;
    }
    const bx = 22 * s, bw = 80 * s, bh = 32 * s, by = a0 - bh - 5 * s;
    let grille = "";
    for (let x = bx + 9 * s; x < bx + bw * 0.55; x += 5 * s) grille += `<line class="fs-rig__grille" x1="${f(x)}" y1="${f(by + 7 * s)}" x2="${f(x)}" y2="${f(by + bh - 7 * s)}"/>`;
    const ny = by + bh * 0.5, nx = bx + bw + 18 * s;
    // Téléphone (machine à gauche, au-dessus d'un titre aligné à gauche) : contrefiche plus courte, la machine
    // tient dans l'écart entre les deux sections
    const brace = { x1: 0, y1: a1 + (narrow ? 30 : 54) * s, x2: arm * (narrow ? 0.5 : 0.68), y2: a1 + 2 };
    const local = `
        <rect class="fs-fogger__plate" x="-6" y="${f(a0 - 10 * s)}" width="${f(10 * s)}" height="${f(a1 - a0 + 20 * s)}" rx="2"/>
        <rect class="fs-fogger__plate" x="-6" y="${f(brace.y1 - 9 * s)}" width="${f(10 * s)}" height="${f(18 * s)}" rx="2"/>
        <line class="fs-fogger__brace" x1="${f(brace.x1)}" y1="${f(brace.y1)}" x2="${f(brace.x2)}" y2="${f(brace.y2)}"/>
        <line class="fs-fogger__shine" x1="${f(brace.x1 + 2)}" y1="${f(brace.y1 - 1.4)}" x2="${f(brace.x2)}" y2="${f(brace.y2 - 1.4)}"/>
        <g class="fs-rig__lace">${lace}</g>
        <rect class="fs-rig__chord" x="-4" y="${f(a0 - 2.5)}" width="${f(arm + 4)}" height="5" rx="2.5"/><rect class="fs-rig__chord" x="-4" y="${f(a1 - 2.5)}" width="${f(arm + 4)}" height="5" rx="2.5"/>
        <rect class="fs-fogger__plate" x="${f(arm - 4 * s)}" y="${f(a0 - 5 * s)}" width="${f(7 * s)}" height="${f(a1 - a0 + 10 * s)}" rx="2"/>
        <rect class="fs-fogger__foot" x="${f(bx + 6 * s)}" y="${f(by + bh)}" width="${f(10 * s)}" height="${f(5 * s)}"/><rect class="fs-fogger__foot" x="${f(bx + bw - 16 * s)}" y="${f(by + bh)}" width="${f(10 * s)}" height="${f(5 * s)}"/>
        <path class="fs-fogger__handle" d="M${f(bx + bw * 0.3)} ${f(by)}v${f(-7 * s)}h${f(bw * 0.4)}v${f(7 * s)}"/>
        <rect class="fs-rig__box" x="${f(bx)}" y="${f(by)}" width="${f(bw)}" height="${f(bh)}" rx="3"/>${grille}
        <polygon class="fs-rig__head" points="${f(bx + bw)},${f(ny - 5 * s)} ${f(nx)},${f(ny - 7 * s)} ${f(nx)},${f(ny + 7 * s)} ${f(bx + bw)},${f(ny + 5 * s)}"/>
        <circle class="fs-rig__led" style="--c:var(--fx-b)" cx="${f(bx + bw - 10 * s)}" cy="${f(by + 9 * s)}" r="${f(2.4 * s)}"/>
        ${narrow
          ? `<circle class="fs-fogger__glow fs-fogger__glow--soft" cx="${f(nx + 4)}" cy="${f(ny)}" r="${f(36 * s)}"/>`
          : `<circle class="fs-fogger__glow" cx="${f(nx + 4)}" cy="${f(ny)}" r="${f(26 * s)}"/>`}`;
    // Téléphone : la machine reste à gauche (le jet traverse l'écran vers la brume, au milieu du line-up) ;
    // sa lueur est un dégradé (Safari n'applique pas le flou css à un élément svg : il y dessinait un disque net)
    if (narrow) {
      const glow = `<defs><radialGradient id="fs-fogglow"><stop offset="0" style="stop-color:var(--fx-a);stop-opacity:.3"/><stop offset="1" style="stop-color:var(--fx-a);stop-opacity:0"/></radialGradient></defs>`;
      return { x: nx, y: ny, dir: -1, svg: `<g class="fs-fogger">${glow}${local}</g>` };
    }
    return { x: W - nx, y: ny, dir: 1, svg: `<g class="fs-fogger" transform="translate(${W} 0) scale(-1 1)">${local}</g>` };
  };

  // Le rig : une poutre de structure (treillis) sur toute la largeur, ses moteurs à chaîne, deux line arrays
  // suspendus, quelques lyres et leurs cônes de lumière, et un émetteur laser à
  // chaque bout. Dessiné à la taille réelle ; renvoie la sortie des deux émetteurs (repère du rig).
  const drawRig = (W, Hr) => {
    const svg = rig.querySelector(".fs-rig__svg");
    const rand = seeded(`${ev.slug}-rig`);
    const narrow = W < 760;
    const th = Math.round(Math.max(22, Math.min(40, W * 0.024)));
    const t0 = Math.round(Hr * 0.14), t1 = t0 + th;
    const f = (n) => n.toFixed(1);
    let out = "";
    // Moteurs et chaînes, du plafond à la poutre
    [0.1, 0.37, 0.64, 0.91].forEach((x) => {
      const cx = W * x;
      out += `<line class="fs-rig__chain" x1="${f(cx)}" y1="0" x2="${f(cx)}" y2="${t0 - 12}"/><rect class="fs-rig__motor" x="${f(cx - 8)}" y="${t0 - 14}" width="16" height="11" rx="2"/>`;
    });
    // Le treillis : deux membrures, des diagonales en zigzag, un montant tous les quatre pas
    let lace = "";
    for (let x = -th, k = 0; x < W + th; x += th, k++) {
      lace += `<line x1="${f(x)}" y1="${k % 2 ? t0 + 2 : t1 - 2}" x2="${f(x + th)}" y2="${k % 2 ? t1 - 2 : t0 + 2}"/>`;
      if (k % 4 === 0) lace += `<line x1="${f(x)}" y1="${t0 + 2}" x2="${f(x)}" y2="${t1 - 2}"/>`;
    }
    out += `<g class="fs-rig__lace">${lace}</g>
      <rect class="fs-rig__chord" x="-10" y="${t0 - 2}" width="${W + 20}" height="5" rx="2.5"/>
      <rect class="fs-rig__chord" x="-10" y="${t1 - 3}" width="${W + 20}" height="5" rx="2.5"/>`;
    // Lyres (projecteurs motorisés) : un étrier, une tête, un cône de lumière qui descend en s'effaçant
    const heads = narrow ? [0.36, 0.62] : [0.33, 0.46, 0.57, 0.68];
    heads.forEach((x, k) => {
      const cx = W * x, cy = t1 + 14;
      const tilt = ((k % 2 ? 1 : -1) * (8 + rand() * 16) * Math.PI) / 180;
      // Le cône descend loin sous le rig (derrière « La soirée ») et s'éteint peu à peu : on n'en voit pas la fin
      const reach = Hr - cy + Math.max(340, Hr * 1.9), spread = reach * 0.2;
      const tx = cx + Math.sin(tilt) * reach;
      out += `<polygon class="fs-rig__cone" fill="url(#fs-cone${k % 2})" points="${f(cx)},${cy} ${f(tx - spread)},${f(cy + reach)} ${f(tx + spread)},${f(cy + reach)}"/>
        <path class="fs-rig__yoke" d="M${f(cx - 9)} ${t1} V${cy + 2} M${f(cx + 9)} ${t1} V${cy + 2}"/>
        <circle class="fs-rig__head" cx="${f(cx)}" cy="${cy}" r="8"/><circle class="fs-rig__lens" style="--c:${k % 2 ? "var(--fx-b)" : "var(--fx-a)"}" cx="${f(cx + Math.sin(tilt) * 4)}" cy="${cy + 4}" r="3"/>`;
    });
    // Deux line arrays suspendus, vus de face, identiques de part et d'autre : les enceintes empilées bien
    // droites sous leur barre de levage, tenues par les flancs d'accroche.
    const bw = Math.round(Math.max(36, Math.min(74, W * 0.045))), bh = Math.round(bw * 0.3);
    const count = narrow ? 4 : 6;
    [0.2, 0.8].forEach((x) => {
      const cx = W * x;
      let y = t1 + 7, boxes = "";
      for (let k = 0; k < count; k++) {
        boxes += `<rect class="fs-rig__box" x="${f(cx - bw / 2)}" y="${f(y)}" width="${bw}" height="${bh}" rx="2"/><line class="fs-rig__grille" x1="${f(cx - bw / 2 + 4)}" y1="${f(y + bh / 2)}" x2="${f(cx + bw / 2 - 4)}" y2="${f(y + bh / 2)}"/>`;
        y += bh + 1.5;
      }
      // Barre de levage et flancs d'accroche, par-dessus les enceintes
      out += `${boxes}<rect class="fs-rig__chord" x="${f(cx - bw / 2 - 6)}" y="${t1 + 1}" width="${bw + 12}" height="5" rx="2"/>
        <line class="fs-rig__rail" x1="${f(cx - bw / 2 - 1.5)}" y1="${t1 + 4}" x2="${f(cx - bw / 2 - 1.5)}" y2="${f(y - 2)}"/><line class="fs-rig__rail" x1="${f(cx + bw / 2 + 1.5)}" y1="${t1 + 4}" x2="${f(cx + bw / 2 + 1.5)}" y2="${f(y - 2)}"/>`;
    });
    // Les émetteurs laser, aux deux bouts : un boîtier sous la poutre, la lentille en dessous
    const emitters = [[W * (narrow ? 0.07 : 0.045), "var(--fx-a)"], [W * (narrow ? 0.93 : 0.955), "var(--fx-b)"]].map(([cx, c]) => {
      out += `<rect class="fs-rig__emitter" x="${f(cx - 19)}" y="${t1 + 2}" width="38" height="22" rx="3"/><rect class="fs-rig__led" style="--c:${c}" x="${f(cx - 13)}" y="${t1 + 7}" width="10" height="2" rx="1"/><circle class="fs-rig__lens" style="--c:${c}" cx="${f(cx)}" cy="${t1 + 24}" r="4"/>`;
      return [cx, t1 + 25];
    });
    const defs = `<defs>
      <linearGradient id="fs-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f1fa"/><stop offset=".45" stop-color="#9a9cb8"/><stop offset="1" stop-color="#3b3b55"/></linearGradient>
      ${["var(--fx-a)", "var(--fx-b)"].map((c, k) => `<linearGradient id="fs-cone${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${c};stop-opacity:.38"/><stop offset=".12" style="stop-color:${c};stop-opacity:.22"/><stop offset=".3" style="stop-color:${c};stop-opacity:.1"/><stop offset=".5" style="stop-color:${c};stop-opacity:.045"/><stop offset=".75" style="stop-color:${c};stop-opacity:.012"/><stop offset="1" style="stop-color:${c};stop-opacity:0"/></linearGradient>`).join("")}
    </defs>`;
    svg.setAttribute("viewBox", `0 0 ${W} ${Hr}`);
    svg.innerHTML = defs + out;
    return emitters;
  };

  // Les lasers : deux nappes qui sortent des émetteurs du rig et descendent sur « La soirée » (différentes à
  // gauche et à droite), effacées en dégradé avant le line-up ; puis, autour des billets, des rayons venus
  // des deux murs qui les visent et s'arrêtent à leur bord. Ni sur le line-up, ni sur le plan, ni plus bas.
  const drawLasers = (W, H, emitters, extra = "") => {
    const rand = seeded(`${ev.slug}-lasers`);
    const base = root.getBoundingClientRect().top;
    const left0 = room.getBoundingClientRect().left;
    // Sous le zoom des grands écrans, les positions mesurées sont zoomées et le dessin ne l'est pas
    const k = room.getBoundingClientRect().height / H || 1;
    const rectOf = (selector) => {
      const el = root.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return r.height ? { top: (r.top - base) / k, bottom: (r.bottom - base) / k, left: (r.left - left0) / k, right: (r.right - left0) / k, height: r.height / k } : null;
    };
    const narrow = W < 760;
    const f = (n) => n.toFixed(1);
    let defs = `<radialGradient id="fs-flare"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".3" style="stop-color:var(--fx-b);stop-opacity:.5"/><stop offset="1" style="stop-color:var(--fx-b);stop-opacity:0"/></radialGradient>`;
    let body = "";
    let gid = 0;
    // Le fondu vertical de chaque groupe (vfade) est compté dans le dégradé du rayon lui-même, échantillonné
    // le long du rayon : pas de masque (voir vfade)
    const beam = (x1, y1, x2, y2, color, fade = [0.95, 0.4, 0], vf = () => 1) => {
      const id = `fs-b${gid++}`;
      const along = (t) => (t < 0.55 ? fade[0] + (fade[1] - fade[0]) * (t / 0.55) : fade[1] + (fade[2] - fade[1]) * ((t - 0.55) / 0.45));
      const stops = Array.from({ length: 11 }, (_, s) => s / 10)
        .map((t) => `<stop offset="${t}" style="stop-color:${color};stop-opacity:${(along(t) * vf(y1 + (y2 - y1) * t)).toFixed(3)}"/>`).join("");
      defs += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}">${stops}</linearGradient>`;
      const line = `x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="url(#${id})"`;
      return `<line class="fs-laser__glow" ${line}/><line class="fs-laser__beam" ${line}/>`;
    };
    const dustAlong = (ox, oy, ends, n, vf = () => 1) => {
      let dust = "";
      for (let d = 0; d < n; d++) {
        const [ex, ey] = ends[Math.floor(rand() * ends.length)];
        const p = 0.04 + rand() * 0.4;
        const cx = ox + (ex - ox) * p + (rand() - 0.5) * 8, cy = oy + (ey - oy) * p + (rand() - 0.5) * 8;
        dust += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${(0.5 + rand() * 1.3).toFixed(2)}" opacity="${((0.25 + rand() * 0.6) * vf(cy)).toFixed(2)}"/>`;
      }
      return `<g class="fs-laser__dust">${dust}</g>`;
    };
    // Fondu vertical d'un groupe de rayons : opacité selon la hauteur, entre des repères [y, opacité]. Pas de
    // masque SVG : Safari garde une image de chaque masque, haute de plusieurs écrans sur un téléphone (×3),
    // de quoi faire fermer l'onglet sur iPhone ; le fondu est donc reporté dans les dégradés des rayons
    const vfade = (stops) => (y) => {
      if (y <= stops[0][0]) return stops[0][1];
      for (let i = 1; i < stops.length; i++) {
        const [ya, oa] = stops[i - 1], [yb, ob] = stops[i];
        if (y <= yb) return oa + (ob - oa) * ((y - ya) / Math.max(1, yb - ya));
      }
      return stops.at(-1)[1];
    };

    // 1. Le rig → La soirée
    const rigBox = rectOf(".fs-rig");
    const about = rectOf(".fs-about");
    if (rigBox && emitters) {
      const lineup = rectOf(".fs-lineup");
      const end = lineup ? lineup.top + 40 : (about ? about.bottom + 240 : rigBox.bottom + 900);
      const fadeFrom = about ? Math.max(rigBox.bottom + 200, about.bottom - about.height * 0.3) : end - 400;
      const rigFade = vfade([[rigBox.top, 1], [fadeFrom, 1], [end, 0]]);
      const fans = [
        // à gauche : une large nappe lavande et blanche, presque rasante en haut
        { at: emitters[0], dir: 1, angles: narrow ? [12, 24, 40, 62] : [9, 15, 22, 31, 42, 55, 74], colors: ["var(--fx-a)", "color-mix(in srgb,var(--lav) 45%,#fff)"] },
        // à droite : moins de rayons, plus raides, roses, et un rayon qui traverse toute la salle
        { at: emitters[1], dir: -1, angles: narrow ? [20, 48, 8] : [26, 38, 57, 68, 6], colors: ["var(--fx-b)", "var(--pink-text)"] }
      ];
      fans.forEach(({ at: [ex, ey0], dir, angles, colors }, n) => {
        const ey = rigBox.top + ey0;
        const ends = [];
        let beams = "";
        angles.forEach((deg, k) => {
          const a = ((deg + (rand() - 0.5) * 3) * Math.PI) / 180;
          const len = Math.min(W * 2.4, (end - ey) / Math.sin(a));
          const x2 = ex + dir * Math.cos(a) * len, y2 = ey + Math.sin(a) * len;
          ends.push([x2, y2]);
          beams += beam(ex, ey, x2, y2, colors[k % colors.length], [0.95, 0.5, 0.15], rigFade);
        });
        const first = ends[0], last = ends[angles.length > 4 ? angles.length - 1 : angles.length - 2] || ends.at(-1);
        // La nappe : un dégradé radial depuis l'émetteur, éteint avant le bas des rayons (end), où elle s'arrête :
        // sur un grand écran, son rayon (80 % de la largeur) dépasse ce bas, qui restait marqué d'un trait ; le
        // rayon est alors ramené à ce bas et le dégradé s'y éteint en douceur (mêmes valeurs près de l'émetteur)
        const reachSheet = end - ey;
        const sheetStops = W * 0.8 <= reachSheet
          ? [[0, 0.2], [1, 0]]
          : [[0, 0.2], [0.3, 0.155], [0.55, 0.1], [0.75, 0.05], [0.9, 0.015], [1, 0]];
        defs += `<radialGradient id="fs-sheet${n}" gradientUnits="userSpaceOnUse" cx="${f(ex)}" cy="${f(ey)}" r="${f(Math.min(W * 0.8, reachSheet))}">${sheetStops.map(([o, a]) => `<stop offset="${o}" style="stop-color:${colors[0]};stop-opacity:${a}"/>`).join("")}</radialGradient>`;
        body += `<g class="fs-laser">
          <polygon class="fs-laser__sheet" points="${f(ex)},${f(ey)} ${first.map(f).join(",")} ${last.map(f).join(",")}" fill="url(#fs-sheet${n})"/>
          ${beams}${dustAlong(ex, ey, ends, narrow ? 10 : 22, rigFade)}
          <circle class="fs-laser__flare" cx="${f(ex)}" cy="${f(ey)}" r="${narrow ? 22 : 34}"/>
        </g>`;
      });
    }

    // 2. Les billets : des rayons venus des murs, qui visent les billets et s'arrêtent à leur bord
    const tickets = rectOf(".fs-tickets");
    const roll = rectOf(".fs-roll");
    if (tickets && roll) {
      const vx = W / 2 + (rand() - 0.5) * W * 0.08, vy = (roll.top + roll.bottom) / 2;
      const tkFade = vfade([[tickets.top - 120, 0], [tickets.top + tickets.height * 0.15, 1], [tickets.bottom - tickets.height * 0.1, 1], [tickets.bottom + 160, 0]]);
      let beams = "";
      const walls = [[-10, narrow ? 3 : 5, ["var(--fx-a)", "color-mix(in srgb,var(--lav) 45%,#fff)"]], [W + 10, narrow ? 2 : 3, ["var(--fx-b)"]]];
      walls.forEach(([wx, count, colors], side) => {
        for (let k = 0; k < count; k++) {
          const wy = tickets.top - 60 + ((k + 0.5 + (rand() - 0.5) * 0.5) / count) * (tickets.height + 120) + (side ? 40 : 0);
          // Le rayon vise le centre des billets mais s'arrête à leur bord
          const stopX = side ? roll.right + 24 : roll.left - 24;
          const p = Math.min(1, Math.max(0.2, (stopX - wx) / (vx - wx)));
          beams += beam(wx, wy, wx + (vx - wx) * p, wy + (vy - wy) * p, colors[k % colors.length], [0.95, 0.65, 0.3], tkFade);
        }
      });
      body += `<g class="fs-laser">${beams}</g>`;
    }
    lasers.setAttribute("viewBox", `0 0 ${W} ${H}`);
    lasers.innerHTML = `<defs>${defs}</defs>${extra}${body}`;
  };

  // Repères des lasers : la position du rig et des sections qu'ils éclairent. Ils peuvent bouger sans que la
  // hauteur de la fiche change (titre réajusté, polices, photos) : on les compare à chaque changement de taille.
  const marks = () => [".fs-rig", ".fs-about", ".fs-lineup", ".fs-album", ".fs-tickets", ".fs-roll"]
    .map((selector) => Math.round(root.querySelector(selector)?.getBoundingClientRect().top - root.getBoundingClientRect().top || 0)).join(",");
  let placed = "";
  const draw = () => {
    frame = 0;
    const W = Math.round(room.clientWidth);
    const H = Math.round(room.clientHeight);
    if (!W || !H) return;
    // Le rig, les lasers, la machine à fumée et son panache : redessinés dès qu'un repère a bougé (la hauteur
    // seule, barre d'adresse des téléphones, ne compte pas)
    const now = `${W}|${marks()}`;
    if (now !== placed) {
      placed = now;
      const emitters = rig?.clientHeight ? drawRig(W, rig.clientHeight) : null;
      // La machine, sous le line-up (ou sous « La soirée » sans line-up), au bord droit ; son panache monte
      // jusqu'au rig. Zoom des grands écrans : voir drawLasers
      const k = room.getBoundingClientRect().height / H || 1;
      const base = root.getBoundingClientRect().top;
      const above = root.querySelector(".fs-lineup") || root.querySelector(".fs-about");
      const after = above ? [...root.querySelectorAll(".fs-section")].find((el) => el.compareDocumentPosition(above) & Node.DOCUMENT_POSITION_PRECEDING) : null;
      let fogger = null;
      if (above && after) {
        const gapTop = (above.getBoundingClientRect().bottom - base) / k;
        const gapBottom = (after.getBoundingClientRect().top - base) / k;
        fogger = drawFogger(W, (gapTop + gapBottom) / 2 - (W < 760 ? 30 : 16));
        const top = rig ? (rig.getBoundingClientRect().bottom - base) / k - 40 : fogger.y - 900;
        drawFog(W, { x: fogger.x, y: fogger.y, dir: fogger.dir, top });
      }
      fog.hidden = !fogger;
      drawLasers(W, H, emitters, fogger?.svg);
    }
    room.classList.add("is-drawn");
  };
  const observer = new ResizeObserver(() => { if (!frame) frame = requestAnimationFrame(draw); });
  [root, hero, ...root.querySelectorAll(".fs-about, .fs-lineup, .fs-album, .fs-tickets")].filter(Boolean).forEach((el) => observer.observe(el));
  draw();
}

function setupNight(root) {
  // La vague « La nuit » ne respire qu'à l'écran : hors champ, ses ~100 barres animées en continu restaient
  // autant de calques à recomposer pendant le défilement (lourd pour Safari sur iPhone)
  const wave = root.querySelector(".fs-night__wave");
  if (wave && "IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => wave.classList.toggle("is-offscreen", !entry.isIntersecting)).observe(wave);
  }
  // Posé sur le ciel seulement : pas de recalcul des styles de toute la fiche à chaque image.
  const sky = root.querySelector(".fs-sky");
  if (!sky) return;
  let frame = 0;
  const update = () => {
    frame = 0;
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    sky.style.setProperty("--night", p.toFixed(3));
  };
  addEventListener("scroll", () => { if (!frame) frame = requestAnimationFrame(update); }, { passive: true });
  addEventListener("resize", () => { if (!frame) frame = requestAnimationFrame(update); }, { passive: true });
  update();
}

/* ---------- L'extrait audio de la soirée (CMS → fiche soirée → Extrait audio) ----------
   Lecture à la demande seulement (jamais automatique), pause quand l'onglet est masqué. Un clic sur la
   forme d'onde (souris ou doigt) avance ou recule la lecture. */
function setupAudio(root, ev, src) {
  const box = root.querySelector(".fs-audio");
  if (!box || !src) return;
  const button = box.querySelector(".fs-audio__play");
  const label = box.querySelector(".fs-audio__text");
  const wave = box.querySelector(".fs-wave");
  const player = new Audio();
  player.preload = "none";
  let counted = false;
  const set = (playing) => {
    box.classList.toggle("is-playing", playing);
    button.setAttribute("aria-pressed", String(playing));
    label.textContent = tr(playing ? "Pause" : "Écouter un extrait");
  };
  const play = async () => {
    if (!player.src) player.src = src;
    try {
      await player.play();
      if (!counted) { trackEvent("Écouter un extrait", ev); counted = true; }
    } catch { set(false); }
  };
  button.addEventListener("click", () => (player.paused ? play() : player.pause()));
  wave.addEventListener("click", (event) => {
    const r = wave.getBoundingClientRect();
    const at = Math.min(1, Math.max(0, (event.clientX - r.left) / r.width));
    if (player.duration) player.currentTime = at * player.duration;
    if (player.paused) play();
  });
  player.addEventListener("play", () => set(true));
  player.addEventListener("pause", () => set(false));
  player.addEventListener("ended", () => { set(false); box.style.setProperty("--p", "0"); });
  player.addEventListener("timeupdate", () => {
    if (player.duration) box.style.setProperty("--p", (player.currentTime / player.duration).toFixed(4));
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) player.pause(); });
}

/* ---------- Barre d'achat : visible quand ni les boutons du haut, ni les billets, ni les boutons d'itinéraire ne sont à l'écran ----------
   Seulement après avoir dépassé les boutons du haut, et jamais par-dessus le pied de page. Vérifié au
   défilement (une image sur deux au plus) et au redimensionnement. */
function setupBuyBar(root) {
  const bar = root.querySelector(".fs-buybar");
  const actions = root.querySelector(".fs-actions");
  if (!bar || !actions) return;
  // Ni par-dessus les billets, ni par-dessus les boutons d'itinéraire (Waze, Google Maps…) et « Copier l'adresse »
  const watched = [actions, root.querySelector(".fs-tickets"), root.querySelector(".fs-access__links"), root.querySelector(".fs-access__copy"), document.querySelector(".site-footer")].filter(Boolean);
  const onScreen = (el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight;
  };
  let frame = 0;
  const update = () => {
    frame = 0;
    const show = actions.getBoundingClientRect().bottom < 0 && !watched.some(onScreen);
    bar.classList.toggle("is-on", show);
    bar.inert = !show;
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  bar.hidden = false;
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", schedule, { passive: true });
  update();
}

/* ---------- Apparitions au défilement (animations autorisées) ---------- */
function setupReveal(root) {
  if (!motion || !("IntersectionObserver" in window)) return;
  // Le plan n'a plus d'apparition : il est là, comme le reste de la salle
  const targets = root.querySelectorAll(".fs-head, .fs-about__text, .fs-tally li, .fs-haze__photo, .fs-audio, .fs-act, .fs-ghosts__text, .fs-album__sheet, .fs-roll, .fs-practical__list, .fs-next__up, .fs-skip");
  const seen = new IntersectionObserver((items) => {
    items.forEach((item) => {
      if (!item.isIntersecting) return;
      item.target.classList.add("is-in");
      seen.unobserve(item.target);
    });
  }, { rootMargin: "0px 0px -8% 0px" });
  targets.forEach((el) => { el.classList.add("fs-reveal"); seen.observe(el); });
}

/* ---------- Couleurs d'ambiance tirées du flyer ----------
   Deux teintes dominantes et saturées du flyer (miniature lue dans un canvas) colorent les faisceaux, les
   lueurs de la page et les graphiques : chaque soirée a sa lumière. Sans flyer, ou si la lecture échoue :
   lavande et rose. */
function ambientFrom(src, page) {
  if (!src || !page) return;
  const img = new Image();
  img.decoding = "async";
  img.onload = () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 24; canvas.height = 30;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      // Teintes regroupées par tranches de 30°, pondérées par la saturation
      const bins = new Map();
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
        const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
        if (d < .18 || l < .15 || l > .9) continue;
        let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
        h = (h * 60 + 360) % 360;
        const key = Math.round(h / 30) % 12;
        const bin = bins.get(key) || { w: 0, h: 0 };
        bin.w += d; bin.h += h * d;
        bins.set(key, bin);
      }
      const top = [...bins.values()].sort((a, b) => b.w - a.w).map((bin) => Math.round(bin.h / bin.w));
      if (!top.length) return;
      const a = top[0], b = top.find((h) => Math.abs(((h - a + 540) % 360) - 180) > 40) ?? (a + 60) % 360;
      page.style.setProperty("--fx-a", `hsl(${a} 85% 62%)`);
      page.style.setProperty("--fx-b", `hsl(${b} 80% 58%)`);
      page.dispatchEvent(new Event("fs:ambient"));
    } catch { /* lecture impossible : couleurs par défaut */ }
  };
  img.src = src;
}

/* ---------- Plan « Y aller » : place le village, la zone agrandie, le médaillon et les deux traits ----------
   Les plans sont centrés sur le lieu (tools/maps.mjs). Le village est agrandi (×1,5) et décalé pour que
   la salle tombe au tiers gauche ; le médaillon (plan du lieu, ≈ 600 m) se pose à droite. */
function layoutMap(stage) {
  if (!stage) return;
  const IMG_AR = 1200 / 760;
  const place = () => {
    const W = stage.clientWidth, H = stage.clientHeight;
    if (!W || !H) return;
    const single = !stage.querySelector(".event-mapstage__inset");
    // Plan en fond de section (grand écran) : la salle au centre, le texte à gauche, le zoom à droite.
    // Plan étroit (téléphone) : la salle à gauche, le zoom à droite.
    const wide = W >= 900;
    const scale = wide ? 1 : 1.5;
    const imgW = W * scale, imgH = imgW / IMG_AR;
    const vx = single ? W * 0.55 : wide ? W * 0.48 : W * 0.3, vy = H * 0.5; // position de la salle dans le cadre
    stage.style.setProperty("--px", `${vx}px`);
    stage.style.setProperty("--py", `${vy}px`);
    const village = stage.querySelector(".event-mapstage__village");
    Object.assign(village.style, { width: `${imgW}px`, height: `${imgH}px`, left: `${vx - imgW / 2}px`, top: `${vy - imgH / 2}px` });
    if (single) return;
    const zoomW = Math.min(imgW * (0.6 / Number(stage.dataset.span || 2.5)), wide ? W * 0.2 : Infinity), zoomH = zoomW / IMG_AR;
    const z = { l: vx - zoomW / 2, t: vy - zoomH / 2, r: vx + zoomW / 2, b: vy + zoomH / 2 };
    const insetW = wide ? Math.min(W * 0.26, 440) : W * 0.42, insetH = insetW / IMG_AR;
    // (plan étroit : le zoom laisse au bord droit la place du crédit des plans, écrit à la verticale au téléphone)
    const i = { l: wide ? Math.min(W - insetW - W * 0.1, z.r + W * 0.05) : W - insetW - W * 0.07, t: (H - insetH) / 2 };
    Object.assign(stage.querySelector(".event-mapstage__zoom").style, { left: `${z.l}px`, top: `${z.t}px`, width: `${zoomW}px`, height: `${zoomH}px` });
    Object.assign(stage.querySelector(".event-mapstage__pin").style, { left: `${vx}px`, top: `${vy}px` });
    // Le nom du village, posé sur le coin du cadre de zoom (jamais sous l'encart)
    const town = stage.querySelector(".event-mapstage__town");
    if (town) Object.assign(town.style, { left: `${Math.max(8, z.l)}px`, top: `${Math.max(8, z.t - town.offsetHeight - 8)}px`, right: "auto" });
    Object.assign(stage.querySelector(".event-mapstage__inset").style, { left: `${i.l}px`, top: `${i.t}px`, width: `${insetW}px`, height: `${insetH}px` });
    const [l1, l2] = stage.querySelectorAll(".event-mapstage__links line");
    const set = (line, x1, y1, x2, y2) => Object.entries({ x1, y1, x2, y2 }).forEach(([k, v]) => line.setAttribute(k, v.toFixed(1)));
    set(l1, z.r, z.t, i.l, i.t);
    set(l2, z.r, z.b, i.l, i.t + insetH);
  };
  place();
  new ResizeObserver(place).observe(stage);
}

/* ---------- DJ Contest : la place à gagner du line-up ouvre une fenêtre qui explique comment participer ----------
   Adresse, date limite et texte : ev.contest (section « DJ Contest » de la soirée dans le CMS). */
function setupContest(root, ev, upcoming) {
  const buttons = root.querySelectorAll(".js-contest");
  if (!buttons.length) return;
  document.querySelector(".contest-dialog")?.remove();
  const contest = ev.contest || {};
  const email = contest.email || SITE.email;
  const slot = (ev.lineup || []).find((s) => s.contest);
  const today = parisToday(now());
  const closed = !upcoming || (contest.deadline && today > contest.deadline);
  const deadline = contest.deadline
    ? new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${contest.deadline}T12:00:00Z`))
    : "";
  const daysLeft = contest.deadline && !closed ? Math.round((Date.parse(`${contest.deadline}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5) : null;
  const subject = encodeURIComponent(`DJ Contest — ${ev.title}`);
  const body = encodeURIComponent(tr("Nom de DJ :\nInstagram :\nLien du set (SoundCloud, Mixcloud, Drive…) :\n"));
  const intro = contest.text
    ? tr(contest.text)
    : t("DJ Contest : gagne ta place derrière les platines de {title}. Envoie-nous ton set par mail avant la date limite : le meilleur set gagne et joue à la soirée.", { title: ev.title });
  const steps = [
    t("Enregistre un mix dans l'esprit de la soirée{genres}.", { genres: ev.genres?.length ? ` (${ev.genres.join(", ")})` : "" }),
    t("Envoie le lien (SoundCloud, Mixcloud, Google Drive…) à {email}, avec ton nom de DJ et ton Instagram.", { email }),
    deadline ? t("Date limite : {date}.", { date: deadline }) : tr("Date limite annoncée sur notre Instagram."),
    slot?.time ? t("Le ou la gagnant·e est annoncé·e sur Instagram et joue le set de {time}.", { time: formatTime(slot.time) }) : tr("Le ou la gagnant·e est annoncé·e sur Instagram et ouvre la soirée.")
  ];

  const dialog = document.createElement("dialog");
  dialog.className = "contest-dialog";
  dialog.setAttribute("aria-labelledby", "contest-title");
  dialog.innerHTML = `
    <div class="contest-dialog__card">
      <button type="button" class="contest-dialog__close" aria-label="Fermer"><span aria-hidden="true">×</span></button>
      <div class="contest-dialog__visual">
        <img src="assets/img/artistes/dj-contest.webp" alt="" width="600" height="600" />
        <span class="contest-dialog__tag" translate="no">DJ CONTEST</span>
      </div>
      <div class="contest-dialog__body">
        <p class="event-eyebrow">${escapeHTML(t("Artiste mystère · {title}", { title: ev.title }))}</p>
        <h2 id="contest-title">${escapeHTML(tr(closed ? "Le DJ Contest est terminé." : "Ta place derrière les platines."))}</h2>
        <p class="contest-dialog__intro">${escapeHTML(closed ? tr("Les inscriptions sont closes : rendez-vous sur la piste pour découvrir le ou la gagnant·e.") : intro)}</p>
        ${closed ? "" : `<ol class="contest-dialog__steps">${steps.map((step) => `<li>${escapeHTML(step)}</li>`).join("")}</ol>`}
        <div class="contest-dialog__actions">
          ${closed
            ? `<span class="btn btn-solid is-disabled" aria-disabled="true">${escapeHTML(tr("Inscriptions closes"))}</span>`
            : `<a class="btn btn-solid" href="mailto:${escapeHTML(email)}?subject=${subject}&amp;body=${body}">${escapeHTML(tr("Envoyer mon set"))} ↗</a>`}
          ${daysLeft !== null ? `<span class="contest-dialog__count">${escapeHTML(daysLeft > 1 ? t("Plus que {n} jours", { n: daysLeft }) : tr(daysLeft === 1 ? "Dernier jour demain" : "Dernier jour"))}</span>` : ""}
        </div>
      </div>
    </div>`;
  document.body.append(dialog);
  const close = () => dialog.close();
  dialog.querySelector(".contest-dialog__close").addEventListener("click", close);
  // Clic sur le fond (en dehors de la carte) : fermeture.
  dialog.addEventListener("click", (event) => { if (event.target === dialog) close(); });
  buttons.forEach((button) => button.addEventListener("click", () => {
    dialog.showModal();
    trackEvent("DJ Contest", ev);
  }));
}
