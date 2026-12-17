// Photocopies des photos de l'équipe, pour les affiches de la page Association (js/components/team.js)
//
//   node tools/photocopies.mjs           (re)crée les photocopies manquantes ou périmées, supprime les orphelines
//                                        (lancé par la mise en ligne du CMS et par npm run photocopies)
//   node tools/photocopies.mjs --check   vérifie seulement qu'elles sont à jour (utilisé par validate)
//
// Pourquoi : la photocopie (gris, ombres relevées, noirs bouchés, encre sur le papier) était un filtre SVG appliqué
// en direct à chaque affiche, coûteux à dessiner à chaque défilement, surtout sur téléphone. Elle est calculée ici
// une fois pour toutes. La fiche d'un membre garde sa photo d'origine.
//
// Source : la photo de chaque membre de js/data/equipe.js (CMS) ; sortie : le même chemin sous
// assets/img/photocopies/ (photocopyPath, js/pages/helpers.js), même cadrage que l'original (le point de cadrage
// du CMS reste juste), plus petite (les affiches font moins de 200 px de large). sources.json garde l'empreinte de
// chaque source et la version du traitement : une photo remplacée dans le CMS ou un traitement modifié (VERSION)
// refait la photocopie. Un membre sans photocopie (pas encore générée) garde le filtre en direct (team.js).
// Il faut sharp (npm install).
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const check = process.argv.includes("--check");
const load = (file) => import(pathToFileURL(path.join(ROOT, file)).href);

const { TEAM } = await load("js/data/equipe.js");
const { photocopyPath } = await load("js/pages/helpers.js");

const OUT_DIR = "assets/img/photocopies";
const MANIFEST = `${OUT_DIR}/sources.json`;
// À changer quand le traitement change : toutes les photocopies sont refaites
const VERSION = 1;
const WIDTH = 480;
// Le papier de l'affiche (css/components/association.css, .wall-poster__paper .poster__sheet) : l'encre s'y
// imprime en produit
const PAPER = [0xeb, 0xe7, 0xde];

/** La photocopie d'un pixel gris (0 à 1) : ombres relevées, puis une courbe raide qui bouche les noirs et brûle
    les blancs (les mêmes valeurs que l'ancien filtre SVG #photocopie). */
const TABLE = [0, .02, .24, .58, .86, 1];
function tone(v) {
  const g = Math.min(1, 1.04 * v ** .66);
  const at = g * (TABLE.length - 1);
  const i = Math.min(TABLE.length - 2, Math.floor(at));
  return TABLE[i] + (TABLE[i + 1] - TABLE[i]) * (at - i);
}
const LUT = Array.from({ length: 256 }, (_, v) => tone(v / 255));

const sha1 = (file) => crypto.createHash("sha1").update(fs.readFileSync(file)).digest("hex");
const readManifest = () => {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, MANIFEST), "utf8"));
  } catch {
    return { version: 0, sources: {} };
  }
};

const wanted = new Map();
for (const member of TEAM) {
  const out = photocopyPath(member.photo);
  if (!out) continue;
  if (!fs.existsSync(path.join(ROOT, member.photo))) {
    console.warn(`! ${member.name} : photo introuvable (${member.photo}), pas de photocopie.`);
    continue;
  }
  wanted.set(member.photo, out);
}

const manifest = readManifest();
const stale = [...wanted].filter(([src, out]) =>
  manifest.version !== VERSION || manifest.sources[out] !== sha1(path.join(ROOT, src)) || !fs.existsSync(path.join(ROOT, out)));
const keep = new Set([...wanted.values(), MANIFEST]);
const listFiles = (dir) => (fs.existsSync(path.join(ROOT, dir)) ? fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
  const rel = `${dir}/${d.name}`;
  return d.isDirectory() ? listFiles(rel) : [rel];
}) : []);
const orphans = listFiles(OUT_DIR).filter((file) => !keep.has(file));

if (check) {
  const problems = [
    ...stale.map(([, out]) => `${out} : photocopie manquante ou périmée (lance node tools/photocopies.mjs)`),
    ...orphans.map((file) => `${file} : photocopie orpheline (lance node tools/photocopies.mjs)`)
  ];
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log(`Photocopies de l'équipe à jour (${wanted.size}).`);
  process.exit(0);
}

let sharp;
try {
  sharp = (await import("sharp")).default;
} catch {
  console.error("sharp absent (lance npm install) : photocopies non créées.");
  process.exit(1);
}

const sources = {};
for (const [src, out] of wanted) sources[out] = manifest.sources[out];
for (const [src, out] of stale) {
  const { data, info } = await sharp(path.join(ROOT, src)).rotate().resize({ width: WIDTH, withoutEnlargement: true })
    .removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const pixels = Buffer.alloc(info.width * info.height * 3);
  for (let i = 0, o = 0; i < data.length; i += info.channels, o += 3) {
    // Gris (luminance sRGB, comme feColorMatrix saturate 0), photocopie, puis l'encre en produit sur le papier
    const grey = Math.round(.2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]);
    const ink = LUT[Math.min(255, grey)];
    for (let c = 0; c < 3; c++) pixels[o + c] = Math.round(ink * PAPER[c]);
  }
  fs.mkdirSync(path.dirname(path.join(ROOT, out)), { recursive: true });
  await sharp(pixels, { raw: { width: info.width, height: info.height, channels: 3 } }).webp({ quality: 78 }).toFile(path.join(ROOT, out));
  sources[out] = sha1(path.join(ROOT, src));
  console.log(`+ ${out}`);
}
for (const file of orphans) {
  fs.rmSync(path.join(ROOT, file));
  console.log(`- ${file}`);
}
fs.mkdirSync(path.join(ROOT, OUT_DIR), { recursive: true });
const next = `${JSON.stringify({ version: VERSION, sources: Object.fromEntries(Object.entries(sources).sort()) }, null, 2)}\n`;
if (next !== (fs.existsSync(path.join(ROOT, MANIFEST)) ? fs.readFileSync(path.join(ROOT, MANIFEST), "utf8") : "")) fs.writeFileSync(path.join(ROOT, MANIFEST), next);
console.log(`Photocopies de l'équipe : ${stale.length} créée(s), ${orphans.length} supprimée(s), ${wanted.size} au total.`);
