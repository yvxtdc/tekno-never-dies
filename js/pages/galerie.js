import { GALLERY } from "../data/galerie.js";
import { EVENTS } from "../data/events.js";
import { thumb, esc, track, trackEvent } from "./helpers.js";
import { photoCredit } from "../components/photo-credit.js";
import { zipStore } from "../components/zip.js";
import { t, tr } from "../i18n/i18n.js";

const root = document.getElementById("gallery-root");

/* Une photo = un simple chemin "assets/…jpg" OU un objet { src, thumb, alt, w, h, full }.
   Sans texte alternatif saisi dans le CMS : « Album, photo 12 sur 106 » (lecteurs d'écran, moteurs d'images),
   plutôt que le même titre d'album répété pour chaque photo. */
const norm = (p, title, i, total) => {
  const photo = typeof p === "string" ? { src: p } : { ...p };
  photo.alt ||= t("{title}, photo {n} sur {total}", { title, n: i + 1, total });
  return photo;
};

const sets = []; // sets[i] = photos de l'événement i (pour naviguer dans le lightbox)

/* Ancre d'un événement (galerie.html#ice-boiler) : son eventSlug, sinon tirée du titre */
const slugify = (s) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const anchorOf = (ev) => ev.eventSlug || slugify(ev.title);

/* Nombre de photos affichées par événement avant le bouton « Voir plus de photos » */
const PAGE_SIZE = 24;

function tile(p, setIdx, i) {
  const size = p.w && p.h ? ` width="${p.w}" height="${p.h}"` : "";
  // Format de la photo pour les rangées justifiées (css/pages.css) ; 4:5 si les dimensions manquent
  const ratio = p.w && p.h ? +(p.w / p.h).toFixed(4) : 0.8;
  return `<button class="g-tile" type="button" style="--ratio:${ratio}" data-set="${setIdx}" data-i="${i}" aria-label="${esc(t("Agrandir : {title}", { title: p.alt }))}"${i >= PAGE_SIZE ? " hidden" : ""}>
    <img src="${esc(p.thumb || p.src)}" alt="${esc(p.alt)}"${size} loading="lazy" decoding="async" />
    <span class="g-tile__check" aria-hidden="true"></span>
  </button>`;
}

/** Affiche les photos cachées de l'album jusqu'à la photo i comprise (par lots de PAGE_SIZE). */
function revealUpTo(setIdx, i) {
  const album = root.querySelector(`.g-tile[data-set="${setIdx}"]`)?.closest(".gallery-event");
  const more = album?.querySelector(".gallery-more");
  while (more?.isConnected && root.querySelector(`.g-tile[data-set="${setIdx}"][data-i="${i}"]`)?.hidden) showMore(album.querySelector(".gallery-more"));
}

/** « Voir plus de photos » : le lot suivant de l'album. Renvoie les photos affichées. */
function showMore(more) {
  const hidden = [...more.closest(".gallery-event").querySelectorAll(".g-tile[hidden]")];
  const shown = hidden.slice(0, PAGE_SIZE);
  shown.forEach((el) => (el.hidden = false));
  const left = hidden.length - PAGE_SIZE;
  if (left > 0) more.outerHTML = moreButton(left);
  else more.remove();
  return shown;
}

function moreButton(left) {
  return `<button class="btn btn-line gallery-more" type="button">${esc(t("Voir plus de photos ({n})", { n: left }))}</button>`;
}

if (!GALLERY.length) {
  root.innerHTML = "<p>La galerie sera alimentée après les prochains événements.</p>";
} else {
  root.innerHTML = [...GALLERY]
    .sort((a, b) => b.year - a.year)
    .map(
      (yearBlock) => `
      <section class="gallery-year">
        <h2>${yearBlock.year}</h2>
        ${yearBlock.events
          .map((ev) => {
            const photos = ev.photos.map((p, i, all) => norm(p, ev.title, i, all.length));
            const credit = photos.map(photoCredit).find(Boolean) || "";
            // Soirée de l'album (gallerySlug de la soirée = adresse de l'album) : les clics lui sont comptés
            const event = (ev.eventSlug && EVENTS.find((e) => e.gallerySlug === ev.eventSlug)) || null;
            const setIdx = sets.push({ title: ev.title, anchor: anchorOf(ev), event, photos }) - 1;
            return `
          <div class="gallery-event" id="${esc(anchorOf(ev))}">
            <div class="gallery-event__head">
              <div class="gallery-event__titles">
                <h3>${esc(ev.title)}</h3>
                ${credit ? `<p class="gallery-event__credit">${esc(credit)}</p>` : ""}
              </div>
              ${photos.length ? `<button class="btn btn-line btn-sm gallery-event__select" type="button" data-set="${setIdx}">${esc(tr("Sélectionner"))}</button>` : ""}
            </div>
            <div class="gallery-masonry">
              ${photos.length ? photos.map((p, i) => tile(p, setIdx, i)).join("") : thumb(null, ev.title, "Photos à venir")}
            </div>
            ${photos.length > PAGE_SIZE ? moreButton(photos.length - PAGE_SIZE) : ""}
          </div>`;
          })
          .join("")}
      </section>`
    )
    .join("");

  // La galerie est construite après le chargement : on rejoint ensuite l'ancre demandée
  // (lien « Voir la galerie » d'une fiche événement).
  // Une ancre mal encodée (galerie.html#%E0) ferait planter decodeURIComponent, et avec elle la page.
  // Adresse d'une photo (galerie.html#ice-boiler/12) : on rejoint son album, la photo s'ouvre plus bas.
  let anchor = location.hash.slice(1);
  try { anchor = decodeURIComponent(anchor); } catch { /* ancre gardée telle quelle */ }
  anchor = anchor.replace(/\/\d+$/, "");
  const target = anchor && document.getElementById(anchor);
  if (target) requestAnimationFrame(() => target.scrollIntoView());
}

/* ---------- Sous-menu Année / Événement (accordéon) ---------- */
const nav = document.getElementById("gallery-nav");
if (nav && GALLERY.length) {
  nav.innerHTML = [...GALLERY]
    .sort((a, b) => b.year - a.year)
    .map((yearBlock, i) => {
      const items = yearBlock.events
        .map((ev) => {
          return `<li><a href="#${esc(anchorOf(ev))}">${esc(ev.title)}</a></li>`;
        })
        .join("");
      return `
        <div class="gallery-nav__year">
          <button type="button" class="gallery-nav__toggle" aria-expanded="false" aria-controls="gallery-nav-list-${i}">
            <span>${yearBlock.year}</span>
            <i class="gallery-nav__chevron" aria-hidden="true"></i>
          </button>
          <ul class="gallery-nav__list" id="gallery-nav-list-${i}" hidden>${items}</ul>
        </div>`;
    })
    .join("");

  nav.addEventListener("click", (e) => {
    const btn = e.target.closest(".gallery-nav__toggle");
    if (!btn) return;
    const list = document.getElementById(btn.getAttribute("aria-controls"));
    const open = btn.getAttribute("aria-expanded") === "true";

    // Referme les autres années ouvertes (un seul accordéon ouvert à la fois)
    nav.querySelectorAll(".gallery-nav__toggle[aria-expanded='true']").forEach((other) => {
      if (other !== btn) {
        other.setAttribute("aria-expanded", "false");
        document.getElementById(other.getAttribute("aria-controls")).hidden = true;
      }
    });

    btn.setAttribute("aria-expanded", String(!open));
    list.hidden = open;
  });
}

/* ---------- Téléphone : la photo passe en couleur en arrivant au milieu de l'écran ----------
   Sur un écran tactile (pas de survol), même effet que le survol sur ordinateur. Les photos
   masquées derrière « Voir plus » sont observées aussi : elles s'allument une fois affichées. */
// Pas de souris = téléphone/tablette. Certains Android (Samsung…) annoncent « hover: hover »
// alors qu'ils n'ont pas de souris : on teste donc l'inverse (souris précise), plus fiable.
if ("IntersectionObserver" in window && !matchMedia("(hover: hover) and (pointer: fine)").matches) {
  const tileObserver = new IntersectionObserver(
    (entries) => entries.forEach((entry) => entry.target.classList.toggle("is-active", entry.isIntersecting)),
    { rootMargin: "-35% 0px -35% 0px" } // bande centrale (30 % de la hauteur de l'écran)
  );
  root.querySelectorAll(".g-tile").forEach((tile) => tileObserver.observe(tile));
}


/* ---------- Enregistrer les photos : où elles arrivent selon l'appareil ----------
   - iPhone / iPad : un lien de téléchargement range la photo dans l'app Fichiers, pas dans Photos.
     On passe donc par le menu de partage (navigator.share avec les fichiers), qui propose
     « Enregistrer l'image » / « Enregistrer N images » : elles arrivent dans Photos.
     Safari n'ouvre ce menu qu'en réponse directe à un toucher : la photo de l'agrandissement est
     préparée à l'avance, et pour une sélection, si le menu est refusé après la préparation, le
     bouton devient « Enregistrer N photos » et le toucher suivant l'ouvre aussitôt.
   - Android : un fichier téléchargé va dans « Téléchargements » (Download), que l'app Galerie et
     Google Photos affichent comme un album : le simple téléchargement est le bon chemin. Le menu
     de partage d'Android ne propose pas d'« enregistrer dans la galerie ».
   - Ordinateur : la photo va dans le dossier Téléchargements ; une sélection arrive en un seul
     fichier .zip (js/components/zip.js), un dossier par soirée si elle en mélange plusieurs.
   - Navigateurs intégrés (Instagram, Facebook…) : les téléchargements y sont souvent bloqués ; un
     message propose d'ouvrir la page dans Safari ou Chrome. */
const ua = navigator.userAgent;
const IS_IOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const IS_ANDROID = /Android/i.test(ua);
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|Messenger|TikTok|musical_ly|Snapchat/i.test(ua);
const canShareFiles = (files) => {
  try { return typeof navigator.share === "function" && !!navigator.canShare?.({ files }); } catch { return false; }
};
const SHARE_TO_PHOTOS = IS_IOS && typeof File === "function" && canShareFiles([new File([new Uint8Array(1)], "photo.jpg", { type: "image/jpeg" })]);
const MODE = SHARE_TO_PHOTOS ? "photos" : IS_ANDROID ? "android" : "zip";
// Photos envoyées par menu de partage : par lots, pour rester dans la mémoire d'un vieil iPhone.
const SHARE_BATCH = 20;
// Téléchargements en parallèle pendant la préparation d'une sélection
const PARALLEL = 4;

const fileUrl = (p) => p.full || p.src; // JPEG haute qualité si dispo, sinon le WebP
const baseName = (url) => url.split("?")[0].split("/").pop();
// « TND-ice-boiler-v2-009.jpg » : album + numéro de la photo dans l'album (celui de son adresse
// #album/9), au lieu du nom technique du fichier (« ice-boiler-009-e430db549712-v1-full.jpg ») ;
// deux albums n'ont jamais deux fichiers du même nom.
const extOf = (url) => (baseName(url).match(/\.\w+$/)?.[0] || ".jpg").toLowerCase();
const fileName = (set, p) => `TND-${set.anchor}-${String(set.photos.indexOf(p) + 1).padStart(3, "0")}${extOf(fileUrl(p))}`;
const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".png": "image/png" };
const mimeOf = (url) => MIME[(baseName(url).match(/\.\w+$/)?.[0] || "").toLowerCase()] || "image/jpeg";

/** Récupère une photo en pleine qualité (un nouvel essai si la connexion coupe). */
async function fetchFile(set, p, signal) {
  const url = fileUrl(p);
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      return new File([blob], fileName(set, p), { type: blob.type || mimeOf(url) });
    } catch (err) {
      if (signal?.aborted) throw err;
      lastError = err;
    }
  }
  throw lastError;
}

/** Lance le téléchargement d'une adresse (fichier du site ou blob:) sous le nom donné. */
function saveUrl(href, name) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
}

/** Applique fn à chaque élément, au plus `limit` à la fois. */
async function eachLimit(list, limit, fn) {
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const i = next++;
      await fn(list[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isAbort = (err) => err?.name === "AbortError";

/* Rappel des droits, sous « Enregistrer » et dans la barre de sélection. Les conditions d'utilisation
   (conditions-utilisation.html, « Contenus et droits ») n'autorisent pas la republication : ce texte
   doit rester cohérent avec elles. Le crédit du photographe est affiché à côté (lb-credit, crédit de
   l'album). */
function terms() {
  return `${esc(tr("Photos pour un usage personnel."))} <a href="conditions-utilisation.html">${esc(tr("Conditions d'utilisation"))}</a>`;
}

/* ---------- Statistiques : clics comptés pour la soirée de l'album ----------
   « Galerie · <adresse de la soirée> » (photo agrandie) et « Photo enregistrée · <adresse> » (une
   photo ou une sélection, une fois par soirée et par enregistrement), avec trackEvent comme les
   autres clics liés à une soirée : lus par le CMS (Statistiques, colonnes Galerie et Photos
   enregistrées). Album sans soirée : « … · ? ». Le moyen utilisé (zip, Photos, Android) est compté
   à part, pour tout le site : « Sélection de photos · … ». */
function countSaves(items, method) {
  for (const set of new Set(items.map((item) => item.set))) trackEvent("Photo enregistrée", set.event);
  if (method) track(`Sélection de photos · ${method}`);
}

/* ---------- Lightbox (agrandissement + enregistrement) ---------- */
const DL_LABEL = SHARE_TO_PHOTOS ? "Enregistrer dans Photos" : "Enregistrer";
const lb = document.createElement("div");
lb.className = "lightbox";
lb.hidden = true;
lb.setAttribute("role", "dialog");
lb.setAttribute("aria-modal", "true");
lb.setAttribute("aria-label", "Photo agrandie");
lb.innerHTML = `
  <button class="lb-btn lb-close" type="button" data-act="close" aria-label="Fermer">✕</button>
  <button class="lb-btn lb-prev" type="button" data-act="prev" aria-label="Photo précédente">‹</button>
  <figure class="lb-fig">
    <img class="lb-img" alt="" draggable="false" />
    <span class="lb-spinner" aria-hidden="true"></span>
    <figcaption class="lb-cap">
      <span><span class="lb-title"></span> · <span class="lb-count"></span></span>
      <span class="lb-credit" hidden></span>
      <span class="lb-actions">
        <button class="lb-select" type="button" aria-pressed="false">${esc(tr("Sélectionner"))}</button>
        <button class="lb-share" type="button" aria-label="${esc(tr("Partager"))}" title="${esc(tr("Partager"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg><span class="lb-share__done" hidden></span></button>
        <a class="lb-dl" href="galerie.html" download>${esc(tr(DL_LABEL))}</a>
      </span>
      <span class="lb-terms">${terms()} · <a class="lb-report" href="contact.html?type=photo">${esc(tr("Tu es sur cette photo ? Demander son retrait"))}</a></span>
      ${IN_APP ? `<span class="lb-hint">${esc(tr("Enregistrement bloqué ? Ouvre cette page dans Safari ou Chrome (menu ⋯ de l'app)."))}</span>` : ""}
    </figcaption>
  </figure>
  <button class="lb-btn lb-next" type="button" data-act="next" aria-label="Photo suivante">›</button>`;
document.body.appendChild(lb);

const $ = (s) => lb.querySelector(s);
const dl = $(".lb-dl");
let cur = { set: 0, i: 0 };
let opener = null;

/* iPhone : photo de l'agrandissement préparée à l'avance (le menu de partage doit s'ouvrir
   pendant le toucher, sans attendre le réseau). Seules les dernières photos vues sont gardées. */
const prepared = new Map(); // adresse -> { promise, file }
function prepare(setIdx, i) {
  const set = sets[setIdx];
  const p = set.photos[i];
  const url = fileUrl(p);
  let entry = prepared.get(url);
  if (!entry) {
    entry = { file: null };
    entry.promise = fetchFile(set, p).then(
      (file) => (entry.file = file),
      (err) => { prepared.delete(url); throw err; }
    );
    prepared.set(url, entry);
    if (prepared.size > 6) prepared.delete(prepared.keys().next().value);
  }
  return entry;
}
let prepareTimer = 0;

function setDlLabel(text, busy = false) {
  dl.textContent = tr(text);
  dl.toggleAttribute("aria-busy", busy);
}

function show(setIdx, i) {
  const s = sets[setIdx];
  const n = s.photos.length;
  cur = { set: setIdx, i: (i + n) % n };
  const p = s.photos[cur.i];
  const img = $(".lb-img");
  resetZoom();
  // Indicateur de chargement (affiché après un court délai, css) ; une photo déjà en cache s'affiche aussitôt
  lb.classList.add("is-loading");
  delete img.dataset.full; // pleine qualité rechargée au prochain zoom
  img.src = p.src;
  img.alt = p.alt;
  if (img.complete && img.naturalWidth) lb.classList.remove("is-loading");
  // Photos voisines chargées à l'avance : la suivante et la précédente s'affichent sans attente
  preloads = [cur.i + 1, cur.i - 1].map((k) => { const im = new Image(); im.src = s.photos[(k + n) % n].src; return im; });
  $(".lb-title").textContent = s.title;
  const credit = photoCredit(p);
  $(".lb-credit").textContent = credit;
  $(".lb-credit").hidden = !credit;
  const file = fileUrl(p);
  dl.href = file;
  dl.setAttribute("download", fileName(s, p));
  setDlLabel(DL_LABEL);
  paintLightboxSelect();
  $(".lb-report").href = reportUrl(cur.set, cur.i);
  $(".lb-share__done").hidden = true;
  lb.classList.toggle("lb--single", n < 2);
  // Adresse de la photo affichée (sans nouvelle entrée d'historique : « retour » ferme la photo)
  if (history.state?.photo) history.replaceState(history.state, "", urlWith(photoHash(cur.set, cur.i)));
  if (SHARE_TO_PHOTOS) {
    // Petite attente : on ne télécharge pas chaque photo traversée en faisant défiler
    clearTimeout(prepareTimer);
    const at = cur;
    prepareTimer = setTimeout(() => prepare(at.set, at.i).promise.catch(() => {}), 350);
  }
}

/** iPhone : menu de partage avec la photo ; repli sur le téléchargement s'il n'est pas disponible. */
function sharePhoto(file, p) {
  navigator.share({ files: [file] }).then(
    () => setDlLabel(DL_LABEL),
    (err) => {
      if (isAbort(err)) return setDlLabel(DL_LABEL); // menu refermé sans rien choisir
      // Le délai d'attente a fait perdre le « toucher » : la photo est prête, le suivant suffit.
      if (err?.name === "NotAllowedError") return setDlLabel("Toucher pour enregistrer");
      setDlLabel(DL_LABEL);
      saveUrl(fileUrl(p), file.name);
    }
  );
}

dl.addEventListener("click", async (e) => {
  trackEvent("Photo enregistrée", sets[cur.set].event);
  if (!SHARE_TO_PHOTOS) return; // lien de téléchargement ordinaire
  e.preventDefault();
  const at = cur;
  const p = sets[at.set].photos[at.i];
  const entry = prepare(at.set, at.i);
  if (entry.file) return sharePhoto(entry.file, p);
  setDlLabel("Préparation…", true);
  try {
    const file = await entry.promise;
    if (cur !== at || lb.hidden) return; // une autre photo est affichée entre-temps
    setDlLabel(DL_LABEL);
    sharePhoto(file, p);
  } catch {
    if (cur === at) setDlLabel(DL_LABEL);
    saveUrl(fileUrl(p), fileName(sets[at.set], p)); // réseau en échec : le navigateur réessaiera
  }
});

$(".lb-img").addEventListener("load", () => lb.classList.remove("is-loading"));
$(".lb-img").addEventListener("error", () => lb.classList.remove("is-loading"));
let preloads = [];

/* ---------- Adresse de chaque photo et bouton « retour » ----------
   Une photo agrandie a son adresse (galerie.html#ice-boiler-v2-2026/12, numéro dans l'album) : on
   peut l'envoyer, elle s'ouvre directement. Ouvrir une photo ajoute une entrée d'historique : le
   bouton « retour » (Android, navigateur) ferme la photo au lieu de quitter la galerie ; passer à la
   suivante la remplace (pas 50 retours pour sortir). Le mode sélection a aussi son entrée : « retour »
   le quitte. Adresses absolues : sur les pages de/ et en/, <base href="../"> ferait d'un « #… »
   relatif une adresse de la page d'accueil. */
const urlWith = (hash) => location.pathname + location.search + (hash || "");
const photoHash = (setIdx, i) => `#${sets[setIdx].anchor}/${i + 1}`;
function parsePhotoHash(hash) {
  let value = hash.slice(1);
  try { value = decodeURIComponent(value); } catch { return null; }
  const m = value.match(/^(.+)\/(\d+)$/);
  const setIdx = m ? sets.findIndex((set) => set.anchor === m[1]) : -1;
  const i = m ? Number(m[2]) - 1 : -1;
  return setIdx >= 0 && i >= 0 && i < sets[setIdx].photos.length ? { set: setIdx, i } : null;
}
function pushState(state, url) {
  history.pushState({ tnd: 1, ...state }, "", url);
}
// Lien « #… » de cette page (sous-menu, « Haut de page », évitement) : la navigation qui suit n'est
// pas un « retour » ; repéré au clic (le nombre d'entrées d'historique ne suffit pas : il ne
// change pas quand on a déjà fait « retour »).
let fragmentLink = false;
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[href]");
  if (!a || !a.hash || a.target) return;
  const here = location.href.split("#")[0];
  if (a.href.split("#")[0] !== here) return;
  fragmentLink = true;
  setTimeout(() => { fragmentLink = false; }, 0); // même ancre : pas de navigation, rien à attendre
}, true);

/** Lien « Demander son retrait » : formulaire de contact prérempli (soirée, adresse et fichier de la photo). */
function reportUrl(setIdx, i) {
  const set = sets[setIdx];
  const p = set.photos[i];
  const photo = `${location.origin}${urlWith(photoHash(setIdx, i))} (${baseName(fileUrl(p))})`;
  return `contact.html?${new URLSearchParams({ type: "photo", evenement: set.title, photo })}`;
}

function openUI(setIdx, i) {
  show(setIdx, i);
  lb.hidden = false;
  document.body.style.overflow = "hidden";
  $(".lb-close").focus();
}

function closeUI() {
  lb.hidden = true;
  clearTimeout(prepareTimer);
  resetZoom();
  document.body.style.overflow = "";
  $(".lb-img").removeAttribute("src");
  // Retour sur la photo vue en dernier (affichée si elle était derrière « Voir plus »)
  revealUpTo(cur.set, cur.i);
  const tileEl = root.querySelector(`.g-tile[data-set="${cur.set}"][data-i="${cur.i}"]`) || opener;
  // Après le « retour » : le navigateur rétablit d'abord le défilement (et l'ancre) de l'entrée,
  // ce qui remettrait le focus sur la page ; la photo est ciblée ensuite.
  if (tileEl && !tileEl.hidden) setTimeout(() => {
    tileEl.focus({ preventScroll: true });
    tileEl.scrollIntoView({ block: "nearest" });
  }, 0);
}

/** Ouvre une photo (clic, lien) : entrée d'historique à l'adresse de la photo. */
function open(setIdx, i, from) {
  opener = from;
  trackEvent("Galerie", sets[setIdx].event);
  pushState({ photo: true, select: selecting || undefined }, urlWith(photoHash(setIdx, i)));
  openUI(setIdx, i);
}

/** Ferme la photo (✕, Échap, fond, glisser vers le bas) : comme « retour » si la photo a son entrée. */
function close() {
  if (history.state?.photo) history.back(); // popstate referme la photo
  else closeUI();
}

addEventListener("popstate", (e) => {
  // Lien « #… » de la page (sous-menu, haut de page) : nouvelle entrée, rien à défaire ; elle garde
  // le mode sélection en cours.
  if (fragmentLink) {
    fragmentLink = false;
    if (selecting) history.replaceState({ tnd: 1, select: true }, "");
    return;
  }
  const target = e.state?.photo ? parsePhotoHash(location.hash) : null;
  if (target) {
    if (lb.hidden) openUI(target.set, target.i);
    else if (target.set !== cur.set || target.i !== cur.i) show(target.set, target.i);
  } else if (!lb.hidden) closeUI();
  if (selecting && !e.state?.select) {
    // Préparation en cours : on reste dans la sélection (« Arrêter » d'abord)
    if (busy) pushState({ select: true });
    else setSelecting(false);
  }
});

/* ---------- Sélection de plusieurs photos (« Sélectionner », comme dans la médiathèque du CMS) ----------
   « Sélectionner » (en tête de chaque soirée) passe la galerie en mode sélection : toucher une
   photo la coche au lieu de l'agrandir, le bouton de la soirée devient « Tout sélectionner (N) »
   (photos cachées derrière « Voir plus » comprises), Maj + clic coche une plage sur ordinateur.
   La barre du bas compte la sélection et l'enregistre selon l'appareil (voir plus haut). */
const selection = new Set(); // "soirée:photo"
const keyOf = (s, i) => `${s}:${i}`;
let selecting = false;
let lastTile = null; // pour Maj + clic
let busy = null; // AbortController de la préparation en cours
let pending = null; // iPhone : { files, next, failed } prêts pour le menu de partage

const bar = document.createElement("div");
bar.className = "gallery-selectbar";
bar.hidden = true;
bar.setAttribute("role", "region");
bar.setAttribute("aria-label", "Sélection de photos");
bar.innerHTML = `
  <div class="container gallery-selectbar__inner">
    <p class="gallery-selectbar__count" aria-live="polite"></p>
    <div class="gallery-selectbar__actions">
      <button type="button" class="btn btn-line btn-sm" data-act="cancel">Annuler</button>
      ${MODE !== "zip" ? `<button type="button" class="btn btn-line btn-sm" data-act="zip">Fichier .zip</button>` : ""}
      <button type="button" class="btn btn-solid btn-sm" data-act="save"></button>
    </div>
    <div class="gallery-selectbar__status" hidden>
      <progress class="gallery-selectbar__progress" max="1" value="0" hidden></progress>
      <p class="gallery-selectbar__msg" role="status"></p>
      <button type="button" class="gallery-selectbar__stop" data-act="stop" hidden>Arrêter</button>
    </div>
    <p class="gallery-selectbar__terms">${terms()}</p>
    ${IN_APP ? `<p class="gallery-selectbar__hint">${esc(tr("Enregistrement bloqué ? Ouvre cette page dans Safari ou Chrome (menu ⋯ de l'app)."))}</p>` : ""}
  </div>`;
document.body.appendChild(bar);
const $bar = (s) => bar.querySelector(s);

// La barre fixe ne doit pas cacher le bas de la page (dernières photos, pied de page)
if ("ResizeObserver" in window) {
  new ResizeObserver(() => document.body.style.setProperty("--gallery-selectbar-h", `${bar.offsetHeight}px`)).observe(bar);
}

function status(msg, { progress = null, tone = "", stop = false } = {}) {
  const box = $bar(".gallery-selectbar__status");
  box.hidden = !msg && !progress;
  box.dataset.tone = tone;
  $bar(".gallery-selectbar__msg").textContent = msg || "";
  const meter = $bar(".gallery-selectbar__progress");
  meter.hidden = !progress;
  if (progress) { meter.max = progress[1]; meter.value = progress[0]; }
  $bar(".gallery-selectbar__stop").hidden = !stop;
}

function paintTile(el) {
  const s = +el.dataset.set;
  const i = +el.dataset.i;
  const title = sets[s].photos[i].alt;
  if (selecting) {
    el.setAttribute("aria-pressed", String(selection.has(keyOf(s, i))));
    el.setAttribute("aria-label", t("Sélectionner : {title}", { title }));
  } else {
    el.removeAttribute("aria-pressed");
    el.setAttribute("aria-label", t("Agrandir : {title}", { title }));
  }
}

function paintBar() {
  root.querySelectorAll(".gallery-event__select").forEach((btn) => {
    const s = +btn.dataset.set;
    const n = sets[s].photos.length;
    const all = sets[s].photos.every((_, i) => selection.has(keyOf(s, i)));
    btn.textContent = !selecting ? tr("Sélectionner") : all ? tr("Tout désélectionner") : t("Tout sélectionner ({n})", { n });
  });
  const n = selection.size;
  $bar(".gallery-selectbar__count").textContent =
    !n ? tr("Choisis les photos à enregistrer") : n === 1 ? tr("1 photo sélectionnée") : t("{n} photos sélectionnées", { n });
  const save = $bar("[data-act='save']");
  save.textContent = pending
    ? t("Enregistrer {n} photos", { n: Math.min(SHARE_BATCH, pending.files.length - pending.next) })
    : MODE === "photos" ? t("Enregistrer dans Photos ({n})", { n })
    : MODE === "android" ? t("Enregistrer ({n})", { n })
    : n > 1 ? t("Télécharger en .zip ({n})", { n })
    : tr("Télécharger");
  save.disabled = !n || !!busy;
  const zip = $bar("[data-act='zip']");
  if (zip) { zip.hidden = n < 2; zip.disabled = !!busy; }
  $bar("[data-act='cancel']").disabled = !!busy;
  paintLightboxSelect();
}

/* Photo agrandie : « Sélectionner » la coche (et passe la galerie en mode sélection) ; on peut
   ainsi choisir en regardant les photos en grand, puis fermer pour enregistrer avec la barre. */
const lbSelect = $(".lb-select");
function paintLightboxSelect() {
  const set = sets[cur.set];
  if (!set) return;
  const on = selecting && selection.has(keyOf(cur.set, cur.i));
  lbSelect.setAttribute("aria-pressed", String(on));
  lbSelect.textContent = tr(on ? "Sélectionnée" : "Sélectionner");
  lbSelect.disabled = !!busy;
  const n = selection.size;
  const count = `${cur.i + 1} / ${set.photos.length}`;
  $(".lb-count").textContent = selecting && n
    ? `${count} · ${n === 1 ? tr("1 photo sélectionnée") : t("{n} photos sélectionnées", { n })}`
    : count;
}
lbSelect.addEventListener("click", () => {
  if (busy) return;
  if (!selecting) enterSelection();
  const tileEl = root.querySelector(`.g-tile[data-set="${cur.set}"][data-i="${cur.i}"]`);
  if (tileEl) toggleTile(tileEl, false);
});

/** Entre dans le mode sélection (bouton, appui long, photo agrandie) : « retour » le quittera. */
function enterSelection() {
  if (selecting || busy) return;
  setSelecting(true);
  if (!lb.hidden && history.state?.photo) {
    // Depuis la photo agrandie : l'entrée de la photo devient celle de la sélection, et la photo en
    // reçoit une nouvelle. « Retour » ferme la photo en gardant la sélection, puis quitte la sélection.
    history.replaceState({ tnd: 1, select: true }, "", urlWith(`#${sets[cur.set].anchor}`));
    pushState({ photo: true, select: true }, urlWith(photoHash(cur.set, cur.i)));
  } else pushState({ select: true });
}

/** Quitte le mode sélection (Annuler, Échap) ; l'entrée d'historique n'a plus d'effet. */
function leaveSelection() {
  if (busy) return;
  setSelecting(false);
  if (history.state?.select) history.replaceState({ ...history.state, select: undefined }, "");
}

function setSelecting(on) {
  if (busy) return;
  selecting = on;
  if (!on) selection.clear();
  lastTile = null;
  pending = null;
  document.body.classList.toggle("is-gallery-selecting", on);
  bar.hidden = !on;
  status("");
  root.querySelectorAll(".g-tile").forEach(paintTile);
  paintBar();
}

/** La sélection change : un lot préparé pour le menu de partage n'est plus le bon. */
function selectionChanged() {
  if (pending) { pending = null; status(""); }
  paintBar();
}

function toggleTile(el, range) {
  if (busy) return;
  const s = +el.dataset.set;
  const i = +el.dataset.i;
  const on = !selection.has(keyOf(s, i));
  // Maj + clic : toute la plage depuis la dernière photo touchée de la même soirée
  const from = range && lastTile && lastTile.set === s ? lastTile.i : i;
  for (let k = Math.min(from, i); k <= Math.max(from, i); k++) {
    if (on) selection.add(keyOf(s, k)); else selection.delete(keyOf(s, k));
    const tileEl = root.querySelector(`.g-tile[data-set="${s}"][data-i="${k}"]`);
    if (tileEl) paintTile(tileEl);
  }
  lastTile = { set: s, i };
  selectionChanged();
}

function toggleAlbum(s) {
  if (busy) return;
  const photos = sets[s].photos;
  const all = photos.every((_, i) => selection.has(keyOf(s, i)));
  photos.forEach((_, i) => (all ? selection.delete(keyOf(s, i)) : selection.add(keyOf(s, i))));
  root.querySelectorAll(`.g-tile[data-set="${s}"]`).forEach(paintTile);
  selectionChanged();
}

/** Photos sélectionnées, dans l'ordre de la page. */
function selectedItems() {
  return [...selection]
    .map((k) => k.split(":").map(Number))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(([s, i]) => ({ set: sets[s], p: sets[s].photos[i] }));
}

function startBusy() {
  busy = new AbortController();
  bar.classList.add("is-busy");
  paintBar();
  return busy.signal;
}
function endBusy() {
  busy = null;
  bar.classList.remove("is-busy");
  paintBar();
}

/** Récupère toutes les photos (4 à la fois) en affichant l'avancement : { files: [{ set, file }], failed },
    ou null si arrêté. */
async function fetchAll(items, signal, label) {
  const files = new Array(items.length);
  let done = 0;
  let failed = 0;
  status(tr(label), { progress: [0, items.length], stop: true });
  try {
    await eachLimit(items, PARALLEL, async (item, i) => {
      try {
        files[i] = { set: item.set, file: await fetchFile(item.set, item.p, signal) };
      } catch (err) {
        if (signal.aborted) throw err;
        failed++;
      }
      done++;
      status(`${tr(label)} ${done} / ${items.length}`, { progress: [done, items.length], stop: true });
    });
  } catch (err) {
    if (signal.aborted || isAbort(err)) return null;
    throw err;
  }
  return { files: files.filter(Boolean), failed };
}

const missingNote = (failed) => (failed ? ` ${t("{n} photo(s) n'ont pas pu être récupérées : réessaie avec une meilleure connexion.", { n: failed })}` : "");
const networkError = () => status(tr("Les photos n'ont pas pu être récupérées. Vérifie ta connexion, puis réessaie."), { tone: "error" });

/** Ordinateur (ou « Fichier .zip ») : un seul fichier .zip dans Téléchargements. */
async function downloadZip(items) {
  const albums = new Set(items.map((item) => item.set));
  const signal = startBusy();
  try {
    const result = await fetchAll(items, signal, "Préparation des photos…");
    if (!result) return status(tr("Téléchargement arrêté."));
    if (!result.files.length) return networkError();
    status(tr("Création du fichier .zip…"));
    const entries = await Promise.all(result.files.map(async ({ set, file }) => ({
      // Plusieurs soirées : un dossier par soirée dans l'archive
      name: albums.size > 1 ? `${set.anchor}/${file.name}` : file.name,
      data: new Uint8Array(await file.arrayBuffer())
    })));
    const zipName = albums.size === 1 ? `TND-${[...albums][0].anchor}-photos.zip` : "TND-photos.zip";
    const url = URL.createObjectURL(new Blob(zipStore(entries), { type: "application/zip" }));
    saveUrl(url, zipName);
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    countSaves(items, "zip");
    status(t("Fichier « {file} » téléchargé ({n} photos).", { file: zipName, n: result.files.length }) + missingNote(result.failed), { tone: result.failed ? "error" : "ok" });
  } catch {
    networkError();
  } finally {
    endBusy();
  }
}

/** Android : chaque photo téléchargée à part, elles arrivent dans l'album « Download » de la Galerie. */
async function downloadEach(items) {
  const signal = startBusy();
  try {
    const hint = items.length > 1 ? ` ${tr("Si le navigateur demande d'autoriser plusieurs téléchargements, accepte.")}` : "";
    for (let k = 0; k < items.length && !signal.aborted; k++) {
      const { set, p } = items[k];
      saveUrl(fileUrl(p), fileName(set, p));
      status(`${tr("Enregistrement…")} ${k + 1} / ${items.length}.${hint}`, { progress: [k + 1, items.length], stop: k + 1 < items.length });
      if (k + 1 < items.length) await wait(450); // un navigateur ignore des téléchargements trop rapprochés
    }
    if (!signal.aborted) countSaves(items, "Android");
    status(signal.aborted
      ? tr("Enregistrement arrêté.")
      : tr("C'est parti : les photos arrivent dans « Téléchargements ». Ton app Galerie ou Google Photos les affiche (album Download)."), { tone: signal.aborted ? "" : "ok" });
  } finally {
    endBusy();
  }
}

/** iPhone : photos préparées puis menu de partage (« Enregistrer N images » → Photos), par lots. */
async function prepareForPhotos(items) {
  const signal = startBusy();
  let result;
  try {
    result = await fetchAll(items, signal, "Préparation des photos…");
  } catch {
    result = undefined;
  } finally {
    endBusy();
  }
  if (result === null) return status(tr("Préparation arrêtée."));
  if (!result?.files.length) return networkError();
  pending = { files: result.files.map((entry) => entry.file), items, next: 0, failed: result.failed, counted: false };
  paintBar();
  shareBatch(); // marche si Safari garde encore le toucher ; sinon le bouton « Enregistrer N photos » prend le relais
}

function shareBatch() {
  const batch = pending.files.slice(pending.next, pending.next + SHARE_BATCH);
  if (!canShareFiles(batch)) {
    pending = null;
    paintBar();
    return status(tr("Ce navigateur ne sait pas les ajouter à Photos : utilise « Fichier .zip » (app Fichiers)."), { tone: "error" });
  }
  status(batch.length === 1
    ? tr("Dans le menu qui s'ouvre, choisis « Enregistrer l'image ».")
    : t("Dans le menu qui s'ouvre, choisis « Enregistrer {n} images ».", { n: batch.length }));
  navigator.share({ files: batch }).then(
    () => {
      if (!pending) return;
      pending.next += batch.length;
      const total = pending.files.length;
      if (!pending.counted) countSaves(pending.items, "Photos");
      pending.counted = true;
      if (pending.next < total) {
        status(t("{done} / {total} photos envoyées. Touche le bouton pour les suivantes.", { done: pending.next, total }));
      } else {
        const failed = pending.failed;
        pending = null;
        status(tr("C'est fait : retrouve les photos dans l'app Photos.") + missingNote(failed), { tone: failed ? "error" : "ok" });
      }
      paintBar();
    },
    (err) => {
      if (!pending) return;
      if (isAbort(err)) status(tr("Menu fermé sans enregistrer. Touche le bouton pour réessayer."));
      else if (err?.name === "NotAllowedError") status(tr("Photos prêtes : touche le bouton pour les enregistrer."), { tone: "ok" });
      else {
        pending = null;
        status(tr("L'enregistrement dans Photos n'a pas marché : utilise « Fichier .zip » (app Fichiers)."), { tone: "error" });
      }
      paintBar();
    }
  );
}

bar.addEventListener("click", (e) => {
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (act === "cancel") return leaveSelection();
  if (act === "stop") return busy?.abort();
  if (busy || !selection.size) return;
  const items = selectedItems();
  if (act === "zip") return downloadZip(items);
  if (act !== "save") return;
  if (pending) return shareBatch(); // lot prêt : le menu s'ouvre pendant ce toucher
  if (MODE === "photos") return prepareForPhotos(items);
  if (MODE === "android") return downloadEach(items);
  if (items.length === 1) {
    const { set, p } = items[0];
    countSaves(items, "photo seule");
    return saveUrl(fileUrl(p), fileName(set, p)); // une seule photo : pas besoin de .zip
  }
  return downloadZip(items);
});

// Quitter la page pendant une préparation : le navigateur demande confirmation
addEventListener("beforeunload", (e) => {
  if (!busy) return;
  e.preventDefault();
  e.returnValue = "";
});

root.addEventListener("click", (e) => {
  const select = e.target.closest(".gallery-event__select");
  if (select) return selecting ? toggleAlbum(+select.dataset.set) : enterSelection();

  const t = e.target.closest(".g-tile");
  if (t && longPressed) { longPressed = false; return; } // le clic qui suit un appui long ne rouvre rien
  if (t) return selecting ? toggleTile(t, e.shiftKey) : open(+t.dataset.set, +t.dataset.i, t);

  // « Voir plus de photos » : affiche le lot suivant de l'événement
  const more = e.target.closest(".gallery-more");
  if (!more) return;
  // Les nouvelles photos arrivent en dessous : le focus (clavier, lecteur d'écran) passe à la
  // première, sans faire défiler la page, qui reste où elle était.
  showMore(more)[0]?.focus({ preventScroll: true });
});

/* Téléphone : appui long sur une photo = mode sélection, avec cette photo cochée (comme Google Photos
   ou l'app Photos). Annulé si le doigt bouge (défilement). Le menu du navigateur sur l'image
   (« Télécharger l'image », qui ne donnerait que la miniature) est remplacé par ce geste. */
const LONG_PRESS_MS = 500;
let longPressed = false;
let press = null; // { timer, x, y }
const cancelPress = () => { if (press) clearTimeout(press.timer); press = null; };
root.addEventListener("pointerdown", (e) => {
  const tileEl = e.pointerType === "touch" && e.target.closest(".g-tile");
  cancelPress();
  longPressed = false;
  if (!tileEl || busy) return;
  press = {
    x: e.clientX,
    y: e.clientY,
    timer: setTimeout(() => {
      press = null;
      longPressed = true;
      if (!selecting) enterSelection();
      const s = +tileEl.dataset.set;
      const i = +tileEl.dataset.i;
      if (!selection.has(keyOf(s, i))) toggleTile(tileEl, false);
      navigator.vibrate?.(15); // petit retour sur Android (sans effet sur iPhone)
    }, LONG_PRESS_MS)
  };
});
root.addEventListener("pointermove", (e) => {
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancelPress();
});
["pointerup", "pointercancel"].forEach((type) => root.addEventListener(type, cancelPress));
addEventListener("scroll", cancelPress, { passive: true });
root.addEventListener("contextmenu", (e) => {
  if ((press || longPressed) && e.target.closest(".g-tile")) e.preventDefault();
});

lb.addEventListener("click", (e) => {
  if (dragged) { dragged = false; return; } // fin d'un déplacement de la photo zoomée à la souris
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (act === "close" || e.target === lb || e.target.classList.contains("lb-fig")) close();
  else if (act === "prev") show(cur.set, cur.i - 1);
  else if (act === "next") show(cur.set, cur.i + 1);
});

document.addEventListener("keydown", (e) => {
  if (lb.hidden) {
    // Échap quitte la sélection (sauf pendant une préparation : « Arrêter » d'abord)
    if (e.key === "Escape" && selecting && !busy) leaveSelection();
    return;
  }
  if (e.key === "Escape") close();
  else if (e.key === "ArrowLeft") show(cur.set, cur.i - 1);
  else if (e.key === "ArrowRight") show(cur.set, cur.i + 1);
  else if (e.key === "Tab") {
    // Le focus reste dans la photo agrandie tant qu'elle est ouverte
    const items = [...lb.querySelectorAll("button, a[href]")].filter((el) => el.offsetParent !== null);
    const i = items.indexOf(document.activeElement);
    if (i === -1 || (e.shiftKey && i === 0) || (!e.shiftKey && i === items.length - 1)) {
      e.preventDefault();
      items.at(e.shiftKey ? -1 : 0)?.focus();
    }
  }
});

/* ---------- Zoom et gestes de la photo agrandie ----------
   Téléphone : pincer pour zoomer, double toucher (zoom ×2,5 sur le point touché / retour), déplacer
   la photo zoomée d'un doigt ; sans zoom, glisser à gauche / droite = photo suivante / précédente,
   glisser vers le bas = fermer. Ordinateur : double-clic ou molette pour zoomer, glisser pour
   déplacer. Au-delà de ×1,3, la photo passe en pleine qualité (JPEG `full`) pour rester nette.
   Le geste du navigateur (zoom de toute la page) est désactivé dans la photo (touch-action, css). */
const img = $(".lb-img");
const MAX_ZOOM = 4;
let zs = 1, zx = 0, zy = 0; // échelle, décalage (px)
let dragged = false;

function applyZoom(animate = false) {
  img.classList.toggle("is-animating", animate);
  img.style.transform = zs === 1 && !zx && !zy ? "" : `translate(${zx}px, ${zy}px) scale(${zs})`;
  img.classList.toggle("is-zoomed", zs > 1);
  lb.classList.toggle("is-zoomed", zs > 1); // légende sur fond sombre, lisible sur la photo zoomée
  if (zs > 1.3) loadFull();
}
function clampPan() {
  const maxX = (img.offsetWidth * (zs - 1)) / 2;
  const maxY = (img.offsetHeight * (zs - 1)) / 2;
  zx = Math.max(-maxX, Math.min(maxX, zx));
  zy = Math.max(-maxY, Math.min(maxY, zy));
}
function resetZoom() {
  zs = 1; zx = 0; zy = 0;
  lb.style.removeProperty("--lb-fade");
  applyZoom();
}
/** Centre de la photo sans décalage, à l'écran. */
function baseCenter() {
  const r = img.getBoundingClientRect();
  return { x: r.left + r.width / 2 - zx, y: r.top + r.height / 2 - zy };
}
/** Zoom à l'échelle s en gardant le point (px, py) de l'écran sous le doigt / la souris. */
function zoomAt(s, px, py, from = { s: zs, x: zx, y: zy }, to = { x: px, y: py }, animate = false) {
  const c = baseCenter();
  const ux = (px - c.x - from.x) / from.s;
  const uy = (py - c.y - from.y) / from.s;
  zs = Math.max(1, Math.min(MAX_ZOOM, s));
  zx = to.x - c.x - ux * zs;
  zy = to.y - c.y - uy * zs;
  if (zs === 1) { zx = 0; zy = 0; }
  clampPan();
  applyZoom(animate);
}
function toggleZoom(px, py) {
  if (zs > 1) { zs = 1; zx = 0; zy = 0; applyZoom(true); }
  else zoomAt(2.5, px, py, undefined, undefined, true);
}
/** Pleine qualité au zoom : chargée à part, puis échangée (même format, pas de saut). */
function loadFull() {
  const p = sets[cur.set].photos[cur.i];
  if (!p.full || img.dataset.full === p.full) return;
  img.dataset.full = p.full;
  const at = cur;
  const hi = new Image();
  hi.onload = () => { if (cur === at && !lb.hidden) img.src = p.full; };
  hi.src = p.full;
}
const isOnButton = (target) => target.closest(".lb-cap, .lb-btn");

/* Ordinateur : double-clic, molette, glisser */
img.addEventListener("dblclick", (e) => toggleZoom(e.clientX, e.clientY));
lb.addEventListener("wheel", (e) => {
  if (lb.hidden || isOnButton(e.target)) return;
  e.preventDefault();
  zoomAt(zs * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
}, { passive: false });
let drag = null;
img.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "mouse" || zs === 1 || e.button !== 0) return;
  drag = { sx: e.clientX, sy: e.clientY, x0: zx, y0: zy };
  img.setPointerCapture(e.pointerId);
});
img.addEventListener("pointermove", (e) => {
  if (!drag) return;
  zx = drag.x0 + e.clientX - drag.sx;
  zy = drag.y0 + e.clientY - drag.sy;
  if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) dragged = true;
  clampPan();
  applyZoom();
});
["pointerup", "pointercancel"].forEach((type) => img.addEventListener(type, () => { drag = null; }));

/* Téléphone */
// Safari (iPhone) a son propre événement de pincement : sans ceci, il zoomerait toute la page.
lb.addEventListener("gesturestart", (e) => e.preventDefault());
let g = null; // geste en cours
let lastTap = null;
const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
const mid = (a, b) => ({ x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });
lb.addEventListener("touchstart", (e) => {
  if (isOnButton(e.target)) { g = null; return; }
  if (e.touches.length === 2) {
    const [a, b] = e.touches;
    g = { type: "pinch", d0: dist(a, b), m0: mid(a, b), from: { s: zs, x: zx, y: zy } };
  } else if (e.touches.length === 1) {
    const t = e.touches[0];
    g = { type: "one", sx: t.clientX, sy: t.clientY, x0: zx, y0: zy, t0: Date.now(), dir: null, moved: false };
  }
}, { passive: true });
lb.addEventListener("touchmove", (e) => {
  if (!g) return;
  e.preventDefault();
  if (g.type === "pinch" && e.touches.length === 2) {
    const [a, b] = e.touches;
    const m = mid(a, b);
    zoomAt(g.from.s * (dist(a, b) / g.d0), g.m0.x, g.m0.y, g.from, m);
    return;
  }
  if (g.type !== "one") return;
  const t = e.touches[0];
  const dx = t.clientX - g.sx;
  const dy = t.clientY - g.sy;
  if (Math.hypot(dx, dy) > 10) g.moved = true;
  if (zs > 1) { // photo zoomée : on la déplace
    zx = g.x0 + dx; zy = g.y0 + dy;
    clampPan();
    applyZoom();
    return;
  }
  if (!g.dir && g.moved) g.dir = Math.abs(dx) > Math.abs(dy) ? "x" : dy > 0 ? "down" : "up";
  if (g.dir === "x") { zx = dx; applyZoom(); }
  else if (g.dir === "down") { // la photo suit le doigt, le fond s'éclaircit
    zy = dy;
    applyZoom();
    lb.style.setProperty("--lb-fade", String(Math.max(0.35, 1 - dy / 500)));
  }
}, { passive: false });
lb.addEventListener("touchend", (e) => {
  if (!g) return;
  const gesture = g;
  if (gesture.type === "pinch") {
    if (e.touches.length) return; // un doigt reste posé : on attend
    g = null;
    if (zs < 1.05) { zs = 1; zx = 0; zy = 0; applyZoom(true); }
    return;
  }
  g = null;
  const t = e.changedTouches[0];
  const dx = t.clientX - gesture.sx;
  const dy = t.clientY - gesture.sy;
  if (!gesture.moved && Date.now() - gesture.t0 < 300) {
    // Double toucher (deux touchers rapprochés) : zoom sur le point / retour
    const now = Date.now();
    if (lastTap && now - lastTap.t < 320 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 30) {
      lastTap = null;
      if (e.cancelable) e.preventDefault(); // pas de clic (fermeture) après le double toucher
      return toggleZoom(t.clientX, t.clientY);
    }
    lastTap = { t: now, x: t.clientX, y: t.clientY };
    return;
  }
  if (zs > 1) return;
  if (gesture.dir === "x" && Math.abs(dx) > 50 && sets[cur.set].photos.length > 1) return show(cur.set, cur.i + (dx < 0 ? 1 : -1));
  if (gesture.dir === "down" && dy > 110) return close();
  // geste trop court : la photo revient en place
  zx = 0; zy = 0;
  lb.style.removeProperty("--lb-fade");
  applyZoom(true);
});

/* ---------- Partager la photo (lien qui l'ouvre directement) ----------
   Menu de partage du téléphone (WhatsApp, Messages…) ; sinon le lien est copié. Compté pour la
   soirée de l'album (« Partager », comme le partage de sa fiche) et pour le site
   (« Partage · photo de la galerie »). */
const shareBtn = $(".lb-share");
const shareDone = $(".lb-share__done");
async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* repli ci-dessous */ }
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  lb.append(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  area.remove();
  return ok;
}
shareBtn.addEventListener("click", async () => {
  const set = sets[cur.set];
  const url = `${location.origin}${urlWith(photoHash(cur.set, cur.i))}`;
  const title = t("{title} · photo {n}", { title: set.title, n: cur.i + 1 });
  trackEvent("Partager", set.event);
  track("Partage · photo de la galerie");
  if (typeof navigator.share === "function") {
    try { await navigator.share({ title, url }); return; } catch (err) { if (isAbort(err)) return; }
  }
  const ok = await copyText(url);
  shareDone.textContent = tr(ok ? "Lien copié" : "Copie indisponible");
  shareDone.hidden = false;
  setTimeout(() => { shareDone.hidden = true; }, 1800);
});

/* ---------- Lien vers une photo (galerie.html#album/12) : elle s'ouvre au chargement ----------
   Une entrée « album » est placée dessous : « retour » ferme la photo et laisse sur la galerie. */
const initial = GALLERY.length ? parsePhotoHash(location.hash) : null;
if (initial) {
  history.replaceState(null, "", urlWith(`#${sets[initial.set].anchor}`));
  revealUpTo(initial.set, initial.i);
  open(initial.set, initial.i, root.querySelector(`.g-tile[data-set="${initial.set}"][data-i="${initial.i}"]`));
}
