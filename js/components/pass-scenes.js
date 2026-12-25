/* Illustrations des billets de la page Événements (js/pages/evenements.js, « Les nuits passées »).
   Une soirée sans photo reçoit une illustration dessinée ; le CMS permet aussi d'en choisir une à la place de la
   photo (fiche soirée → Visuels → « Visuel du billet » : services/events.mjs valide l'identifiant avec
   PASS_SCENE_IDS, l'interface montre l'aperçu de chacune avec passSceneSvg).
   Module sans DOM (navigateur, outils Node, CMS) : il rend une chaîne SVG. Chaque dessin est personnalisé par la
   soirée (graine : son adresse ; faisceaux selon le nombre de DJ ; public selon la fréquentation) et reste le même
   à chaque visite. Cadre 300 × 230, recadré au format du billet (slice) : le haut porte la date, le bas la forme
   d'onde du line-up (le dessin y reste lisible sous les barres). Palette du site (css/style.css, :root). */

export const PASS_SCENES = [
  { id: "nuit", label: "Scène de nuit", hint: "Structure alu, faisceaux, sound system et public sous les étoiles" },
  { id: "aube", label: "Coucher de soleil", hint: "La même scène, au soleil couchant (soirée de jour)" },
  { id: "lasers", label: "Lasers", hint: "Éventail de lasers au-dessus du public, dans la brume" },
  { id: "mur", label: "Mur de son", hint: "Le sound system en façade, membranes allumées" },
  { id: "platines", label: "Platines", hint: "Les platines et la table de mixage, vues de dessus" },
  { id: "horizon", label: "Horizon", hint: "Soleil rayé sur une grille qui file à l'horizon" },
  { id: "foret", label: "Free party en forêt", hint: "Pins, lune et faisceaux dans la brume" },
  { id: "hangar", label: "Hangar", hint: "Charpente métallique, stroboscope au fond" },
  { id: "chrome", label: "Étoile chromée", hint: "L'étoile chromée du site, éclats et reflets" },
  { id: "givre", label: "Givre", hint: "Cristaux de glace et faisceaux froids (soirée d'hiver)" }
];
export const PASS_SCENE_IDS = PASS_SCENES.map((s) => s.id);

const W = 300, H = 230;
const n1 = (v) => v.toFixed(1);

// Générateur pseudo-aléatoire à graine (même dessin à chaque visite) : celui de js/pages/helpers.js (seeded),
// recopié ici pour que le module reste autonome (servi seul à l'interface du CMS)
function seededRandom(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

// Dégradés communs : faisceaux lavande et rose
const beamDefs = (id) =>
  `<linearGradient id="${id}-b0" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c1b1ff" stop-opacity=".85"/><stop offset="1" stop-color="#956aff" stop-opacity="0"/></linearGradient>` +
  `<linearGradient id="${id}-b1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb8ee" stop-opacity=".8"/><stop offset="1" stop-color="#de5cc4" stop-opacity="0"/></linearGradient>`;
const sky = (id, stops) => `<linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const NIGHT = [[0, "#0b0726"], [0.6, "#2b1580"], [1, "#6b1e7c"]];

// Le public en ombres : têtes, épaules, quelques bras levés
function crowdOf(rand, count, top = 192, spread = 18) {
  return Array.from({ length: count }, (_, i) => {
    const x = (i + 0.2 + rand() * 0.6) * (W / count);
    const y = top + rand() * spread, r = 6 + rand() * 3.5;
    const arm = rand() < 0.22 ? `<path d="M${n1(x + (rand() < 0.5 ? -7 : 7))} ${n1(y + 10)}l${n1((rand() - 0.5) * 14)} -${n1(26 + rand() * 12)}" stroke="#07051a" stroke-width="4.5" stroke-linecap="round"/>` : "";
    return `${arm}<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}"/><path d="M${n1(x - r * 2.2)} ${H}Q${n1(x)} ${n1(y + r * 0.6)} ${n1(x + r * 2.2)} ${H}Z"/>`;
  }).join("");
}
const starsOf = (rand, count, top, bottom) => Array.from({ length: count }, () =>
  `<circle cx="${n1(rand() * W)}" cy="${n1(top + rand() * (bottom - top))}" r="${(0.5 + rand() * 1.1).toFixed(2)}"/>`).join("");

/* ---------- Les dessins ---------- */

// Scène (nuit ou coucher de soleil) : le dessin d'origine des billets sans photo
function stage(c, day) {
  const { id, rand, djs, people } = c;
  const truss = 40;
  const beams = Math.max(3, Math.min(8, djs || 5));
  const beamSvg = Array.from({ length: beams }, (_, i) => {
    const x = 30 + (i + 0.5) * ((W - 60) / beams);
    const dx = (rand() - 0.5) * 220, w = 16 + rand() * 18;
    return `<polygon points="${n1(x)},${truss + 4} ${n1(x + dx - w)},${H} ${n1(x + dx + w)},${H}" fill="url(#${id}-b${i % 2})"/><circle cx="${n1(x)}" cy="${truss + 5}" r="3" fill="#fff"/>`;
  }).join("");
  const lattice = Array.from({ length: Math.ceil(W / 12) }, (_, i) => `M${i * 12} ${truss - 10}L${i * 12 + 6} ${truss}L${i * 12 + 12} ${truss - 10}`).join("");
  const stack = (x) => [0, 1, 2].map((k) => `<rect x="${x}" y="${132 + k * 26}" width="34" height="24" rx="2"/><circle cx="${x + 17}" cy="${144 + k * 26}" r="8"/>`).join("");
  const crowdSvg = crowdOf(rand, people);
  const stars = day ? "" : starsOf(rand, 26, truss + 8, truss + 98);
  const sun = day ? `<circle cx="${W * 0.68}" cy="128" r="52" fill="url(#${id}-sun)" mask="url(#${id}-stripes)"/>` : "";
  return {
    defs: sky(id, day ? [[0, "#3a1fa6"], [0.55, "#a3268f"], [1, "#f0a6d8"]] : NIGHT) + beamDefs(id) +
      `<linearGradient id="${id}-sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe3f6"/><stop offset="1" stop-color="#de5cc4"/></linearGradient>` +
      `<mask id="${id}-stripes"><rect width="${W}" height="${H}" fill="#fff"/>${[0, 1, 2, 3, 4].map((k) => `<rect y="${134 + k * 9}" width="${W}" height="${2 + k}" fill="#000"/>`).join("")}</mask>`,
    body: `<rect width="${W}" height="${H}" fill="url(#${id}-sky)"/>
      <g fill="#fff" opacity=".7">${stars}</g>
      ${sun}
      <g style="mix-blend-mode:screen">${beamSvg}</g>
      <g fill="none" stroke="rgba(255,255,255,.7)" stroke-width="1"><path d="M0 ${truss - 10}H${W}M0 ${truss}H${W}${lattice}"/></g>
      <g fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1">${stack(6)}${stack(W - 40)}</g>
      <g fill="#07051a">${crowdSvg}</g>`
  };
}

// Lasers : un éventail de traits fins depuis la régie, au-dessus du public, dans la brume
function lasers(c) {
  const { id, rand, djs, people } = c;
  const fans = [{ x: W * 0.5, y: 46, color: "#de5cc4" }, { x: W * 0.18, y: 58, color: "#96e2ff" }, { x: W * 0.82, y: 58, color: "#c1b1ff" }];
  const rays = fans.map((f, k) => {
    const n = 7 + Math.max(0, Math.min(6, djs || 4)) + k;
    return Array.from({ length: n }, (_, i) => {
      const a = (-0.9 + (1.8 * i) / (n - 1)) + (rand() - 0.5) * 0.06;
      const len = 260;
      return `<path d="M${n1(f.x)} ${f.y}L${n1(f.x + Math.sin(a) * len)} ${n1(f.y + Math.cos(a) * len)}" stroke="${f.color}" stroke-opacity="${(0.35 + rand() * 0.45).toFixed(2)}"/>`;
    }).join("") + `<circle cx="${n1(f.x)}" cy="${f.y}" r="4" fill="#fff"/><circle cx="${n1(f.x)}" cy="${f.y}" r="10" fill="${f.color}" opacity=".35"/>`;
  }).join("");
  return {
    defs: sky(id, [[0, "#07051a"], [0.55, "#1e0f5c"], [1, "#3b1fb0"]]) +
      `<radialGradient id="${id}-haze" cx=".5" cy=".75" r=".7"><stop offset="0" stop-color="#956aff" stop-opacity=".45"/><stop offset="1" stop-color="#956aff" stop-opacity="0"/></radialGradient>`,
    body: `<rect width="${W}" height="${H}" fill="url(#${id}-sky)"/>
      <rect width="${W}" height="${H}" fill="url(#${id}-haze)"/>
      <g stroke-width="1.1" style="mix-blend-mode:screen">${rays}</g>
      <rect x="${W * 0.5 - 30}" y="36" width="60" height="8" rx="2" fill="#120e26" stroke="rgba(193,177,255,.5)"/>
      <g fill="#07051a">${crowdOf(rand, people, 196, 16)}</g>`
  };
}

// Mur de son : le sound system en façade, enceintes empilées, membranes allumées
function mur(c) {
  const { id, rand, people } = c;
  const cols = 7, rows = 4, cw = W / cols, ch = 34, top = 44;
  const boxes = [];
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const x = k * cw + 2, y = top + r * ch;
    const big = r >= 2;
    const glow = rand() < 0.35 ? (rand() < 0.5 ? "#de5cc4" : "#956aff") : "#2a2346";
    boxes.push(`<rect x="${n1(x)}" y="${y}" width="${n1(cw - 4)}" height="${ch - 4}" rx="2" fill="#120e26" stroke="rgba(193,177,255,.35)"/>` +
      (big
        ? `<circle cx="${n1(x + (cw - 4) / 2)}" cy="${y + (ch - 4) / 2}" r="12" fill="${glow}" stroke="#cfc8ea" stroke-opacity=".5"/><circle cx="${n1(x + (cw - 4) / 2)}" cy="${y + (ch - 4) / 2}" r="4" fill="#07051a"/>`
        : `<circle cx="${n1(x + 11)}" cy="${y + 15}" r="7" fill="${glow}"/><circle cx="${n1(x + cw - 15)}" cy="${y + 15}" r="7" fill="${glow}"/>`));
  }
  return {
    defs: sky(id, [[0, "#0b0726"], [1, "#2b1580"]]) +
      `<radialGradient id="${id}-glow" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#de5cc4" stop-opacity=".35"/><stop offset="1" stop-color="#de5cc4" stop-opacity="0"/></radialGradient>`,
    body: `<rect width="${W}" height="${H}" fill="url(#${id}-sky)"/>
      <g>${boxes.join("")}</g>
      <rect width="${W}" height="${H}" fill="url(#${id}-glow)" style="mix-blend-mode:screen"/>
      <g fill="#07051a">${crowdOf(rand, Math.round(people * 0.8), 200, 14)}</g>`
  };
}

// Platines : deux platines et la table de mixage, vues de dessus
function platines(c) {
  const { id, rand } = c;
  const deck = (cx) => {
    const grooves = Array.from({ length: 9 }, (_, k) => `<circle cx="${cx}" cy="118" r="${18 + k * 4.4}" fill="none" stroke="rgba(255,255,255,${(0.05 + (k % 3) * 0.04).toFixed(2)})"/>`).join("");
    const label = rand() < 0.5 ? "#de5cc4" : "#956aff";
    return `<rect x="${cx - 66}" y="50" width="132" height="140" rx="8" fill="#1a1440" stroke="rgba(193,177,255,.35)"/>` +
      `<circle cx="${cx}" cy="118" r="58" fill="#07051a"/>${grooves}<circle cx="${cx}" cy="118" r="16" fill="${label}"/><circle cx="${cx}" cy="118" r="2.5" fill="#cfc8ea"/>` +
      `<path d="M${cx + 50} 64L${cx + 40} 120L${cx + 22} 132" fill="none" stroke="#cfc8ea" stroke-width="3" stroke-linecap="round"/>` +
      `<path d="M${cx + 30} 160A64 64 0 0 0 ${cx + 58} 118" fill="none" stroke="#ffb8ee" stroke-width="2" stroke-opacity=".6"/>`;
  };
  const faders = Array.from({ length: 3 }, (_, k) => {
    const x = 138 + k * 12, y = 120 + rand() * 40;
    return `<path d="M${x} 116V176" stroke="rgba(255,255,255,.25)"/><rect x="${x - 4}" y="${n1(y)}" width="8" height="5" rx="1" fill="#c1b1ff"/>`;
  }).join("");
  const knobs = Array.from({ length: 6 }, (_, k) => `<circle cx="${140 + (k % 3) * 10}" cy="${66 + Math.floor(k / 3) * 14}" r="3.5" fill="#2a2346" stroke="#cfc8ea" stroke-opacity=".6"/>`).join("");
  return {
    defs: sky(id, [[0, "#2b1580"], [1, "#0b0726"]]),
    body: `<rect width="${W}" height="${H}" fill="url(#${id}-sky)"/>
      <g transform="rotate(-6 150 118)">${deck(72)}${deck(228)}
      <rect x="128" y="54" width="44" height="132" rx="5" fill="#120e26" stroke="rgba(193,177,255,.45)"/>${knobs}${faders}</g>`
  };
}

// Horizon : soleil rayé sur une grille en perspective, montagnes au trait
function horizon(c) {
  const { id, rand } = c;
  const hy = 140;
  const vlines = Array.from({ length: 17 }, (_, i) => { const x = -120 + i * 34; return `<path d="M${W / 2} ${hy}L${x} ${H}"/>`; }).join("");
  const hlines = Array.from({ length: 7 }, (_, k) => { const y = hy + Math.pow(k + 1, 1.7) * 2.6; return y < H ? `<path d="M0 ${n1(y)}H${W}"/>` : ""; }).join("");
  const peaks = [0, 40, 70, 110, 150, 185, 230, 270, 300].map((x, i) => `${x},${i % 2 ? hy - 18 - rand() * 22 : hy - 4}`).join(" ");
  return {
    defs: sky(id, [[0, "#0b0726"], [0.65, "#4226b6"], [1, "#b6269a"]]) +
      `<linearGradient id="${id}-sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe3f6"/><stop offset="1" stop-color="#de5cc4"/></linearGradient>` +
      `<mask id="${id}-stripes"><rect width="${W}" height="${H}" fill="#fff"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect y="${98 + k * 8}" width="${W}" height="${1.5 + k * 0.9}" fill="#000"/>`).join("")}</mask>`,
    body: `<rect width="${W}" height="${H}" fill="url(#${id}-sky)"/>
      <g fill="#fff" opacity=".6">${starsOf(rand, 18, 8, 80)}</g>
      <circle cx="${W / 2}" cy="${hy - 6}" r="58" fill="url(#${id}-sun)" mask="url(#${id}-stripes)"/>
      <polygon points="${peaks} 300,${hy} 0,${hy}" fill="#120e26" stroke="#c1b1ff" stroke-opacity=".5"/>
      <rect y="${hy}" width="${W}" height="${H - hy}" fill="#0b0726"/>
      <g fill="none" stroke="#de5cc4" stroke-opacity=".7" stroke-width="1">${vlines}${hlines}</g>`
  };
}

// Free party en forêt : pins en silhouette, lune, faisceaux dans la brume
function foret(c) {
  const { id, rand, djs, people } = c;
  const pine = (x, h, base) => {
    const w = h * 0.38;
    return `<path d="M${n1(x)} ${n1(base - h)}L${n1(x - w * 0.45)} ${n1(base - h * 0.62)}H${n1(x - w * 0.22)}L${n1(x - w * 0.7)} ${n1(base - h * 0.3)}H${n1(x - w * 0.3)}L${n1(x - w)} ${n1(base)}H${n1(x + w)}L${n1(x + w * 0.3)} ${n1(base - h * 0.3)}H${n1(x + w * 0.7)}L${n1(x + w * 0.22)} ${n1(base - h * 0.62)}H${n1(x + w * 0.45)}Z"/>`;
  };
  const back = Array.from({ length: 12 }, (_, i) => pine(i * 27 + rand() * 10, 60 + rand() * 40, 176)).join("");
  const front = [8, 48, 252, 292].map((x) => pine(x + (rand() - 0.5) * 10, 120 + rand() * 40, 214)).join("");
  const beams = Array.from({ length: Math.max(3, Math.min(6, djs || 4)) }, (_, i) => {
    const x = 110 + i * 18, dx = (rand() - 0.5) * 240;
    return `<polygon points="${x},150 ${n1(x + dx - 14)},0 ${n1(x + dx + 14)},0" fill="url(#${id}-b${i % 2})"/>`;
  }).join("");
  return {
    defs: sky(id, [[0, "#0b0726"], [0.7, "#2b1580"], [1, "#4226b6"]]) + beamDefs(id).replace(/y1="0" x2="0" y2="1"/g, 'y1="1" x2="0" y2="0"') +
      `<linearGradient id="${id}-fog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c1b1ff" stop-opacity="0"/><stop offset="1" stop-color="#c1b1ff" stop-opacity=".3"/></linearGradient>`,
    body: `<rect width="${W}" height="${H}" fill="url(#${id}-sky)"/>
      <g fill="#fff" opacity=".7">${starsOf(rand, 22, 6, 90)}</g>
      <circle cx="232" cy="46" r="20" fill="#ffe3f6"/><circle cx="240" cy="40" r="18" fill="#2b1580" opacity=".85"/>
      <g style="mix-blend-mode:screen">${beams}</g>
      <g fill="#120e26">${back}</g>
      <rect y="140" width="${W}" height="60" fill="url(#${id}-fog)"/>
      <g fill="#07051a">${front}${crowdOf(rand, Math.round(people * 0.7), 198, 14)}</g>`
  };
}

// Hangar : charpente métallique en perspective, stroboscope au fond
function hangar(c) {
  const { id, rand, people } = c;
  const cx = W / 2, vy = 92;
  const arches = Array.from({ length: 6 }, (_, k) => {
    const s = 0.25 + k * 0.17, w = W * 0.62 * s * 1.6, top = vy - 70 * s, base = vy + 120 * s;
    return `<path d="M${n1(cx - w / 2)} ${n1(base)}V${n1(vy - 10 * s)}L${n1(cx)} ${n1(top)}L${n1(cx + w / 2)} ${n1(vy - 10 * s)}V${n1(base)}"/>`;
  }).join("");
  const rafters = Array.from({ length: 9 }, (_, i) => `<path d="M${cx} ${vy - 16}L${n1(-40 + i * 47)} ${i === 0 || i === 8 ? 230 : -10}"/>`).join("");
  return {
    defs: sky(id, [[0, "#07051a"], [1, "#1e0f5c"]]) +
      `<radialGradient id="${id}-strobe" cx=".5" cy=".4" r=".45"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".2" stop-color="#c1b1ff" stop-opacity=".6"/><stop offset="1" stop-color="#956aff" stop-opacity="0"/></radialGradient>`,
    body: `<rect width="${W}" height="${H}" fill="url(#${id}-sky)"/>
      <rect width="${W}" height="${H}" fill="url(#${id}-strobe)"/>
      <g fill="none" stroke="rgba(193,177,255,.55)" stroke-width="1.2">${arches}</g>
      <g fill="none" stroke="rgba(193,177,255,.18)">${rafters}</g>
      <g fill="#07051a">${crowdOf(rand, people, 194, 18)}</g>`
  };
}

// Étoile chromée : l'étoile à quatre branches du site, en métal, avec éclats
function chrome(c) {
  const { id, rand } = c;
  const star = (x, y, r, k = 0.22) => {
    const p = [];
    for (let i = 0; i < 8; i++) { const a = (Math.PI / 4) * i - Math.PI / 2, rr = i % 2 ? r * k : r; p.push(`${n1(x + Math.cos(a) * rr)},${n1(y + Math.sin(a) * rr)}`); }
    return p.join(" ");
  };
  const glints = Array.from({ length: 7 }, () => {
    const x = rand() * W, y = 20 + rand() * 170, r = 4 + rand() * 7;
    return `<polygon points="${star(x, y, r, 0.18)}" fill="#fff" opacity="${(0.5 + rand() * 0.4).toFixed(2)}"/>`;
  }).join("");
  return {
    defs: sky(id, [[0, "#1e0f5c"], [0.6, "#4226b6"], [1, "#b6269a"]]) +
      `<linearGradient id="${id}-chr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#b9b3d6"/><stop offset=".48" stop-color="#4b4372"/><stop offset=".52" stop-color="#e8e4ff"/><stop offset=".75" stop-color="#8d86a8"/><stop offset="1" stop-color="#ffffff"/></linearGradient>` +
      `<radialGradient id="${id}-halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffb8ee" stop-opacity=".55"/><stop offset="1" stop-color="#ffb8ee" stop-opacity="0"/></radialGradient>`,
    body: `<rect width="${W}" height="${H}" fill="url(#${id}-sky)"/>
      <circle cx="${W * 0.58}" cy="104" r="110" fill="url(#${id}-halo)"/>
      <polygon points="${star(W * 0.58, 104, 92)}" fill="url(#${id}-chr)" stroke="#fff" stroke-opacity=".7"/>
      <polygon points="${star(W * 0.58, 104, 92)}" fill="none" stroke="#07051a" stroke-opacity=".25" transform="translate(3 4)"/>
      <polygon points="${star(W * 0.2, 60, 34)}" fill="url(#${id}-chr)" opacity=".85"/>
      ${glints}`
  };
}

// Givre : cristaux de glace et faisceaux froids
function givre(c) {
  const { id, rand, people } = c;
  const flake = (x, y, r, o) => {
    const arms = Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i, ex = x + Math.cos(a) * r, ey = y + Math.sin(a) * r;
      const bx = x + Math.cos(a) * r * 0.55, by = y + Math.sin(a) * r * 0.55;
      const b1 = a + 0.6, b2 = a - 0.6, br = r * 0.3;
      return `M${n1(x)} ${n1(y)}L${n1(ex)} ${n1(ey)}M${n1(bx)} ${n1(by)}L${n1(bx + Math.cos(b1) * br)} ${n1(by + Math.sin(b1) * br)}M${n1(bx)} ${n1(by)}L${n1(bx + Math.cos(b2) * br)} ${n1(by + Math.sin(b2) * br)}`;
    }).join("");
    return `<path d="${arms}" stroke-opacity="${o}"/>`;
  };
  const flakes = Array.from({ length: 14 }, () => flake(rand() * W, 10 + rand() * 150, 5 + rand() * 16, (0.35 + rand() * 0.55).toFixed(2))).join("");
  const beams = Array.from({ length: 4 }, (_, i) => {
    const x = 40 + i * 74, dx = (rand() - 0.5) * 160;
    return `<polygon points="${x},0 ${n1(x + dx - 22)},${H} ${n1(x + dx + 22)},${H}" fill="url(#${id}-cold)"/>`;
  }).join("");
  return {
    defs: sky(id, [[0, "#0b0726"], [0.55, "#2b2a8a"], [1, "#6e8fd8"]]) +
      `<linearGradient id="${id}-cold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#96e2ff" stop-opacity=".55"/><stop offset="1" stop-color="#96e2ff" stop-opacity="0"/></linearGradient>`,
    body: `<rect width="${W}" height="${H}" fill="url(#${id}-sky)"/>
      <g style="mix-blend-mode:screen">${beams}</g>
      <g fill="none" stroke="#e6f6ff" stroke-width="1.2" stroke-linecap="round">${flakes}</g>
      <g fill="#07051a">${crowdOf(rand, people, 198, 14)}</g>`
  };
}

const DRAW = { nuit: (c) => stage(c, false), aube: (c) => stage(c, true), lasers, mur, platines, horizon, foret, hangar, chrome, givre };

/**
 * Dessin d'un billet, en chaîne SVG (classe ev-scene).
 * @param {string} scene identifiant (PASS_SCENES) ; inconnu ou vide : « nuit », ou « aube » si la soirée
 *   commence de jour (choix automatique, le dessin d'origine des billets sans photo)
 * @param {{ seed: string, djs?: number, crowd?: number|string, startHour?: number }} night
 */
export function passSceneSvg(scene, { seed, djs = 0, crowd = 0, startHour = 21 } = {}) {
  const auto = startHour >= 8 && startHour < 19 ? "aube" : "nuit";
  const id = DRAW[scene] ? scene : auto;
  // graine identique à l'ancien dessin automatique (`<adresse>-scene`) : les billets existants ne changent pas
  const rand = seededRandom(`${seed}-scene${DRAW[scene] ? `-${scene}` : ""}`);
  const people = Math.round(Math.min(34, Math.max(16, (Number(crowd) || 160) / 7)));
  const domId = `sc-${String(seed).replace(/[^\w-]/g, "")}-${id}`;
  const { defs, body } = DRAW[id]({ id: domId, rand, djs, people });
  return `
    <svg class="ev-scene" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>${defs}</defs>
      ${body}
    </svg>`;
}
