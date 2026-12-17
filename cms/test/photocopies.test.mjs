// Photocopies des affiches de l'équipe (tools/photocopies.mjs), lancées par la mise en ligne et contrôlées par
// validate : une photo remplacée refait sa photocopie, une photocopie orpheline est signalée puis retirée, et une
// photocopie à jour n'est pas réécrite. Sur une copie du site (dossier temporaire).
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import sharp from "sharp";
import { copySite } from "./helpers.mjs";

const tool = (dir, ...args) => spawnSync(process.execPath, [path.join(dir, "tools/photocopies.mjs"), ...args], { cwd: dir, encoding: "utf8" });

describe("photocopies de l'équipe", { timeout: 120e3 }, () => {
  let dir, photo, copy;
  before(async () => {
    dir = copySite();
    const { TEAM } = await import(path.join(dir, "js/data/equipe.js"));
    const { photocopyPath } = await import(path.join(dir, "js/pages/helpers.js"));
    photo = TEAM.find((m) => photocopyPath(m.photo)).photo;
    copy = photocopyPath(photo);
  });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("le chemin d'une photocopie suit celui de la photo, seulement sous assets/img/", async () => {
    const { photocopyPath } = await import(path.join(dir, "js/pages/helpers.js"));
    assert.equal(photocopyPath("assets/img/equipe/noah.webp"), "assets/img/photocopies/equipe/noah.webp");
    assert.equal(photocopyPath("assets/img/cms/a-1.webp"), "assets/img/photocopies/cms/a-1.webp");
    assert.equal(photocopyPath("https://exemple.org/a.webp"), null);
    assert.equal(photocopyPath("assets/img/photocopies/equipe/noah.webp"), null);
    assert.equal(photocopyPath(""), null);
  });

  it("les photocopies du dépôt sont à jour", () => {
    const res = tool(dir, "--check");
    assert.equal(res.status, 0, res.stderr);
  });

  it("une photo remplacée rend sa photocopie périmée, puis la refait (même taille que la source réduite)", async () => {
    const before = fs.readFileSync(path.join(dir, copy));
    await sharp({ create: { width: 720, height: 900, channels: 3, background: "#808080" } }).webp().toFile(path.join(dir, `${photo}.tmp`));
    fs.renameSync(path.join(dir, `${photo}.tmp`), path.join(dir, photo));
    const stale = tool(dir, "--check");
    assert.equal(stale.status, 1);
    assert.match(stale.stderr, new RegExp(copy.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.equal(tool(dir).status, 0);
    assert.notDeepEqual(fs.readFileSync(path.join(dir, copy)), before);
    const meta = await sharp(path.join(dir, copy)).metadata();
    assert.deepEqual([meta.width, meta.height], [480, 600]);
    assert.equal(tool(dir, "--check").status, 0);
  });

  it("une photocopie qui ne correspond à aucun membre est signalée, puis retirée", () => {
    const orphan = path.join(dir, "assets/img/photocopies/equipe/ancien-membre.webp");
    fs.copyFileSync(path.join(dir, copy), orphan);
    const res = tool(dir, "--check");
    assert.equal(res.status, 1);
    assert.match(res.stderr, /ancien-membre\.webp : photocopie orpheline/);
    assert.equal(tool(dir).status, 0);
    assert.equal(fs.existsSync(orphan), false);
  });

  it("une photocopie à jour n'est pas réécrite", () => {
    const stat = fs.statSync(path.join(dir, copy)).mtimeMs;
    const res = tool(dir);
    assert.equal(res.status, 0);
    assert.match(res.stdout, /0 créée\(s\), 0 supprimée\(s\)/);
    assert.equal(fs.statSync(path.join(dir, copy)).mtimeMs, stat);
  });
});
