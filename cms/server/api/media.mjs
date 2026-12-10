/**
 * Médiathèque. Import : corps brut de la requête (le fichier), nom dans l'en-tête X-File-Name
 * (encodé en URI). Pas d'analyse multipart : moins de code, taille limitée pendant la lecture.
 */
import { readBuffer, readJson } from "../http/body.mjs";
import { notFound } from "../http/errors.mjs";
import fs from "node:fs";
import { pageParams } from "../http/query.mjs";
import { serveFile } from "../http/static.mjs";
import { audit } from "../services/audit.mjs";
import * as media from "../services/media.mjs";
import * as audio from "../services/audio.mjs";

/** En-tête encodé en URI ; valeur mal encodée : valeur par défaut (pas d'erreur 500). */
const header = (req, name, fallback) => {
  try {
    return decodeURIComponent(String(req.headers[name] || fallback));
  } catch {
    return fallback;
  }
};
const fileName = (req) => header(req, "x-file-name", "image");

export function registerMediaRoutes(router, { config, db }) {
  const filters = (q) => ({ q: q.get("q") || "", usage: q.get("usage") || "", storage: q.get("storage") || "", album: Number(q.get("album")) || null });
  router.get("/api/media", (ctx) => {
    const q = ctx.query;
    return media.listMedia(db, { ...filters(q), sort: q.get("sort") || "recent", ...pageParams(q, 40, 200) });
  }, { perm: "content.read" });

  /** Identifiants de toutes les images d'un filtre : « Sélectionner les N résultats » (toutes pages). */
  router.get("/api/media/ids", (ctx) => ({ ids: media.listMediaIds(db, filters(ctx.query)) }), { perm: "content.read" });

  /**
   * Modification groupée : { ids, alt?, credit? }. Seuls les champs présents sont écrits ; les autres
   * informations de chaque image sont conservées.
   */
  router.post("/api/media/bulk", async (ctx) => {
    const body = await readJson(ctx.req, 64 * 1024);
    const fields = { ...(typeof body.alt === "string" ? { alt: body.alt } : {}), ...(typeof body.credit === "string" ? { credit: body.credit } : {}) };
    // preview: true : seulement compter ce qui serait remplacé (valeurs déjà saisies, différentes).
    if (body.preview === true) return media.updateMediaMetaBulk(db, body.ids, fields, { preview: true });
    const { ids } = media.updateMediaMetaBulk(db, body.ids, fields);
    // Textes publiés avec les photos : les soirées concernées sont « à republier ».
    db.run(`UPDATE events SET updated_at = ? WHERE id IN (SELECT event_id FROM event_photos WHERE media_id IN (${ids.map(() => "?").join(",")}))`, new Date().toISOString(), ...ids);
    const what = [fields.credit !== undefined ? `crédit « ${fields.credit} »` : "", fields.alt !== undefined ? "texte alternatif" : ""].filter(Boolean).join(" et ");
    audit(db, ctx.actor, "media.bulk-update", "media", null, `${what} appliqué(s) à ${ids.length} image(s)`);
    return { updated: ids.length };
  }, { perm: "media.write" });

  router.post("/api/media", async (ctx) => {
    const buffer = await readBuffer(ctx.req, config.maxUploadBytes);
    const { media: row, duplicate } = await media.createUpload(config, db, buffer, fileName(ctx.req), ctx.user, {
      alt: header(ctx.req, "x-alt", "")
    });
    if (!duplicate) audit(db, ctx.actor, "media.upload", "media", row.id, row.original_name);
    return { media: media.serializeMedia(row), duplicate };
  }, { perm: "media.write", status: 201 });

  router.get("/api/media/:id", async (ctx) => {
    const row = media.getMediaRow(db, ctx.params.id);
    if (!row) throw notFound("Média introuvable.");
    // Poids réellement publié sur le site (version WebP « web » des fiches et de la galerie), à côté du
    // poids de l'original conservé sur le serveur (jamais publié).
    let publishedSize = null;
    try {
      publishedSize = fs.statSync(await media.variantFile(config, row, "web")).size;
    } catch { /* fichier source absent : non affiché */ }
    return { ...media.serializeMedia(row), usage: media.mediaUsage(db, row.id), publishedSize };
  }, { perm: "content.read" });

  router.put("/api/media/:id", async (ctx) => {
    const body = await readJson(ctx.req, 16 * 1024);
    const row = media.updateMediaMeta(db, ctx.params.id, body);
    // Le texte alternatif est publié avec les photos : les fiches concernées sont « à republier ».
    db.run("UPDATE events SET updated_at = ? WHERE id IN (SELECT event_id FROM event_photos WHERE media_id = ?)", new Date().toISOString(), row.id);
    audit(db, ctx.actor, "media.update", "media", row.id, row.original_name);
    return { ...media.serializeMedia(row), usage: media.mediaUsage(db, row.id) };
  }, { perm: "media.write" });

  router.put("/api/media/:id/file", async (ctx) => {
    const buffer = await readBuffer(ctx.req, config.maxUploadBytes);
    const row = await media.replaceUpload(config, db, ctx.params.id, buffer, fileName(ctx.req));
    const usage = media.mediaUsage(db, row.id);
    db.run(`UPDATE events SET updated_at = ? WHERE flyer_media_id = ? OR cover_media_id = ? OR pass_media_id = ? OR id IN (SELECT event_id FROM event_photos WHERE media_id = ?)`, new Date().toISOString(), row.id, row.id, row.id, row.id);
    audit(db, ctx.actor, "media.replace", "media", row.id, `${row.original_name} (utilisé ${usage.length} fois)`);
    return { ...media.serializeMedia(row), usage };
  }, { perm: "media.write" });

  router.delete("/api/media/:id", (ctx) => {
    const row = media.deleteMedia(config, db, ctx.params.id);
    audit(db, ctx.actor, "media.delete", "media", row.id, row.original_name);
    return { ok: true };
  }, { perm: "media.delete" });

  /* ---------- Extraits audio des soirées (MP3 contrôlé et nettoyé : services/audio.mjs) ---------- */
  router.post("/api/audio", async (ctx) => {
    // Lecture limitée au plus petit des deux plafonds : rien de plus n'est jamais gardé en mémoire
    const buffer = await readBuffer(ctx.req, Math.min(config.maxUploadBytes, audio.MAX_AUDIO_BYTES + 1));
    const { audio: row, duplicate } = audio.createAudio(config, db, buffer, header(ctx.req, "x-file-name", "extrait.mp3"), ctx.user);
    if (!duplicate) audit(db, ctx.actor, "audio.upload", "audio", row.id, `${row.original_name} (${row.duration} s)`);
    return { audio: audio.serializeAudio(row), duplicate };
  }, { perm: "media.write", status: 201 });
  router.get("/api/audio/:id/file", (ctx) => {
    const row = audio.getAudioRow(db, Number(ctx.params.id));
    if (!row) throw notFound("Extrait audio introuvable.");
    const file = audio.audioFileOr404(config, row);
    if (!serveFile(ctx.req, ctx.res, file, { cache: "private, max-age=86400", headers: { "Content-Security-Policy": "default-src 'none'" } })) throw notFound();
  }, { perm: "content.read" });

  // Fichiers d'aperçu pour l'administration (jamais l'original tel quel).
  for (const [suffix, variant] of [["thumb", "thumb_admin"], ["preview", "web"]]) {
    router.get(`/api/media/:id/${suffix}`, async (ctx) => {
      const row = media.getMediaRow(db, ctx.params.id);
      if (!row) throw notFound("Média introuvable.");
      const file = await media.variantFile(config, row, variant);
      if (!serveFile(ctx.req, ctx.res, file, { cache: "private, max-age=86400", headers: { "Content-Security-Policy": "default-src 'none'" } })) throw notFound();
    }, { perm: "content.read" });
  }
}
