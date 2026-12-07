/**
 * Extraits audio des soirées (table audio_files, migration 016) : facultatifs. Contrôle des fichiers
 * importés (MP3 seulement, trames vérifiées, métadonnées retirées, durée et poids limités),
 * permissions, soirée, contrôles avant publication, aperçu, mise en ligne (copie et retrait), import
 * initial (aller-retour identique).
 */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { startCms, copySite, eventInput, tempDir } from "./helpers.mjs";
import { openDatabase } from "../server/db/index.mjs";
import { loadConfig } from "../server/config.mjs";
import { importFromRepo } from "../server/export/import-repo.mjs";
import { buildSiteData } from "../server/export/site-data.mjs";
import { inspectMp3, audioSource } from "../server/services/audio.mjs";
import { blockingProblems } from "../server/services/event-checklist.mjs";

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

// Trame MPEG1 Layer III, 128 kbit/s, 44,1 kHz, sans bourrage : 417 octets, 1152 échantillons (≈ 26 ms)
const FRAME = 417;
const frame = (fill = 0) => { const b = Buffer.alloc(FRAME, fill); b.set([0xff, 0xfb, 0x90, 0x64]); return b; };
const mp3 = (frames, fill = 0) => Buffer.concat(Array.from({ length: frames }, () => frame(fill)));
const seconds = (frames) => frames * 1152 / 44100;
// Étiquette ID3v2 (titre et « pochette ») : taille en entier « synchsafe »
const id3v2 = (payload) => {
  const body = Buffer.from(payload, "latin1");
  const n = body.length;
  return Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, (n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]), body]);
};
const id3v1 = () => { const b = Buffer.alloc(128); b.write("TAGTitre secret de la piste", "latin1"); return b; };

describe("extrait audio : contrôle du fichier importé", () => {
  test("MP3 valide : durée calculée sur les trames, métadonnées ID3v2 et ID3v1 retirées", () => {
    const audio = mp3(400, 0x11);
    const { data, duration } = inspectMp3(Buffer.concat([id3v2("TIT2 Mon titre APIC image"), audio, id3v1()]), "Set de Dann.MP3");
    assert.deepEqual(data, audio, "seules les trames sont conservées");
    assert.equal(duration, Math.round(seconds(400) * 10) / 10);
    assert.ok(!data.includes(Buffer.from("Mon titre")) && !data.includes(Buffer.from("TAG")));
  });

  test("refusés : autre extension, autre format, fichier vide, contenu ajouté, dernière trame coupée", () => {
    const status = (fn) => { try { fn(); } catch (e) { return e.status; } return 200; };
    assert.equal(status(() => inspectMp3(mp3(400), "extrait.wav")), 415);
    assert.equal(status(() => inspectMp3(mp3(400), "extrait")), 415);
    assert.equal(status(() => inspectMp3(Buffer.from("<script>alert(1)</script>".repeat(200)), "faux.mp3")), 415);
    assert.equal(status(() => inspectMp3(Buffer.alloc(0), "vide.mp3")), 400);
    assert.equal(status(() => inspectMp3(Buffer.concat([mp3(400), Buffer.from("<?php echo 1; ?> contenu ajouté")]), "ajout.mp3")), 415);
    assert.equal(status(() => inspectMp3(mp3(400).subarray(0, 400 * FRAME - 100), "coupe.mp3")), 415);
    // Fréquence qui change en cours de route (44,1 puis 48 kHz)
    const other = Buffer.alloc(384); other.set([0xff, 0xfb, 0x94, 0x64]);
    assert.equal(status(() => inspectMp3(Buffer.concat([mp3(200), ...Array.from({ length: 200 }, () => other)]), "melange.mp3")), 415);
  });

  test("durée et poids : moins de 3 s ou plus de 60 s refusés, 3 Mo maximum", () => {
    const status = (buffer) => { try { inspectMp3(buffer, "x.mp3"); } catch (e) { return e.status; } return 200; };
    assert.equal(status(mp3(100)), 400, `${seconds(100).toFixed(1)} s : trop court`);
    assert.equal(status(mp3(2400)), 400, `${seconds(2400).toFixed(1)} s : trop long`);
    assert.equal(status(mp3(2200)), 200, `${seconds(2200).toFixed(1)} s : accepté`);
    assert.equal(status(Buffer.concat([mp3(400), Buffer.alloc(3 * 1024 * 1024)])), 400, "trop lourd");
  });
});

describe("extrait audio : import, soirée, aperçu, mise en ligne", { timeout: 300e3 }, () => {
  let siteDir, cms, editor, admin, audio, eventId;
  before(async () => {
    siteDir = copySite({ git: true });
    cms = await startCms({ importContent: true, siteDir, env: { CMS_PUBLISH_MODE: "commit" } });
    editor = await cms.login("editor");
    admin = await cms.login("admin");
  });
  after(async () => {
    await cms.close();
    fs.rmSync(siteDir, { recursive: true, force: true });
  });

  test("import : anonyme refusé ; fichier nettoyé, stocké sous un nom aléatoire ; même son réutilisé", async () => {
    assert.equal((await cms.client().upload("/api/audio", mp3(400), "x.mp3")).status, 401);
    const bad = await editor.upload("/api/audio", Buffer.from("pas du son"), "x.mp3");
    assert.equal(bad.status, 415);
    assert.equal(cms.db.get("SELECT COUNT(*) AS n FROM audio_files").n, 0, "rien d'enregistré");
    const res = await editor.upload("/api/audio", Buffer.concat([id3v2("TIT2 secret"), mp3(400, 0x22)]), "../../Set ICE.mp3");
    assert.equal(res.status, 201, JSON.stringify(res.data));
    audio = res.data.audio;
    assert.equal(audio.duration, Math.round(seconds(400) * 10) / 10);
    assert.equal(audio.url, `/api/audio/${audio.id}/file`);
    const row = cms.db.get("SELECT * FROM audio_files WHERE id = ?", audio.id);
    assert.match(row.uid, /^[0-9a-f]{12}$/);
    const stored = audioSource(cms.config, row);
    assert.equal(path.dirname(stored), path.join(cms.config.mediaDir, "audio"), "jamais sous le nom fourni");
    assert.deepEqual(fs.readFileSync(stored), mp3(400, 0x22), "métadonnées retirées");
    assert.ok(cms.db.get("SELECT 1 FROM audit_log WHERE action = 'audio.upload'"));
    const again = await editor.upload("/api/audio", mp3(400, 0x22), "copie.mp3");
    assert.equal(again.data.duplicate, true);
    assert.equal(again.data.audio.id, audio.id);
    // Écoute dans l'administration : connecté seulement, type audio, aucune exécution possible
    assert.equal((await cms.client().get(audio.url)).status, 401);
    const file = await editor.get(audio.url);
    assert.equal(file.status, 200);
    assert.equal(file.headers.get("content-type"), "audio/mpeg");
    assert.equal(file.headers.get("content-security-policy"), "default-src 'none'");
    assert.equal((await editor.get("/api/audio/9999/file")).status, 404);
  });

  test("soirée : extrait choisi, inconnu refusé, duplication sans extrait", async () => {
    const created = await editor.post("/api/events", eventInput({ title: "Son de test", slug: "son-de-test-2030", audioId: 9999 }));
    assert.equal(created.status, 422);
    assert.ok(created.data.fields.audioId);
    const ev = (await editor.post("/api/events", eventInput({ title: "Son de test", slug: "son-de-test-2030", audioId: audio.id }))).data;
    eventId = ev.id;
    assert.equal(ev.audioId, audio.id);
    assert.equal(ev.audio.id, audio.id);
    const copy = await editor.post(`/api/events/${ev.id}/duplicate`, {});
    assert.equal(copy.status, 201, JSON.stringify(copy.data));
    assert.equal(copy.data.audioId, null, "une copie ne reprend pas l'extrait");
    assert.equal((await admin.delete(`/api/events/${copy.data.id}`)).status, 200);
    // Lecture puis réenregistrement : l'extrait est conservé
    const full = (await editor.get(`/api/events/${ev.id}`)).data;
    const saved = await editor.put(`/api/events/${ev.id}`, full);
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.equal(saved.data.audioId, audio.id);
  });

  test("aperçu et mise en ligne : chemin exporté, fichier copié dans assets/audio/cms", async () => {
    await editor.post(`/api/events/${eventId}/status`, { action: "publish" });
    const expected = `assets/audio/cms/son-de-test-2030-${cms.db.get("SELECT uid FROM audio_files WHERE id = ?", audio.id).uid}.mp3`;
    const data = buildSiteData(cms.db, { mode: "public" });
    assert.equal(data.events.find((e) => e.slug === "son-de-test-2030").audio, expected);
    const preview = await editor.get(`/preview/site/${expected}`);
    assert.equal(preview.status, 200);
    assert.deepEqual(preview.data, mp3(400, 0x22));
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    assert.match(res.data.log, /Extraits audio : 1 utilisé\(s\), 1 copié\(s\), 0 retiré\(s\)/);
    assert.deepEqual(fs.readFileSync(path.join(siteDir, expected)), mp3(400, 0x22));
    assert.ok(git(siteDir, "show", "--name-only", "--format=", "HEAD").split("\n").includes(expected));
    assert.match(fs.readFileSync(path.join(siteDir, "js/data/events.js"), "utf8"), new RegExp(`"audio": "${expected}"`));
    // Une autre soirée sans extrait n'a pas de champ audio (la page reste telle quelle)
    assert.ok(!("audio" in data.events.find((e) => e.slug !== "son-de-test-2030")));
  });

  test("import initial depuis le dépôt : même extrait, même chemin (aller-retour identique)", async () => {
    const dir = tempDir();
    try {
      const config = loadConfig({ CMS_SKIP_ENV_FILE: "1", CMS_DATA_DIR: dir, CMS_SITE_DIR: siteDir, CMS_LOG_LEVEL: "silent" });
      const db = openDatabase(config.dbFile);
      db.migrate();
      await importFromRepo(db, config);
      const ev = buildSiteData(db, { mode: "public" }).events.find((e) => e.slug === "son-de-test-2030");
      const published = buildSiteData(cms.db, { mode: "public" }).events.find((e) => e.slug === "son-de-test-2030");
      assert.equal(ev.audio, published.audio);
      assert.equal(db.get("SELECT storage FROM audio_files").storage, "repo");
      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("fichier disparu du serveur : erreur bloquante avant publication et programmation", async () => {
    const row = cms.db.get("SELECT * FROM audio_files WHERE id = ?", audio.id);
    const stored = audioSource(cms.config, row);
    const keep = fs.readFileSync(stored);
    fs.rmSync(stored);
    try {
      assert.ok(blockingProblems(cms.db, cms.config, eventId).some((m) => /Extrait audio « .* » introuvable/.test(m)));
      const report = await editor.get(`/api/events/${eventId}/check`);
      assert.equal(report.status, 200);
      assert.ok(JSON.stringify(report.data).includes("file-audio"));
    } finally {
      fs.writeFileSync(stored, keep);
    }
    assert.equal(blockingProblems(cms.db, cms.config, eventId).filter((m) => /Extrait audio/.test(m)).length, 0);
  });

  test("extrait retiré : le fichier publié est supprimé du dépôt à la mise en ligne suivante", async () => {
    const full = (await editor.get(`/api/events/${eventId}`)).data;
    const saved = await editor.put(`/api/events/${eventId}`, { ...full, audioId: null });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    assert.match(res.data.log, /Extraits audio : 0 utilisé\(s\), 0 copié\(s\), 1 retiré\(s\)/);
    assert.deepEqual(fs.readdirSync(path.join(siteDir, "assets/audio/cms")), []);
    assert.doesNotMatch(fs.readFileSync(path.join(siteDir, "js/data/events.js"), "utf8"), /"audio"/);
  });
});
