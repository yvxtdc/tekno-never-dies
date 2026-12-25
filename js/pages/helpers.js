/** Petits outils réutilisés par les scripts de pages (formatage de date, échappement HTML, etc). */

import { lang, locale } from "../i18n/i18n.js";

/** "2026-11-14" -> "14 novembre 2026" (« 14. November 2026 », « 14 November 2026 ») ; précision « month » : sans le jour. */
export function formatDate(iso, precision = "day") {
  const [y, m, d] = iso.split("-").map(Number);
  const options = precision === "month" ? { month: "long", year: "numeric" } : { day: "numeric", month: "long", year: "numeric" };
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Horaires : "21h00 – 4h00" en français, "21:00 – 4:00" en allemand et en anglais. */
export function formatTime(text = "") {
  return lang === "fr" ? text : String(text).replace(/(\d{1,2})h(\d{2})/g, "$1:$2");
}

/** Date et heure à Paris (maintenant, ou à l'instant at) : "2026-11-29T00:30" (se compare comme du texte). */
function parisNow(at = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date(at));
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/**
 * "a-venir" ou "passe", calculé depuis la date à l'heure de Paris (quel que soit le fuseau du
 * visiteur) : plus besoin de changer le statut à la main. Une soirée reste « à venir » toute la
 * journée de sa date, et jusqu'à son heure de fin si elle finit après minuit ("21h00 – 4h00" : jusqu'à
 * 4 h le lendemain), pour garder itinéraire et agenda pendant la soirée.
 * at : instant de référence (aperçu ?maintenant= de la fiche en local), maintenant par défaut.
 */
export function eventStatus(ev, at = Date.now()) {
  const now = parisNow(at);
  const [start, end] = [...String(ev.time || "").matchAll(/(\d{1,2})h(\d{2})/g)].map((m) => `${m[1].padStart(2, "0")}:${m[2]}`);
  if (ev.datePrecision !== "month" && start && end && end < start) {
    const [y, m, d] = ev.date.split("-").map(Number);
    const nextDay = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    return now < `${nextDay}T${end}` ? "a-venir" : "passe";
  }
  return ev.date >= now.slice(0, 10) ? "a-venir" : "passe";
}

/**
 * Zoom des grands écrans (css/style.css, « Zoom des grands écrans ») : 1,25 si 1 px de mise en page
 * occupe 1,25 px à l'écran, 1 sinon. Les positions de la souris (clientX), getBoundingClientRect() et
 * scrollY sont en pixels d'écran ; offsetWidth / offsetTop et les styles posés en px, en pixels de mise
 * en page : diviser les premières par ce facteur avant de les poser dans un style.
 */
export function layoutZoom() {
  if (typeof document === "undefined") return 1;
  const root = document.documentElement;
  const zoom = root.offsetWidth ? root.getBoundingClientRect().width / root.offsetWidth : 1;
  return Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
}

/** Échappe le texte avant de l'insérer dans du HTML (innerHTML). */
export function esc(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

/**
 * Lien externe sûr : seules les adresses https:// (ou http://) sont gardées. Évite qu'une faute de
 * frappe ou un lien piégé dans js/data (« javascript:… ») se retrouve dans un href. Sinon : "".
 */
export function safeUrl(url) {
  try {
    const { protocol, href } = new URL(String(url ?? ""));
    return protocol === "https:" || protocol === "http:" ? href : "";
  } catch {
    return "";
  }
}

/** Vignette grise avec une légende, utilisée tant qu'aucune vraie photo n'est fournie. */
export function placeholderThumb(label = "Photo à ajouter") {
  return `<div class="thumb thumb--placeholder"><span>${esc(label)}</span></div>`;
}

/** Vignette réelle si une image est définie, sinon le placeholder ci-dessus. */
export function thumb(src, alt, label) {
  return src
    ? `<div class="thumb"><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async" /></div>`
    : placeholderThumb(label);
}

/**
 * Statistiques : compte un clic dans GoatCounter (rubrique « événements » du tableau de bord),
 * ex. track("Billetterie · ICE BOILER v2"). Sans effet si le compteur n'est pas chargé
 * (site ouvert en local, bloqueur de traceurs…).
 */
export function track(name) {
  window.goatcounter?.count?.({ path: name, title: document.title, event: true });
}

/**
 * Nom d'un clic lié à une soirée : « Catégorie · <adresse de la fiche> » (ex. « Billetterie ·
 * ice-boiler-v2-2026 »). L'adresse identifie la soirée même si son titre change ou si deux soirées ont le
 * même titre ; après un renommage, l'ancienne adresse reste rattachée à la soirée (EVENT_REDIRECTS).
 * Les clics enregistrés avant ce format (« Billetterie · <titre> ») restent lus par le CMS.
 */
export function eventTrackName(category, ev) {
  return `${category} · ${ev.slug}`;
}

/** Compte un clic lié à une soirée (titre lisible en libellé dans GoatCounter). */
export function trackEvent(category, ev) {
  if (!ev?.slug) return track(`${category} · ?`);
  window.goatcounter?.count?.({ path: eventTrackName(category, ev), title: `${category} · ${ev.title}`, event: true });
}

/**
 * Adresse de la fiche d'une soirée : "evenement-ice-boiler-v2-2026.html". Les fiches sont des pages
 * statiques générées par tools/event-pages.mjs (npm run calendar), lisibles par les réseaux sociaux.
 */
export function eventPath(slug) {
  return `evenement-${slug}.html`;
}

/** Largeur (px) de la vignette d'un flyer : assez pour une petite affiche, même sur un téléphone 3x. */
export const FLYER_THUMB_W = 480;

/**
 * Vignette du flyer d'une soirée : "assets/img/events/og/ice-boiler-v2-2026-480.webp", créée par
 * tools/event-pages.mjs à côté de l'image d'aperçu. Une page qui l'affiche garde le flyer complet en
 * secours : une soirée pas encore mise en ligne (aperçu du CMS) n'a pas encore de vignette.
 */
export function flyerThumb(slug) {
  return `assets/img/events/og/${slug}-${FLYER_THUMB_W}.webp`;
}

/**
 * Adresse d'un album de la galerie (js/data/galerie.js) : son eventSlug (identifiant saisi dans le CMS),
 * sinon tirée du titre. Sert d'ancre (galerie.html#ice-boiler-v2) et de nom de sa page.
 */
export function albumSlug(album) {
  const fromTitle = String(album.title || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return album.eventSlug || fromTitle;
}

/**
 * Page d'un album : "galerie-ice-boiler-v2.html", générée par tools/album-pages.mjs (aperçu au partage,
 * moteurs de recherche) ; le contenu visible est construit par js/pages/galerie.js.
 */
export function albumPath(slug) {
  return `galerie-${slug}.html`;
}

/** Suite de nombres pseudo-aléatoires (0 à 1) tirée d'un texte : la même soirée a toujours le même dessin. */
export function seeded(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** Lit un paramètre de l'URL, ex : readParam("slug") pour ?slug=xyz */
export function readParam(name) {
  return new URLSearchParams(location.search).get(name);
}
