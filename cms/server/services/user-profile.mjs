/**
 * Profil d'un compte, partagé par la session (auth/sessions.mjs) et les comptes (services/users.mjs) :
 * préférences de l'interface et adresse de la photo de profil. Module sans dépendance (pas de cycle).
 */
/** Préférences de l'interface (liste fermée, valeurs par défaut) : langue, taille du texte, animations. */
export const PREFERENCES = {
  lang: { values: ["fr", "de", "en"], fallback: "fr" },
  textSize: { values: ["normal", "large"], fallback: "normal" },
  reduceMotion: { values: [false, true], fallback: false }
};
export function readPreferences(json) {
  let raw = {};
  try { raw = JSON.parse(json || "{}") || {}; } catch { raw = {}; }
  return Object.fromEntries(Object.entries(PREFERENCES).map(([key, def]) => [key, def.values.includes(raw[key]) ? raw[key] : def.fallback]));
}
/** Adresse de la photo de profil (version dans l'adresse : pas d'ancienne photo en cache), ou null. */
export const avatarUrl = (id, version, hasAvatar) => (hasAvatar ? `/api/users/${id}/avatar?v=${version}` : null);
