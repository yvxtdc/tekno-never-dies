/**
 * « Notre histoire » (history_items, migration 009) : étapes de départ = site actuel, saisie et
 * validation, export (js/data/histoire.js) et traductions, photo de la médiathèque protégée.
 */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { startCms, tempDir, testImage } from "./helpers.mjs";
import { openDatabase } from "../server/db/index.mjs";
import { buildSiteData } from "../server/export/site-data.mjs";
import { exportTimeline } from "../server/services/timeline.mjs";

// Étapes insérées par la migration 009 (celles d'association.html avant le CMS), figées ici : js/data/histoire.js
// est un export que le CMS fait évoluer (photo du chapitre II, nouvelles étapes…), il ne peut pas servir de
// référence à une migration.
const DEPART_009 = [
  {
    date: "2023-06-01",
    datePrecision: "month",
    title: "L'idée naît",
    text: "Une passion commune, et l'envie d'organiser nos propres soirées.",
    visual: "decor"
  },
  {
    date: "2024-12-04",
    datePrecision: "day",
    title: "L'association est créée",
    text: "Après une année à réunir l'équipe et le matériel, TND devient officiellement une association.",
    visual: "badge"
  }
];

describe("Notre histoire (CMS)", { timeout: 120e3 }, () => {
  let cms, admin, editor;
  before(async () => {
    cms = await startCms({ importContent: true });
    admin = await cms.login("admin");
    editor = await cms.login("editor");
  });
  after(async () => { await cms.close(); });

  test("étapes de départ de la migration 009, avec leurs traductions", () => {
    const dir = tempDir();
    try {
      const db = openDatabase(path.join(dir, "cms.sqlite"));
      db.migrate();
      assert.deepEqual(exportTimeline(db, () => ""), DEPART_009);
      const de = Object.fromEntries(db.all("SELECT source, text FROM translations WHERE lang = 'de'").map((t) => [t.source, t.text]));
      for (const it of DEPART_009) {
        assert.ok(de[it.title], it.title);
        assert.ok(de[it.text], it.text);
      }
      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("validation : date, photo obligatoire pour l'illustration « photo » ; mois et année ramenés au 1er", async () => {
    const bad = await editor.post("/api/timeline", { date: "2025-02-30", title: "", visual: "photo" });
    assert.equal(bad.status, 422);
    for (const field of ["date", "title", "mediaId"]) assert.ok(bad.data.fields[field], field);
    const month = await editor.post("/api/timeline", { date: "2025-03-17", datePrecision: "month", title: "Premier sound system", text: "Le mur de son est monté." });
    assert.equal(month.status, 201, JSON.stringify(month.data));
    assert.equal(month.data.date, "2025-03-01");
    const year = await editor.put(`/api/timeline/${month.data.id}`, { ...month.data, datePrecision: "year" });
    assert.equal(year.data.date, "2025-01-01");
    // Version périmée : fusion champ par champ, comme les autres fiches (api/content.mjs saveMerged).
    // Précision changée des deux côtés, différemment : refus.
    assert.equal((await editor.put(`/api/timeline/${month.data.id}`, { ...month.data, datePrecision: "day", version: 1 })).status, 409, "conflit sur la précision");
    // Texte changé seulement dans le formulaire : enregistré, la précision « année » de l'autre côté est gardée.
    const merged = await editor.put(`/api/timeline/${month.data.id}`, { ...month.data, text: "Le mur de son est monté, enfin.", version: 1 });
    assert.equal(merged.status, 200, JSON.stringify(merged.data));
    assert.deepEqual([merged.data.text, merged.data.datePrecision, merged.data.mergedFields], ["Le mur de son est monté, enfin.", "year", ["Date", "Précision de la date"]]);
  });

  test("export : étapes publiées seulement, par date ; traductions à faire ; à mettre en ligne", async () => {
    const hidden = (await editor.post("/api/timeline", { date: "2022-01-10", title: "Étape masquée", published: false })).data;
    const history = buildSiteData(cms.db).HISTORY;
    assert.deepEqual(history.map((it) => it.date), [...history.map((it) => it.date)].sort());
    assert.ok(!history.some((it) => it.title === "Étape masquée"));
    assert.ok(history.some((it) => it.title === "Premier sound system" && it.datePrecision === "year"));
    const missing = (await editor.get("/api/translations?missing=de")).data.map((i) => i.source);
    assert.ok(missing.includes("Premier sound system") && missing.includes("Étape masquée"), "traduisible avant publication");
    assert.ok((await editor.get("/api/publications/pending")).data.sections.includes("Notre histoire"));
    // Suppression : administrateurs seulement
    assert.equal((await editor.delete(`/api/timeline/${hidden.id}`)).status, 403);
    assert.equal((await admin.delete(`/api/timeline/${hidden.id}`)).status, 200);
  });

  test("photo de la médiathèque : exportée, et protégée contre la suppression tant qu'elle est utilisée", async () => {
    const media = (await editor.upload("/api/media", await testImage({ width: 800, height: 1000, format: "jpeg" }), "local.jpg")).data.media;
    const item = await editor.post("/api/timeline", { date: "2025-06-21", title: "Fête de la musique", visual: "photo", mediaId: media.id });
    assert.equal(item.status, 201, JSON.stringify(item.data));
    const exported = buildSiteData(cms.db).HISTORY.find((it) => it.title === "Fête de la musique");
    assert.match(exported.image, /^assets\/img\/cms\/.+\.webp$/);
    assert.equal((await admin.delete(`/api/media/${media.id}`)).status, 409, "photo utilisée");
    const usage = (await admin.get(`/api/media/${media.id}`)).data.usage;
    assert.ok(usage.some((u) => u.type === "timeline" && u.label === "Fête de la musique"), JSON.stringify(usage));
    // Autre illustration : la photo n'est plus liée
    await editor.put(`/api/timeline/${item.data.id}`, { ...item.data, visual: "badge" });
    assert.equal(cms.db.get("SELECT media_id FROM history_items WHERE id = ?", item.data.id).media_id, null);
  });
});
