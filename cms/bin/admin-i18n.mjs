/**
 * Textes de l'interface d'administration à traduire (allemand, anglais).
 *
 *   node cms/bin/admin-i18n.mjs            résumé : textes trouvés, traduits, manquants par langue
 *   node cms/bin/admin-i18n.mjs --missing  liste des textes sans traduction (JSON : { de: [...], en: [...] })
 *   node cms/bin/admin-i18n.mjs --unused   clés des dictionnaires qui ne correspondent plus à aucun texte
 *
 * L'interface est écrite en français ; cms/admin/js/i18n/de.js et en.js associent chaque texte français
 * à sa traduction (lib/i18n.js remplace les textes affichés, messages du serveur compris). Un texte avec
 * des valeurs (`${n} photo(s)`) devient un modèle : « {1} photo(s) » → « {1} Foto(s) ».
 * Sources lues : cms/admin/js (interface) et les messages du serveur montrés dans l'interface
 * (cms/server/api, services, auth, publish, http/errors). Heuristique : chaîne avec au moins un mot et
 * une espace ou une lettre accentuée ; les sélecteurs, adresses, classes et clés techniques sont ignorés.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CMS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCES = ["admin/js", "server/api", "server/services", "server/auth", "server/publish", "server/http"];

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const full = path.join(dir, e.name);
  if (e.isDirectory()) return e.name === "i18n" ? [] : walk(full);
  return /\.(m?js)$/.test(e.name) ? [full] : [];
});

/** Une expression régulière peut-elle commencer ici (après « ( , = : [ ! & | ? { } ; return… ») ? */
const regexCanStart = (before) => /(^|[(,=:[!&|?{};+\-*%<>~^]|\breturn|\btypeof|\bcase)\s*$/.test(before);

/** Fin d'une expression régulière /…/drapeaux commençant en i. */
function regexEnd(src, i) {
  let j = i + 1;
  let inClass = false;
  while (j < src.length && src[j] !== "\n") {
    const c = src[j];
    if (c === "\\") { j += 2; continue; }
    if (c === "[") inClass = true;
    else if (c === "]") inClass = false;
    else if (c === "/" && !inClass) break;
    j++;
  }
  j++;
  while (/[a-z]/.test(src[j] || "")) j++;
  return j;
}

/** Fin d'un gabarit `…` (après le ` final), en suivant les ${…} imbriqués (chaînes, gabarits). */
function templateEnd(src, i) {
  while (i < src.length && src[i] !== "`") {
    if (src[i] === "\\") { i += 2; continue; }
    if (src[i] === "$" && src[i + 1] === "{") {
      let depth = 1;
      i += 2;
      while (i < src.length && depth > 0) {
        const c = src[i];
        if (c === '"' || c === "'") { i++; while (i < src.length && src[i] !== c && src[i] !== "\n") i += src[i] === "\\" ? 2 : 1; i++; continue; }
        if (c === "`") { i = templateEnd(src, i + 1); continue; }
        if (c === "/" && regexCanStart(src.slice(Math.max(0, i - 12), i))) { i = regexEnd(src, i); continue; }
        if (c === "{") depth++;
        else if (c === "}") depth--;
        i++;
      }
      continue;
    }
    i++;
  }
  return i + 1;
}

/** Retire les commentaires (bloc et ligne) en gardant les chaînes intactes. */
function stripComments(src) {
  let out = "";
  for (let i = 0; i < src.length;) {
    const c = src[i], n = src[i + 1];
    if (c === "/" && n === "*") { const end = src.indexOf("*/", i + 2); i = end < 0 ? src.length : end + 2; continue; }
    if (c === "/" && n === "/" && !/[:\w]$/.test(out.slice(-1))) { const end = src.indexOf("\n", i); i = end < 0 ? src.length : end; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === "`") {
      const end = templateEnd(src, i + 1);
      out += src.slice(i, end);
      i = end;
      continue;
    }
    if (c === "/" && regexCanStart(out)) {
      const end = regexEnd(src, i);
      out += src.slice(i, end);
      i = end;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

const unescape = (s) => s.replace(/\\(["'`\\])/g, "$1").replace(/\\n/g, " ");
const norm = (s) => s.replace(/\s+/g, " ").trim();
const LOOKS_LIKE_TEXT = /[A-Za-zÀ-ÿ]{2}/;
const TECHNICAL = /^([a-z0-9_.:#[\]=*-]+|\/.*|https?:.*|[A-Z_]+|.*\.(m?js|css|sql|webp|svg|png)|[\w-]+(\s[\w-]+)*\s*\{(?!\d+\}).*|SELECT .*|INSERT .*|UPDATE .*|DELETE .*|CREATE .*|.*=>.*)$/;

// Mots de classes CSS de l'interface et autres valeurs techniques (jamais affichées).
const CSS_WORDS = new Set(["small", "muted", "card", "stack", "label", "secret", "grid", "fields", "row", "actions", "btn", "noopener", "noreferrer", "hint", "spacer", "pill", "badge", "chip", "chips"]);
const isClassList = (s) => s.split(" ").every((w) => /^[a-z0-9]+([-_]{1,2}[a-z0-9]+)+$/.test(w) || CSS_WORDS.has(w));
const SQL = /(\b[a-z]\.[a-z_]+\b|= \?|\bIS (NOT )?NULL\b|\bCOLLATE\b|\b(ASC|DESC)\b|\bIN \(|\bSELECT\b|\bWHERE\b|\bversion = version)/;
// Code : « ; » et « = » collés (a=b, x;y), pas ceux de la typographie française (« minimum ; une », « Vide = »).
const CODE = /'(self|none)'|^max\(|<\/?[a-z]|\w>|^[.:;,](?! )|^\)[^ ]|\)\.join\(|rgba?\(|\b\d+(px|fr)\b|(?<![A-Z_])=\S|[^A-Z_\s]=|\S;|;\S|\binput, |^[a-z]+, [a-z]+/;

/** Texte d'interface plausible ? */
function isText(s) {
  if (!s || s.length < 2 || !LOOKS_LIKE_TEXT.test(s)) return false;
  if (TECHNICAL.test(s) || isClassList(s) || SQL.test(s) || CODE.test(s)) return false;
  // Morceau de phrase coupé à une apostrophe (« il n », « garde l ») : pas un texte affiché tel quel.
  if (/\s[ldnjmtscLDNJMTSC]$/.test(s) || /\(\w+ \w$/.test(s)) return false;
  if (/^[a-z][\w-]*( [a-z][\w-]*)*$/.test(s) && !/[À-ÿ]/.test(s) && s.split(" ").every((w) => /^[a-z]+(-[a-z]+)+$|^[a-z]+(--[a-z]+)?$/.test(w)) && /-|^[a-z]+$/.test(s)) return false; // classes CSS
  return /\s/.test(s) || /[À-ÿ]/.test(s) || /^[A-ZÀ-Ü][a-zà-ÿ]/.test(s) || /^\([a-z]+\)$/.test(s);
}

/**
 * Chaînes d'un code source : "…", '…' et gabarits `…${x}…` (→ « … {1} … »), y compris les chaînes et
 * gabarits imbriqués dans les ${…}. Renvoie [{ text, template }].
 */
function strings(code) {
  const out = [];
  const skipQuoted = (i) => {
    const q = code[i];
    let j = i + 1;
    while (j < code.length && code[j] !== q && code[j] !== "\n") j += code[j] === "\\" ? 2 : 1;
    return j + 1;
  };
  // Gabarit commençant après le ` en i : texte avec {n}, position après le ` final.
  const template = (i) => {
    let text = "";
    let k = 0;
    while (i < code.length && code[i] !== "`") {
      if (code[i] === "\\") { text += code.slice(i, i + 2); i += 2; continue; }
      if (code[i] === "$" && code[i + 1] === "{") {
        let depth = 1;
        let j = i + 2;
        while (j < code.length && depth > 0) {
          const c = code[j];
          if (c === '"' || c === "'") { out.push({ text: code.slice(j + 1, skipQuoted(j) - 1), template: false }); j = skipQuoted(j); continue; }
          if (c === "`") { const [t, end, isTpl] = template(j + 1); out.push({ text: t, template: isTpl }); j = end; continue; }
          if (c === "/" && regexCanStart(code.slice(Math.max(0, j - 12), j))) { j = regexEnd(code, j); continue; }
          if (c === "{") depth++;
          else if (c === "}") depth--;
          j++;
        }
        text += `{${++k}}`;
        i = j;
        continue;
      }
      text += code[i++];
    }
    return [text, i + 1, k > 0];
  };
  for (let i = 0; i < code.length;) {
    const c = code[i];
    if (c === '"' || c === "'") { const end = skipQuoted(i); out.push({ text: code.slice(i + 1, end - 1), template: false }); i = end; continue; }
    if (c === "`") { const [t, end, isTpl] = template(i + 1); out.push({ text: t, template: isTpl }); i = end; continue; }
    if (c === "/" && regexCanStart(code.slice(Math.max(0, i - 12), i))) { i = regexEnd(code, i); continue; }
    i++;
  }
  return out;
}

/** Textes et modèles d'un fichier (voir strings) retenus comme textes d'interface. */
export function extract(src) {
  const code = stripComments(src);
  const found = new Set();
  for (let { text: s, template } of strings(code)) {
    if (template) {
      const literal = s.replace(/\{\d+\}/g, "");
      if (!LOOKS_LIKE_TEXT.test(literal) || !/\s/.test(literal.trim()) && !/[À-ÿ]/.test(literal) && !/^[A-Z][a-z]/.test(literal.trim())) continue;
      if (/^\s*\{\d+\}\s*$/.test(s) || /^[/?#]|https?:|\{\d+\}\/|=\{\d+\}/.test(s)) continue;
      if (/--|__|^Bearer /.test(literal)) continue; // classes CSS (« btn btn--{1} »), en-têtes HTTP
    }
    s = norm(unescape(s));
    if (isText(s)) found.add(s);
  }
  // Mots isolés affichés tels quels : contenu d'un élément (h("div", {…}, "artistes")) et pluriels
  // (plural(n, "photo", "photos") → « {1} photo », « {1} photos »).
  for (const m of code.matchAll(/\}, "([a-zà-ÿ][a-zà-ÿ'’ -]*)"\)/g)) {
    const s = norm(m[1]);
    if (s.length > 1 && !/--|__|-$/.test(s)) found.add(s);
  }
  for (const m of code.matchAll(/plural\([^,()]+(?:\([^()]*\))?[^,()]*,\s*"([^"]+)",\s*"([^"]+)"\)/g)) {
    found.add(`{1} ${m[1]}`);
    found.add(`{1} ${m[2]}`);
  }
  return found;
}

/** Textes de la page d'accueil de l'administration (lien d'évitement, chargement). */
const htmlTexts = (src) => new Set([...src.matchAll(/>([^<>{}]*[A-Za-zÀ-ÿ][^<>{}]*)</g)].map((m) => norm(m[1])).filter(isText));

export function collect() {
  const all = new Map();
  for (const text of htmlTexts(fs.readFileSync(path.join(CMS, "admin/index.html"), "utf8"))) all.set(text, "admin/index.html");
  for (const dir of SOURCES) {
    for (const file of walk(path.join(CMS, dir))) {
      for (const text of extract(fs.readFileSync(file, "utf8"))) {
        if (!all.has(text)) all.set(text, path.relative(CMS, file));
      }
    }
  }
  return all;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const texts = collect();
  const dicts = {};
  for (const lang of ["de", "en"]) {
    const file = path.join(CMS, "admin/js/i18n", `${lang}.js`);
    dicts[lang] = fs.existsSync(file) ? (await import(pathToFileURL(file).href)).default : {};
  }
  const missing = Object.fromEntries(Object.entries(dicts).map(([lang, d]) => [lang, [...texts.keys()].filter((t) => !(t in d))]));
  if (process.argv.includes("--missing")) console.log(JSON.stringify(missing, null, 1));
  else if (process.argv.includes("--unused")) console.log(JSON.stringify(Object.fromEntries(Object.entries(dicts).map(([l, d]) => [l, Object.keys(d).filter((k) => !texts.has(k) && /[A-Za-zÀ-ÿ]/.test(k.replace(/\{\d+\}/g, "")))])), null, 1));
  else {
    console.log(`${texts.size} textes d'interface (dont ${[...texts.keys()].filter((t) => /\{\d+\}/.test(t)).length} modèles avec valeurs).`);
    for (const [lang, list] of Object.entries(missing)) console.log(`${lang} : ${texts.size - list.length} traduits, ${list.length} manquants.`);
  }
}
