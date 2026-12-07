// Crée une page HTML par album de js/data/galerie.js : galerie-<album>.html
//
//   node tools/album-pages.mjs           (re)génère les pages (lancé par npm run calendar et la mise en ligne
//                                        du CMS ; le sitemap est fait par tools/langues.mjs)
//   node tools/album-pages.mjs --check   vérifie seulement qu'elles sont à jour (utilisé par validate)
//
// Pourquoi : les robots des réseaux sociaux (WhatsApp, Instagram, Facebook…) n'exécutent pas de
// JavaScript. galerie.html#album montrerait l'aperçu de la galerie entière ; la page d'un album contient
// en dur son titre, sa description, sa photo de couverture (og:image) et son adresse canonique, et les
// moteurs de recherche l'indexent (sitemap). Le contenu visible reste construit par js/pages/galerie.js.
//
// Modèle : galerie.html (header, footer, styles, scripts), rendu par tools/lib/album-page.mjs (aussi
// utilisé par la prévisualisation du CMS). Ne modifie pas les pages à la main.
//
// Image d'aperçu : la couverture de l'album (choisie dans le CMS, sinon la première photo) recadrée en
// JPEG 1200 × 630 dans assets/img/gallery/og/<album>.jpg. Il faut sharp (npm install) ; l'image est
// recréée quand la couverture est plus récente ; une autre couverture choisie dans le CMS donne un autre nom
// (empreinte du fichier source), l'ancienne image est supprimée. Supprime-la pour la refaire.
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const check = process.argv.includes("--check");
const load = (file) => import(pathToFileURL(path.join(ROOT, file)).href);

const { GALLERY } = await load("js/data/galerie.js");
const { EVENTS } = await load("js/data/events.js");
const { albumSlug, albumPath } = await load("js/pages/helpers.js");
const { renderAlbumPage, OG_W, OG_H } = await load("tools/lib/album-page.mjs");

const OG_DIR = "assets/img/gallery/og";
// Fichier source de la couverture : le JPEG haute qualité si possible
const coverFile = (album) => {
  const cover = album.photos?.[(album.cover || 1) - 1] || album.photos?.[0];
  return typeof cover === "string" ? cover : cover?.full || cover?.src || null;
};

const albums = [];
for (const block of GALLERY) {
  for (const album of block.events) {
    const slug = albumSlug(album);
    if (!slug) continue;
    if (albums.some((a) => a.slug === slug)) throw new Error(`Deux albums ont la même adresse : ${slug}`);
    const event = (album.eventSlug && EVENTS.find((e) => e.gallerySlug === album.eventSlug)) || null;
    const cover = coverFile(album);
    const og = cover ? `${OG_DIR}/${slug}-${crypto.createHash("sha1").update(cover).digest("hex").slice(0, 8)}.jpg` : null;
    albums.push({ album, slug, year: block.year, event, cover, og });
  }
}

/** Crée les images d'aperçu manquantes, plus anciennes que la couverture ou faites d'une autre photo. */
async function makeOgImages() {
  let sharp;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    console.warn("! sharp absent (lance npm install) : images d'aperçu JPEG non créées, la photo de couverture est utilisée.");
    return;
  }
  fs.mkdirSync(path.join(ROOT, OG_DIR), { recursive: true });
  for (const { cover, og } of albums) {
    if (!cover || !fs.existsSync(path.join(ROOT, cover))) continue;
    const src = path.join(ROOT, cover);
    const dest = path.join(ROOT, og);
    if (fs.existsSync(dest) && fs.statSync(dest).mtimeMs >= fs.statSync(src).mtimeMs) continue;
    // Recadrage sur la zone la plus « vivante » de la photo (visages, lumières) plutôt qu'au centre
    await sharp(src).rotate().resize(OG_W, OG_H, { fit: "cover", position: sharp.strategy.attention }).jpeg({ quality: 82, mozjpeg: true }).toFile(dest);
    console.log(`✓ ${og}`);
  }
}
if (!check) await makeOgImages();

const template = fs.readFileSync(path.join(ROOT, "galerie.html"), "utf8");
const expected = new Map(albums.map(({ album, slug, year, event, og }) => [
  albumPath(slug),
  renderAlbumPage(template, album, { slug, year, event, og: og && fs.existsSync(path.join(ROOT, og)) ? og : null })
]));

const problems = [];
for (const [name, html] of expected) {
  const file = path.join(ROOT, name);
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === html) continue;
  if (check) problems.push(`${name} pas à jour`);
  else {
    fs.writeFileSync(file, html);
    console.log(`✓ ${name}`);
  }
}

// Pages des albums retirés de galerie.js
for (const name of fs.readdirSync(ROOT).filter((f) => /^galerie-.+\.html$/.test(f) && !expected.has(f))) {
  if (check) problems.push(`${name} ne correspond plus à aucun album`);
  else {
    fs.rmSync(path.join(ROOT, name));
    console.log(`✗ ${name} supprimée`);
  }
}

// Images d'aperçu des albums retirés ou d'une ancienne couverture
if (!check && fs.existsSync(path.join(ROOT, OG_DIR))) {
  const keep = new Set(albums.map((a) => a.og));
  for (const name of fs.readdirSync(path.join(ROOT, OG_DIR))) {
    if (keep.has(`${OG_DIR}/${name}`)) continue;
    fs.rmSync(path.join(ROOT, OG_DIR, name));
    console.log(`✗ ${OG_DIR}/${name} supprimée`);
  }
}

if (problems.length) {
  console.error(problems.map((p) => `✗ ${p} (lance : npm run calendar)`).join("\n"));
  process.exit(1);
}
console.log(check ? "Pages des albums à jour." : `${expected.size} page(s) d'album à jour.`);
