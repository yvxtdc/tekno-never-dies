/**
 * Page L'association, « 03 · L'histoire » : les chapitres, puis le trait de marqueur qui les relie.
 *
 * Deux sources, toutes deux exportées par le CMS, et une seule écrite à la main :
 *   - les étapes clés (js/data/histoire.js) font les premiers chapitres : date, titre, texte, et la
 *     photo si l'étape en a une (illustration « Photo » dans le CMS). Une date au jour près porte un
 *     tampon (« 4.12.2024 ») ;
 *   - puis un chapitre par année qui a des soirées passées (js/data/events.js, ni annulées ni démos) :
 *     une phrase par soirée, ses flyers (FLYERS au plus) et, si le CMS donne la fréquentation
 *     (eventStats(ev).crowd), son Dymo « ≈ 250 pers. ». Aucun chiffre n'est inventé ;
 *   - les titres et les phrases rédigés de ces années : ./histoire.js (repli automatique sinon).
 *
 * chapitres() et chapitresHTML() n'accèdent pas au DOM. tracerFil() dessine le trait entre les
 * chapitres, d'après leur place réelle à l'écran (zigzag sur ordinateur, pile sur téléphone : CSS) :
 * un chapitre de plus ne demande rien d'autre.
 */
import { flyerImg } from "./flyers.js";
import { esc, eventPath, eventStatus, formatDate, layoutZoom } from "../helpers.js";
import { t, tr, locale } from "../../i18n/i18n.js";
import { eventStats } from "../../components/event-stats.js";
import { ANNEES } from "./histoire.js";

/** Flyers collés au plus par chapitre d'année (les premières soirées de l'année). */
export const FLYERS = 3;

const ROMAINS = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
/** 4 → « IV » */
export function romain(n) {
  let reste = n;
  return ROMAINS.reduce((s, [v, r]) => { while (reste >= v) { s += r; reste -= v; } return s; }, "");
}

const utc = (iso) => new Date(`${iso.slice(0, 10)}T12:00:00Z`);
const majuscule = (s) => s.charAt(0).toLocaleUpperCase(locale) + s.slice(1);
const mois = (iso) => majuscule(new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(utc(iso)));
const villeDe = (ev) => String(ev.place || "").split(",").pop().trim();

/** Date d'une étape clé, à sa précision : « 4 décembre 2024 », « Juin 2023 », « 2023 ». */
function dateEtape(it) {
  if (it.datePrecision === "year") return it.date.slice(0, 4);
  return majuscule(formatDate(it.date, it.datePrecision === "month" ? "month" : "day"));
}

/** Phrase d'une soirée : celle de ./histoire.js, sinon « Mois, Titre à Ville ». */
function phrase(ev, annee) {
  const vars = { mois: mois(ev.date), ville: villeDe(ev), titre: ev.title };
  const redigee = ANNEES[annee]?.soirees?.[ev.slug];
  if (redigee) return t(redigee, vars);
  return vars.ville ? t("{mois}, {titre} à {ville}", vars) : t("{mois}, {titre}", vars);
}

/**
 * Les chapitres, dans l'ordre : étapes clés et années, triées par date (une année vient après les
 * étapes clés de la même année). at : instant de référence pour « soirée passée ».
 */
export function chapitres(history = [], events = [], at = Date.now()) {
  const liste = history
    .filter((it) => /^\d{4}-\d{2}-\d{2}$/.test(it.date || "") && it.title)
    .map((it) => {
      const [y, m, d] = it.date.split("-").map(Number);
      return {
        type: "etape",
        tri: it.date,
        annee: y,
        date: dateEtape(it),
        titre: tr(it.title),
        texte: it.text ? tr(it.text) : "",
        image: it.visual === "photo" && it.image ? it.image : null,
        tampon: (it.datePrecision || "day") === "day" ? `${d}.${m}.${y}` : null
      };
    });

  const parAnnee = new Map();
  for (const ev of events) {
    if (!ev?.date || ev.cancelled || ev.demo || eventStatus(ev, at) !== "passe") continue;
    const annee = Number(ev.date.slice(0, 4));
    if (!parAnnee.has(annee)) parAnnee.set(annee, []);
    parAnnee.get(annee).push(ev);
  }
  for (const [annee, soirees] of parAnnee) {
    soirees.sort((a, b) => a.date.localeCompare(b.date));
    liste.push({
      type: "annee",
      tri: `${annee}-99`,
      annee,
      date: String(annee),
      titre: ANNEES[annee]?.titre ? t(ANNEES[annee].titre) : t("Encore une couche"),
      texte: `${soirees.map((ev) => phrase(ev, annee)).join(". ")}.`,
      soirees: soirees.filter((ev) => ev.flyer).slice(0, FLYERS).map((ev) => {
        const crowd = eventStats(ev).crowd;
        const date = formatDate(ev.date, ev.datePrecision);
        return {
          href: eventPath(ev.slug),
          slug: ev.slug,
          flyer: ev.flyer,
          crowd,
          label: crowd
            ? t("{title}, {date}, environ {n} personnes : voir la soirée", { title: ev.title, date, n: crowd })
            : t("{title}, {date} : voir la soirée", { title: ev.title, date })
        };
      })
    });
  }
  return liste.sort((a, b) => a.tri.localeCompare(b.tri));
}

/** Le HTML des chapitres (un <li> chacun), en alternance à gauche et à droite. */
export function chapitresHTML(liste) {
  return liste.map((c, i) => {
    const cote = i % 2 ? "droite" : "gauche";
    // Deux chapitres de la même année : l'année géante n'est imprimée qu'une fois
    const annee = c.annee !== liste[i - 1]?.annee ? `<p class="as-chap__annee" aria-hidden="true">${c.annee}</p>` : "";
    const media = c.image
      ? `<div class="as-chap__visuel" aria-hidden="true"><img src="${esc(c.image)}" alt="" loading="lazy" decoding="async" /></div>`
      : c.soirees?.length
        ? `<ul class="as-chap__flyers" role="list" style="--n:${c.soirees.length}">${c.soirees.map((s) => `
            <li class="as-chap__flyer">
              <a href="${esc(s.href)}" aria-label="${esc(s.label)}">${flyerImg(s, "(max-width:760px) 30vw, 330px", 'loading="lazy" decoding="async"')}</a>
              ${s.crowd ? `<span class="as-dymo" aria-hidden="true">${esc(t("≈ {n} pers.", { n: s.crowd }))}</span>` : ""}
            </li>`).join("")}
          </ul>`
        : "";
    const genre = c.image ? "photo" : media ? "flyers" : "texte";
    return `
      <li class="as-chap as-chap--${cote} as-chap--${genre}">
        ${annee}
        <div class="as-chap__corps">
          <div class="as-chap__feuille as-papier">
            <p class="as-chap__kicker">${esc(t("Chapitre {n} · {date}", { n: romain(i + 1), date: c.date }))}</p>
            <h3 class="as-chap__titre">${esc(c.titre)}</h3>
            ${c.texte ? `<p class="as-chap__texte">${esc(c.texte)}</p>` : ""}
            ${c.tampon ? `<span class="as-tampon" aria-hidden="true">${esc(c.tampon)}</span>` : ""}
          </div>
          ${media}
        </div>
      </li>`;
  }).join("");
}

/* ---------- Le trait de marqueur ----------
   Un tracé par paire de chapitres, de la feuille de l'un vers la feuille du suivant, terminé par une
   flèche ; il passe dans le vide qui les sépare, jamais sur un texte :
   - départ : du bord intérieur de la feuille si le chapitre suivant est en face (zigzag, ordinateur),
     sinon du bas de la feuille, du côté du suivant (flyers et Dymo sont du côté extérieur) ;
   - arrivée : sur le bord de la feuille suivante s'il reste de la place à côté, sinon au-dessus du
     chapitre suivant (de son année géante), dans l'espace laissé entre eux (pile, téléphone). */
const SVG = "http://www.w3.org/2000/svg";
const r1 = (n) => Math.round(n * 10) / 10;
const pt = (p) => p.map(r1).join(" ");

/** Le tracé (d) d'une paire : a, b = feuilles ; cb = chapitre suivant entier (avec son année). */
export function traitEntre(a, b, cb) {
  const versDroite = (b.l + b.r) / 2 > (a.l + a.r) / 2;
  const s = versDroite ? 1 : -1;
  const ecart = versDroite ? b.l - a.r : a.l - b.r;
  const enFace = ecart > 150 || b.t < a.b - 20;
  const p0 = enFace
    ? [versDroite ? a.r + 14 : a.l - 14, a.t + (a.b - a.t) * 0.45]
    : [a.l + (a.r - a.l) * (versDroite ? 0.7 : 0.3), a.b + 14];
  const aCote = ecart > 40;
  const p3 = aCote
    ? [versDroite ? b.l - 16 : b.r + 16, Math.max(b.t + 24, p0[1] + 30)]
    : [b.l + (b.r - b.l) * (versDroite ? 0.6 : 0.4), Math.max(cb.t - 8, p0[1] + 30)];
  const k = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) * 0.45;
  const c1 = enFace ? [p0[0] + s * k, p0[1]] : [p0[0], p0[1] + k];
  const c2 = aCote ? [p3[0] - s * k, p3[1]] : [p3[0], p3[1] - k];
  // Flèche : deux traits de 16 px, à ±28° de la direction d'arrivée
  const ang = Math.atan2(p3[1] - c2[1], p3[0] - c2[0]);
  const pointe = (d) => [p3[0] - 16 * Math.cos(ang + d), p3[1] - 16 * Math.sin(ang + d)];
  return [`M${pt(p0)}C${pt(c1)} ${pt(c2)} ${pt(p3)}`, `M${pt(pointe(0.5))}L${pt(p3)}L${pt(pointe(-0.5))}`];
}

/** Dessine le trait dans le parent de la liste (positionné : .as-histoire__fil), recalculé à chaque
    changement de taille. */
export function tracerFil(ol) {
  const zone = ol.parentElement;
  const svg = document.createElementNS(SVG, "svg");
  svg.classList.add("as-fil");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  zone.prepend(svg);

  const dessiner = () => {
    const zoom = layoutZoom();
    const base = zone.getBoundingClientRect();
    const boite = (el) => {
      const b = el.getBoundingClientRect();
      return { l: (b.left - base.left) / zoom, t: (b.top - base.top) / zoom, r: (b.right - base.left) / zoom, b: (b.bottom - base.top) / zoom };
    };
    const feuilles = [...ol.querySelectorAll(".as-chap__feuille")].map(boite);
    const chaps = [...ol.querySelectorAll(".as-chap")].map(boite);
    const traits = [];
    for (let i = 0; i < feuilles.length - 1; i++) traits.push(...traitEntre(feuilles[i], feuilles[i + 1], chaps[i + 1]));
    svg.innerHTML = traits.map((d) => `<path d="${d}"/>`).join("");
  };

  // Premier tracé par l'observateur (il se déclenche après la première mise en page, sans la forcer
  // pendant le chargement du script) ; ensuite polices, flyers chargés, largeur de la fenêtre : les
  // feuilles bougent, le trait suit
  const ro = new ResizeObserver(() => dessiner());
  ro.observe(ol);
  for (const chap of ol.querySelectorAll(".as-chap")) ro.observe(chap);
}
