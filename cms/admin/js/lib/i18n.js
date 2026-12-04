/**
 * Langue de l'interface d'administration : français (défaut), allemand, anglais.
 *
 * L'interface est écrite en français. Dans une autre langue, les textes affichés (et les attributs lus :
 * placeholder, title, aria-label, alt, data-label) sont remplacés au moment où ils apparaissent, d'après
 * les dictionnaires js/i18n/de.js et en.js (clé = texte français exact, comme les dictionnaires du site).
 * Les vues n'ont donc rien à changer ; un texte avec des valeurs (« 3 photo(s) ») suit un modèle
 * (« {1} photo(s) » → « {1} Foto(s) »), et chaque valeur est traduite à son tour si elle figure au dictionnaire.
 * Textes manquants : `node cms/bin/admin-i18n.mjs` (ils restent en français).
 * Jamais traduits : champs de saisie, contenu des formulaires, zones marquées translate="no"
 * (contenus du site affichés tels quels).
 *
 * La langue est celle des préférences du compte (PUT /api/auth/preferences) ; elle est aussi gardée dans
 * le navigateur pour l'écran de connexion et pour démarrer directement dans la bonne langue.
 */

export const LANGS = [
  { code: "fr", label: "Français", locale: "fr-FR" },
  { code: "de", label: "Deutsch", locale: "de-DE" },
  { code: "en", label: "English", locale: "en-GB" }
];
const STORAGE_KEY = "tnd-admin-lang";

const stored = (() => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
})();

/** Langue en cours (fixée au chargement : un changement recharge la page). */
export const lang = LANGS.some((l) => l.code === stored) ? stored : "fr";
/** Locale des dates et nombres (lib/format.js, statistiques). */
export const locale = LANGS.find((l) => l.code === lang).locale;

/**
 * Langue choisie à la main sur l'écran de connexion (pour cet onglet) : après la connexion, elle devient
 * la préférence du compte (app.js) ; sinon c'est la langue du compte qui s'applique.
 */
const CHOSEN_KEY = "tnd-admin-lang-chosen";
export function chooseLoginLang(code) {
  rememberLang(code);
  try { sessionStorage.setItem(CHOSEN_KEY, code); } catch { /* sans stockage : la langue du compte s'appliquera */ }
}
export function takeChosenLang() {
  try {
    const code = sessionStorage.getItem(CHOSEN_KEY);
    sessionStorage.removeItem(CHOSEN_KEY);
    return LANGS.some((l) => l.code === code) ? code : null;
  } catch {
    return null;
  }
}

/** Retient la langue pour les prochains chargements ; false si le navigateur ne garde rien. */
export function rememberLang(code) {
  try {
    localStorage.setItem(STORAGE_KEY, code);
    return localStorage.getItem(STORAGE_KEY) === code;
  } catch {
    return false;
  }
}

const ATTRIBUTES = ["placeholder", "title", "aria-label", "alt", "data-label"];
const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "CODE", "PRE"]);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Traducteur d'un dictionnaire { texte français: traduction } (null ou vide : texte laissé tel quel).
 * Renvoie le texte lui-même s'il est inconnu ; espaces autour conservées. Sans DOM : testé sous Node.
 */
export function createTranslator(dict) {
  const exact = new Map();
  const templates = [];
  for (const [fr, tr] of Object.entries(dict)) {
    if (!tr) continue;
    if (!/\{\d+\}/.test(fr)) {
      exact.set(fr, tr);
      continue;
    }
    // Modèle : « {1} photo(s) » → /^(.+?) photo\(s\)$/ ; les numéros disent où va chaque valeur.
    const order = [];
    const pieces = fr.split(/(\{\d+\})/).map((part) => {
      const m = part.match(/^\{(\d+)\}$/);
      if (!m) return escapeRe(part);
      order.push(Number(m[1]));
      return null;
    });
    // Deux découpages : valeurs les plus courtes d'abord, puis les plus longues (« Monter {1} {2} » avec
    // « la question 1 ») ; on garde celui dont les valeurs se traduisent le mieux.
    const regex = (group) => new RegExp(`^${pieces.map((p) => p ?? group).join("")}$`);
    const parts = fr.split(/\{\d+\}/);
    // Texte fixe du début et de la fin : tri rapide avant l'expression régulière (des milliers de textes par page).
    templates.push({ res: [regex("([\\s\\S]*?)"), regex("([\\s\\S]*)")], order, tr, prefix: parts[0], suffix: parts.at(-1), weight: parts.join("").length });
  }
  // Le modèle le plus précis (le plus de texte fixe) d'abord.
  templates.sort((a, b) => b.weight - a.weight);

  /** { text, complete } : complete = tout est traduit (valeurs comprises) ; null si aucun texte ni modèle. */
  function translateCore(core, depth) {
    const hit = exact.get(core);
    if (hit !== undefined) return { text: hit, complete: true };
    if (depth > 6) return null; // modèles imbriqués : « libellé : valeur · libellé : valeur · … »
    let fallback = null;
    for (const { res, order, tr, prefix, suffix } of templates) {
      if (core.length < prefix.length + suffix.length || !core.startsWith(prefix) || !core.endsWith(suffix)) continue;
      // Deux découpages (valeurs courtes, puis longues) ; le premier modèle qui traduit tout l'emporte,
      // sinon le premier qui correspond (le plus précis).
      for (const re of res) {
        const m = core.match(re);
        if (!m) continue;
        let out = tr;
        let complete = true;
        order.forEach((n, i) => {
          const value = m[i + 1];
          const [, before, inner, after] = value.match(/^(\s*)([\s\S]*?)(\s*)$/);
          const found = /[A-Za-zÀ-ÿ]/.test(inner) ? translateCore(inner, depth + 1) : { text: inner, complete: true };
          const sub = found && { text: before + found.text + after, complete: found.complete };
          if (!sub?.complete) complete = false;
          out = out.replace(`{${n}}`, () => sub?.text ?? value);
        });
        if (complete) return { text: out, complete };
        fallback ??= { text: out, complete };
      }
    }
    return fallback;
  }

  return (text) => {
    if (!text) return text;
    const core = text.replace(/\s+/g, " ").trim();
    if (!core || !/[A-Za-zÀ-ÿ]/.test(core)) return text;
    const translated = translateCore(core, 0);
    if (translated === null) return text;
    const [, before, after] = text.match(/^(\s*)[\s\S]*?(\s*)$/);
    return before + translated.text + after;
  };
}

let translate = (text) => text;

/** Charge le dictionnaire de la langue en cours (rien à faire en français). */
export async function loadDictionary() {
  if (lang === "fr") return;
  translate = createTranslator((await import(`../i18n/${lang}.js`)).default);
  document.documentElement.lang = lang;
}

/** Traduction d'un texte de l'interface dans la langue en cours. */
export const t = (text) => translate(text);

/* ---------- Traduction du document au fil de l'affichage ---------- */
const done = new WeakMap(); // nœud texte → dernière valeur écrite (évite de retraduire sa propre sortie)

// translate="no" exclut un bloc, sauf la partie qu'il remet en translate="yes" (comme l'attribut HTML).
const noTranslate = (el) => el.closest?.("[translate]")?.getAttribute("translate") === "no";
const excluded = (el) => !el || SKIP.has(el.tagName) || noTranslate(el) || Boolean(el.closest?.('[contenteditable="true"]'));

function translateText(node) {
  if (done.get(node) === node.data || excluded(node.parentElement)) return;
  const out = t(node.data);
  if (out !== node.data) node.data = out;
  done.set(node, node.data);
}

function translateAttributes(el) {
  if (noTranslate(el)) return;
  for (const name of ATTRIBUTES) {
    const value = el.getAttribute(name);
    if (!value) continue;
    const out = t(value);
    if (out !== value) el.setAttribute(name, out);
  }
}

function translateTree(root) {
  if (root.nodeType === Node.TEXT_NODE) return translateText(root);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  if (excluded(root)) return void (SKIP.has(root.tagName) && translateAttributes(root));
  translateAttributes(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      if (n.nodeType !== Node.ELEMENT_NODE || !SKIP.has(n.tagName)) return NodeFilter.FILTER_ACCEPT;
      translateAttributes(n); // champ de saisie : son placeholder, son aria-label… mais jamais sa valeur
      return NodeFilter.FILTER_REJECT;
    }
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) translateText(n);
    else translateAttributes(n);
  }
}

let lastTitle = "";
function translateTitle() {
  if (document.title === lastTitle) return;
  // « Soirées — Administration TND » : chaque morceau séparément.
  lastTitle = document.title.split(" — ").map((part) => t(part)).join(" — ");
  if (lastTitle !== document.title) document.title = lastTitle;
}

/** Traduit la page puis tout ce qui s'affiche ensuite (vues, fenêtres, messages). */
export function startTranslating() {
  if (lang === "fr") return;
  translateTree(document.body);
  translateTitle();
  new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "characterData") translateText(m.target);
      else if (m.type === "attributes") {
        if (m.target.nodeType === Node.ELEMENT_NODE) translateAttributes(m.target);
      } else m.addedNodes.forEach(translateTree);
    }
    translateTitle();
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
}
