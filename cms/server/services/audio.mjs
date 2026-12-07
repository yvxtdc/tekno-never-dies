/**
 * Extraits audio des soirées (table audio_files, migration 016) : facultatifs, écoutés sur la page
 * Événements (js/pages/evenements.js, « Le son des nuits »).
 *
 * Sécurité des imports (pas de décodeur audio côté serveur : le fichier est vérifié structurellement) :
 *  - MP3 uniquement (extension .mp3), taille et durée limitées ;
 *  - le flux doit être une suite continue de trames MPEG Layer III valides (en-tête, débit, fréquence,
 *    longueur de chaque trame) : un autre format, un fichier tronqué ou un contenu ajouté est refusé ;
 *  - seules les trames sont conservées : métadonnées ID3v1/ID3v2/APE (titre, pochette, commentaires…)
 *    retirées, rien d'autre que le son n'est publié ;
 *  - stocké sous un nom aléatoire (uid) dans CMS_DATA_DIR/media/audio, jamais sous le nom fourni.
 * Le fichier stocké est exactement celui publié (assets/audio/cms/) : la copie du dépôt Git en est la
 * sauvegarde une fois mis en ligne (docs/cms/exploitation.md § 4).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { now } from "../db/index.mjs";
import { HttpError, badRequest, notFound } from "../http/errors.mjs";
import { cleanFileName } from "./media.mjs";

export const AUDIO_DIR = "assets/audio/cms";
export const MAX_AUDIO_BYTES = 3 * 1024 * 1024;
export const MIN_SECONDS = 3;
export const MAX_SECONDS = 60;

const BITRATES = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
};
const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

/** En-tête de trame MPEG Layer III à la position i : { length, samples, rate } ou null. */
export function frameAt(b, i) {
  if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
  const version = (b[i + 1] >> 3) & 3; // 3 : MPEG1, 2 : MPEG2, 0 : MPEG2.5, 1 : réservé
  const layer = (b[i + 1] >> 1) & 3; // 1 : Layer III
  const bitrateIndex = b[i + 2] >> 4;
  const rateIndex = (b[i + 2] >> 2) & 3;
  if (version === 1 || layer !== 1 || bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) return null;
  const mpeg1 = version === 3;
  const bitrate = BITRATES[mpeg1 ? 1 : 2][bitrateIndex] * 1000;
  const rate = RATES[version][rateIndex];
  const padding = (b[i + 2] >> 1) & 1;
  const length = Math.floor(((mpeg1 ? 144 : 72) * bitrate) / rate) + padding;
  return { length, samples: mpeg1 ? 1152 : 576, rate };
}

/** Taille d'une étiquette ID3v2 en tête de fichier (0 s'il n'y en a pas). */
function id3v2Size(b) {
  if (b.length < 10 || b.subarray(0, 3).toString("latin1") !== "ID3") return 0;
  const size = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
  return 10 + size + (b[5] & 0x10 ? 10 : 0);
}

/**
 * Contrôle complet d'un MP3 importé. Renvoie { data, duration } : data = les seules trames audio
 * (métadonnées retirées). Erreur 415 / 400 explicite sinon.
 */
export function inspectMp3(buffer, originalName) {
  if (!buffer.length) throw badRequest("Le fichier est vide.");
  const ext = path.extname(originalName || "").toLowerCase();
  if (ext !== ".mp3") throw new HttpError(415, "Format non accepté : seuls les fichiers MP3 sont autorisés pour l'extrait audio.");
  if (buffer.length > MAX_AUDIO_BYTES) throw badRequest(`Fichier trop lourd (${(buffer.length / 1048576).toFixed(1)} Mo) : ${MAX_AUDIO_BYTES / 1048576} Mo maximum. Coupez un extrait plus court.`);
  // Début des trames : après une éventuelle étiquette ID3v2 (et quelques octets de bourrage au plus)
  let start = id3v2Size(buffer);
  const searchEnd = Math.min(buffer.length, start + 4096);
  while (start < searchEnd) {
    const f = frameAt(buffer, start);
    if (f && frameAt(buffer, start + f.length)) break;
    start++;
  }
  if (start >= searchEnd) throw new HttpError(415, "Ce fichier n'est pas un MP3 lisible (aucune trame audio MPEG trouvée).");
  let i = start, frames = 0, seconds = 0, rate = null;
  for (;;) {
    const f = frameAt(buffer, i);
    if (!f || i + f.length > buffer.length) break;
    if (rate && f.rate !== rate) throw new HttpError(415, "Ce MP3 change de fréquence d'échantillonnage en cours de route : fichier refusé.");
    rate = f.rate;
    i += f.length;
    frames++;
    seconds += f.samples / f.rate;
  }
  // Fin du fichier : seulement des métadonnées connues (ID3v1 « TAG », APE « APETAGEX ») ou du bourrage
  const rest = buffer.subarray(i);
  const tail = rest.toString("latin1");
  const knownTail = rest.length === 0 || /^(APETAGEX|TAG)/.test(tail) || rest.every((x) => x === 0) || rest.length <= 4;
  if (frames < 10 || !knownTail) throw new HttpError(415, "Ce fichier n'est pas un MP3 valide (trames audio interrompues ou contenu inconnu).");
  if (seconds < MIN_SECONDS) throw badRequest(`Extrait trop court (${seconds.toFixed(1)} s) : ${MIN_SECONDS} secondes minimum.`);
  if (seconds > MAX_SECONDS) throw badRequest(`Extrait trop long (${Math.round(seconds)} s) : ${MAX_SECONDS} secondes maximum. Coupez le passage à faire entendre (15 à 30 s conseillées).`);
  return { data: Buffer.from(buffer.subarray(start, i)), duration: Math.round(seconds * 10) / 10 };
}

const uploadDir = (config) => path.join(config.mediaDir, "audio");

/** Fichier d'un extrait : import (media/audio) ou fichier du dépôt. */
export function audioSource(config, row) {
  if (row.storage === "repo") {
    const file = path.resolve(config.siteDir, row.repo_path);
    if (!file.startsWith(path.resolve(config.siteDir, AUDIO_DIR) + path.sep)) throw new Error("Chemin d'extrait audio invalide");
    return file;
  }
  return path.join(uploadDir(config), `${row.uid}.mp3`);
}

export function serializeAudio(row) {
  if (!row) return null;
  return { id: row.id, originalName: row.original_name, size: row.size, duration: row.duration, url: `/api/audio/${row.id}/file` };
}

export const getAudioRow = (db, id) => (id ? db.get("SELECT * FROM audio_files WHERE id = ?", id) : null);

/** Import d'un extrait (contrôlé, nettoyé, stocké) ; le même son déjà importé est réutilisé. */
export function createAudio(config, db, buffer, originalName, user) {
  const { data, duration } = inspectMp3(buffer, originalName);
  const sha256 = crypto.createHash("sha256").update(data).digest("hex");
  const existing = db.get("SELECT * FROM audio_files WHERE sha256 = ? AND storage = 'upload'", sha256);
  if (existing && fs.existsSync(audioSource(config, existing))) return { audio: existing, duplicate: true };
  const uid = crypto.randomBytes(6).toString("hex");
  fs.mkdirSync(uploadDir(config), { recursive: true });
  const file = path.join(uploadDir(config), `${uid}.mp3`);
  fs.writeFileSync(`${file}.tmp`, data);
  fs.renameSync(`${file}.tmp`, file);
  const { lastInsertRowid } = db.run(
    "INSERT INTO audio_files (uid, storage, original_name, size, duration, sha256, created_by, created_at) VALUES (?, 'upload', ?, ?, ?, ?, ?, ?)",
    uid, cleanFileName(originalName), data.length, duration, sha256, user?.id ?? null, now()
  );
  return { audio: getAudioRow(db, Number(lastInsertRowid)), duplicate: false };
}

/** Import initial : extrait déjà dans le dépôt (assets/audio/cms/…), enregistré tel quel. */
export function registerRepoAudio(config, db, repoPath) {
  const found = db.get("SELECT id FROM audio_files WHERE storage = 'repo' AND repo_path = ?", repoPath);
  if (found) return found.id;
  const file = path.resolve(config.siteDir, repoPath);
  if (!repoPath.startsWith(`${AUDIO_DIR}/`) || !fs.existsSync(file)) return null;
  const data = fs.readFileSync(file);
  let duration = 0;
  try { duration = inspectMp3(data, repoPath).duration; } catch { /* durée inconnue : affichée « ? » */ }
  const { lastInsertRowid } = db.run(
    "INSERT INTO audio_files (uid, storage, repo_path, original_name, size, duration, sha256, created_at) VALUES (?, 'repo', ?, ?, ?, ?, ?, ?)",
    crypto.randomBytes(6).toString("hex"), repoPath, path.basename(repoPath), data.length, duration, crypto.createHash("sha256").update(data).digest("hex"), now()
  );
  return Number(lastInsertRowid);
}

/** Chemin publié de l'extrait d'une soirée : assets/audio/cms/<adresse>-<uid>.mp3 (import : chemin du dépôt). */
export function audioExportPath(row, slug) {
  return row.storage === "repo" ? row.repo_path : `${AUDIO_DIR}/${slug}-${row.uid}.mp3`;
}

/** Nom d'un fichier publié par le CMS dans assets/audio/cms (les autres ne sont jamais retirés). */
export const isCmsAudioName = (name) => /-[0-9a-f]{12}\.mp3$/.test(name);

export function audioFileOr404(config, row) {
  const file = audioSource(config, row);
  if (!fs.existsSync(file)) throw notFound("Fichier audio introuvable.");
  return file;
}
