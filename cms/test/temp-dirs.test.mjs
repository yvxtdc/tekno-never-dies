/** Dossiers temporaires des tests : supprimés en fin de processus (succès, échec, interruption) et
    restes de plus de 24 h balayés au démarrage de `npm test`. */
import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tempDir } from "./helpers.mjs";
import { ROOT_PREFIX, STALE_MS, sweepStale, testRoot } from "./temp-dirs.mjs";

const MODULE = fileURLToPath(new URL("./temp-dirs.mjs", import.meta.url));

/** Bac à sable hors de la racine du processus : ce test vérifie justement ce qui reste après lui. */
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "tnd-temp-dirs-test-"));
after(() => fs.rmSync(sandbox, { recursive: true, force: true }));

/**
 * Lance un processus Node (TMPDIR = dir) qui crée sa racine et un fichier dedans, puis exécute fin
 * (code JS). Renvoie { code, signal, root }.
 */
function enfant(dir, fin, { attendreSignal = null } = {}) {
  const code = `
    import fs from "node:fs";
    import path from "node:path";
    import { testRoot } from ${JSON.stringify(MODULE)};
    const root = testRoot();
    fs.mkdirSync(path.join(root, "tnd-site-x"));
    fs.writeFileSync(path.join(root, "tnd-site-x", "f.txt"), "x");
    console.log(root);
    ${fin}`;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", code], {
      env: { ...process.env, TMPDIR: dir, TMP: dir, TEMP: dir },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let out = "";
    child.stderr.resume(); // l'erreur volontaire du cas « exception » n'a pas à s'afficher
    child.stdout.on("data", (d) => {
      out += d;
      if (attendreSignal && out.includes("\n")) child.kill(attendreSignal);
    });
    child.on("error", reject);
    child.on("close", (code, signal) => resolve({ code, signal, root: out.trim().split("\n")[0] }));
  });
}

describe("Dossiers temporaires des tests", () => {
  it("tempDir crée ses dossiers dans la racine du processus, sous le préfixe demandé", () => {
    const dir = tempDir("tnd-essai-");
    assert.equal(path.dirname(dir), testRoot());
    assert.ok(path.basename(testRoot()).startsWith(ROOT_PREFIX));
    assert.ok(path.basename(dir).startsWith("tnd-essai-"));
  });

  for (const [nom, fin, options, attendu] of [
    ["fin normale", "", {}, { code: 0 }],
    ["test en échec (code de sortie 1)", "process.exitCode = 1;", {}, { code: 1 }],
    ["exception non rattrapée", "setTimeout(() => { throw new Error('boum'); }, 0);", {}, { code: 1 }],
    ["interruption (SIGINT, Ctrl+C)", "setInterval(() => {}, 1000);", { attendreSignal: "SIGINT" }, { signal: "SIGINT" }],
    ["arrêt (SIGTERM)", "setInterval(() => {}, 1000);", { attendreSignal: "SIGTERM" }, { signal: "SIGTERM" }]
  ]) {
    it(`racine supprimée en fin de processus : ${nom}`, async () => {
      const dir = fs.mkdtempSync(path.join(sandbox, "cas-"));
      const res = await enfant(dir, fin, options);
      assert.ok(res.root.startsWith(path.join(dir, ROOT_PREFIX)), `racine inattendue : ${res.root}`);
      if ("code" in attendu) assert.equal(res.code, attendu.code);
      if ("signal" in attendu) assert.equal(res.signal, attendu.signal);
      assert.equal(fs.existsSync(res.root), false, "la racine du processus doit avoir disparu");
      assert.deepEqual(fs.readdirSync(dir), []);
    });
  }

  it("balayage : seules les racines tnd-tests-* de plus de 24 h sont supprimées", () => {
    const dir = fs.mkdtempSync(path.join(sandbox, "balayage-"));
    const now = Date.now();
    const creer = (nom, ageMs) => {
      const p = path.join(dir, nom);
      fs.mkdirSync(path.join(p, "tnd-site-a"), { recursive: true });
      const t = new Date(now - ageMs);
      fs.utimesSync(p, t, t);
      return p;
    };
    const vieille = creer(`${ROOT_PREFIX}vieille`, STALE_MS + 60e3);
    const recente = creer(`${ROOT_PREFIX}recente`, 3600e3);
    const autre = creer("tnd-site-autre", STALE_MS * 3);
    fs.writeFileSync(path.join(dir, `${ROOT_PREFIX}fichier`), "pas un dossier");

    assert.deepEqual(sweepStale({ dir, now }), [vieille]);
    assert.equal(fs.existsSync(vieille), false);
    assert.equal(fs.existsSync(recente), true, "une exécution en cours n'est jamais touchée");
    assert.equal(fs.existsSync(autre), true, "rien d'autre que tnd-tests-* n'est touché");
    assert.equal(fs.existsSync(path.join(dir, `${ROOT_PREFIX}fichier`)), true);
  });
});
