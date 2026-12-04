/**
 * Comptes : photo de profil (facultative) et préférences de l'interface (migration 012), et langues de
 * l'administration (dictionnaires cms/admin/js/i18n, traducteur lib/i18n.js).
 */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { startCms, tempDir, testImage } from "./helpers.mjs";
import { openDatabase } from "../server/db/index.mjs";
import { collect } from "../bin/admin-i18n.mjs";
import { createTranslator } from "../admin/js/lib/i18n.js";
import de from "../admin/js/i18n/de.js";
import en from "../admin/js/i18n/en.js";

describe("Comptes : photo de profil et préférences", { timeout: 120e3 }, () => {
  let cms, admin, editor;
  before(async () => {
    cms = await startCms();
    admin = await cms.login("admin");
    editor = await cms.login("editor");
  });
  after(async () => { await cms.close(); });

  test("migration 012 : comptes existants sans photo, préférences par défaut (français)", () => {
    const dir = tempDir();
    try {
      const db = openDatabase(path.join(dir, "cms.sqlite"));
      db.migrate();
      const cols = db.all("PRAGMA table_info(users)").map((c) => c.name);
      for (const c of ["avatar", "avatar_version", "preferences"]) assert.ok(cols.includes(c), c);
      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("sans photo : pas d'adresse (l'interface affiche l'initiale) ; préférences par défaut", async () => {
    const session = (await editor.get("/api/auth/session")).data;
    assert.equal(session.user.avatarUrl, null);
    assert.deepEqual(session.user.preferences, { lang: "fr", textSize: "normal", reduceMotion: false });
  });

  test("ma photo : recadrée en carré WebP 256 px, métadonnées retirées, adresse versionnée", async () => {
    const res = await editor.upload("/api/auth/avatar", await testImage({ width: 900, height: 600, format: "jpeg" }), "moi.jpg", "PUT");
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.match(res.data.avatarUrl, /^\/api\/users\/\d+\/avatar\?v=1$/);
    const img = await editor.get(res.data.avatarUrl);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get("content-type"), "image/webp");
    assert.match(img.headers.get("cache-control"), /private/);
    const meta = await sharp(img.data).metadata();
    assert.deepEqual([meta.format, meta.width, meta.height, meta.exif], ["webp", 256, 256, undefined]);
    // Visible par les autres comptes (menu, liste des comptes) et dans la session
    assert.equal((await admin.get(res.data.avatarUrl)).status, 200);
    assert.equal((await editor.get("/api/auth/session")).data.user.avatarUrl, res.data.avatarUrl);
    const listed = (await admin.get("/api/users")).data.find((u) => u.id === res.data.id);
    assert.equal(listed.avatarUrl, res.data.avatarUrl);
    // Nouvelle photo : nouvelle adresse (le cache du navigateur ne montre pas l'ancienne)
    const again = await editor.upload("/api/auth/avatar", await testImage({ width: 400, height: 400, format: "png" }), "moi.png", "PUT");
    assert.match(again.data.avatarUrl, /\?v=2$/);
  });

  test("fichier refusé : pas une image, ou extension trompeuse", async () => {
    const text = await editor.upload("/api/auth/avatar", Buffer.from("pas une image"), "photo.jpg", "PUT");
    assert.equal(text.status, 415, "même contrôle que la médiathèque (media.mjs inspectUpload)");
    const fake = await editor.upload("/api/auth/avatar", await testImage({ format: "png" }), "photo.jpg", "PUT");
    assert.ok(fake.status >= 400 && fake.status < 500, String(fake.status));
    assert.equal((await editor.get("/api/auth/session")).data.user.avatarUrl.endsWith("?v=2"), true, "photo précédente gardée");
  });

  test("retirer ma photo : retour à l'initiale, adresse introuvable", async () => {
    const before = (await editor.get("/api/auth/session")).data.user.avatarUrl;
    const res = await editor.delete("/api/auth/avatar");
    assert.equal(res.status, 200);
    assert.equal(res.data.avatarUrl, null);
    assert.equal((await editor.get(before)).status, 404);
  });

  test("photo d'un autre compte : administrateurs seulement (création d'un compte avec photo)", async () => {
    const created = (await admin.post("/api/users", { email: "photo@test.fr", name: "Photo Test", role: "editor" })).data.user;
    const image = await testImage({ width: 500, height: 500, format: "jpeg" });
    assert.equal((await editor.upload(`/api/users/${created.id}/avatar`, image, "a.jpg", "PUT")).status, 403);
    const res = await admin.upload(`/api/users/${created.id}/avatar`, image, "a.jpg", "PUT");
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.ok(res.data.avatarUrl);
    assert.equal((await editor.delete(`/api/users/${created.id}/avatar`)).status, 403);
    assert.equal((await admin.delete(`/api/users/${created.id}/avatar`)).status, 200);
    assert.ok(cms.db.get("SELECT 1 FROM audit_log WHERE action = 'user.avatar'"), "journal d'activité");
  });

  test("préférences : liste fermée, enregistrées avec le compte, renvoyées par la session", async () => {
    const bad = await editor.put("/api/auth/preferences", { lang: "it", textSize: "huge" });
    assert.equal(bad.status, 422);
    assert.ok(bad.data.fields.lang && bad.data.fields.textSize);
    const proto = await editor.request("PUT", "/api/auth/preferences", { raw: '{"__proto__": {"lang": "it"}, "constructor": 1}', headers: { "content-type": "application/json" } });
    assert.equal(proto.status, 200, "clés héritées ignorées");
    const ok = await editor.put("/api/auth/preferences", { lang: "de", reduceMotion: true, inconnu: 1 });
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.data, { lang: "de", textSize: "normal", reduceMotion: true });
    // Changement partiel : le reste est gardé
    assert.deepEqual((await editor.put("/api/auth/preferences", { textSize: "large" })).data, { lang: "de", textSize: "large", reduceMotion: true });
    assert.deepEqual((await editor.get("/api/auth/session")).data.user.preferences, { lang: "de", textSize: "large", reduceMotion: true });
    // Chacun ses préférences
    assert.equal((await admin.get("/api/auth/session")).data.user.preferences.lang, "fr");
  });

  test("préférences et photo : connexion requise, jeton CSRF exigé", async () => {
    const anon = cms.client();
    assert.equal((await anon.put("/api/auth/preferences", { lang: "en" })).status, 401);
    const noCsrf = await editor.request("PUT", "/api/auth/preferences", { body: { lang: "en" }, headers: { "x-csrf-token": "" } });
    assert.equal(noCsrf.status, 403);
  });
});

describe("Langues de l'administration (allemand, anglais)", () => {
  const texts = [...collect().keys()];

  test("chaque texte de l'interface a sa traduction (ou est laissé tel quel volontairement)", () => {
    for (const [lang, dict] of [["de", de], ["en", en]]) {
      const missing = texts.filter((t) => !(t in dict));
      assert.deepEqual(missing, [], `${lang} : textes sans traduction (node cms/bin/admin-i18n.mjs --missing)`);
    }
  });

  test("les modèles gardent toutes leurs valeurs ({1}, {2}…)", () => {
    const marks = (s) => (s.match(/\{\d+\}/g) || []).sort().join();
    for (const dict of [de, en]) {
      for (const [fr, tr] of Object.entries(dict)) if (tr) assert.equal(marks(tr), marks(fr), `${fr} → ${tr}`);
    }
  });

  test("traducteur : texte exact, modèle avec valeurs traduites, espaces conservées, inconnu inchangé", () => {
    const t = createTranslator({ "Soirées": "Partys", "{1} photo(s)": "{1} Foto(s)", "Rôle de {1}": "Rolle von {1}", "Publié": "Veröffentlicht", "{1} : {2}": "{1}: {2}", "Tekno": null });
    assert.equal(t("Soirées"), "Partys");
    assert.equal(t("  Soirées "), "  Partys ");
    assert.equal(t("12 photo(s)"), "12 Foto(s)");
    assert.equal(t("Rôle de Soirées"), "Rolle von Partys", "valeur traduite si elle est connue");
    assert.equal(t("Rôle de Marie"), "Rolle von Marie");
    assert.equal(t("Tekno"), "Tekno", "null : laissé tel quel");
    assert.equal(t("Texte inconnu"), "Texte inconnu");
    assert.equal(t("3 × 4"), "3 × 4", "sans lettres : rien à traduire");
  });
});
