/**
 * Billets d'une soirée (js/data/events.js, champ tickets, saisi dans le CMS) : tarifs successifs
 * (Early, Regular, Late…) puis la caisse du soir, toujours en dernier.
 *   { label, price, note?, status?: "soldout" | "soon" | "closed", until?: "AAAA-MM-JJ", door?: true }
 * Partagé par la fiche soirée, les données structurées (Google) et les résumés de prix.
 */
import { t, tr, locale } from "../i18n/i18n.js";
import { eventStatus, safeUrl } from "../pages/helpers.js";
import { eventRange } from "../pages/ics.js";

/** Caisse du soir en dernier, ordre des autres conservé. */
export const sortedTickets = (ev) => {
  const list = Array.isArray(ev?.tickets) ? ev.tickets.filter((ticket) => ticket && ticket.label) : [];
  return [...list.filter((ticket) => !ticket.door), ...list.filter((ticket) => ticket.door)];
};

/** Jour à Paris (AAAA-MM-JJ), maintenant ou à l'instant at, pour les fins de vente. */
export const parisToday = (at = Date.now()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date(at));

/** État affiché : available, soldout, soon ou closed (fin de vente passée = closed). */
export function ticketState(ticket, today = parisToday()) {
  const status = ["soldout", "soon", "closed"].includes(ticket.status) ? ticket.status : "available";
  if (status !== "soldout" && ticket.until && today > ticket.until) return "closed";
  return status;
}

/**
 * Lien « Prendre ma place » à afficher, ou "" si la billetterie en ligne est fermée. Source unique pour
 * le bouton du header, le menu, l'accueil, la liste des événements et la fiche (haut et section « Billets ») :
 * - soirée annulée ou passée, ou lien absent / invalide : fermée ;
 * - tarifs en prévente saisis : ouverte seulement si l'un d'eux est en vente (sinon épuisés, terminés
 *   ou pas encore ouverts : il ne reste que la caisse du soir) ;
 * - aucun tarif en prévente saisi : ouverte jusqu'à l'heure de début de la soirée.
 */
export function ticketingUrl(ev, now = Date.now()) {
  const url = safeUrl(ev?.ticketUrl);
  if (!url || ev.cancelled || eventStatus(ev, now) !== "a-venir") return "";
  const presale = sortedTickets(ev).filter((ticket) => !ticket.door);
  if (presale.length) return presale.some((ticket) => ticketState(ticket, parisToday(now)) === "available") ? url : "";
  const range = eventRange(ev);
  return range && now >= range.start.getTime() ? "" : url;
}

/** 10 -> « 10 € », 12.5 -> « 12,50 € », 0 -> « Gratuit ». */
export function formatPrice(price) {
  const n = Number(price);
  if (!Number.isFinite(n)) return "";
  if (n === 0) return tr("Gratuit");
  return new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
}

/** Résumé pour le haut de la fiche et l'accueil : le texte saisi, sinon « Dès 10 € ». */
export function priceSummary(ev) {
  if (ev.price) return tr(ev.price);
  const prices = sortedTickets(ev).map((ticket) => Number(ticket.price)).filter(Number.isFinite);
  if (!prices.length) return "";
  const min = Math.min(...prices);
  return min === 0 && prices.every((p) => p === 0) ? tr("Gratuit") : t("Dès {price}", { price: formatPrice(min) });
}
