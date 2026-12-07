/**
 * Galerie photo : albums (un par soirée en général), photos ordonnées issues de la médiathèque.
 * Un album s'enregistre en entier (titre, date, adresse, publication, photos et leur ordre : photoIds,
 * photo de couverture : coverMediaId, toujours une photo de l'album, sinon null = la première ;
 * lien du photographe : creditUrl, https://, vide = aucun),
 * avec une version dans l'historique : il se programme comme les autres contenus (schedule-targets.mjs).
 */
import { now } from "../db/index.mjs";
import { saveRevision } from "./audit.mjs";
import { notFound, conflict, badRequest } from "../http/errors.mjs";
import { Validator } from "./validation.mjs";
import { uniqueSlug } from "./slug.mjs";
import { serializeMedia } from "./media.mjs";

const serialize = (r) => ({
  id: r.id,
  slug: r.slug,
  title: r.title,
  date: r.date,
  published: Boolean(r.published),
  version: r.version,
  updatedAt: r.updated_at,
  photoCount: r.photo_count,
  // Couverture choisie (null : la première photo de l'album sert de couverture)
  coverMediaId: r.cover_media_id ?? null,
  // Lien du photographe (Instagram, site…), affiché sous son nom sur la page de l'album
  creditUrl: r.credit_url || "",
  coverUrl: r.cover_id ? `/api/media/${r.cover_id}/thumb` : null
});

export function listAlbums(db) {
  return db
    .all(`SELECT a.*, (SELECT COUNT(*) FROM gallery_photos p WHERE p.album_id = a.id) AS photo_count,
            COALESCE(a.cover_media_id, (SELECT media_id FROM gallery_photos p WHERE p.album_id = a.id ORDER BY position LIMIT 1)) AS cover_id
          FROM gallery_albums a ORDER BY a.date DESC`)
    .map(serialize);
}

export function getAlbum(db, id) {
  const row = db.get(`SELECT a.*, (SELECT COUNT(*) FROM gallery_photos p WHERE p.album_id = a.id) AS photo_count FROM gallery_albums a WHERE a.id = ?`, id);
  if (!row) throw notFound("Album introuvable.");
  const album = serialize(row);
  album.photos = db
    .all("SELECT p.id AS photo_id, m.* FROM gallery_photos p JOIN media m ON m.id = p.media_id WHERE p.album_id = ? ORDER BY p.position", id)
    .map((m) => ({ photoId: m.photo_id, media: serializeMedia(m) }));
  album.photoIds = album.photos.map((p) => p.media.id);
  album.events = db.all("SELECT id, title, date FROM events WHERE gallery_album_id = ?", id);
  return album;
}

/** Version enregistrée dans l'historique : photos par identifiant (sans les objets d'affichage). */
const snapshot = (album) => {
  const { photos, events, photoCount, coverUrl, ...rest } = album;
  return rest;
};

/** Photos d'un album : identifiants de la médiathèque, sans doublon, existants. */
function checkPhotoIds(db, mediaIds) {
  if (!Array.isArray(mediaIds)) throw badRequest("Liste de photos invalide.");
  const ids = mediaIds.map(Number);
  if (new Set(ids).size !== ids.length) throw badRequest("Une photo figure deux fois dans l'album.");
  if (ids.length > 500) throw badRequest("500 photos maximum par album.");
  for (const mid of ids) if (!db.get("SELECT 1 FROM media WHERE id = ?", mid)) throw badRequest("Une photo est introuvable dans la médiathèque.");
  return ids;
}

function writePhotos(db, id, ids) {
  db.run("DELETE FROM gallery_photos WHERE album_id = ?", id);
  ids.forEach((mid, i) => db.run("INSERT INTO gallery_photos (album_id, media_id, position) VALUES (?, ?, ?)", id, mid, i));
}

/**
 * Couverture : une photo de l'album, ou null (la première photo). Une couverture retirée de l'album
 * (formulaire, programmation appliquée plus tard) redevient null au lieu de bloquer l'enregistrement.
 */
function checkCover(db, input, albumId, ids) {
  const v = new Validator(input);
  const cover = v.id("coverMediaId", { label: "La photo de couverture" });
  v.throwIfErrors();
  const photos = ids ?? (albumId ? db.all("SELECT media_id FROM gallery_photos WHERE album_id = ?", albumId).map((r) => r.media_id) : []);
  return cover && photos.includes(cover) ? cover : null;
}

function validate(input) {
  const v = new Validator(input);
  const data = {
    title: v.text("title", { required: true, max: 120, label: "Le titre" }),
    slug: v.slug("slug"),
    date: v.date("date", { required: true }),
    published: v.bool("published") ? 1 : 0,
    credit_url: v.url("creditUrl", { httpsOnly: true, label: "Le lien du photographe" })
  };
  v.throwIfErrors();
  return data;
}

export function createAlbum(db, input, user = null) {
  const data = validate(input);
  const ids = input.photoIds === undefined ? [] : checkPhotoIds(db, input.photoIds);
  const cover = checkCover(db, input, null, ids);
  const t = now();
  return db.tx(() => {
    const { lastInsertRowid } = db.run(
      "INSERT INTO gallery_albums (slug, title, date, published, cover_media_id, credit_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      uniqueSlug(db, "gallery_albums", data.slug || data.title), data.title, data.date, data.published, cover, data.credit_url, t, t
    );
    const id = Number(lastInsertRowid);
    writePhotos(db, id, ids);
    const album = getAlbum(db, id);
    saveRevision(db, "album", id, album.version, snapshot(album), user?.id);
    return album;
  });
}

/**
 * Enregistre un album. photoIds (facultatif) : photos et leur ordre ; absent, les photos ne changent pas.
 * coverMediaId (facultatif) : photo de couverture ; absent, elle ne change pas (si elle est toujours dans l'album).
 * creditUrl (facultatif) : lien du photographe ; absent, il ne change pas.
 * origin / changeId : version de l'historique (saisie, programmation n°…, restauration).
 */
export function updateAlbum(db, id, input, user = null, { origin = "manual", changeId = null } = {}) {
  const current = db.get("SELECT * FROM gallery_albums WHERE id = ?", id);
  if (!current) throw notFound("Album introuvable.");
  if (input.version !== undefined && Number(input.version) !== current.version) throw conflict("Cet album a été modifié entre-temps. Rechargez la page.", { stale: true });
  const data = validate(input);
  const ids = input.photoIds === undefined ? null : checkPhotoIds(db, input.photoIds);
  const cover = checkCover(db, input.coverMediaId === undefined ? { coverMediaId: current.cover_media_id } : input, id, ids);
  const slug = data.slug && data.slug !== current.slug ? uniqueSlug(db, "gallery_albums", data.slug, id) : current.slug;
  // Lien du photographe absent (ancienne version de l'interface, programmation d'avant ce champ) : inchangé
  const creditUrl = input.creditUrl === undefined ? current.credit_url : data.credit_url;
  return db.tx(() => {
    db.run("UPDATE gallery_albums SET slug = ?, title = ?, date = ?, published = ?, cover_media_id = ?, credit_url = ?, version = version + 1, updated_at = ? WHERE id = ?", slug, data.title, data.date, data.published, cover, creditUrl, now(), id);
    if (ids) writePhotos(db, id, ids);
    // Les soirées liées affichent le lien vers l'album : elles sont à republier.
    db.run("UPDATE events SET updated_at = ? WHERE gallery_album_id = ?", now(), id);
    const album = getAlbum(db, id);
    saveRevision(db, "album", id, album.version, snapshot(album), user?.id, { origin, changeId });
    return album;
  });
}

/** Photos seules (ancienne route, conservée) : même enregistrement que le formulaire complet. */
export function setAlbumPhotos(db, id, mediaIds, user = null) {
  const album = getAlbum(db, id);
  return updateAlbum(db, id, { ...album, photoIds: mediaIds, version: album.version }, user);
}

export function deleteAlbum(db, id) {
  const album = getAlbum(db, id);
  db.run("DELETE FROM gallery_albums WHERE id = ?", id);
  return album;
}
