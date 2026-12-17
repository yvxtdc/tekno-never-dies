import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { startCms, copySite, eventInput, testImage, tempDir } from "./helpers.mjs";
import { Publisher } from "../server/publish/publisher.mjs";

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

describe("mise en ligne (mode commit, dépôt Git temporaire)", { timeout: 300e3 }, () => {
  let siteDir, cms, admin, editor;
  before(async () => {
    siteDir = copySite({ git: true });
    cms = await startCms({ importContent: true, siteDir, env: { CMS_PUBLISH_MODE: "commit" } });
    admin = await cms.login("admin");
    editor = await cms.login("editor");
  });
  after(async () => {
    await cms.close();
    fs.rmSync(siteDir, { recursive: true, force: true });
  });

  test("première mise en ligne après l'import : le site est reproduit à l'identique, aucun commit", async () => {
    // Les fichiers du dépôt sont déjà au format du CMS (il est en service) : importer puis mettre en
    // ligne ne doit rien changer, ni données ni pages.
    const before = git(siteDir, "rev-parse", "HEAD");
    const res = await editor.post("/api/publications", {});
    assert.equal(res.status, 200);
    assert.equal(res.data.status, "success", res.data.log);
    assert.match(res.data.log, /Validation OK/);
    assert.match(res.data.summary, /Aucun changement/);
    // Réponse au format de GET /api/publications/:id (page Mise en ligne : journal affiché ensuite)
    assert.equal(typeof res.data.validation, "object", "validation lue, pas une chaîne JSON");
    assert.ok(Array.isArray(res.data.validation.errors) && Array.isArray(res.data.validation.warnings));
    assert.ok(res.data.deployment && "status" in res.data.deployment);
    const { user_name: _, ...shown } = (await editor.get(`/api/publications/${res.data.id}`)).data;
    assert.deepEqual(Object.keys(res.data).sort(), Object.keys(shown).sort());
    assert.equal(git(siteDir, "rev-parse", "HEAD"), before);
    assert.equal(git(siteDir, "status", "--porcelain"), "", "rien n'est modifié");
  });

  test("mise en ligne sans modification : aucun commit", async () => {
    const head = git(siteDir, "rev-parse", "HEAD");
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    assert.match(res.data.summary, /Aucun changement/);
    assert.equal(git(siteDir, "rev-parse", "HEAD"), head);
  });

  test("nouvelle soirée publiée : fiche, pages traduites, agenda, sitemap, image optimisée", async () => {
    const flyer = (await editor.upload("/api/media", await testImage({ width: 1080, height: 1350, format: "jpeg", color: { r: 180, g: 30, b: 150 } }), "Flyer Printemps.jpg")).data.media;
    const ev = (await editor.post("/api/events", eventInput({ title: "Printemps Tekno", slug: "printemps-tekno-2030", flyerMediaId: flyer.id, ticketUrl: "https://www.helloasso.com/x" }))).data;
    await editor.post(`/api/events/${ev.id}/status`, { action: "publish" });
    const pending = await editor.get("/api/publications/pending");
    assert.equal(pending.data.hasChanges, true);
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    const files = git(siteDir, "show", "--name-only", "--format=", "HEAD").split("\n");
    for (const f of ["evenement-printemps-tekno-2030.html", "de/evenement-printemps-tekno-2030.html", "en/evenement-printemps-tekno-2030.html", "calendar/events.ics", "sitemap.xml", "js/data/events.js", "assets/img/events/og/printemps-tekno-2030.jpg"]) {
      assert.ok(files.includes(f), `${f} dans le commit`);
    }
    assert.ok(files.some((f) => /^assets\/img\/cms\/flyer-printemps-[0-9a-f]{12}-v1\.webp$/.test(f)));
    const page = fs.readFileSync(path.join(siteDir, "evenement-printemps-tekno-2030.html"), "utf8");
    assert.match(page, /<title>Printemps Tekno — Tekno Never Dies<\/title>/);
    assert.match(page, /"@type": "Event"/);
    assert.match(fs.readFileSync(path.join(siteDir, "calendar/events.ics"), "utf8"), /Printemps Tekno/);
    assert.equal((await editor.get("/api/publications/pending")).data.hasChanges, false);
  });

  test("dépublier : la fiche disparaît du site au prochain envoi", async () => {
    const id = cms.db.get("SELECT id FROM events WHERE slug = 'printemps-tekno-2030'").id;
    await editor.post(`/api/events/${id}/status`, { action: "unpublish" });
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    assert.equal(fs.existsSync(path.join(siteDir, "evenement-printemps-tekno-2030.html")), false);
    assert.doesNotMatch(fs.readFileSync(path.join(siteDir, "sitemap.xml"), "utf8"), /printemps-tekno/);
    assert.equal(fs.readdirSync(path.join(siteDir, "assets/img/cms")).filter((f) => f.includes("printemps")).length, 0, "image inutilisée retirée");
  });

  test("fichier modifié à la main hors du CMS : mise en ligne bloquée, forçage réservé aux administrateurs", async () => {
    const faq = path.join(siteDir, "js/data/faq.js");
    fs.appendFileSync(faq, "\n// modification manuelle\n");
    git(siteDir, "commit", "-qam", "modif manuelle");
    const blocked = await editor.post("/api/publications", {});
    assert.equal(blocked.data.status, "failed");
    assert.match(blocked.data.summary, /modifiés hors du CMS.*: js\/data\/faq\.js/);
    assert.match(fs.readFileSync(faq, "utf8"), /modification manuelle/, "rien n'a été écrasé");
    const editorForce = await editor.post("/api/publications", { force: true });
    assert.equal(editorForce.data.status, "failed", "un éditeur ne peut pas forcer");
    const forced = await admin.post("/api/publications", { force: true });
    assert.equal(forced.data.status, "success", forced.data.log);
    assert.doesNotMatch(fs.readFileSync(faq, "utf8"), /modification manuelle/);
  });

  test("lieu sans plan (OpenStreetMap indisponible) : soirée publiée sans « Y aller », toujours signalée en attente", async () => {
    const venue = (await editor.post("/api/venues", { name: "Salle sans plan", city: "Seltz", lat: 48.89, lon: 8.1 })).data;
    const ev = (await editor.post("/api/events", eventInput({ title: "Sans plan", slug: "sans-plan-2030", venueId: venue.id }))).data;
    await editor.post(`/api/events/${ev.id}/status`, { action: "publish" });
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    assert.match(res.data.summary, /Sans plan « Y aller »/);
    const events = fs.readFileSync(path.join(siteDir, "js/data/events.js"), "utf8");
    assert.match(events, /sans-plan-2030/);
    assert.equal((await editor.get("/api/publications/pending")).data.hasChanges, true, "le plan reste à publier");
    await editor.post(`/api/events/${ev.id}/status`, { action: "unpublish" });
    assert.equal((await editor.post("/api/publications", {})).data.status, "success");
  });

  test("photocopie impossible (photo illisible) : mise en ligne réussie, photo d'origine, avertissement", async () => {
    // Photo d'un membre remplacée par un fichier illisible : tools/photocopies.mjs ne peut pas la traiter, retire
    // l'ancienne photocopie (elle montrerait l'ancienne photo) ; l'affiche retombe sur l'original (team.js).
    const photo = "assets/img/equipe/yannis.webp";
    const copy = "assets/img/photocopies/equipe/yannis.webp";
    assert.ok(fs.existsSync(path.join(siteDir, copy)));
    fs.writeFileSync(path.join(siteDir, photo), "pas une image");
    git(siteDir, "commit", "-qam", "photo abîmée");
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    assert.match(res.data.log, /yannis\.webp : photocopie impossible/);
    assert.match(res.data.log, /Photocopies : avertissement \(non bloquant/);
    assert.ok(res.data.validation.warnings.some((w) => w.includes(copy) && /filtre en direct/.test(w)), "signalée par validate en avertissement");
    assert.equal(res.data.validation.errors.length, 0);
    assert.equal(fs.existsSync(path.join(siteDir, copy)), false, "pas d'ancienne photocopie");
    assert.ok(git(siteDir, "show", "--name-only", "--format=", "HEAD").split("\n").includes(copy), "retrait commité");
    const manifest = JSON.parse(fs.readFileSync(path.join(siteDir, "assets/img/photocopies/sources.json"), "utf8"));
    assert.equal(copy in manifest.sources, false);
    // Photo réparée : la mise en ligne suivante refait la photocopie
    git(siteDir, "checkout", "HEAD~2", "--", photo);
    git(siteDir, "commit", "-qm", "photo réparée");
    const again = await editor.post("/api/publications", {});
    assert.equal(again.data.status, "success", again.data.log);
    assert.doesNotMatch(again.data.log, /Photocopies : avertissement/);
    assert.equal(fs.existsSync(path.join(siteDir, copy)), true);
    assert.equal(git(siteDir, "status", "--porcelain"), "");
  });

  test("outil des photocopies en échec : la mise en ligne continue avec un avertissement", async () => {
    const tool = "tools/photocopies.mjs";
    fs.writeFileSync(path.join(siteDir, tool), "process.exit(1);\n");
    git(siteDir, "commit", "-qam", "outil cassé");
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    assert.match(res.data.log, /Photocopies : avertissement \(non bloquant, code 1\)/);
    assert.ok(res.data.validation.warnings.some((w) => /photocopies\.mjs --check : échec \(code 1\)/.test(w)));
    git(siteDir, "revert", "--no-edit", "HEAD");
  });

  test("validation du site en échec : fichiers restaurés, rien n'est commité", async () => {
    // Image du dépôt supprimée alors qu'une soirée l'utilise : validate signale « fichier absent ».
    git(siteDir, "rm", "-q", "assets/img/events/soiree2.webp");
    git(siteDir, "commit", "-qm", "image supprimée par erreur");
    const id = cms.db.get("SELECT id FROM events WHERE slug = 'center-drop-2026'").id;
    const full = (await editor.get(`/api/events/${id}`)).data;
    await editor.put(`/api/events/${id}`, { ...full, aboutTitle: "Nouvelle accroche" });
    const head = git(siteDir, "rev-parse", "HEAD");
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "failed");
    assert.match(res.data.log, /fichier absent : assets\/img\/events\/soiree2\.webp/);
    assert.match(res.data.log, /restaurés/);
    assert.equal(git(siteDir, "rev-parse", "HEAD"), head);
    assert.equal(git(siteDir, "status", "--porcelain"), "", "copie de travail propre");
    assert.equal((await editor.get("/api/publications/pending")).data.drift.length, 0, "pas de faux signalement après restauration");
    git(siteDir, "revert", "--no-edit", "HEAD");
  });

  test("historique des mises en ligne et journal", async () => {
    const list = await editor.get("/api/publications");
    assert.ok(list.data.items.length >= 4);
    assert.ok(list.data.items.some((p) => p.status === "failed"));
    const detail = await editor.get(`/api/publications/${list.data.items[0].id}`);
    assert.ok(detail.data.log.length > 0);
    assert.ok(cms.db.get("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'site.publish'").n >= 3);
  });
});

describe("mise en ligne : modes fichiers et push", { timeout: 300e3 }, () => {
  test("mode files : fichiers écrits sans Git", async () => {
    const siteDir = copySite();
    const cms = await startCms({ importContent: true, siteDir, env: { CMS_PUBLISH_MODE: "files" } });
    const editor = await cms.login("editor");
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    assert.match(fs.readFileSync(path.join(siteDir, "js/data/events.js"), "utf8"), /FICHIER GÉNÉRÉ par le CMS/);
    await cms.close();
    fs.rmSync(siteDir, { recursive: true, force: true });
  });

  test("image du dépôt modifiée dans Git : métadonnées mises à jour à la mise en ligne, journal d'activité", async () => {
    const siteDir = copySite();
    const cms = await startCms({ importContent: true, siteDir, env: { CMS_PUBLISH_MODE: "files" } });
    try {
      const media = cms.db.get("SELECT m.* FROM media m JOIN team_members t ON t.photo_media_id = m.id WHERE m.storage = 'repo' ORDER BY m.id LIMIT 1");
      assert.ok(media, "une photo d'équipe du dépôt");
      const file = path.join(siteDir, media.repo_path);
      // Réencodage (comme « images allégées ») : même image, autre fichier.
      const sharp = (await import("sharp")).default;
      fs.writeFileSync(file, await sharp(fs.readFileSync(file)).webp({ quality: 40 }).toBuffer());
      const editor = await cms.login("editor");
      const res = await editor.post("/api/publications", {});
      assert.equal(res.data.status, "success", res.data.log);
      assert.match(res.data.log, new RegExp(`Images du dépôt modifiées dans Git, métadonnées mises à jour : ${media.repo_path.replace(/[.]/g, "\\.")}`));
      const now = cms.db.get("SELECT * FROM media WHERE id = ?", media.id);
      assert.equal(now.size, fs.statSync(file).size);
      assert.equal(now.version, media.version + 1);
      assert.ok(cms.db.get("SELECT 1 FROM audit_log WHERE action = 'media.sync' AND summary LIKE ?", `%${media.repo_path}%`), "journal d'activité");
      // Mise en ligne suivante : plus rien à resynchroniser.
      const again = await editor.post("/api/publications", {});
      assert.equal(again.data.status, "success", again.data.log);
      assert.doesNotMatch(again.data.log, /métadonnées mises à jour/);
    } finally {
      await cms.close();
      fs.rmSync(siteDir, { recursive: true, force: true });
    }
  });

  test("mode push : le commit arrive sur le dépôt distant ; une branche distante divergente bloque", async () => {
    const remote = tempDir("tnd-remote-");
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", remote]);
    const siteDir = copySite({ git: true });
    git(siteDir, "remote", "add", "origin", remote);
    git(siteDir, "push", "-q", "origin", "main");
    const cms = await startCms({ importContent: true, siteDir, env: { CMS_PUBLISH_MODE: "push" } });
    const editor = await cms.login("editor");
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    assert.equal(git(remote, "rev-parse", "main"), git(siteDir, "rev-parse", "HEAD"));
    // Quelqu'un pousse un autre commit, et la copie du CMS a un commit local non poussé : divergence.
    const other = tempDir("tnd-clone-");
    execFileSync("git", ["clone", "-q", remote, other]);
    git(other, "-c", "user.email=a@b.c", "-c", "user.name=Dev", "commit", "-q", "--allow-empty", "-m", "dev");
    git(other, "push", "-q", "origin", "main");
    git(siteDir, "commit", "-q", "--allow-empty", "-m", "local");
    const ev = (await editor.post("/api/events", eventInput({ title: "Divergence" }))).data;
    await editor.post(`/api/events/${ev.id}/status`, { action: "publish" });
    const blocked = await editor.post("/api/publications", {});
    assert.equal(blocked.data.status, "failed");
    assert.match(blocked.data.log, /historique divergent/);
    await cms.close();
    for (const d of [remote, siteDir, other]) fs.rmSync(d, { recursive: true, force: true });
  });

  test("mode push : un commit du CMS jamais envoyé (envoi refusé) n'empêche pas la mise en ligne suivante", async () => {
    const remote = tempDir("tnd-remote-");
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", remote]);
    const siteDir = copySite({ git: true });
    git(siteDir, "remote", "add", "origin", remote);
    git(siteDir, "push", "-q", "origin", "main");
    const cms = await startCms({ importContent: true, siteDir, env: { CMS_PUBLISH_MODE: "push" } });
    const editor = await cms.login("editor");
    // État laissé par un envoi refusé : commit local du CMS sur un fichier géré, pendant que quelqu'un
    // d'autre a poussé un commit sur la branche distante.
    const other = tempDir("tnd-clone-");
    execFileSync("git", ["clone", "-q", remote, other]);
    git(other, "-c", "user.email=a@b.c", "-c", "user.name=Dev", "commit", "-q", "--allow-empty", "-m", "dev");
    git(other, "push", "-q", "origin", "main");
    fs.appendFileSync(path.join(siteDir, "sitemap.xml"), "\n");
    git(siteDir, "-c", `user.email=${cms.config.gitAuthorEmail}`, "-c", "user.name=CMS", "commit", "-q", "-am", "contenu: mise en ligne depuis le CMS");
    const ev = (await editor.post("/api/events", eventInput({ title: "Après refus" }))).data;
    await editor.post(`/api/events/${ev.id}/status`, { action: "publish" });
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    assert.match(res.data.log, /jamais envoyé/);
    assert.equal(git(remote, "rev-parse", "main"), git(siteDir, "rev-parse", "HEAD"));
    assert.match(git(remote, "log", "--format=%s", "main"), /^contenu: mise en ligne depuis le CMS\ndev\n/, "commit de l'autre personne conservé");
    assert.doesNotMatch(fs.readFileSync(path.join(siteDir, "sitemap.xml"), "utf8"), /<\/urlset>\n\n$/, "commit abandonné");
    await cms.close();
    for (const d of [remote, siteDir, other]) fs.rmSync(d, { recursive: true, force: true });
  });

  test("mise en ligne interrompue (redémarrage) : les fichiers à moitié écrits sont remis en état", async () => {
    const siteDir = copySite({ git: true });
    const cms = await startCms({ importContent: true, siteDir, env: { CMS_PUBLISH_MODE: "commit" } });
    // Arrêt brutal pendant une mise en ligne : publication « en cours » et fichiers gérés modifiés.
    cms.db.run("INSERT INTO publications (status, trigger, mode, started_at) VALUES ('running', 'manual', 'commit', ?)", new Date().toISOString());
    fs.writeFileSync(path.join(siteDir, "de/index.html"), "à moitié écrit");
    fs.writeFileSync(path.join(siteDir, "evenement-fichier-orphelin.html"), "nouveau fichier à moitié écrit");
    const publisher = new Publisher({ config: cms.config, db: cms.db });
    const result = await publisher.publish({ trigger: "cli" });
    assert.equal(result.status, "success", result.log);
    assert.match(result.log, /interrompue/);
    assert.equal(git(siteDir, "status", "--porcelain"), "");
    assert.ok(!fs.existsSync(path.join(siteDir, "evenement-fichier-orphelin.html")));
    await cms.close();
    fs.rmSync(siteDir, { recursive: true, force: true });
  });
});

describe("mise en ligne d'un site déjà publié par le CMS (images dans assets/img/cms)", { timeout: 300e3 }, () => {
  // Cas réel : on reconstruit une base en important un dépôt alors que le CMS était déjà en service
  // (reprise, test d'import). Les photos téléversées y sont déjà exportées dans assets/img/cms ; l'import
  // les enregistre comme images du dépôt. La mise en ligne ne doit pas les retirer.
  const exported = "assets/img/cms/valk-0123456789ab-v1-square.webp";
  const orphan = "assets/img/cms/orpheline-abcdefabcdef-v1-square.webp";
  let siteDir, cms, editor;
  before(async () => {
    siteDir = copySite({ git: true });
    fs.mkdirSync(path.join(siteDir, "assets/img/cms"), { recursive: true });
    fs.writeFileSync(path.join(siteDir, exported), await testImage({ width: 320, height: 320, format: "webp" }));
    const photos = path.join(siteDir, "js/data/artistes-photos.js");
    const source = fs.readFileSync(photos, "utf8");
    const updated = source.replace(/("valk":\s*)"[^"]*"/, `$1"${exported}"`);
    assert.notEqual(updated, source, "la photo de Valk est bien redirigée vers assets/img/cms");
    fs.writeFileSync(photos, updated);
    git(siteDir, "add", "-A");
    git(siteDir, "commit", "-q", "-m", "photo déjà exportée par le CMS");
    cms = await startCms({ importContent: true, siteDir, env: { CMS_PUBLISH_MODE: "commit" } });
    editor = await cms.login("editor");
  });
  after(async () => {
    await cms.close();
    fs.rmSync(siteDir, { recursive: true, force: true });
  });

  test("l'image exportée est conservée : rien ne change, aucun commit ; l'aperçu la sert", async () => {
    const head = git(siteDir, "rev-parse", "HEAD");
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    assert.match(res.data.summary, /Aucun changement/);
    assert.ok(fs.existsSync(path.join(siteDir, exported)), "l'image est toujours là");
    assert.equal(git(siteDir, "rev-parse", "HEAD"), head);
    assert.equal(git(siteDir, "status", "--porcelain"), "", "rien n'est modifié");
    const preview = await editor.get(`/preview/site/${exported}`);
    assert.equal(preview.status, 200);
  });

  test("un fichier orphelin au format du CMS est toujours retiré", async () => {
    fs.writeFileSync(path.join(siteDir, orphan), await testImage({ width: 320, height: 320, format: "webp" }));
    git(siteDir, "add", "-A");
    git(siteDir, "commit", "-q", "-m", "fichier orphelin");
    const res = await editor.post("/api/publications", {});
    assert.equal(res.data.status, "success", res.data.log);
    assert.ok(!fs.existsSync(path.join(siteDir, orphan)), "l'orphelin est retiré");
    assert.ok(fs.existsSync(path.join(siteDir, exported)), "l'image utilisée reste");
    assert.equal((await editor.get(`/preview/site/${orphan}`)).status, 404);
  });
});
