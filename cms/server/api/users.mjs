/** Comptes (administrateurs uniquement, pas d'inscription publique) et journal d'activité. */
import { readJson, readBuffer } from "../http/body.mjs";
import { notFound } from "../http/errors.mjs";
import { pageParams } from "../http/query.mjs";
import { audit, listAudit } from "../services/audit.mjs";
import * as users from "../services/users.mjs";

/** Nom du fichier envoyé (en-tête X-File-Name, encodé en URI) ; mal encodé : « photo ». */
export const uploadName = (req) => {
  try {
    return decodeURIComponent(String(req.headers["x-file-name"] || "photo"));
  } catch {
    return "photo";
  }
};

/** Photo de profil (WebP) : visible par toute personne connectée (listes, historique). */
export function sendAvatar(ctx, db, id) {
  const image = users.avatarImage(db, Number(id));
  if (!image) throw notFound("Pas de photo de profil.");
  ctx.res.writeHead(200, {
    "Content-Type": "image/webp",
    "Content-Length": image.length,
    // Adresse versionnée (?v=…) : mise en cache possible, une nouvelle photo change d'adresse.
    "Cache-Control": "private, max-age=86400",
    "Content-Security-Policy": "default-src 'none'"
  });
  ctx.res.end(image);
}

export function registerUserRoutes(router, { config, db }) {
  router.get("/api/users/:id/avatar", (ctx) => sendAvatar(ctx, db, ctx.params.id), { perm: "content.read" });
  // Photo d'un autre compte (à la création ou ensuite) : administrateurs.
  router.put("/api/users/:id/avatar", async (ctx) => {
    const user = await users.setAvatar(db, Number(ctx.params.id), await readBuffer(ctx.req, config.maxUploadBytes), uploadName(ctx.req));
    audit(db, ctx.actor, "user.avatar", "user", user.id, `${user.email} : photo de profil`);
    return user;
  }, { perm: "users.manage" });
  router.delete("/api/users/:id/avatar", (ctx) => {
    const user = users.removeAvatar(db, Number(ctx.params.id));
    audit(db, ctx.actor, "user.avatar", "user", user.id, `${user.email} : photo de profil retirée`);
    return user;
  }, { perm: "users.manage" });

  /* ---------- Comptes ---------- */
  router.get("/api/users", () => users.listUsers(db), { perm: "users.manage" });
  router.post("/api/users", async (ctx) => {
    const { user, temporaryPassword } = await users.createUser(db, await readJson(ctx.req, 16 * 1024));
    audit(db, ctx.actor, "user.create", "user", user.id, `${user.email} (${user.roleLabel})`);
    return { user, temporaryPassword };
  }, { perm: "users.manage", status: 201 });
  router.put("/api/users/:id", async (ctx) => {
    const user = users.updateUser(db, ctx.params.id, await readJson(ctx.req, 16 * 1024), ctx.user);
    audit(db, ctx.actor, "user.update", "user", user.id, `${user.email} : ${user.roleLabel}${user.active ? "" : ", désactivé"}`);
    return user;
  }, { perm: "users.manage" });
  router.post("/api/users/:id/reset-password", async (ctx) => {
    const temporaryPassword = await users.resetPassword(db, ctx.params.id);
    audit(db, ctx.actor, "user.reset-password", "user", ctx.params.id, "Mot de passe réinitialisé");
    return { temporaryPassword };
  }, { perm: "users.manage" });
  router.delete("/api/users/:id", (ctx) => {
    const user = users.deleteUser(db, ctx.params.id, ctx.user);
    audit(db, ctx.actor, "user.delete", "user", user.id, user.email);
    return { ok: true };
  }, { perm: "users.manage" });

  /* ---------- Journal ---------- */
  router.get("/api/audit", (ctx) => {
    const q = ctx.query;
    return listAudit(db, { ...pageParams(q, 50, 200), entityType: q.get("entityType") || "", q: q.get("q") || "" });
  }, { perm: "audit.read" });
}
