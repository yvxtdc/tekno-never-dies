import { EVENTS } from "../data/events.js";
import { eventStatus, esc, eventPath, formatDate, formatTime, layoutZoom } from "./helpers.js";
import { t, tr } from "../i18n/i18n.js";
import { priceSummary, ticketingUrl } from "../components/tickets.js";
import { eventRange, isLive } from "./ics.js";

/* ---------- Prochaine soirée (sous le hero) ----------
   Prend la première date à venir de js/data/events.js (hors soirées annulées) ; le bloc reste masqué s'il n'y en a aucune. */
const nextBlock = document.getElementById("home-next");
const next = EVENTS
  .filter((ev) => eventStatus(ev) === "a-venir" && !ev.cancelled)
  .sort((a, b) => a.date.localeCompare(b.date))[0];

// Bouton du hero : « Nos événements » par défaut (index.html), « Prochaine soirée » vers sa fiche s'il y en a une,
// « Soirée en cours » pendant la soirée (de l'heure de début à l'heure de fin, isLive). Le petit titre et les
// boutons du bloc « Prochaine soirée » suivent : pendant la soirée, plus de « Prendre ma place » si la vente
// en ligne est fermée (ticketingUrl), la fiche devient le bouton principal.
const heroNext = document.getElementById("hero-cta-next");
if (heroNext && next) heroNext.href = eventPath(next.slug);
const nextRange = next ? eventRange(next) : null;
function renderNext() {
  if (!next) return;
  const live = isLive(next);
  const label = tr(live ? "Soirée en cours" : "Prochaine soirée");
  if (heroNext) heroNext.querySelector("span").textContent = label;
  if (!nextBlock) return;
  const eyebrow = nextBlock.querySelector(".eyebrow");
  if (eyebrow) {
    eyebrow.textContent = label;
    eyebrow.classList.toggle("is-live", live);
  }
  const ficheUrl = eventPath(next.slug);
  const ticketUrl = ticketingUrl(next);
  nextBlock.querySelector(".home-next__actions").innerHTML = `
    ${ticketUrl ? `<a class="btn btn-solid" href="${esc(ticketUrl)}" target="_blank" rel="noopener">Prendre ma place ↗</a>` : ""}
    <a class="btn ${ticketUrl ? "btn-hero-line" : "btn-solid"}" href="${ficheUrl}${live ? "#lineup-title" : ""}">${live ? "Voir le line-up en direct" : "Voir la soirée"}</a>`;
}
// Page ouverte avant le début (dans les 24 h) : libellé et boutons changent tout seuls à l'heure de début.
const untilStart = nextRange ? nextRange.start.getTime() - Date.now() : -1;
if (untilStart > 0 && untilStart < 864e5) setTimeout(renderNext, untilStart + 1000);

if (nextBlock && next) {
  const ficheUrl = eventPath(next.slug);
  nextBlock.querySelector("h2").innerHTML = `<a href="${ficheUrl}">${esc(next.title)}</a>`;
  // Date, heure et lieu sous le titre : on sait tout de suite quand et où, sans ouvrir la fiche.
  nextBlock.querySelector(".home-next__when").textContent = [formatDate(next.date, next.datePrecision), formatTime(next.time), next.place].filter(Boolean).join(" · ");
  nextBlock.querySelector(".home-next__price").textContent = [priceSummary(next), tr(next.age || "")].filter(Boolean).join(" · ");
  // Flyer de la soirée (ou sa photo) : le visuel de l'événement fait ressortir la section.
  const visual = next.flyer || next.cover;
  const flyer = nextBlock.querySelector(".home-next__flyer");
  if (flyer && visual) {
    flyer.href = ficheUrl;
    flyer.setAttribute("aria-label", t("Flyer de {title}", { title: next.title }));
    flyer.querySelector(".home-next__flyer-img").src = visual;
    flyer.hidden = false;
  }
  nextBlock.hidden = false;
  startCountdown(next);
}
renderNext();

/* ---------- Cadre chromé : reflet blanc qui suit la souris (ordinateur) ---------- */
const frame = nextBlock?.querySelector(".home-next__frame");
if (frame) {
  nextBlock.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    // Position en pixels d'écran ramenée en pixels de mise en page (zoom des grands écrans).
    const r = frame.getBoundingClientRect();
    const zoom = layoutZoom();
    frame.style.setProperty("--mx", `${(e.clientX - r.left) / zoom}px`);
    frame.style.setProperty("--my", `${(e.clientY - r.top) / zoom}px`);
  });
  nextBlock.addEventListener("pointerleave", () => {
    frame.style.setProperty("--mx", "-400px");
    frame.style.setProperty("--my", "-400px");
  });
}

/* ---------- Compte à rebours jusqu'à la prochaine soirée ----------
   Pendant la soirée, il laisse place à « C'est en ce moment » ; après, il disparaît. */
function startCountdown(ev) {
  const box = nextBlock.querySelector(".countdown");
  const range = eventRange(ev);
  if (!box || !range) return;
  const units = Object.fromEntries([...box.querySelectorAll("[data-unit]")].map((el) => [el.dataset.unit, el]));
  const pad = (n) => String(n).padStart(2, "0");
  const tick = () => {
    const now = Date.now();
    const left = range.start.getTime() - now;
    if (now >= range.end.getTime()) {
      box.hidden = true;
      clearInterval(timer);
      return;
    }
    box.classList.toggle("is-live", left <= 0);
    if (left > 0) {
      const s = Math.floor(left / 1000);
      units.j.textContent = pad(Math.floor(s / 86400));
      units.h.textContent = pad(Math.floor(s / 3600) % 24);
      units.m.textContent = pad(Math.floor(s / 60) % 60);
      units.s.textContent = pad(s % 60);
      box.querySelector(".countdown__units").setAttribute("aria-label",
        t("Plus que {j} jours et {h} heures avant {title}", { j: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, title: ev.title }));
    }
    box.hidden = false;
  };
  const timer = setInterval(tick, 1000);
  tick();
}

// Accueil : étoiles 3D chromées derrière le hero (Three.js, chargé seulement ici).
// Le rendu attend que le navigateur soit au repos pour ne pas retarder l'affichage du texte et
// de la photo ; il est mis en pause dès que le hero sort de l'écran.
const canvas = document.getElementById("stage");
const hero = document.querySelector(".hero");

async function startHeroStars() {
  const [{ startStars }, { STARS_CONFIG }] = await Promise.all([
    import("../stars/stars.js"),
    import("../stars/config.js")
  ]);

  if (!STARS_CONFIG.enabled) return canvas.remove();

  const stars = startStars(canvas, STARS_CONFIG);
  if (!stars) return canvas.remove();

  window.TND = { stars };

  new IntersectionObserver(
    (entries) => {
      const visible = entries[0].isIntersecting;
      canvas.style.visibility = visible ? "visible" : "hidden";
      if (visible) stars.startAnimation();
      else stars.stopAnimation();
    },
    { threshold: 0.1 }
  ).observe(hero);
}

if (canvas && hero) {
  if ("requestIdleCallback" in window) requestIdleCallback(startHeroStars, { timeout: 1500 });
  else setTimeout(startHeroStars, 200);
} else {
  canvas?.remove();
}

/* ---------- Les 4 blocs : photo au défilement sur téléphone ----------
   Sur un écran tactile (pas de souris), le bloc qui traverse la zone de déclenchement
   s'allume tout seul pendant qu'on fait défiler la page (styles : css/components/home-cards-mobile.css).
   Sur ordinateur, rien ne change : la photo apparaît au survol. */
const homeCards = document.querySelectorAll(".home-card");

if (homeCards.length && "IntersectionObserver" in window && matchMedia("(hover: none)").matches) {
  const cardObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => entry.target.classList.toggle("is-active", entry.isIntersecting));
    },
    // Zone de déclenchement placée aux 2/3 de l'écran (entre 65 % et 75 % depuis le haut) :
    // un bloc s'allume dès qu'il monte dans l'écran. Plus le 1er chiffre est grand, plus c'est tôt.
    { rootMargin: "-65% 0px -25% 0px" }
  );
  homeCards.forEach((card) => cardObserver.observe(card));
}