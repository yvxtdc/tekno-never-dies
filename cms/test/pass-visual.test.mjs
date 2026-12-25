/**
 * Visuel du billet sur la page Événements (migration 017) : photo de la médiathèque OU illustration
 * dessinée (js/components/pass-scenes.js), jamais les deux ; sinon visuel automatique. Enregistrement,
 * validation, export, import initial (aller-retour identique), duplication, utilisation des médias,
 * libellé de l'historique, rendu des illustrations.
 */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { startCms, copySite, eventInput, testImage, tempDir } from "./helpers.mjs";
import { openDatabase } from "../server/db/index.mjs";
import { loadConfig } from "../server/config.mjs";
import { importFromRepo } from "../server/export/import-repo.mjs";
import { buildSiteData } from "../server/export/site-data.mjs";
import { mediaUsage } from "../server/services/media.mjs";
import { showValue } from "../server/services/schedule-targets.mjs";
import { PASS_SCENES, PASS_SCENE_IDS, passSceneSvg } from "../../js/components/pass-scenes.js";

describe("illustrations du billet (module partagé)", () => {
  test("dix illustrations, identifiants uniques, SVG autonome et déterministe", () => {
    assert.equal(PASS_SCENES.length, 10);
    assert.equal(new Set(PASS_SCENE_IDS).size, 10);
    for (const id of PASS_SCENE_IDS) {
      const svg = passSceneSvg(id, { seed: "soiree-test", djs: 3, crowd: 1 });
      assert.match(svg.trim(), /^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, id);
      assert.ok(svg.trim().endsWith("</svg>"), id);
      assert.ok(!/<script|on\w+=|href="(?!#)/i.test(svg), `${id} : ni script ni lien externe`);
      assert.equal(svg, passSceneSvg(id, { seed: "soiree-test", djs: 3, crowd: 1 }), `${id} : même dessin à chaque rendu`);
    }
  });

  test("automatique : scène de nuit, coucher de soleil pour un début en journée ; inconnue = automatique", () => {
    const auto = passSceneSvg("", { seed: "x", startHour: 22 });
    assert.equal(auto, passSceneSvg("inconnue", { seed: "x", startHour: 22 }));
    assert.notEqual(passSceneSvg("", { seed: "x", startHour: 14 }), auto);
  });
});

describe("visuel du billet : soirée, export, import", { timeout: 300e3 }, () => {
  let siteDir, cms, editor, photo, eventId;
  before(async () => {
    siteDir = copySite({ git: true });
    cms = await startCms({ importContent: true, siteDir });
    editor = await cms.login("editor");
    photo = (await editor.upload("/api/media", await testImage({ width: 1200, height: 900, format: "jpeg" }), "billet.jpg")).data.media;
  });
  after(async () => {
    await cms.close();
    fs.rmSync(siteDir, { recursive: true, force: true });
  });

  test("par défaut : automatique (ni photo ni illustration), rien d'exporté", async () => {
    const res = await editor.post("/api/events", eventInput({ title: "Billet auto", slug: "billet-auto-2030" }));
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(res.data.passMediaId, null);
    assert.equal(res.data.passScene, "");
    await editor.post(`/api/events/${res.data.id}/status`, { action: "publish" });
    const ev = buildSiteData(cms.db, { mode: "public" }).events.find((e) => e.slug === "billet-auto-2030");
    assert.ok(!("passPhoto" in ev) && !("passScene" in ev));
  });

  test("illustration : enregistrée, relue, exportée ; inconnue refusée ; les deux refusés", async () => {
    const res = await editor.post("/api/events", eventInput({ title: "Billet illustré", slug: "billet-illustre-2030", passScene: "lasers" }));
    assert.equal(res.status, 201, JSON.stringify(res.data));
    eventId = res.data.id;
    assert.equal(res.data.passScene, "lasers");
    const full = (await editor.get(`/api/events/${eventId}`)).data;
    const again = await editor.put(`/api/events/${eventId}`, full);
    assert.equal(again.status, 200, "lecture puis réenregistrement sans perte");
    assert.equal(again.data.passScene, "lasers");

    const bad = await editor.put(`/api/events/${eventId}`, { ...again.data, passScene: "<script>" });
    assert.equal(bad.status, 422);
    const both = await editor.put(`/api/events/${eventId}`, { ...again.data, passMediaId: photo.id });
    assert.equal(both.status, 422);
    assert.match(JSON.stringify(both.data), /pas les deux/);
    const missing = await editor.put(`/api/events/${eventId}`, { ...again.data, passScene: "", passMediaId: 999999 });
    assert.equal(missing.status, 422, "photo inexistante");

    await editor.post(`/api/events/${eventId}/status`, { action: "publish" });
    const ev = buildSiteData(cms.db, { mode: "public" }).events.find((e) => e.slug === "billet-illustre-2030");
    assert.equal(ev.passScene, "lasers");
    assert.ok(!("passPhoto" in ev));
    assert.equal(showValue(cms.db, "event", "passScene", "lasers"), PASS_SCENES.find((s) => s.id === "lasers").label);
  });

  test("photo : enregistrée, exportée en chemin public, comptée dans l'utilisation du média", async () => {
    const cur = (await editor.get(`/api/events/${eventId}`)).data;
    const res = await editor.put(`/api/events/${eventId}`, { ...cur, passScene: "", passMediaId: photo.id });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.passMediaId, photo.id);
    assert.equal(res.data.pass?.id, photo.id);
    const ev = buildSiteData(cms.db, { mode: "public" }).events.find((e) => e.slug === "billet-illustre-2030");
    assert.match(ev.passPhoto, /^assets\/img\/cms\/.+\.webp$/);
    assert.ok(!("passScene" in ev));
    assert.ok(mediaUsage(cms.db, photo.id).some((u) => u.role === "Photo du billet" && u.id === eventId));
    assert.match(showValue(cms.db, "event", "passMediaId", photo.id), /billet/);
  });

  test("duplication : le visuel du billet suit la copie", async () => {
    const res = await editor.post(`/api/events/${eventId}/duplicate`, {});
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(res.data.passMediaId, photo.id);
  });

  test("import initial depuis l'export : même visuel (photo et illustration)", async () => {
    const other = await editor.post("/api/events", eventInput({ title: "Billet givre", slug: "billet-givre-2030", date: "2030-05-02", passScene: "givre" }));
    await editor.post(`/api/events/${other.data.id}/status`, { action: "publish" });
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    const dir = tempDir();
    try {
      const config = loadConfig({ CMS_SKIP_ENV_FILE: "1", CMS_DATA_DIR: dir, CMS_SITE_DIR: siteDir, CMS_LOG_LEVEL: "silent" });
      const db = openDatabase(config.dbFile);
      db.migrate();
      await importFromRepo(db, config);
      const pick = (d, slug) => d.events.find((e) => e.slug === slug);
      const imported = buildSiteData(db, { mode: "public" });
      const published = buildSiteData(cms.db, { mode: "public" });
      assert.equal(pick(imported, "billet-givre-2030").passScene, "givre");
      assert.equal(pick(imported, "billet-illustre-2030").passPhoto, pick(published, "billet-illustre-2030").passPhoto);
      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
