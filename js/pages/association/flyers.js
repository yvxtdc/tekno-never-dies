/*
 * Flyers des soirées affichés en petit (affiches du haut de page, chapitres de l'histoire).
 *
 * La vignette de 480 px (flyerThumb, créée par tools/event-pages.mjs) suffit à leur taille d'affichage,
 * même sur un téléphone 3x ; le flyer complet (1080 à 1600 px) n'est chargé que sur un écran qui en a
 * besoin (ordinateur haute densité), via srcset. Sans vignette (soirée pas encore mise en ligne, aperçu
 * du CMS), l'image repasse sur le flyer complet : secoursVignettes.
 */
import { esc, flyerThumb, FLYER_THUMB_W } from "../helpers.js";

/** Largeur supposée du flyer complet : la plus petite des flyers du site (seul le choix en dépend). */
const FLYER_W = 1080;

/**
 * Balise <img> d'un flyer. `sizes` : largeur d'affichage de l'image (attribut HTML sizes).
 * @param {{ slug: string, flyer: string }} ev
 */
export function flyerImg(ev, sizes, attrs = "") {
  const thumb = flyerThumb(ev.slug);
  return `<img src="${esc(thumb)}" srcset="${esc(thumb)} ${FLYER_THUMB_W}w, ${esc(ev.flyer)} ${FLYER_W}w" sizes="${esc(sizes)}" data-flyer="${esc(ev.flyer)}" alt="" ${attrs} />`;
}

/** Vignette introuvable : le flyer complet à la place (une seule fois par image). */
export function secoursVignettes(racine) {
  racine.addEventListener("error", (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.flyer) return;
    const flyer = img.dataset.flyer;
    delete img.dataset.flyer;
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
    img.src = flyer;
  }, true);
}
