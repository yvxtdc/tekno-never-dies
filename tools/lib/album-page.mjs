// Rendu HTML de la page d'un album (galerie-<album>.html) à partir de galerie.html.
// Partagé par tools/album-pages.mjs (pages publiées) et par la prévisualisation du CMS (cms/),
// pour que l'aperçu soit exactement la page publiée.
//
// La page est galerie.html avec, en dur, ce que lisent les robots des réseaux sociaux et des moteurs
// (titre, description, image d'aperçu, adresse canonique) et data-album sur <body> : js/pages/galerie.js
// y affiche directement l'album.
import { SITE } from "../../js/data/site.js";
import { esc, albumPath } from "../../js/pages/helpers.js";
import { albumPreview } from "../../js/components/album-preview.js";

export const OG_W = 1200, OG_H = 630;

/** Remplace l'attribut d'une balise du modèle (erreur si la balise a disparu). */
function setAttr(html, tag, value, attr = "content") {
  const re = new RegExp(`(<${tag} ${attr}=")[^"]*(")`);
  if (!re.test(html)) throw new Error(`galerie.html : balise <${tag}> introuvable`);
  return html.replace(re, (_, a, b) => a + esc(value) + b);
}

/**
 * @param {string} template contenu de galerie.html
 * @param {object} album album de js/data/galerie.js
 * @param {object} options
 * @param {string} options.slug adresse de l'album (albumSlug)
 * @param {number} [options.year] année du bloc de l'album
 * @param {object|null} [options.event] soirée liée
 * @param {string|null} [options.og] chemin de l'image d'aperçu 1200 × 630 si elle existe
 */
export function renderAlbumPage(template, album, { slug, year = "", event = null, og = null }) {
  const url = new URL(albumPath(slug), SITE.url).href;
  const preview = albumPreview(album, { year, event });
  const cover = album.photos?.[(album.cover || 1) - 1] || album.photos?.[0];
  const visual = og || (cover && (cover.full || cover.src || (typeof cover === "string" ? cover : "")));
  let html = template
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(preview.pageTitle)}</title>`)
    .replace(/(\n\s*)(<meta name="viewport")/, `$1<!-- Page de l'album ${esc(album.title)}, générée par tools/album-pages.mjs depuis galerie.html et js/data/galerie.js : ne pas modifier à la main. -->$1$2`)
    .replace(/<body data-page="galerie">/, `<body data-page="galerie" data-album="${esc(slug)}">`)
    // Accueil de la galerie masqué dès le chargement (pas d'éclair avant l'album)
    .replace(/<div class="ga-home" id="ga-home">/, '<div class="ga-home" id="ga-home" hidden>');
  if (!html.includes(`data-album="${esc(slug)}"`) || !html.includes('id="ga-home" hidden')) throw new Error("galerie.html : <body data-page=\"galerie\"> ou #ga-home introuvable");
  html = setAttr(html, 'meta name="description"', preview.description);
  html = setAttr(html, 'meta property="og:title"', preview.title);
  html = setAttr(html, 'meta property="og:description"', preview.description);
  html = setAttr(html, 'meta name="twitter:title"', preview.title);
  html = setAttr(html, 'meta name="twitter:description"', preview.description);
  html = setAttr(html, 'meta property="og:url"', url);
  html = setAttr(html, 'link rel="canonical"', url, "href");
  if (visual) {
    const image = new URL(visual, SITE.url).href;
    html = setAttr(html, 'meta property="og:image"', image);
    html = setAttr(html, 'meta name="twitter:image"', image);
    html = setAttr(html, 'meta property="og:image:alt"', preview.alt);
    if (og) {
      html = setAttr(html, 'meta property="og:image:width"', String(OG_W));
      html = setAttr(html, 'meta property="og:image:height"', String(OG_H));
    } else {
      // Les dimensions et le format du modèle sont ceux de og-image.jpg, pas ceux de la photo.
      html = html.replace(/\n\s*<meta property="og:image:(?:width|height|type)" content="[^"]+" \/>/g, "");
    }
  }
  return html;
}
