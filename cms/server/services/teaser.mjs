/**
 * Teasing de la prochaine soirée (table teaser, une ligne, migration 015) : les premiers indices d'une
 * soirée pas encore annoncée (nom, date, lieu, line-up, styles), affichés dans l'imprimante à billets de
 * la page Événements (js/pages/evenements.js). Ne remplace jamais le billet d'une soirée publiée : le
 * teasing s'affiche en plus, tant qu'il est activé.
 *
 * Chaque info a un état : visible, floutée ou cachée. Une info floutée n'est jamais exportée en clair :
 * js/data/teaser.js n'en contient que la longueur de chaque mot (exportTeaser), le site dessine des
 * caractères de remplacement floutés. Lire le code de la page ne révèle donc rien.
 * Programmable (schedule-targets.mjs, type « teaser ») : dévoiler une info à une date.
 */
import { now, fromJson } from "../db/index.mjs";
import { conflict, notFound } from "../http/errors.mjs";
import { Validator, cleanText } from "./validation.mjs";
import { saveRevision } from "./audit.mjs";

export const STATES = { shown: "Visible", blurred: "Floutée", hidden: "Cachée" };
export const PRECISIONS = { day: "Date exacte", month: "Mois seulement", season: "Saison seulement" };
const STATE_KEYS = Object.keys(STATES);
const MAX_NAMES = 16;
const MAX_GENRES = 8;

const row = (db) => {
  const r = db.get("SELECT * FROM teaser WHERE id = 1");
  if (!r) throw notFound("Teasing introuvable (migration 015 non appliquée ?).");
  return r;
};

/** Pour l'interface : champs à plat, version (verrou optimiste). */
export function getTeaser(db) {
  const r = row(db);
  return {
    active: Boolean(r.active),
    title: r.title, titleState: r.title_state,
    date: r.date, datePrecision: r.date_precision, dateState: r.date_state,
    place: r.place, placeState: r.place_state,
    lineup: fromJson(r.lineup, []),
    genres: fromJson(r.genres, []), genresState: r.genres_state,
    version: r.version, updatedAt: r.updated_at
  };
}

/** Longueur de chaque mot d'un texte flouté : la forme de la ligne, sans aucune lettre. */
const shape = (text) => cleanText(text).split(" ").filter(Boolean).map((w) => Math.min(w.length, 24));

/**
 * Format de js/data/teaser.js (lu par js/pages/evenements.js) : null si le teasing est désactivé ;
 * sinon seulement les infos visibles ({ text } / { list }) ou floutées ({ blur: [longueurs] }), les
 * infos cachées ou vides sont omises. Une info floutée ne contient jamais son texte.
 */
export function exportTeaser(db) {
  const r = row(db);
  if (!r.active) return null;
  const out = {};
  const put = (key, state, value, shown) => {
    if (state === "hidden" || !value) return;
    out[key] = state === "shown" ? shown : { blur: shape(value) };
  };
  put("title", r.title_state, r.title, { text: r.title });
  if (r.date && r.date_state !== "hidden") {
    out.date = r.date_state === "shown" ? { date: r.date, precision: r.date_precision } : { blur: true, precision: r.date_precision };
  }
  put("place", r.place_state, r.place, { text: r.place });
  const lineup = fromJson(r.lineup, [])
    .filter((n) => n.state !== "hidden" && n.name)
    .map((n) => (n.state === "shown" ? { name: n.name } : { blur: shape(n.name) }));
  if (lineup.length) out.lineup = lineup;
  const genres = fromJson(r.genres, []);
  if (genres.length) put("genres", r.genres_state, genres.join(" "), { list: genres });
  return out;
}

function validate(input) {
  const v = new Validator(input);
  const state = (field, label) => v.oneOf(field, STATE_KEYS, { fallback: "hidden", label });
  const data = {
    active: v.bool("active") ? 1 : 0,
    title: v.text("title", { max: 80, label: "Le nom de la soirée" }),
    title_state: state("titleState", "L'état du nom"),
    date: v.date("date", { label: "La date" }) || "",
    date_precision: v.oneOf("datePrecision", Object.keys(PRECISIONS), { fallback: "day", label: "La précision de la date" }),
    date_state: state("dateState", "L'état de la date"),
    place: v.text("place", { max: 80, label: "Le lieu" }),
    place_state: state("placeState", "L'état du lieu"),
    genres: v.list("genres", { maxItems: MAX_GENRES, maxLength: 30, label: "Les styles" }),
    genres_state: state("genresState", "L'état des styles")
  };
  // Line-up : [{ name, state }], un état par nom ; les lignes sans nom sont ignorées.
  const raw = v.has("lineup") ? input.lineup : [];
  if (!Array.isArray(raw)) v.error("lineup", "Le line-up n'est pas valide.");
  const lineup = (Array.isArray(raw) ? raw : [])
    .map((n) => ({ name: cleanText(n?.name), state: STATE_KEYS.includes(n?.state) ? n.state : "hidden" }))
    .filter((n) => n.name);
  if (lineup.length > MAX_NAMES) v.error("lineup", `Le line-up : ${MAX_NAMES} noms maximum.`);
  if (lineup.some((n) => n.name.length > 60)) v.error("lineup", "Le line-up : chaque nom doit faire au plus 60 caractères.");
  data.lineup = lineup;
  // Une info visible ou floutée doit avoir une valeur : sinon elle n'apparaîtrait pas, sans que l'on comprenne pourquoi.
  for (const [field, label] of [["title", "Le nom de la soirée"], ["date", "La date"], ["place", "Le lieu"]]) {
    const st = data[`${field}_state`];
    if (st && st !== "hidden" && !data[field] && !v.errors[field]) v.error(field, `${label} est à remplir pour être visible ou floutée (ou choisissez « Cachée »).`);
  }
  if (data.genres_state !== "hidden" && Array.isArray(data.genres) && !data.genres.length && !v.errors.genres) {
    v.error("genres", "Les styles sont à remplir pour être visibles ou floutés (ou choisissez « Cachés »).");
  }
  v.throwIfErrors();
  return data;
}

/** origin / changeId : version de l'historique (saisie, programmation n°…, restauration). */
export function updateTeaser(db, input, user, { origin = "manual", changeId = null } = {}) {
  const current = row(db);
  if (input.version !== undefined && Number(input.version) !== current.version) {
    throw conflict("Le teasing a été modifié entre-temps. Rechargez la page.", { stale: true });
  }
  const d = validate(input);
  db.run(
    `UPDATE teaser SET active = ?, title = ?, title_state = ?, date = ?, date_precision = ?, date_state = ?, place = ?, place_state = ?,
       lineup = ?, genres = ?, genres_state = ?, version = version + 1, updated_by = ?, updated_at = ? WHERE id = 1`,
    d.active, d.title, d.title_state, d.date, d.date_precision, d.date_state, d.place, d.place_state,
    JSON.stringify(d.lineup), JSON.stringify(d.genres), d.genres_state, user?.id ?? null, now()
  );
  const teaser = getTeaser(db);
  saveRevision(db, "teaser", 1, teaser.version, teaser, user?.id, { origin, changeId });
  return teaser;
}

/**
 * Import initial (js/data/teaser.js) : un texte flouté n'est pas publié, il est remplacé par des « x »
 * de la même longueur (l'export redonne la même forme). Une date floutée n'est pas publiée non plus :
 * remplacée par le 1er janvier 2000, toujours floutée (à corriger dans l'écran Teasing).
 */
export function importTeaser(db, t) {
  if (!t) return;
  const blank = (b) => (b || []).map((n) => "x".repeat(n)).join(" ");
  const pick = (x, shown) => (!x ? ["", "hidden"] : x.blur ? [blank(x.blur), "blurred"] : [shown(x), "shown"]);
  const [title, titleState] = pick(t.title, (x) => x.text);
  const [place, placeState] = pick(t.place, (x) => x.text);
  const date = !t.date ? "" : t.date.blur ? "2000-01-01" : t.date.date;
  const genres = t.genres ? (t.genres.blur ? t.genres.blur.map((n) => "x".repeat(n)) : t.genres.list) : [];
  const lineup = (t.lineup || []).map((n) => (n.blur ? { name: blank(n.blur), state: "blurred" } : { name: n.name, state: "shown" }));
  db.run(
    `UPDATE teaser SET active = 1, title = ?, title_state = ?, date = ?, date_precision = ?, date_state = ?, place = ?, place_state = ?,
       lineup = ?, genres = ?, genres_state = ?, updated_at = ? WHERE id = 1`,
    title, titleState, date, t.date?.precision || "day", !t.date ? "hidden" : t.date.blur ? "blurred" : "shown", place, placeState,
    JSON.stringify(lineup), JSON.stringify(genres), t.genres ? (t.genres.blur ? "blurred" : "shown") : "hidden", now()
  );
}
