// Contrôle le site avant publication :  node tools/validate.mjs   (ou : npm run validate)
//
//   ✗ erreurs    → font échouer la commande (liens cassés, HTML mal fermé, header/footer pas à jour…)
//   ! à compléter → informations encore fictives ou manquantes ; ne bloquent pas (--strict pour bloquer)
//   --json        → résultat structuré sur une ligne { ok, errors, warnings, files, pages } (utilisé par la
//                   mise en ligne du CMS pour distinguer erreurs et avertissements) ; même code de sortie
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const strict = process.argv.includes("--strict");
const json = process.argv.includes("--json");
const errors = [];
const todo = [];
const rel = (f) => path.relative(root, f).replaceAll("\\", "/");
const read = (f) => fs.readFileSync(f, "utf8");
const err = (file, msg) => errors.push(`${rel(file)} : ${msg}`);

/* ---------- fichiers du site ---------- */
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    // cms/ (administration, servie par son propre serveur) et docs/ ne font pas partie du site publié.
    if ([".git", "node_modules", "vendor", "import", "dist", "cms", "docs", ".cms-data"].includes(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else if (/\.(html|css|js|mjs|xml|txt)$/.test(e.name) && !full.includes(`${path.sep}assets${path.sep}`)) files.push(full);
  }
})(root);
const pages = files.filter((f) => path.dirname(f) === root && f.endsWith(".html"));
// Pages allemandes et anglaises générées par tools/langues.mjs (contrôlées par sa vérification, plus bas)
const generated = (f) => /^(de|en)\//.test(rel(f));

/* ---------- 1. liens et ressources locaux ---------- */
const skip = /^(https?:|webcal:|mailto:|tel:|#|data:|javascript:|\/\/|\?)/;
for (const file of files.filter((f) => /\.(html|css|js)$/.test(f))) {
  const source = read(file).replace(/<!--[\s\S]*?-->/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const refs = [...source.matchAll(/(?:href|src)\s*=\s*["']([^"']+)["']/g), ...source.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)];
  for (const [, raw] of refs) {
    if (raw.includes("${") || skip.test(raw)) continue;
    const ref = raw.split(/[?#]/)[0];
    if (!ref) continue;
    // Les chemins écrits dans les scripts de pages sont relatifs à la page (racine du site).
    // Idem pour les partials : leur contenu est copié dans les pages, à la racine.
    // Pages de/ et en/ : <base href="../">, leurs chemins partent aussi de la racine.
    const base = file.endsWith(".js") || rel(file).startsWith("partials/") || generated(file) ? root : path.dirname(file);
    if (!fs.existsSync(path.resolve(base, ref))) err(file, `référence absente : ${raw}`);
  }
}

/* ---------- 1 bis. unités d'écran compensées (zoom des grands écrans, css/style.css) ----------
   Le zoom agrandit aussi vw / vh : chaque taille de ce type s'écrit calc(4vw / var(--zoom-units, 1)). */
const VIEWPORT_UNIT = /(?<![\w.#-])-?\d*\.?\d+(?:vw|vh|svh|dvh|lvh|vmin|vmax)\b/g;
for (const file of files.filter((f) => f.endsWith(".css"))) {
  const source = read(file).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  for (const m of source.matchAll(VIEWPORT_UNIT)) {
    if (source.startsWith(" / var(--zoom-units, 1))", m.index + m[0].length) && source.slice(Math.max(0, m.index - 5), m.index) === "calc(") continue;
    const line = source.slice(0, m.index).split("\n").length;
    err(file, `ligne ${line} : « ${m[0]} » à écrire calc(${m[0]} / var(--zoom-units, 1)) (zoom des grands écrans, css/style.css)`);
  }
}

/* ---------- 1 ter. couleur des bords de page (Safari) ----------
   Safari peint la barre d'état et la zone sous la fin de page avec la couleur de fond de body. Elle n'est posée
   qu'une fois (background-color:var(--edge,var(--page)), css/style.css) : le raccourci « background » ou une autre
   background-color sur body ou sur une classe de body la changerait (bande plus claire sous le pied de page). */
const BODY_CLASSES = [...new Set(files.filter((f) => f.endsWith(".html") && !generated(f))
  .flatMap((f) => [...read(f).matchAll(/<body\b[^>]*\bclass="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/).filter(Boolean))))];
const BODY_SELECTOR = new RegExp(`(?:^|,)\\s*(?:body|html\\s+body|${BODY_CLASSES.map((c) => `\\.${c}`).join("|") || "(?!)"})\\s*$`);
for (const file of files.filter((f) => f.endsWith(".css"))) {
  const source = read(file).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  for (const m of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(",").some((s) => BODY_SELECTOR.test(s.trim()))) continue;
    for (const d of m[2].matchAll(/(?:^|[;\s])(background(?:-color)?)\s*:([^;]*)/g)) {
      if (d[1] === "background-color" && d[2].includes("var(--edge")) continue;
      const line = source.slice(0, m.index + m[0].indexOf(m[2]) + d.index).split("\n").length + (d[0].match(/^\s*\n/) ? 1 : 0);
      err(file, `ligne ${line} : « ${d[1]}: » sur ${m[1].trim()} change la couleur des bords de page (Safari) : écrire background-image, et la couleur dans --edge`);
    }
  }
}

/* ---------- 2. header / footer synchronisés ---------- */
const sync = spawnSync(process.execPath, [path.join(root, "tools", "sync-partials.mjs"), "--check"], { encoding: "utf8" });
if (sync.status !== 0) errors.push(...sync.stderr.trim().split("\n").filter(Boolean));

/* ---------- 2. infos de l'association (data-info) écrites et bien marquées ---------- */
const infos = spawnSync(process.execPath, [path.join(root, "tools", "sync-infos.mjs"), "--check"], { encoding: "utf8" });
if (infos.status !== 0) errors.push(...infos.stderr.trim().split("\n").filter(Boolean));

/* ---------- 2 bis. agenda .ics à jour ---------- */
const calendar = spawnSync(process.execPath, [path.join(root, "tools", "generate-calendar.mjs"), "--check"], { encoding: "utf8" });
if (calendar.status !== 0) errors.push(calendar.stderr.trim().split("\n").filter(Boolean).at(-1) || "calendar/events.ics pas à jour");

/* ---------- 2 ter. fiches événement (evenement-….html) à jour ---------- */
const eventPages = spawnSync(process.execPath, [path.join(root, "tools", "event-pages.mjs"), "--check"], { encoding: "utf8" });
if (eventPages.status !== 0) errors.push(...eventPages.stderr.trim().split("\n").filter(Boolean));

/* ---------- 2 ter bis. pages des albums (galerie-….html) à jour ---------- */
const albumPages = spawnSync(process.execPath, [path.join(root, "tools", "album-pages.mjs"), "--check"], { encoding: "utf8" });
if (albumPages.status !== 0) errors.push(...albumPages.stderr.trim().split("\n").filter(Boolean));

/* ---------- 2 ter ter. photocopies des affiches de l'équipe à jour ---------- */
// Avertissement, pas erreur : sans photocopie, l'affiche garde la photo d'origine avec le filtre en direct
// (js/components/team.js), et la mise en ligne ne doit jamais échouer à cause d'elles.
const photocopies = spawnSync(process.execPath, [path.join(root, "tools", "photocopies.mjs"), "--check"], { encoding: "utf8" });
if (photocopies.status !== 0) {
  const lines = (photocopies.stderr || "").trim().split("\n").filter(Boolean);
  if (!lines.length) lines.push(`tools/photocopies.mjs --check : échec (code ${photocopies.status})`);
  todo.push(...lines.map((line) => `${line} ; en attendant, photo d'origine avec le filtre en direct`));
}

/* ---------- 2 quater. pages de/ et en/, sitemap à jour ---------- */
const langPages = spawnSync(process.execPath, [path.join(root, "tools", "langues.mjs"), "--check"], { encoding: "utf8" });
if (langPages.status !== 0) errors.push(...langPages.stderr.trim().split("\n").filter(Boolean));

/* ---------- 3. structure HTML de chaque page ---------- */
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
for (const file of pages) {
  const html = read(file);
  const clean = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "<$1></$1>");
  const stack = [];
  for (const m of clean.matchAll(/<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>])*)>/g)) {
    const [, closing, tag, attrs] = m;
    const name = tag.toLowerCase();
    if (VOID.has(name) || attrs.trimEnd().endsWith("/")) continue;
    if (!closing) stack.push(name);
    else if (stack.at(-1) === name) stack.pop();
    else err(file, `balise </${name}> inattendue (ouverte : <${stack.at(-1) ?? "aucune"}>)`);
  }
  if (stack.length) err(file, `balise(s) non fermée(s) : ${stack.join(", ")}`);

  const ids = [...clean.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dup.length) err(file, `id en double : ${[...new Set(dup)].join(", ")}`);

  const noindex = /<meta name="robots" content="noindex"/.test(html);
  if (!/<html lang="fr"/.test(html)) err(file, "attribut lang manquant");
  if (!/<title>[^<]+<\/title>/.test(html)) err(file, "balise <title> manquante");
  if (!noindex && !/<meta name="description" content="[^"]+"/.test(html)) err(file, "meta description manquante");
  if (!noindex && !/<meta property="og:image" content="https:\/\/[^"]+"/.test(html)) err(file, "og:image manquante (aperçu sur les réseaux sociaux)");
  if ((clean.match(/<h1[\s>]/g) || []).length > 1) err(file, "plusieurs <h1>");
  if (!/<main id="main"/.test(html)) err(file, '<main id="main"> manquant (cible du lien « Aller au contenu »)');
  for (const m of clean.matchAll(/<img\b[^>]*>/g)) if (!/\salt=/.test(m[0])) err(file, `image sans alt : ${m[0].slice(0, 70)}`);

  // Politique de sécurité : présente, et autorise chaque script écrit dans la page (empreinte sha256).
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  if (!csp) err(file, "meta Content-Security-Policy manquante");
  else {
    // Les blocs JSON-LD ne sont pas exécutés : la CSP ne les concerne pas.
    for (const m of html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)) {
      const hash = `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`;
      if (!csp.includes(hash)) err(file, `script en ligne modifié : ajouter ${hash} au script-src de la CSP (toutes les pages)`);
    }
  }
}

/* ---------- 4. données ---------- */
const events = (await import(pathToFileURL(path.join(root, "js/data/events.js")).href)).EVENTS;
const slugs = events.map((e) => e.slug);
const dupSlugs = slugs.filter((s, i) => slugs.indexOf(s) !== i);
if (dupSlugs.length) err(path.join(root, "js/data/events.js"), `slugs en double : ${[...new Set(dupSlugs)].join(", ")}`);
for (const e of events) if (e.demo) todo.push(`événement « ${e.slug} » encore marqué demo`);

// Contenus de démonstration (masqués au public, mais à remplacer) et réponses à faire relire
const dataModule = async (name) => import(pathToFileURL(path.join(root, "js/data", name)).href);
const { TEAM } = await dataModule("equipe.js");
const { FAQ } = await dataModule("faq.js");
const demoCount = (list) => list.filter((x) => x.demo).length;
if (demoCount(TEAM)) todo.push(`js/data/equipe.js : ${demoCount(TEAM)} profil(s) de démo`);
// Bandeau de l'équipe : fiches à régler (nouveau membre, photo changée), objets chromés inconnus ou répétés
// sur des cartes voisines (selon l'ordre du CMS), missions sans pictogramme dédié.
// Avertissements seulement : un changement fait dans le CMS ne doit pas bloquer une mise en ligne.
const { compositionIssues } = await import(pathToFileURL(path.join(root, "js/components/team-composition.js")).href);
for (const issue of compositionIssues(TEAM)) todo.push(`js/components/team-composition.js : ${issue}`);
const { missionIcon, DEFAULT_MISSION_ICON } = await import(pathToFileURL(path.join(root, "js/components/mission-icons.js")).href);
const genericMissions = [...new Set(TEAM.flatMap((m) => m.tags || []))].filter((tag) => missionIcon(tag) === DEFAULT_MISSION_ICON);
if (genericMissions.length) todo.push(`js/components/mission-icons.js : mission(s) sans pictogramme dédié (éclair par défaut) : ${genericMissions.join(", ")}`);
const toCheck = FAQ.filter((x) => x.needsValidation).length;
if (toCheck) todo.push(`js/data/faq.js : ${toCheck} réponse(s) marquée(s) needsValidation à faire valider par l'équipe`);

// Traductions (js/i18n/de.js et en.js) des textes de js/data : un nouvel événement, une nouvelle
// question de FAQ ou un nouveau membre s'affichent en français tant qu'ils ne sont pas traduits.
const norm = (s) => String(s).replace(/\s+/g, " ").trim();
const dataTexts = [
  ...events.flatMap((e) => [e.description, e.price, e.age, ...(e.practical || []),
    e.about?.kicker, e.about?.title, e.about?.text, ...(e.about?.photos || []).map((ph) => ph.caption)]),
  ...FAQ.flatMap((x) => [x.q, x.a]),
  ...TEAM.flatMap((m) => [m.role, m.bio, ...(m.tags || []), ...Object.entries(m.extra || {}).flat()])
].filter((s) => s && /\p{L}{2}/u.test(s)).map(norm);
for (const lang of ["de", "en"]) {
  const dict = (await import(pathToFileURL(path.join(root, "js/i18n", `${lang}.js`)).href)).default;
  const untranslated = [...new Set(dataTexts)].filter((s) => !(s in dict));
  if (untranslated.length) todo.push(`js/i18n/${lang}.js : ${untranslated.length} texte(s) de js/data sans traduction, ex. « ${untranslated[0].slice(0, 60)} »`);
}
// Textes écrits dans les pages HTML (détail : npm run traductions). Un texte français corrigé
// n'a plus de traduction tant que sa clé n'est pas corrigée aussi dans de.js et en.js.
const { missingTranslations } = await import(pathToFileURL(path.join(root, "tools/i18n-pages.mjs")).href);
for (const [lang, byPage] of Object.entries(await missingTranslations())) {
  const texts = [...new Set([...byPage.values()].flat())];
  if (texts.length) todo.push(`js/i18n/${lang}.js : ${texts.length} texte(s) des pages HTML sans traduction, ex. « ${texts[0].slice(0, 60)} » (détail : npm run traductions)`);
}
for (const e of events.filter((e) => e.date >= new Date().toISOString().slice(0, 10))) {
  if (!e.ticketUrl) todo.push(`événement « ${e.slug} » : lien de billetterie (ticketUrl) vide`);
  if (!e.lineup?.length) todo.push(`événement « ${e.slug} » : line-up pas encore renseigné`);
}

// Images et fichiers cités dans les données (js/data/*.js)
for (const name of fs.readdirSync(path.join(root, "js/data"))) {
  const file = path.join(root, "js/data", name);
  for (const [, ref] of read(file).matchAll(/["'](assets\/[^"']+)["']/g)) {
    if (!fs.existsSync(path.join(root, ref))) err(file, `fichier absent : ${ref}`);
  }
}

// Images que rien n'utilise (doublons « photo-01 2.webp » créés par le Finder, anciennes versions…) :
// elles alourdissent le dépôt et le site publié pour rien.
const sources = files.map(read).join("\n") + read(path.join(root, "site.webmanifest"));
const images = [];
(function walkImages(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkImages(full);
    else if (/\.(webp|jpe?g|png|svg|gif|avif)$/i.test(e.name)) images.push(full);
  }
})(path.join(root, "assets/img"));
// Plans des lieux (assets/img/maps/<slug>-village.svg / -lieu.svg) : adresses construites par
// js/pages/evenement.js. Utilisés si la soirée a un "venue" ; un plan attendu manquant est une erreur.
const expectedMaps = new Set(events.filter((e) => e.venue).flatMap((e) => [`${e.slug}-village`, ...(e.venue.precise === false ? [] : [`${e.slug}-lieu`])]).map((n) => `assets/img/maps/${n}.svg`));
for (const map of expectedMaps) if (!fs.existsSync(path.join(root, map))) err(path.join(root, "js/data/events.js"), `plan absent : ${map} (lance : npm run plans)`);
// Photocopies de l'équipe (assets/img/photocopies/) : adresses construites par js/components/team.js
// (photocopyPath) ; manquantes ou orphelines, tools/photocopies.mjs --check le signale (plus haut).
const isPhotocopy = (image) => rel(image).startsWith("assets/img/photocopies/");
for (const image of images) if (!sources.includes(rel(image)) && !expectedMaps.has(rel(image)) && !isPhotocopy(image)) todo.push(`${rel(image)} : image utilisée nulle part (à supprimer ?)`);

// Contenu conforme à l'extension (ex. un PNG de plusieurs Mo renommé en .webp : servi avec le mauvais
// type et bien plus lourd que prévu) : signature des premiers octets.
const SIGNATURES = {
  webp: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
  jpg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  png: (b) => b.subarray(0, 4).toString("latin1") === "\x89PNG",
  gif: (b) => b.subarray(0, 4).toString("latin1") === "GIF8",
  avif: (b) => b.subarray(4, 8).toString("latin1") === "ftyp",
  svg: (b) => /<svg|<\?xml/.test(b.toString("utf8"))
};
for (const image of images) {
  const ext = path.extname(image).slice(1).toLowerCase().replace("jpeg", "jpg");
  const head = Buffer.alloc(256);
  const fd = fs.openSync(image, "r");
  const n = fs.readSync(fd, head, 0, head.length, 0);
  fs.closeSync(fd);
  if (!SIGNATURES[ext](head.subarray(0, n))) todo.push(`${rel(image)} : le contenu n'est pas une image .${ext} (fichier renommé ? à réencoder)`);
}

const { SITE } = await import(pathToFileURL(path.join(root, "js/data/site.js")).href);
const streets = new Set();
for (const file of files.filter((f) => /\.(html|js)$/.test(f))) {
  for (const m of read(file).matchAll(/(\d+) avenue Georges Clemenceau/g)) streets.add(`${m[1]} (${rel(file)})`);
}
const nums = new Set([...streets].map((s) => s.split(" ")[0]));
if (nums.size > 1) err(path.join(root, "js/data/site.js"), `adresse incohérente entre les fichiers : ${[...streets].join(", ")}`);

/* ---------- 5. sitemap ---------- */
const sitemap = read(path.join(root, "sitemap.xml")).replace(/<!--[\s\S]*?-->/g, "");
const listed = [...sitemap.matchAll(/<loc>[^<]*\/([^/<]*)<\/loc>/g)].map((m) => m[1] || "index.html");
for (const name of listed) if (!fs.existsSync(path.join(root, name))) err(path.join(root, "sitemap.xml"), `page inexistante : ${name}`);
for (const file of pages) {
  const name = path.basename(file);
  const noindex = /noindex/.test(read(file));
  if (!noindex && name !== "evenement.html" && !listed.includes(name)) err(path.join(root, "sitemap.xml"), `${name} absente du sitemap`);
}

/* ---------- 6. à compléter avant la mise en ligne ---------- */
const placeholderRe = /\[[A-ZÉÈÀÂÔ][A-ZÉÈÀÂÔ' ]{5,}[^\]]*\]/g;
for (const file of files.filter((f) => /\.(html|js)$/.test(f) && !f.includes("tools") && !generated(f))) {
  const found = [...new Set(read(file).match(placeholderRe) || [])];
  if (found.length) todo.push(`${rel(file)} : ${found.length} champ(s) à remplacer, ex. ${found[0]}`);
}
if (SITE.url.includes("example.org")) todo.push("js/data/site.js, sitemap.xml, robots.txt : le domaine (example.org) reste à renseigner");

/* ---------- résultat ---------- */
if (json) {
  const ok = !errors.length && !(strict && todo.length);
  console.log(JSON.stringify({ ok, errors, warnings: todo, files: files.length, pages: pages.length }));
  process.exit(ok ? 0 : 1);
}
if (todo.length) console.log(`! À compléter avant la mise en ligne (${todo.length}) :\n  - ${todo.join("\n  - ")}\n`);
if (errors.length) {
  console.error(`✗ ${errors.length} erreur(s) :\n  - ${errors.join("\n  - ")}`);
  process.exit(1);
}
if (strict && todo.length) process.exit(1);
console.log(`✓ Validation OK : ${files.length} fichiers, ${pages.length} pages.`);
