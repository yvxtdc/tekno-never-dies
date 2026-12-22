/**
 * Page L'association : rendu du décor du mur (objets au trait, plans, photos, tags) à partir de la
 * configuration js/pages/association/decor.js. Chaque section de la page porte son calque
 * <div class="as-mur" data-mur="nom"> : ses éléments y sont posés en absolu dans sa scène
 * (.as-mur__scene : toute la hauteur de la section, centrée, 1720 px de large au plus, association.css).
 * Un élément ancré en bas (bottom) suit donc le bas de sa section quand elle grandit ; ancré à gauche ou
 * à droite, il suit le bord de la scène, pas celui de la fenêtre (très grands écrans, zoom arrière).
 *
 * Le décor est purement visuel : calques en aria-hidden, sans pointeur ni focus (association.css).
 * Mode d'emploi pour l'équipe : docs/association.md.
 */

// Dossier des images du mur et sprite des objets au trait (un seul fichier, mis en cache par le
// navigateur et partagé par tous les <use>).
export const BASE = "assets/img/association/";
export const SPRITE = `${BASE}mur/sprite-mur.svg`;

/* Proportions (viewBox) des symboles de sprite-mur.svg : un <svg> qui affiche un symbole par <use>
   doit connaître sa hauteur. Relevées dans le sprite ; à compléter si on y ajoute un symbole (sans
   entrée, l'objet n'est pas dessiné et la console le signale). */
export const SYMBOLES = {
  outlet: [60, 60], jbox: [46, 50], switch: [46, 50], nail: [10, 10], strip: [260, 60], grille: [140, 90],
  coil: [90, 220], fuse: [120, 170], case: [220, 140], caseT: [130, 210], sub: [200, 220], top: [130, 190],
  ladder: [110, 520], truss: [64, 480], crate: [140, 90], ext: [60, 170], exit: [160, 64], clock: [90, 90],
  cee: [70, 86], phones: [90, 120], pass: [120, 140], tapes: [120, 110], par: [90, 110], sheet: [120, 160],
  drape: [420, 130], shelf: [480, 40], stand: [120, 420], stick: [60, 60], stack: [120, 70], cable: [240, 24],
  "plan-structure-anneau": [530, 430], "plan-portique-stacks": [540, 480], "plan-salle": [420, 280]
};

/* Plaque d'étiquette des caisses ([x, y, largeur, hauteur] dans le viewBox du symbole) : l'inscription d'un
   objet (etiquette, decor.js) y est centrée, à une taille qui tient dans la plaque. */
export const PLAQUES = { case: [30, 56, 140, 46], caseT: [16, 58, 98, 40] };

// Façons de tenir une photo au mur (association.css, « Attaches »)
const ATTACHES = {
  scotch: ["scotch scotch--haut"],
  punaise: ["punaise punaise--haut"],
  "deux-punaises": ["punaise punaise--g", "punaise punaise--d"],
  diagonale: ["scotch scotch--hg", "scotch scotch--bd"],
  "quatre-scotchs": ["scotch scotch--hg", "scotch scotch--hd", "scotch scotch--bg", "scotch scotch--bd"]
};

// Opacité par défaut de chaque type (brief : objets .55-.6, plans .5-.55, photos .55, tags .3-.35).
// Trace : le papier de ses lambeaux a sa propre transparence (.15 à .2, association.css).
const OPACITE = { objet: 0.58, plan: 0.52, photo: 0.55, tag: 0.32, trace: 1, goulotte: 0.58, texte: 0.58 };

// Reste d'une affiche arrachée : deux coins de papier restés sous leur scotch, des lambeaux le long des
// bords (association.css, .as-deco--trace). Jamais de cadre vide.
const LAMBEAUX = ["coin coin--g", "coin coin--d", "lambeau lambeau--1", "lambeau lambeau--2", "lambeau lambeau--3"];

/** Taille de police (unités du viewBox) d'une inscription qui tient dans sa plaque, ligne par ligne. */
function taillePlaque(lignes, [, , l, h]) {
  const long = Math.max(...lignes.map((t) => t.length));
  // Archivo Black en capitales, espacement .08 em : environ 0,78 em par caractère
  return Math.min(14, (l - 14) / (long * 0.78), (h - 10) / (lignes.length * 1.15));
}

const SVG = "http://www.w3.org/2000/svg";
const px = (v) => (typeof v === "number" ? `${v}px` : v);
const avertir = (message, item) => console.warn(`Décor de la page L'association : ${message}`, item);

/** Un élément de décor : un nœud positionné, ou null si la configuration est incomplète. */
export function decorItem(item) {
  const { type, x, right, top, bottom, w, h, rot = 0, op, bp = "all", attache = null } = item;
  if (!OPACITE[type]) return avertir(`type inconnu « ${type} »`, item), null;
  if ((x == null && right == null) || (top == null && bottom == null)) {
    return avertir("il faut x (ou right) et top (ou bottom)", item), null;
  }
  if (type !== "goulotte" && type !== "texte" && w == null) return avertir("il faut w", item), null;
  if (type === "texte" && !item.texte) return avertir("il faut texte", item), null;
  if ((type === "trace" || type === "goulotte") && h == null) return avertir("il faut h", item), null;
  if (item.etiquette && !PLAQUES[item.ref]) return avertir(`pas de plaque d'étiquette pour « ${item.ref} » (PLAQUES, mur.js)`, item), null;

  let node;
  if (type === "texte") {
    // Marquage au trait (plaque, inscription sur une caisse) : jamais traduit
    node = document.createElement("span");
    node.textContent = item.texte;
    node.translate = false;
    if (item.taille) node.style.fontSize = px(item.taille);
    if (item.cadre) node.classList.add("as-deco--cadre");
  } else if (type === "trace" || type === "goulotte") {
    // Dessinés en CSS (association.css)
    node = document.createElement("div");
    if (type === "trace") {
      for (const cls of LAMBEAUX) {
        const span = document.createElement("span");
        span.className = cls;
        node.append(span);
      }
    }
  } else if (type === "objet" || type === "plan") {
    const taille = SYMBOLES[item.ref];
    if (!taille) return avertir(`symbole « ${item.ref} » absent de SYMBOLES (mur.js)`, item), null;
    node = document.createElementNS(SVG, "svg");
    node.setAttribute("viewBox", `0 0 ${taille[0]} ${taille[1]}`);
    node.setAttribute("focusable", "false");
    const use = document.createElementNS(SVG, "use");
    use.setAttribute("href", `${SPRITE}#${item.ref}`);
    node.append(use);
    // Inscription au pochoir dans la plaque de la caisse (une ligne par « \n »), centrée
    if (item.etiquette) {
      const plaque = PLAQUES[item.ref];
      const lignes = item.etiquette.split("\n");
      const taille = taillePlaque(lignes, plaque);
      const texte = document.createElementNS(SVG, "text");
      texte.setAttribute("class", "as-etiquette");
      texte.setAttribute("x", plaque[0] + plaque[2] / 2);
      texte.setAttribute("font-size", taille.toFixed(1));
      const y0 = plaque[1] + plaque[3] / 2 - ((lignes.length - 1) * taille * 1.15) / 2 + taille * 0.36;
      lignes.forEach((ligne, i) => {
        const tspan = document.createElementNS(SVG, "tspan");
        tspan.setAttribute("x", plaque[0] + plaque[2] / 2);
        tspan.setAttribute("y", (y0 + i * taille * 1.15).toFixed(1));
        tspan.textContent = ligne;
        texte.append(tspan);
      });
      node.setAttribute("translate", "no");
      node.append(texte);
    }
  } else {
    if (!item.src) return avertir("il faut src", item), null;
    const img = document.createElement("img");
    img.src = item.src;
    // Tag agrandi : un fichier à sa taille d'affichage, un au double (écrans haute densité)
    if (item.srcset) {
      img.srcset = item.srcset;
      img.sizes = px(w);
    }
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    if (type === "tag") node = img;
    else {
      node = document.createElement("div");
      node.append(img);
      for (const cls of ATTACHES[attache] || []) {
        const span = document.createElement("span");
        span.className = cls;
        node.append(span);
      }
      if (attache && !ATTACHES[attache]) avertir(`attache inconnue « ${attache} »`, item);
    }
  }

  node.classList.add("as-deco", `as-deco--${type}`);
  if (bp !== "all") node.classList.add(`is-${bp}`);
  // Objet posé sur la gaine : son fond plein la cache (association.css)
  if (item.plein) node.classList.add("as-deco--plein");
  const s = node.style;
  if (x != null) s.left = px(x); else s.right = px(right);
  if (top != null) s.top = px(top); else s.bottom = px(bottom);
  if (w != null) s.width = px(w);
  if (h != null) s.height = px(h);
  if (rot) s.rotate = `${rot}deg`;
  s.opacity = op ?? OPACITE[type];
  return node;
}

/** Pose le décor de chaque section : decor = { nomDeSection: [éléments] } (decor.js). */
export function renderMurs(decor, root = document) {
  for (const mur of root.querySelectorAll(".as-mur[data-mur]")) {
    const items = decor[mur.dataset.mur] || [];
    const scene = document.createElement("div");
    scene.className = "as-mur__scene";
    scene.append(...items.map(decorItem).filter(Boolean));
    mur.append(scene);
  }
}

/** Un élément retourné de gauche à droite (x ↔ right, rotation inversée). */
const miroir = ({ x, right, rot, ...item }) => ({
  ...item, ...(x != null ? { right: x } : {}), ...(right != null ? { x: right } : {}), ...(rot ? { rot: -rot } : {})
});

/**
 * Le décor des chapitres de « L'histoire » (decor.chapitres) : posé en face de chaque chapitre, dans la
 * colonne laissée libre par le zigzag, à partir du deuxième (le premier a le haut de la section, dans
 * decor.histoire). La liste se répète en boucle : un chapitre de plus a son décor. Coordonnées écrites
 * pour un chapitre à gauche (x / right depuis les bords de la liste des chapitres, top depuis le haut du
 * chapitre) ; retournées pour un chapitre à droite.
 */
export function renderChapitres(ol, emplacements = []) {
  if (!ol || !emplacements.length) return;
  [...ol.querySelectorAll(":scope > .as-chap")].forEach((chap, i) => {
    if (i === 0) return;
    const droite = chap.classList.contains("as-chap--droite");
    const items = emplacements[(i - 1) % emplacements.length].map((it) => decorItem(droite ? miroir(it) : it)).filter(Boolean);
    if (!items.length) return;
    const mur = document.createElement("div");
    mur.className = "as-chap__mur";
    mur.setAttribute("aria-hidden", "true");
    mur.append(...items);
    chap.prepend(mur);
  });
}

/* Les parpaings nets sous les lumières (.as-mur__lit, un par section) prolongent exactement le motif
   discret de toute la page (.as-local) : chaque section décale son motif de sa propre hauteur dans la
   page (--as-y). Recalculé quand la page change de hauteur (polices, images, largeur de la fenêtre). */
export function alignerParpaings(main) {
  const sections = [...main.querySelectorAll(".as-section")];
  const caler = () => {
    for (const section of sections) section.style.setProperty("--as-y", `${-section.offsetTop}px`);
  };
  // Premier calage par l'observateur (il se déclenche après la première mise en page) : un appel
  // direct forcerait une mise en page pendant le chargement du script.
  new ResizeObserver(caler).observe(main);
}
