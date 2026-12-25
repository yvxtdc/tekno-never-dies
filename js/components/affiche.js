/**
 * Affiche de rue : un membre du crew (page L'association, js/pages/association.js), sa photo du CMS
 * vieillie en CSS (css/components/affiche.css) : aucune image « cuite ». Le rendu est une chaîne HTML :
 * aucun accès au DOM, le module reste importable sous Node.
 *
 *   button.affiche.affiche--{a|b|c}.affiche--v{1|2|3}[data-member]
 *     span.affiche__papier        coins déchirés (masque v1 à v3), format 262/338
 *       img.affiche__photo        photo du membre, cadrée sur --focus ; sans photo : .affiche__sans-photo
 *       span.affiche__voile       éclaircit les ombres (mix-blend-mode: screen), comme un tirage un peu passé
 *       span.affiche__teinte      voile violet en mix-blend-mode: color (unifie les photos)
 *       span.affiche__bandeau     texte « imprimé » du modèle A, B ou C (jamais le nom du membre)
 *       span.affiche__fx          plis, bulles de colle, reflet glacé (calque v1 à v3)
 *
 * Le modèle d'impression suit le rang (index % 3) ; le masque et le calque fx sont décalés d'un rang
 * ((index + 1) % 3) : deux affiches voisines ne se ressemblent jamais. Le nom et le rôle ne servent
 * qu'au nom accessible du bouton (label) et à la fiche (js/components/team.js, ouverte par data-member).
 */
import { esc } from "../pages/helpers.js";

export const MODELES = ["a", "b", "c"];

// Cadrage par défaut d'une photo de membre (celui des cartes de l'équipe : team-layout.js)
const FOCUS = "50% 30%";
const CADRAGE = /^\d{1,3}(?:\.\d+)?% \d{1,3}(?:\.\d+)?%$/;

/* Textes imprimés sur l'affiche : décoratifs (aria-hidden) et jamais traduits (translate="no"), comme
   une affiche réelle. */
const BANDEAUX = {
  a: `<span class="affiche__bandeau"><b>TND6TEM</b><small>Tekno Never Dies · Sound System</small></span>`,
  b: `<span class="affiche__bandeau"><span class="affiche__haut"><b>Tekno Never Dies</b><small>Lauterbourg</small></span><b class="affiche__tnd">TND<small>6TEM</small></b></span>`,
  c: `<span class="affiche__bandeau"><b>TND6TEM</b><small>Collectif tekno · Nord Alsace</small><i>67</i></span>`
};

/**
 * HTML d'une affiche.
 * @param {object} member  membre de js/data/equipe.js (slug, photo, layout.photo.position)
 * @param {number} index   rang dans la liste (modèle, masque et calque)
 * @param {string} label   nom accessible du bouton, déjà traduit : « {nom}, {rôle} : ouvrir la fiche »
 */
export function afficheHTML(member, index, label) {
  const photo = member.photo || "";
  // Membre sans photo : affiche typographique, toujours au modèle C
  const modele = photo ? MODELES[index % 3] : "c";
  const variante = ((index + 1) % 3) + 1;
  const cadrage = member.layout?.photo?.position;
  const focus = CADRAGE.test(cadrage ?? "") ? cadrage : FOCUS;
  const visuel = photo
    ? `<img class="affiche__photo" src="${esc(photo)}" alt="" width="720" height="900" loading="lazy" decoding="async" />`
    : `<span class="affiche__sans-photo">TND<br />6TEM</span>`;
  return `<button type="button" class="affiche affiche--${modele} affiche--v${variante}" data-member="${esc(member.slug)}" aria-label="${esc(label)}">`
    + `<span class="affiche__papier" style="--focus:${esc(focus)}" aria-hidden="true" translate="no">`
    + visuel
    + `<span class="affiche__voile"></span><span class="affiche__teinte"></span>${BANDEAUX[modele]}<span class="affiche__fx"></span>`
    + `</span></button>`;
}
