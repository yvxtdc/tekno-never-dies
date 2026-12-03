import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { startCms, testImage, eventInput, tempDir } from "./helpers.mjs";
import { sniffType, cleanFileName, exportPath, registerRepoImage, createUpload, syncRepoMedia, describeRepoMediaSync } from "../server/services/media.mjs";

describe("médiathèque", () => {
  let cms, admin, editor;
  before(async () => {
    cms = await startCms();
    admin = await cms.login("admin");
    editor = await cms.login("editor");
  });
  after(() => cms.close());

  test("détection du type réel et noms de fichiers", async () => {
    assert.equal(sniffType(await testImage({ format: "png" })).mime, "image/png");
    assert.equal(sniffType(await testImage({ format: "jpeg" })).mime, "image/jpeg");
    assert.equal(sniffType(await testImage({ format: "webp" })).mime, "image/webp");
    assert.equal(sniffType(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>")), null);
    assert.equal(cleanFileName("../../etc/passwd"), "passwd");
    assert.equal(cleanFileName('C:\\Users\\x\\fly<er>.jpg'), "flyer.jpg");
    assert.match(exportPath({ original_name: "Flyer ICE BOILER été.png", uid: "abcdef123456", version: 2 }, "flyer"), /^assets\/img\/cms\/flyer-ice-boiler-ete-abcdef123456-v2\.webp$/);
  });

  test("import valide : stocké sous un nom aléatoire, vignette générée, doublon reconnu", async () => {
    const png = await testImage({ width: 800, height: 600 });
    const res = await editor.upload("/api/media", png, "../Affiche soirée.png");
    assert.equal(res.status, 201);
    assert.equal(res.data.duplicate, false);
    const m = res.data.media;
    assert.equal(m.originalName, "Affiche soirée.png");
    assert.equal(m.width, 800);
    const row = cms.db.get("SELECT * FROM media WHERE id = ?", m.id);
    assert.match(row.file_name, /^[0-9a-f]{12}\.png$/);
    assert.ok(fs.existsSync(path.join(cms.config.mediaDir, "originals", row.file_name)));
    const thumb = await editor.get(m.thumbUrl);
    assert.equal(thumb.status, 200);
    assert.equal(thumb.headers.get("content-type"), "image/webp");
    const again = await editor.upload("/api/media", png, "copie.png");
    assert.equal(again.data.duplicate, true);
    assert.equal(again.data.media.id, m.id);
  });

  test("en-têtes mal encodés (nom, texte alternatif) : valeurs par défaut, pas d'erreur 500", async () => {
    const png = await testImage({ width: 400, height: 400, color: { r: 7, g: 70, b: 170 } });
    const res = await editor.request("POST", "/api/media", { raw: png, headers: { "content-type": "application/octet-stream", "x-file-name": "%E0%A4%A", "x-alt": "%" } });
    assert.equal(res.status, 201);
    assert.equal(res.data.media.originalName, "image");
    assert.equal(res.data.media.alt, "");
  });

  test("imports refusés : faux fichier, SVG, extension trompeuse, trop petit, trop gros, sans session", async () => {
    const text = Buffer.from("Ceci n'est pas une image mais prétend l'être.".repeat(10));
    assert.equal((await editor.upload("/api/media", text, "photo.jpg")).status, 415);
    const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='800' height='800'><script>alert(1)</script></svg>");
    assert.equal((await editor.upload("/api/media", svg, "logo.svg")).status, 415);
    const png = await testImage({ width: 500, height: 500, color: { r: 1, g: 2, b: 3 } });
    assert.equal((await editor.upload("/api/media", png, "image.jpg")).status, 415, "PNG nommé .jpg");
    assert.equal((await editor.upload("/api/media", png, "script.php")).status, 415, "extension non image");
    const tiny = await testImage({ width: 50, height: 50 });
    assert.equal((await editor.upload("/api/media", tiny, "petit.png")).status, 400);
    const truncated = (await testImage({ width: 900, height: 900, format: "jpeg", color: { r: 9, g: 9, b: 9 } })).subarray(0, 200);
    assert.equal((await editor.upload("/api/media", truncated, "coupe.jpg")).status, 415);
    const big = Buffer.alloc(cms.config.maxUploadBytes + 10);
    assert.equal((await editor.upload("/api/media", big, "gros.png")).status, 413);
    assert.equal((await cms.client().upload("/api/media", png, "x.png")).status, 401);
  });

  test("usages : suppression refusée tant que le média est utilisé, réservée aux administrateurs", async () => {
    const upload = (await editor.upload("/api/media", await testImage({ color: { r: 200, g: 10, b: 10 } }), "flyer.png")).data.media;
    const ev = (await editor.post("/api/events", eventInput({ flyerMediaId: upload.id, photos: [{ mediaId: upload.id, caption: "Légende" }] }))).data;
    const info = await editor.get(`/api/media/${upload.id}`);
    assert.equal(info.data.usage.length, 2);
    assert.equal((await editor.delete(`/api/media/${upload.id}`)).status, 403);
    const refused = await admin.delete(`/api/media/${upload.id}`);
    assert.equal(refused.status, 409);
    assert.equal(refused.data.usage[0].id, ev.id);
    await editor.put(`/api/events/${ev.id}`, { ...ev, flyerMediaId: null, photos: [] });
    assert.equal((await admin.delete(`/api/media/${upload.id}`)).status, 200);
  });

  test("remplacement : même identifiant, nouvelle version, fiches mises à jour", async () => {
    const m = (await editor.upload("/api/media", await testImage({ color: { r: 10, g: 200, b: 10 } }), "v1.png")).data.media;
    const replaced = await editor.upload(`/api/media/${m.id}/file`, await testImage({ width: 1200, height: 900, format: "jpeg", color: { r: 10, g: 10, b: 200 } }), "v2.jpg", "PUT");
    assert.equal(replaced.status, 200);
    assert.equal(replaced.data.id, m.id);
    assert.equal(replaced.data.version, 2);
    assert.equal(replaced.data.width, 1200);
    assert.equal(replaced.data.mime, "image/jpeg");
  });

  test("texte alternatif, recherche et filtres", async () => {
    const m = (await editor.upload("/api/media", await testImage({ color: { r: 33, g: 66, b: 99 } }), "Dancefloor.png")).data.media;
    const updated = await editor.put(`/api/media/${m.id}`, { alt: "Le dancefloor <b>plein</b>" });
    assert.equal(updated.data.alt, "Le dancefloor <b>plein</b>", "stocké tel quel, échappé à l'affichage");
    assert.ok((await editor.get("/api/media?q=dancefloor")).data.items.some((x) => x.id === m.id));
    assert.ok((await editor.get("/api/media?usage=unused")).data.items.some((x) => x.id === m.id));
    assert.ok(!(await editor.get("/api/media?usage=noalt")).data.items.some((x) => x.id === m.id));
  });

  test("crédits : pastille et filtre « Sans crédit » (affiches exemptées), filtre par album, sélection de tous les résultats", async () => {
    const up = async (r, name) => (await editor.upload("/api/media", await testImage({ color: { r, g: 120, b: 7 } }), name)).data.media;
    const [p1, p2, flyer] = [await up(201, "p1.png"), await up(202, "p2.png"), await up(203, "affiche.png")];
    const ev = (await editor.post("/api/events", eventInput({ title: "Soirée crédits", flyerMediaId: flyer.id }))).data;
    const album = (await editor.post("/api/albums", { title: "Album crédits", date: "2030-01-01", photoIds: [p1.id, p2.id] })).data;
    const list = (await editor.get("/api/media?usage=nocredit&pageSize=200")).data.items;
    assert.ok(list.some((x) => x.id === p1.id && x.needsCredit), "photo importée sans crédit : signalée");
    assert.ok(!list.some((x) => x.id === flyer.id), "affiche : pas de crédit demandé");
    const inAlbum = (await editor.get(`/api/media?album=${album.id}`)).data;
    assert.deepEqual(inAlbum.items.map((x) => x.id).sort(), [p1.id, p2.id].sort());
    assert.deepEqual((await editor.get(`/api/media/ids?album=${album.id}&usage=nocredit`)).data.ids.sort(), [p1.id, p2.id].sort());
    assert.ok(ev.id);
  });

  test("modification groupée : seuls les champs envoyés changent, sur toutes les images ; droits et validation", async () => {
    const up = async (r, name) => (await editor.upload("/api/media", await testImage({ color: { r, g: 9, b: 210 } }), name)).data.media;
    const a = await up(211, "a.png"), b = await up(212, "b.png");
    await editor.put(`/api/media/${a.id}`, { alt: "Alt propre à A" });
    // Crédit seul : le texte alternatif de chaque image est conservé.
    const res = await editor.post("/api/media/bulk", { ids: [a.id, b.id], credit: "Studio Ryū" });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.updated, 2);
    const get = async (id) => (await editor.get(`/api/media/${id}`)).data;
    assert.deepEqual([(await get(a.id)).credit, (await get(a.id)).alt], ["Studio Ryū", "Alt propre à A"]);
    assert.deepEqual([(await get(b.id)).credit, (await get(b.id)).alt], ["Studio Ryū", ""]);
    // Avant d'écrire : nombre de valeurs déjà saisies, différentes, qui seraient remplacées.
    const preview = await editor.post("/api/media/bulk", { ids: [a.id, b.id], credit: "Autre studio", alt: "Le public de la soirée", preview: true });
    assert.deepEqual(preview.data.overwrite, { alt: 1, credit: 2 });
    assert.equal((await get(a.id)).credit, "Studio Ryū", "aperçu : rien n'est écrit");
    // Texte alternatif seul : le crédit est conservé.
    await editor.post("/api/media/bulk", { ids: [a.id, b.id], alt: "Le public de la soirée" });
    assert.deepEqual([(await get(b.id)).credit, (await get(b.id)).alt], ["Studio Ryū", "Le public de la soirée"]);
    assert.ok((await get(a.id)).publishedSize > 0, "poids publié (WebP) donné à côté de l'original");
    // Rien à appliquer, image inconnue (tout ou rien), sans session.
    assert.equal((await editor.post("/api/media/bulk", { ids: [a.id] })).status, 400);
    assert.equal((await editor.post("/api/media/bulk", { ids: [a.id, 999999], credit: "X" })).status, 404);
    assert.equal((await get(a.id)).credit, "Studio Ryū", "aucune image modifiée quand une seule est introuvable");
    assert.equal((await cms.client().post("/api/media/bulk", { ids: [a.id], credit: "X" })).status, 401);
  });

  test("rappels : contrôles d'une soirée et suivi des soirées signalent les photos sans crédit ni texte alternatif", async () => {
    const up = async (r, name) => (await editor.upload("/api/media", await testImage({ color: { r, g: 50, b: 50 } }), name)).data.media;
    const photo = await up(221, "soiree.png");
    const albumPhoto = await up(222, "album.png");
    const album = (await editor.post("/api/albums", { title: "Album rappel", date: "2020-01-02", photoIds: [albumPhoto.id] })).data;
    const ev = (await editor.post("/api/events", eventInput({ title: "Soirée rappel", date: "2020-01-02", photos: [{ mediaId: photo.id, caption: "" }], galleryAlbumId: album.id }))).data;
    const checks = (await editor.get(`/api/events/${ev.id}`)).data.checks.warnings;
    assert.ok(checks.some((w) => /sans crédit.*1 de « La soirée » et 1 de l'album « Album rappel »/.test(w)), checks.join(" | "));
    assert.ok(checks.some((w) => /sans texte alternatif/.test(w)));
    await editor.post("/api/media/bulk", { ids: [photo.id, albumPhoto.id], credit: "Studio Ryū", alt: "Le public" });
    const after = (await editor.get(`/api/events/${ev.id}`)).data.checks.warnings;
    assert.ok(!after.some((w) => /sans crédit|sans texte alternatif/.test(w)), after.join(" | "));
  });
});

describe("migration 011 : crédit des photos d'ICE BOILER 2025 reporté dans la médiathèque", () => {
  test("photos du dossier 2025 créditées, crédit déjà saisi et autres images inchangés ; même texte sur le site", async () => {
    const { openDatabase } = await import("../server/db/index.mjs");
    const { listMigrations } = await import("../server/db/migrate.mjs");
    const { photoCredit } = await import("../../js/components/photo-credit.js");
    const dir = tempDir();
    const db = openDatabase(path.join(dir, "cms.sqlite"));
    try {
      db.exec("CREATE TABLE schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)");
      for (const name of listMigrations().filter((n) => n < "011")) {
        db.exec(fs.readFileSync(path.join(import.meta.dirname, "../server/db/migrations", name), "utf8"));
        db.run("INSERT INTO schema_migrations VALUES (?, ?)", name, new Date().toISOString());
      }
      const t = new Date().toISOString();
      const add = (uid, repoPath, credit = "") => db.run("INSERT INTO media (uid, storage, repo_path, original_name, mime, size, width, height, sha256, credit, created_at, updated_at) VALUES (?, 'repo', ?, ?, 'image/webp', 1, 800, 600, ?, ?, ?, ?)", uid, repoPath, uid, uid, credit, t, t);
      add("a", "assets/img/gallery/2025/ice-boiler/photo-1.webp");
      add("b", "assets/img/gallery/2025/ice-boiler/photo-2.webp", "Autre photographe");
      add("c", "assets/img/decor/star.webp");
      db.migrate();
      const credit = (uid) => db.get("SELECT credit FROM media WHERE uid = ?", uid).credit;
      assert.deepEqual([credit("a"), credit("b"), credit("c")], ["Jennifer Samtmann (Nebula Studio)", "Autre photographe", ""]);
      // Le site affiche le même texte qu'avant (crédit exporté ou reconnu au dossier).
      const src = "assets/img/gallery/2025/ice-boiler/photo-1.webp";
      assert.equal(photoCredit({ src, credit: credit("a") }), photoCredit({ src }));
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("images du dépôt modifiées dans Git : resynchronisation des métadonnées", () => {
  let cms, site;
  const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
  before(async () => {
    site = tempDir("tnd-site-sync-");
    fs.mkdirSync(path.join(site, "assets/img"), { recursive: true });
    cms = await startCms({ siteDir: site });
  });
  after(async () => {
    await cms.close();
    fs.rmSync(site, { recursive: true, force: true });
  });
  const row = (id) => cms.db.get("SELECT * FROM media WHERE id = ?", id);

  test("empreinte, taille, format et dimensions remis à jour ; version augmentée ; rien d'autre touché", async () => {
    const write = async (name, options) => fs.writeFileSync(path.join(site, "assets/img", name), await testImage(options));
    // Comme josephine.webp : un PNG 1080×1350 nommé .webp, réencodé ensuite en vrai WebP 720×900.
    await write("photo.webp", { width: 1080, height: 1350, format: "png" });
    await write("soiree.webp", { width: 800, height: 450, format: "jpeg" });
    await write("intacte.webp", { width: 720, height: 900, format: "webp" });
    await write("disparue.webp", { width: 720, height: 900, format: "webp" });
    const reg = async (name) => (await registerRepoImage(cms.config, cms.db, `assets/img/${name}`)).id;
    const ids = { photo: await reg("photo.webp"), soiree: await reg("soiree.webp"), intacte: await reg("intacte.webp"), disparue: await reg("disparue.webp") };
    const upload = (await createUpload(cms.config, cms.db, await testImage({ format: "jpeg" }), "importee.jpg", null)).media;
    // Chemin hors du site : refusé avant toute lecture.
    const outside = cms.db.run("INSERT INTO media (uid, storage, repo_path, original_name, mime, size, sha256, created_at, updated_at) VALUES ('zz0000000001', 'repo', '../hors-site.webp', 'x.webp', 'image/webp', 1, 'x', ?, ?)", new Date().toISOString(), new Date().toISOString()).lastInsertRowid;
    const before = Object.fromEntries(Object.entries({ ...ids, upload: upload.id, outside }).map(([k, id]) => [k, row(id)]));
    // Miniature de l'administration en cache pour l'image qui va changer.
    const cache = path.join(cms.config.mediaDir, "cache", `${before.photo.uid}-v1-thumb_admin.webp`);
    fs.mkdirSync(path.dirname(cache), { recursive: true });
    fs.writeFileSync(cache, "ancienne miniature");

    // Modifications faites dans Git.
    await write("photo.webp", { width: 720, height: 900, format: "webp" });
    await write("soiree.webp", { width: 800, height: 450, format: "webp" });
    fs.rmSync(path.join(site, "assets/img/disparue.webp"));

    const r = await syncRepoMedia(cms.config, cms.db);
    assert.equal(r.checked, 5);
    assert.deepEqual(r.updated.map((u) => u.id).sort(), [ids.photo, ids.soiree].sort());
    assert.deepEqual(r.problems.map((p) => p.id).sort(), [ids.disparue, Number(outside)].sort());
    const photoNow = row(ids.photo);
    const file = fs.readFileSync(path.join(site, "assets/img/photo.webp"));
    assert.deepEqual([photoNow.width, photoNow.height, photoNow.mime, photoNow.size, photoNow.sha256, photoNow.version], [720, 900, "image/webp", file.length, sha(file), 2]);
    assert.deepEqual([row(ids.soiree).mime, row(ids.soiree).width, row(ids.soiree).version], ["image/webp", 800, 2]);
    assert.ok(!fs.existsSync(cache), "ancienne miniature purgée");
    for (const k of ["intacte", "disparue", "upload", "outside"]) assert.deepEqual(row(before[k].id), before[k], `${k} inchangé`);
    // Inchangé pour le reste de la fiche : texte alternatif, chemin, identifiant.
    assert.deepEqual([photoNow.uid, photoNow.repo_path, photoNow.alt], [before.photo.uid, before.photo.repo_path, before.photo.alt]);
    const text = describeRepoMediaSync(r);
    assert.match(text, /assets\/img\/photo\.webp \(\d+ → \d+ octets, 1080×1350 → 720×900, image\/png → image\/webp\)/);
    assert.match(text, /assets\/img\/soiree\.webp \(\d+ → \d+ octets, image\/jpeg → image\/webp\)/);
    // Seconde exécution : rien à faire.
    assert.equal((await syncRepoMedia(cms.config, cms.db)).updated.length, 0);
    assert.equal(row(ids.photo).version, 2);
  });
});
