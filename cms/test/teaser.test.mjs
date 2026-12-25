/**
 * Teasing de la prochaine soirée (table teaser, migration 015) : désactivé au départ (le site ne change
 * pas), saisie par les éditeurs, validation, export sans jamais publier le texte d'une info floutée,
 * import initial (aller-retour identique), programmation d'un dévoilement.
 */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { startCms, tempDir } from "./helpers.mjs";
import { openDatabase } from "../server/db/index.mjs";
import { buildSiteData } from "../server/export/site-data.mjs";
import { renderModules } from "../server/export/modules.mjs";
import { exportTeaser, importTeaser } from "../server/services/teaser.mjs";
import { TEASER } from "../../js/data/teaser.js";
import { runDue } from "../server/services/schedule.mjs";
import { parisToUtc, utcToParis } from "../server/services/timeutil.mjs";

const local = (days, time = "18:00") => `${utcToParis(Date.now() + days * 86400e3).local.slice(0, 10)}T${time}`;
const teaserFile = (db) => renderModules(buildSiteData(db, { mode: "public" }))["js/data/teaser.js"];

const full = (over = {}) => ({
  active: true,
  title: "ICE BOILER V3", titleState: "blurred",
  date: "2027-04-17", datePrecision: "month", dateState: "shown",
  place: "Salle polyvalente de Munchhausen", placeState: "blurred",
  lineup: [{ name: "Dann Octa", state: "shown" }, { name: "Secret Headliner", state: "blurred" }, { name: "Pas encore", state: "hidden" }],
  genres: ["Techno", "Trance"], genresState: "shown",
  ...over
});

describe("teasing : départ et import", () => {
  // La migration seule est contrôlée : js/data/teaser.js est un export que le CMS fait évoluer (teasing activé).
  test("migration 015 : teasing désactivé au départ, export null", () => {
    const dir = tempDir();
    try {
      const db = openDatabase(path.join(dir, "cms.sqlite"));
      db.migrate();
      assert.equal(exportTeaser(db), null);
      assert.ok(db.get("SELECT generation FROM teaser WHERE id = 1").generation, "contenu numéroté (programmations)");
      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("import d'un teasing publié : l'export redonne exactement le même fichier (infos floutées comprises)", () => {
    const dir = tempDir();
    try {
      const db = openDatabase(path.join(dir, "cms.sqlite"));
      db.migrate();
      const published = {
        title: { blur: [3, 6, 2] }, date: { blur: true, precision: "season" }, place: { text: "Munchhausen" },
        lineup: [{ name: "Dann Octa" }, { blur: [6, 9] }], genres: { blur: [6] }
      };
      importTeaser(db, published);
      assert.deepEqual(exportTeaser(db), published);
      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("teasing : saisie, export, programmation (CMS)", { timeout: 120e3 }, () => {
  let cms, editor, admin;
  before(async () => {
    cms = await startCms({ importContent: true });
    editor = await cms.login("editor");
    admin = await cms.login("admin");
  });
  after(async () => { await cms.close(); });

  test("lecture et modification par les éditeurs ; anonyme refusé", async () => {
    const t = (await editor.get("/api/teaser")).data;
    // Contenu importé du dépôt : actif si js/data/teaser.js publie un teasing (le CMS peut l'avoir activé)
    assert.equal(t.active, TEASER !== null);
    assert.equal((await cms.client().get("/api/teaser")).status, 401);
    assert.equal((await cms.client().put("/api/teaser", { ...full(), version: t.version })).status, 401);
  });

  test("validation : info visible ou floutée sans valeur, état inconnu, line-up trop long ; version périmée refusée", async () => {
    const t = (await editor.get("/api/teaser")).data;
    const bad = await editor.put("/api/teaser", { ...full({ title: "", place: "", placeState: "shown", dateState: "licorne", lineup: Array.from({ length: 17 }, (_, i) => ({ name: `DJ ${i}`, state: "shown" })) }), version: t.version });
    assert.equal(bad.status, 422);
    for (const field of ["title", "place", "dateState", "lineup"]) assert.ok(bad.data.fields[field], field);
    assert.equal((await editor.put("/api/teaser", { ...full(), version: t.version - 1 })).status, 409);
  });

  test("export : visibles en clair, floutées sans leur texte (seulement la longueur des mots), cachées absentes", async () => {
    const t = (await editor.get("/api/teaser")).data;
    const saved = await editor.put("/api/teaser", { ...full(), version: t.version });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.deepEqual(exportTeaser(cms.db), {
      title: { blur: [3, 6, 2] },
      date: { date: "2027-04-17", precision: "month" },
      place: { blur: [5, 11, 2, 11] },
      lineup: [{ name: "Dann Octa" }, { blur: [6, 9] }],
      genres: { list: ["Techno", "Trance"] }
    });
    const file = teaserFile(cms.db);
    for (const secret of ["ICE BOILER", "BOILER", "Secret", "Headliner", "polyvalente", "Munchhausen", "Pas encore"]) {
      assert.ok(!file.includes(secret), `« ${secret} » ne doit pas être publié`);
    }
    assert.ok((await editor.get("/api/publications/pending")).data.sections.includes("Teasing"));
    assert.ok(cms.db.get("SELECT 1 FROM audit_log WHERE action = 'teaser.update'"));
    // Désactivé : plus rien sur le site, les indices restent enregistrés
    const off = await editor.put("/api/teaser", { ...saved.data, active: false });
    assert.equal(off.status, 200);
    assert.equal(exportTeaser(cms.db), null);
    assert.equal(off.data.title, "ICE BOILER V3");
  });

  test("dévoilement programmé : le nom flouté devient visible à l'heure dite, et pas avant", async () => {
    const t = (await editor.get("/api/teaser")).data;
    const on = (await editor.put("/api/teaser", { ...t, active: true })).data;
    const res = await editor.post("/api/schedule", { entityType: "teaser", entityId: 1, input: { ...on, titleState: "shown" }, runAt: local(30), basis: { mode: "current", version: on.version } });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.change.entityName, "Teasing de la prochaine soirée");
    assert.deepEqual(exportTeaser(cms.db).title, { blur: [3, 6, 2] }, "pas avant l'échéance");
    runDue(cms.db, { at: parisToUtc(local(30)).iso });
    assert.deepEqual(exportTeaser(cms.db).title, { text: "ICE BOILER V3" });
    const history = (await admin.get("/api/history/teaser/1")).data;
    assert.ok(history.revisions.some((r) => r.change_id === res.data.change.id));
  });
});
