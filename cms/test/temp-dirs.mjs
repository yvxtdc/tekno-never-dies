/**
 * Dossiers temporaires des tests : tous dans un dossier racine propre au processus de test
 * (os.tmpdir()/tnd-tests-XXXXXX), supprimé en entier à la fin du processus, que les tests aient
 * réussi, échoué ou été interrompus (Ctrl+C, kill). Un processus tué sans pouvoir réagir (kill -9,
 * machine arrêtée) laisse sa racine : `npm test` supprime au démarrage (script pretest) les racines
 * de plus de 24 h, jamais celles d'une exécution en cours.
 *
 * Utilisé par helpers.mjs (tempDir) ; lancé seul : `node cms/test/temp-dirs.mjs --sweep`.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT_PREFIX = "tnd-tests-";
/** Âge au-delà duquel une racine laissée par une exécution précédente est supprimée. */
export const STALE_MS = 24 * 3600e3;

let root = null;

function removeRoot() {
  if (!root) return;
  try {
    fs.rmSync(root, { recursive: true, force: true });
  } catch {
    // Rien à faire de plus en sortie de processus : le prochain `npm test` la balaiera
  }
  root = null;
}

/** Racine du processus, créée au premier besoin, avec son nettoyage en sortie. */
export function testRoot() {
  if (root) return root;
  root = fs.mkdtempSync(path.join(os.tmpdir(), ROOT_PREFIX));
  process.on("exit", removeRoot);
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.once(signal, () => {
      removeRoot();
      // Puis le comportement normal du signal (fin du processus avec le bon code)
      process.kill(process.pid, signal);
    });
  }
  return root;
}

/**
 * Supprime les racines tnd-tests-* de plus de maxAgeMs (date de modification) dans dir.
 * Renvoie les chemins supprimés.
 */
export function sweepStale({ dir = os.tmpdir(), maxAgeMs = STALE_MS, now = Date.now() } = {}) {
  const removed = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith(ROOT_PREFIX)) continue;
    const full = path.join(dir, entry.name);
    try {
      if (now - fs.statSync(full).mtimeMs < maxAgeMs) continue;
      fs.rmSync(full, { recursive: true, force: true });
      removed.push(full);
    } catch {
      // Dossier disparu entre-temps ou illisible : on passe au suivant
    }
  }
  return removed;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv.includes("--sweep")) {
  const removed = sweepStale();
  if (removed.length) console.log(`Tests : ${removed.length} dossier(s) temporaire(s) de plus de 24 h supprimé(s).`);
}
