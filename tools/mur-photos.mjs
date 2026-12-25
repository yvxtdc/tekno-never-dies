// Prépare les photos du mur de la page L'association à partir du dossier des originaux.
//
//   node tools/mur-photos.mjs           (ou : npm run mur-photos) convertit les photos et réécrit le manifeste
//   node tools/mur-photos.mjs --check   vérifie seulement que tout est à jour (utilisé par validate)
//
// Originaux : media-sources/association-mur/ à la racine du dépôt (jpg, jpeg, png, webp ; ignoré par Git :
// ils ne sont jamais publiés). Les sous-dossiers sont ignorés : en-attente/ garde les photos dont la
// publication n'est pas encore autorisée (personne reconnaissable).
// Pour chaque original : orientation EXIF appliquée, puis toutes les métadonnées supprimées (GPS compris),
// deux WebP de 480 et 960 px de large dans assets/img/association/mur/photos/ (<id>-480.webp, <id>-960.webp ;
// id = nom de l'original en slug), et une entrée du manifeste js/pages/association/mur-photos.js (généré :
// ne pas le modifier). Les WebP d'un original retiré sont supprimés. Le dossier des WebP est géré par cet
// outil seul.
//
// Sans le dossier des originaux (dépôt cloné, serveur du CMS, CI), --check vérifie seulement que le
// manifeste et les WebP sont cohérents. Mode d'emploi : docs/association.md, « Photos du mur ».
//
// sharp n'est chargé que pour convertir ou remesurer les originaux : --check sans les originaux n'a besoin
// d'aucune dépendance (le déploiement GitHub Pages lance validate sans npm ci). Les WebP publiés y sont lus
// par lireWebp (en-tête RIFF : dimensions, blocs de métadonnées).
import { readdir, readFile, writeFile, mkdir, unlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCES = path.join(ROOT, "media-sources/association-mur");
const SORTIE = path.join(ROOT, "assets/img/association/mur/photos");
const MANIFESTE = path.join(ROOT, "js/pages/association/mur-photos.js");
const TAILLES = [480, 960];
const QUALITE = 72;
const IMAGES = /\.(jpe?g|png|webp)$/i;
const HEIC = /\.(heic|heif)$/i; // HEIC (photos d'iPhone) : le sharp installé ne lit pas le HEVC
const check = process.argv.includes("--check");

const web = (p) => path.relative(ROOT, p).split(path.sep).join("/");
const slug = (s) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const fichier = (id, taille) => path.join(SORTIE, `${id}-${taille}.webp`);
const SORTIE_RE = /^([a-z0-9-]+)-(480|960)\.webp$/;
const erreurs = [];

/** sharp, chargé à la demande (null s'il n'est pas installé). */
let sharpCharge;
async function chargerSharp() {
  if (sharpCharge === undefined) {
    try {
      sharpCharge = (await import("sharp")).default;
    } catch {
      sharpCharge = null;
    }
  }
  return sharpCharge;
}

/**
 * En-tête d'un WebP, lu sans dépendance : dimensions et blocs de métadonnées (EXIF, XMP, ICCP).
 * Format RIFF : « RIFF », taille, « WEBP », puis des blocs (code de 4 lettres, taille sur 4 octets,
 * contenu complété à une longueur paire). null si ce n'est pas un WebP.
 */
function lireWebp(buf) {
  if (buf.length < 20 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") return null;
  let w = 0, h = 0;
  const metadonnees = [];
  for (let o = 12; o + 8 <= buf.length; ) {
    const id = buf.toString("ascii", o, o + 4);
    const n = buf.readUInt32LE(o + 4);
    const d = o + 8;
    if (d + n > buf.length) return null;
    if (id === "VP8X") {
      w = buf.readUIntLE(d + 4, 3) + 1;
      h = buf.readUIntLE(d + 7, 3) + 1;
    } else if (id === "VP8 " && !w) {
      w = buf.readUInt16LE(d + 6) & 0x3fff;
      h = buf.readUInt16LE(d + 8) & 0x3fff;
    } else if (id === "VP8L" && !w) {
      const bits = buf.readUInt32LE(d + 1);
      w = (bits & 0x3fff) + 1;
      h = ((bits >>> 14) & 0x3fff) + 1;
    } else if (id === "EXIF" || id === "XMP " || id === "ICCP") {
      metadonnees.push(id.trim());
    }
    o = d + n + (n & 1);
  }
  return { w, h, metadonnees };
}

/** Manifeste écrit dans le dépôt : [{ id, src480, src960, w, h, orientation, luminosite }]. */
async function lireManifeste() {
  if (!existsSync(MANIFESTE)) return null;
  const mod = await import(`${pathToFileURL(MANIFESTE).href}?t=${Date.now()}`);
  return mod.MUR_PHOTOS;
}

function texteManifeste(photos) {
  const lignes = photos.map((p) => `  ${JSON.stringify(p)}`).join(",\n");
  return `// Fichier généré par tools/mur-photos.mjs (npm run mur-photos) : ne pas modifier.
// Photos du mur de la page L'association, dans l'ordre des originaux (media-sources/association-mur/).
// w, h : taille du WebP de 960 px ; luminosite : moyenne de 0 (noir) à 1 (blanc), compensée en CSS.
export const MUR_PHOTOS = [
${lignes}
];
`;
}

const orientation = (w, h) => (Math.abs(w - h) / Math.max(w, h) < 0.05 ? "carre" : w > h ? "paysage" : "portrait");

/** Originaux du dossier, dans l'ordre naturel des noms (image2 avant image10). */
async function lireSources() {
  const noms = (await readdir(SOURCES, { withFileTypes: true })).filter((e) => e.isFile()).map((e) => e.name);
  for (const nom of noms.filter((n) => HEIC.test(n))) {
    erreurs.push(`${nom} : format HEIC non pris en charge (le sharp installé ne lit pas le HEVC) : l'exporter en JPEG`);
  }
  const sources = noms.filter((n) => IMAGES.test(n)).sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
  const ids = new Map();
  for (const nom of sources) {
    const id = slug(path.parse(nom).name);
    if (!id) erreurs.push(`${nom} : nom sans lettre ni chiffre, à renommer`);
    else if (ids.has(id)) erreurs.push(`${nom} et ${ids.get(id)} donnent le même nom de sortie (${id}) : en renommer un`);
    else ids.set(id, nom);
  }
  return [...ids].map(([id, nom]) => ({ id, nom, chemin: path.join(SOURCES, nom) }));
}

/** Convertit un original : WebP sans métadonnées, et son entrée du manifeste. */
async function convertir({ id, chemin }) {
  const sharp = await chargerSharp();
  // rotate() sans argument : applique l'orientation EXIF ; sharp n'écrit aucune métadonnée par défaut
  const base = sharp(chemin, { failOn: "error" }).rotate();
  let w = 0, h = 0;
  for (const taille of TAILLES) {
    const info = await base.clone().resize({ width: taille, withoutEnlargement: true }).webp({ quality: QUALITE, effort: 6 }).toFile(fichier(id, taille));
    if (taille === 960) ({ width: w, height: h } = info);
  }
  return { id, src480: web(fichier(id, 480)), src960: web(fichier(id, 960)), w, h, orientation: orientation(w, h), luminosite: await luminosite(base) };
}

/** Luminosité moyenne de l'original orienté, de 0 (noir) à 1 (blanc), arrondie au centième. */
async function luminosite(base) {
  const { channels } = await base.clone().resize({ width: 200 }).greyscale().stats();
  return Math.round((channels[0].mean / 255) * 100) / 100;
}

/** Cohérence du manifeste et des WebP (sans les originaux). */
async function verifierSorties(photos) {
  if (!Array.isArray(photos)) return void erreurs.push(`${web(MANIFESTE)} absent : lance npm run mur-photos`);
  const attendus = new Set();
  for (const p of photos) {
    for (const taille of TAILLES) {
      const f = fichier(p.id, taille);
      attendus.add(path.basename(f));
      if (p[`src${taille}`] !== web(f)) erreurs.push(`${web(MANIFESTE)} : ${p.id}, src${taille} devrait être ${web(f)}`);
      if (!existsSync(f)) { erreurs.push(`${web(f)} absent (manifeste : ${p.id}) : lance npm run mur-photos`); continue; }
      const m = lireWebp(await readFile(f));
      if (!m) { erreurs.push(`${web(f)} : n'est pas un WebP lisible`); continue; }
      if (m.metadonnees.length) erreurs.push(`${web(f)} : contient encore des métadonnées (${m.metadonnees.join(", ")})`);
      if (taille === 960 && (m.w !== p.w || m.h !== p.h)) erreurs.push(`${web(f)} : ${m.w}×${m.h}, le manifeste dit ${p.w}×${p.h}`);
    }
  }
  const presents = existsSync(SORTIE) ? await readdir(SORTIE) : [];
  for (const f of presents) if (!attendus.has(f)) erreurs.push(`${web(path.join(SORTIE, f))} : absent du manifeste (lance npm run mur-photos)`);
}

const sourcesPresentes = existsSync(SOURCES);

if (check) {
  const photos = await lireManifeste();
  await verifierSorties(photos);
  if (sourcesPresentes && Array.isArray(photos)) {
    const sources = await lireSources();
    const ids = sources.map((s) => s.id).join(", ");
    if (ids !== photos.map((p) => p.id).join(", ")) erreurs.push(`photos du mur : les originaux (${ids || "aucun"}) ne correspondent pas au manifeste : lance npm run mur-photos`);
    // Un original remplacé sous le même nom : remesuré (proportions après orientation EXIF, luminosité) et
    // comparé au manifeste. Pas de comparaison de dates : une copie du dépôt ou un checkout les change.
    const parId = new Map(photos.map((p) => [p.id, p]));
    const sharp = await chargerSharp();
    if (!sharp) erreurs.push("sharp absent (lance npm install) : les originaux présents ne peuvent pas être comparés au manifeste");
    for (const s of sharp ? sources : []) {
      const p = parId.get(s.id);
      if (!p) continue;
      try {
        const base = sharp(s.chemin, { failOn: "error" }).rotate();
        const { info } = await base.clone().resize({ width: 64 }).raw().toBuffer({ resolveWithObject: true });
        const ecart = Math.abs(info.width / info.height - p.w / p.h) / (p.w / p.h);
        if (ecart > 0.03 || (await luminosite(base)) !== p.luminosite) erreurs.push(`${s.nom} a changé depuis la conversion : lance npm run mur-photos`);
      } catch (e) {
        erreurs.push(`${s.nom} : illisible (${e.message})`);
      }
    }
  }
  if (erreurs.length) {
    for (const e of erreurs) console.error(`✗ ${e}`);
    process.exit(1);
  }
  console.log(`Photos du mur à jour${sourcesPresentes ? "" : " (originaux absents : manifeste et WebP seulement)"}.`);
} else {
  if (!sourcesPresentes) {
    console.error(`Dossier des originaux introuvable : ${web(SOURCES)} (voir docs/association.md, « Photos du mur »)`);
    process.exit(1);
  }
  if (!(await chargerSharp())) {
    console.error("sharp absent : lance npm install avant npm run mur-photos");
    process.exit(1);
  }
  const sources = await lireSources();
  await mkdir(SORTIE, { recursive: true });
  const photos = [];
  for (const s of sources) {
    try {
      photos.push(await convertir(s));
      console.log(`  ${s.nom} → ${s.id} (${photos.at(-1).orientation}, luminosité ${photos.at(-1).luminosite})`);
    } catch (e) {
      erreurs.push(`${s.nom} : illisible (${e.message})`);
    }
  }
  // WebP orphelins (original retiré ou renommé) : supprimés
  const gardes = new Set(photos.flatMap((p) => TAILLES.map((t) => path.basename(fichier(p.id, t)))));
  for (const f of await readdir(SORTIE)) {
    if (SORTIE_RE.test(f) && !gardes.has(f)) {
      await unlink(path.join(SORTIE, f));
      console.log(`  supprimé : ${web(path.join(SORTIE, f))}`);
    }
  }
  const texte = texteManifeste(photos);
  const avant = existsSync(MANIFESTE) ? await readFile(MANIFESTE, "utf8") : "";
  if (texte !== avant) await writeFile(MANIFESTE, texte);
  console.log(`${photos.length} photo(s) du mur → ${web(SORTIE)}, manifeste ${web(MANIFESTE)}${texte === avant ? " (inchangé)" : ""}.`);
  if (erreurs.length) {
    for (const e of erreurs) console.error(`✗ ${e}`);
    process.exit(1);
  }
}
