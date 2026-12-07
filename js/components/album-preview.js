/**
 * Aperçu d'un album de la galerie quand on partage le lien de sa page (galerie-<album>.html) : WhatsApp,
 * Instagram, Messenger, iMessage… et résultats des moteurs de recherche.
 * Utilisé par tools/lib/album-page.mjs (pages françaises et aperçu du CMS) et tools/langues.mjs (de/ et en/) ;
 * photographes et lieu aussi par js/pages/galerie.js (mêmes règles sur la page).
 *
 *   titre       « ICE BOILER v2 · Album photo · 28 novembre 2026 »
 *   description « 106 photos de la soirée ICE BOILER v2, 28 novembre 2026 à Munchhausen. Photos : Studio Ryū.
 *                 Revis la nuit sur le dancefloor avec Tekno Never Dies. »
 *
 * Les textes sont des clés de js/i18n/de.js et en.js (tr) ; sans tr, en français.
 */
const same = (text) => text;
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m));

/** Nom d'un photographe tel que saisi dans la médiathèque (crédit), sans « Crédit photo : ». */
export const creditName = (p) => String((p && p.credit) || "").replace(/^\s*(crédit\s+)?photos?\s*:\s*/i, "").trim();
/** Photographes d'un album (crédits de ses photos), dans l'ordre d'apparition. */
export const albumPhotographers = (photos) => [...new Set((photos || []).map(creditName).filter(Boolean))];

/** Lieu d'une soirée : « Salle polyvalente, 81 rue du Rhin, Munchhausen » → nom de la salle et commune. */
export function eventPlace(ev) {
  const [name, ...rest] = String(ev?.place || "").split(",").map((s) => s.trim()).filter(Boolean);
  return { venue: rest.length ? name : "", town: rest.at(-1) || name || "" };
}

function longDate(ev, locale) {
  const [y, m, d] = ev.date.split("-").map(Number);
  const options = ev.datePrecision === "month" ? { month: "long", year: "numeric" } : { day: "numeric", month: "long", year: "numeric" };
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

/**
 * @param {object} album album de js/data/galerie.js ({ title, eventSlug, photos… })
 * @param {object} [options]
 * @param {number} [options.year] année du bloc de l'album (sans soirée liée)
 * @param {object|null} [options.event] soirée liée (son gallerySlug = eventSlug de l'album)
 * @param {(text: string) => string} [options.tr] traduction d'un texte français
 * @param {string} [options.locale] format des dates
 */
export function albumPreview(album, { year = "", event = null, tr = same, locale = "fr-FR" } = {}) {
  const n = (album.photos || []).length;
  const date = event?.date ? longDate(event, locale) : String(year || "");
  const { town } = eventPlace(event);
  const names = albumPhotographers(album.photos);
  const count = `${n} ${n > 1 ? tr("photos") : tr("photo")}`;
  const lead = town
    ? fill(tr("{count} de la soirée {title}, {date} à {place}."), { count, title: album.title, date, place: town })
    : fill(tr("{count} de la soirée {title}, {date}."), { count, title: album.title, date });
  return {
    // Onglet et résultats des moteurs de recherche
    pageTitle: fill(tr("{title} — Photos — Tekno Never Dies"), { title: album.title }),
    // Aperçu au partage : le titre, « Album photo » et la date
    title: [album.title, tr("Album photo"), date].filter(Boolean).join(" · "),
    description: [
      lead,
      names.length ? `${fill(tr("Photos : {names}"), { names: names.join(", ") })}.` : "",
      tr("Revis la nuit sur le dancefloor avec Tekno Never Dies.")
    ].filter(Boolean).join(" "),
    alt: fill(tr("Photo de l'album {title}"), { title: album.title })
  };
}
