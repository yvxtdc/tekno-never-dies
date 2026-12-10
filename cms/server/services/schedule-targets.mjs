/**
 * Contenus programmables (voir schedule.mjs) : pour chaque type, lecture, enregistrement avec les
 * mêmes validations que la saisie dans l'interface, et liste fermée des champs qu'une programmation
 * peut viser. Aucune modification par chemin libre : une clé inconnue est refusée.
 *
 * Clés d'une modification :
 *  - nom d'un champ (« price », « bio »…) : valeur complète du champ (texte, liste, tarifs…) ;
 *  - « status » : statut d'une soirée (publication, annulation, retrait, archivage) ;
 *  - « slot:<uid> » : ajout ou retrait d'un passage du line-up ;
 *  - « slot:<uid>:<champ> » : un champ d'un passage (artistes, horaires, nom affiché, style, notes) ;
 *  - « order:<uid> » : place d'un passage (après le passage indiqué).
 *
 * Options d'un type : perm (permission supplémentaire pour le programmer, en plus de content.publish :
 * infos de l'association = administrateurs), fixedName (contenu unique sans colonne de nom), publicKey
 * (champ de visibilité sur le site : « Publier / Masquer à une date »).
 */
import * as events from "./events.mjs";
import * as artists from "./artists.mjs";
import * as venues from "./venues.mjs";
import * as faq from "./faq.mjs";
import * as team from "./team.mjs";
import * as gallery from "./gallery.mjs";
import * as timeline from "./timeline.mjs";
import * as siteInfo from "./site-info.mjs";
import * as teaser from "./teaser.mjs";
import { TICKET_STATUSES } from "./tickets.mjs";
import { frenchRange } from "./timeutil.mjs";
import { layoutSummary } from "../../../js/components/team-layout.js";
import { PASS_SCENES } from "../../../js/components/pass-scenes.js";

const f = (label, options = {}) => ({ label, schedulable: true, ...options });
const internal = (label) => ({ label, schedulable: false });

/** Valeur d'un passage comparée et programmée (sans les objets d'affichage). */
export const SLOT_FIELDS = { artistIds: "artistes", label: "nom affiché", style: "style", startTime: "début", endTime: "fin", notes: "notes internes" };
export const slotOf = (s) => ({
  uid: s.uid,
  label: s.label || "",
  style: s.style || "",
  startTime: s.startTime || null,
  endTime: s.endTime || null,
  notes: s.notes || "",
  artistIds: s.artistIds || (s.artists || []).map((a) => a.id)
});

/** Transition de statut d'une soirée qui mène à « to ». */
const STATUS_ACTION = { published: "publish", cancelled: "cancel", draft: "unpublish", archived: "archive" };

export const TARGETS = {
  event: {
    label: "Soirée",
    table: "events",
    nameColumn: "title",
    load: (db, id) => events.getEvent(db, id, { withChecks: false }),
    save: (db, id, input, options, user = null) => events.updateEvent(db, id, input, user, options),
    name: (x) => x.title,
    adminPath: (id) => `/admin/events/${id}`,
    toInput: (x) => ({
      ...x,
      photos: x.photos.map((p) => ({ mediaId: p.mediaId, caption: p.caption })),
      lineup: x.lineup.map(slotOf)
    }),
    fields: {
      title: f("Nom"), slug: internal("Adresse de la fiche"), date: f("Date"), datePrecision: f("Précision de la date"),
      startTime: f("Heure de début"), endTime: f("Heure de fin"), doorsTime: f("Ouverture des portes"), venueId: f("Lieu", { ref: "venue" }),
      price: f("Résumé du prix"), age: f("Âge minimum"), ticketUrl: f("Lien de billetterie"), tickets: f("Tarifs"), contest: f("DJ Contest"),
      flyerMediaId: f("Affiche", { ref: "media" }), coverMediaId: f("Photo de fond", { ref: "media" }),
      passMediaId: f("Photo du billet", { ref: "media" }), passScene: f("Illustration du billet", { ref: "scene" }), audioId: f("Extrait audio", { ref: "audio" }), genres: f("Styles musicaux"),
      description: f("Résumé"), practical: f("Infos pratiques"), links: f("Liens complémentaires"), aboutKicker: f("Petite ligne"),
      aboutTitle: f("Accroche"), aboutText: f("Présentation"),
      photos: f("Photos « La soirée »", { pick: (x) => x.photos.map((p) => ({ mediaId: p.mediaId, caption: p.caption || "" })) }),
      galleryAlbumId: f("Album photo", { ref: "album" }), seoTitle: f("Titre SEO"), seoDescription: f("Description SEO"), notes: internal("Notes internes")
    },
    lineup: true,
    // Statut : visibilité sur le site, modifié par les transitions de events.changeStatus.
    status: { values: events.STATUSES, action: (to) => STATUS_ACTION[to] },
    publicKey: "status",
    isPublicValue: (value) => events.PUBLIC_STATUSES.includes(value)
  },
  artist: {
    label: "Artiste",
    table: "artists",
    nameColumn: "name",
    load: (db, id) => artists.getArtist(db, id),
    save: (db, id, input, options, user = null) => artists.updateArtist(db, id, input, user, options),
    name: (x) => x.name,
    adminPath: (id) => `/admin/artists/${id}`,
    toInput: (x) => ({ ...x }),
    fields: {
      name: f("Nom d'artiste"), slug: internal("Adresse"), photoMediaId: f("Photo", { ref: "media" }), styles: f("Styles"), origin: f("Origine"),
      bio: f("Biographie"), instagramUrl: f("Instagram"), soundcloudUrl: f("SoundCloud"), links: f("Autres liens"),
      mystery: f("Artiste mystère (DJ Contest)"), archived: f("Archivé"), contact: internal("Contact"), notes: internal("Notes internes")
    }
  },
  venue: {
    label: "Lieu",
    table: "venues",
    nameColumn: "name",
    load: (db, id) => venues.getVenue(db, id),
    // Les soirées du lieu changent aussi (adresse, plan) : elles sont à republier (comme api/content.mjs).
    save: (db, id, input, options, user = null) => {
      const venue = venues.updateVenue(db, id, { ...input, allowDuplicate: true }, user, options);
      db.run("UPDATE events SET updated_at = ? WHERE venue_id = ?", new Date().toISOString(), id);
      return venue;
    },
    name: (x) => x.name,
    adminPath: (id) => `/admin/venues/${id}`,
    toInput: (x) => ({ ...x }),
    fields: {
      name: f("Nom"), slug: internal("Adresse"), publicLabel: f("Libellé sur le site"), address: f("Adresse"), postalCode: f("Code postal"),
      city: f("Ville"), country: f("Pays"), lat: f("Latitude"), lon: f("Longitude"), precise: f("Adresse exacte connue"),
      mapSpanKm: f("Largeur du plan"), description: f("Description"), websiteUrl: f("Site officiel"), accessInfo: f("Informations d'accès"),
      capacity: f("Capacité"), archived: f("Archivé"), notes: internal("Notes internes")
    }
  },
  faq: {
    label: "Question (FAQ)",
    table: "faq_items",
    nameColumn: "question",
    load: (db, id) => faq.getFaq(db, id),
    save: (db, id, input, options, user = null) => faq.updateFaq(db, id, input, user, options),
    name: (x) => x.question,
    adminPath: (id) => `/admin/faq?edit=${id}`, // ouvre la fenêtre d'édition
    toInput: (x) => ({ ...x }),
    fields: { question: f("Question"), answer: f("Réponse"), category: f("Catégorie"), needsValidation: f("À faire valider"), published: f("Affichée sur le site") },
    publicKey: "published",
    isPublicValue: (value) => value === true
  },
  team: {
    label: "Membre de l'équipe",
    table: "team_members",
    nameColumn: "name",
    load: (db, id) => team.getMember(db, id),
    save: (db, id, input, options, user = null) => team.updateMember(db, id, input, user, options),
    name: (x) => x.name,
    adminPath: (id) => `/admin/team?edit=${id}`, // ouvre la fenêtre d'édition
    toInput: (x) => ({ ...x }),
    fields: {
      name: f("Nom"), slug: internal("Adresse"), role: f("Rôle"), photoMediaId: f("Photo", { ref: "media" }), tags: f("Missions"),
      extra: f("Détails de la carte"), bio: f("Présentation"), layout: f("Mise en page de la carte"), published: f("Affiché sur le site")
    },
    publicKey: "published",
    isPublicValue: (value) => value === true
  },
  album: {
    label: "Album photo",
    table: "gallery_albums",
    nameColumn: "title",
    load: (db, id) => gallery.getAlbum(db, id),
    save: (db, id, input, options, user = null) => gallery.updateAlbum(db, id, input, user, options),
    name: (x) => x.title,
    adminPath: (id) => `/admin/gallery/${id}`,
    toInput: (x) => ({ title: x.title, slug: x.slug, date: x.date, published: x.published, photoIds: [...x.photoIds], coverMediaId: x.coverMediaId ?? null, creditUrl: x.creditUrl ?? "" }),
    fields: {
      title: f("Titre"), slug: internal("Identifiant (ancre)"), date: f("Date"), photoIds: f("Photos et ordre", { ref: "medias" }),
      coverMediaId: f("Photo de couverture", { ref: "media" }), creditUrl: f("Lien du photographe"),
      published: f("Publié sur la page Galerie")
    },
    publicKey: "published",
    isPublicValue: (value) => value === true
  },
  timeline: {
    label: "Étape « Notre histoire »",
    table: "history_items",
    nameColumn: "title",
    load: (db, id) => timeline.getTimelineItem(db, id),
    save: (db, id, input, options, user = null) => timeline.updateTimelineItem(db, id, input, user, options),
    name: (x) => x.title,
    adminPath: (id) => `/admin/histoire?edit=${id}`, // ouvre la fenêtre d'édition
    toInput: (x) => ({ date: x.date, datePrecision: x.datePrecision, title: x.title, text: x.text, visual: x.visual, mediaId: x.mediaId, published: x.published }),
    fields: {
      date: f("Date"), datePrecision: f("Précision de la date"), title: f("Titre"), text: f("Texte"), visual: f("Illustration"),
      mediaId: f("Photo", { ref: "media" }), published: f("Affichée sur la page L'association")
    },
    publicKey: "published",
    isPublicValue: (value) => value === true
  },
  association: {
    label: "Infos de l'association",
    table: "site_info",
    fixedName: "Infos de l'association",
    // Mentions légales : modifier (ou programmer) est réservé aux administrateurs, comme la route PUT.
    perm: "settings.manage",
    load: (db) => ({ ...siteInfo.getSiteInfo(db), id: 1 }),
    save: (db, id, input, options, user = null) => siteInfo.updateSiteInfo(db, input, user, options),
    name: () => "Infos de l'association",
    adminPath: () => "/admin/association",
    toInput: ({ id, updatedAt, ...x }) => ({ ...x }),
    fields: {
      email: f("Adresse e-mail"), phone: f("Téléphone"), instagram: f("Compte Instagram"), street: f("Rue du siège"), postalCode: f("Code postal du siège"),
      city: f("Ville du siège"), publisherName: f("Responsable de publication"), publisherRole: f("Fonction du responsable"),
      hostName: f("Hébergeur"), hostAddress: f("Adresse de l'hébergeur"), hostUrl: f("Site de l'hébergeur")
    }
  },
  // Teasing (contenu unique) : dévoiler une info à une date (« Floutée » → « Visible »), l'activer, l'éteindre.
  teaser: {
    label: "Teasing de la prochaine soirée",
    table: "teaser",
    fixedName: "Teasing de la prochaine soirée",
    load: (db) => ({ ...teaser.getTeaser(db), id: 1 }),
    save: (db, id, input, options, user = null) => teaser.updateTeaser(db, input, user, options),
    name: () => "Teasing de la prochaine soirée",
    adminPath: () => "/admin/teasing",
    toInput: ({ id, updatedAt, ...x }) => ({ ...x, lineup: x.lineup.map((n) => ({ ...n })), genres: [...x.genres] }),
    fields: {
      active: f("Teasing affiché sur le site"),
      title: f("Nom de la soirée"), titleState: f("Nom de la soirée : affichage"),
      date: f("Date"), datePrecision: f("Précision de la date"), dateState: f("Date : affichage"),
      place: f("Lieu"), placeState: f("Lieu : affichage"),
      lineup: f("Line-up (noms et affichage)"),
      genres: f("Styles"), genresState: f("Styles : affichage")
    },
    publicKey: "active",
    isPublicValue: (value) => value === true
  }
};

/** Nom d'un contenu programmé (contenu unique : nom fixe). */
export function entityName(db, type, id) {
  const t = TARGETS[type];
  if (t.fixedName) return t.fixedName;
  return db.get(`SELECT ${t.nameColumn} AS n FROM ${t.table} WHERE id = ?`, id)?.n ?? null;
}

export const exists = (db, type, id) => Boolean(db.get(`SELECT 1 FROM ${TARGETS[type].table} WHERE id = ?`, id));

/**
 * Génération d'un contenu : numéro immuable attribué par la base à sa création, jamais réutilisé
 * (migration 005). Un identifiant réutilisé par SQLite après une suppression a une autre génération.
 */
export const generationOf = (db, type, id) => db.get(`SELECT generation FROM ${TARGETS[type].table} WHERE id = ?`, id)?.generation ?? null;

/** Valeur d'un champ dans une fiche lue (forme comparable). */
export function pick(type, x, key) {
  const def = TARGETS[type].fields[key];
  if (def?.pick) return def.pick(x);
  return x[key] ?? null;
}

/** Fiche visible sur le site ? (contenus sans notion de publication : toujours.) */
export function isPublic(type, x) {
  const t = TARGETS[type];
  return t.publicKey ? t.isPublicValue(x[t.publicKey]) : true;
}

export const equal = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/* ---------- Affichage lisible des valeurs (interface, historique) ---------- */

const EMPTY = "(vide)";
const yesNo = (v) => (v ? "Oui" : "Non");
const euro = (p) => (p === null || p === undefined || p === "" ? "?" : Number(p) === 0 ? "gratuit" : `${String(p).replace(".", ",")} €`);

function refName(db, ref, id) {
  if (!id && ref !== "medias") return EMPTY;
  if (ref === "venue") return db.get("SELECT name FROM venues WHERE id = ?", id)?.name || `Lieu n° ${id} (supprimé)`;
  if (ref === "album") return db.get("SELECT title FROM gallery_albums WHERE id = ?", id)?.title || `Album n° ${id} (supprimé)`;
  if (ref === "scene") return PASS_SCENES.find((s) => s.id === id)?.label || `Illustration « ${id} »`;
  if (ref === "audio") return db.get("SELECT original_name FROM audio_files WHERE id = ?", id)?.original_name || `Extrait audio n° ${id}`;
  if (ref === "medias") {
    const ids = id || [];
    if (!ids.length) return "aucune photo";
    const names = ids.slice(0, 4).map((m) => refName(db, "media", m));
    return `${ids.length} photo(s) : ${names.join(", ")}${ids.length > 4 ? "…" : ""}`;
  }
  const m = db.get("SELECT original_name, repo_path FROM media WHERE id = ?", id);
  return m ? m.original_name || m.repo_path : `Image n° ${id} (supprimée)`;
}

export const artistNames = (db, ids) => (ids || []).map((id) => db.get("SELECT name FROM artists WHERE id = ?", id)?.name || `artiste n° ${id}`);

/** Nom d'un passage : nom affiché, sinon noms des artistes (B2B). */
export const slotName = (db, s) => (s ? s.label || artistNames(db, s.artistIds).join(" B2B ") || "passage sans nom" : "");

/** Texte lisible d'une valeur de champ. */
export function showValue(db, type, key, value) {
  if (key === "status") return TARGETS.event.status.values[value] || String(value ?? EMPTY);
  if (key.startsWith("slot:") && key.split(":").length === 2) {
    if (!value) return "(absent)";
    const times = value.startTime ? ` · ${frenchRange(value.startTime, value.endTime)}` : "";
    return `${slotName(db, value)}${times}${value.style ? ` (${value.style})` : ""}`;
  }
  if (key.startsWith("slot:")) {
    const field = key.split(":")[2];
    if (field === "artistIds") return artistNames(db, value).join(" B2B ") || EMPTY;
    return value ? String(value) : EMPTY;
  }
  if (key.startsWith("order:")) return value ? `après ${value}` : "en premier";
  const def = TARGETS[type].fields[key];
  if (def?.ref) return refName(db, def.ref, value);
  if (type === "team" && key === "layout") return layoutSummary(value);
  if (type === "timeline" && key === "visual") return timeline.VISUALS[value] || String(value ?? EMPTY);
  if (key === "datePrecision") return { ...timeline.PRECISIONS, ...(type === "teaser" ? teaser.PRECISIONS : {}), day: "Date exacte", month: "Mois seulement" }[value] || String(value ?? EMPTY);
  if (type === "teaser" && key.endsWith("State")) return teaser.STATES[value] || String(value ?? EMPTY);
  if (type === "teaser" && key === "lineup") return value?.length ? value.map((n) => `${n.name} (${(teaser.STATES[n.state] || n.state).toLowerCase()})`).join(" · ") : EMPTY;
  if (value === null || value === undefined || value === "") return EMPTY;
  if (typeof value === "boolean") return yesNo(value);
  if (key === "tickets") return value.length ? value.map((t) => `${t.label} : ${euro(t.price)}${t.status !== "available" ? ` (${TICKET_STATUSES[t.status] || t.status})` : ""}`).join(" · ") : EMPTY;
  if (key === "contest") return [value.deadline && `date limite ${value.deadline}`, value.email, value.text].filter(Boolean).join(" · ") || EMPTY;
  if (key === "photos") return value.length ? value.map((p) => `${refName(db, "media", p.mediaId)}${p.caption ? ` (« ${p.caption} »)` : ""}`).join(" · ") : EMPTY;
  if (key === "links") return value.length ? value.map((l) => `${l.label} (${l.url})`).join(" · ") : EMPTY;
  if (key === "extra") return value.length ? value.map((e) => `${e.label} : ${e.value}`).join(" · ") : EMPTY;
  if (key === "lineup") return value.length ? value.map((s) => showValue(db, type, "slot:x", slotOf(s))).join(" · ") : EMPTY;
  if (Array.isArray(value)) return value.length ? value.join(" · ") : EMPTY;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** Libellé d'une clé (« Tarifs », « Line-up · Dann Octa : début »…). */
export function keyLabel(db, type, change) {
  const { key } = change;
  if (key === "status") return "Statut (visibilité sur le site)";
  if (key.startsWith("slot:") || key.startsWith("order:")) {
    const name = change.slotName || "passage";
    if (key.startsWith("order:")) return `Line-up · ordre de « ${name} »`;
    const field = key.split(":")[2];
    if (!field) return change.to ? `Line-up · ajout de « ${name} »` : `Line-up · retrait de « ${name} »`;
    return `Line-up · « ${name} » : ${SLOT_FIELDS[field] || field}`;
  }
  if (key === "lineup") return "Line-up";
  return TARGETS[type].fields[key]?.label || key;
}
