// Crédit d'une photo, affiché sous les photos par la galerie et la fiche soirée.
// 1. Crédit saisi dans la médiathèque du CMS (champ « Crédit », exporté avec la photo : photo.credit),
//    affiché « Crédit photo : <nom> » (un « Photo : » ou « Crédit photo : » saisi en tête est retiré).
// 2. Sinon, photos d'ICE BOILER 2025 (photographe externe), reconnues au dossier de l'image.
// Les textes sont des clés de traduction de js/i18n/de.js et en.js : les modifier oblige à mettre à jour
// les deux dictionnaires.
import { t, tr } from "../i18n/i18n.js";

const ICE_BOILER_PHOTO_PREFIX = "assets/img/gallery/2025/ice-boiler/";
const ICE_BOILER_PHOTO_CREDIT = "Crédit photo : Jennifer Samtmann (Nebula Studio)";

/** Crédit en français reconnu au chemin de l'image (photos importées avant le CMS), ou "". */
export function photoCreditFor(src) {
  return src?.startsWith(ICE_BOILER_PHOTO_PREFIX) ? ICE_BOILER_PHOTO_CREDIT : "";
}

/** Crédit à afficher (dans la langue de la page) pour une photo { src, credit? }, ou "". */
export function photoCredit(photo) {
  const name = String(photo?.credit || "").replace(/^\s*(crédit\s+)?photos?\s*:\s*/i, "").trim();
  if (name) return t("Crédit photo : {name}", { name });
  return tr(photoCreditFor(photo?.src));
}
