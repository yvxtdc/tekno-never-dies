/**
 * Page L'association : le décor du mur, en données seulement (rendu : mur.js ; mode d'emploi :
 * docs/association.md). Une entrée par section, du nom de son calque <div class="as-mur" data-mur="…">.
 *
 * Un élément :
 *   type     'objet' (symbole du sprite, trait violet) | 'plan' (plan 3D du sprite, trait lavande)
 *            | 'photo' (photo backstage) | 'tag' | 'trace' (reste d'une affiche arrachée : pointillés et
 *            deux bouts de scotch) | 'goulotte' (gaine électrique verticale, 7 px de large)
 *            | 'texte' (marquage au trait : plaque, inscription sur une caisse ; jamais traduit)
 *   ref      objet ou plan : identifiant du symbole dans assets/img/association/mur/sprite-mur.svg
 *   src      photo ou tag : chemin complet depuis la racine du site
 *            (ex. 'assets/img/association/mur/photos/anneau.webp' : npm run validate le reconnaît)
 *   x        depuis la gauche de la section, en px (nombre) ou en % (texte) ; ou right, depuis la droite
 *   top      depuis le haut de la section, en px ; ou bottom, depuis le bas (l'élément suit le bas de
 *            la section quand elle grandit)
 *   w        largeur en px (la hauteur suit les proportions) ; inutile pour une goulotte
 *   h        trace et goulotte seulement : hauteur en px
 *   texte    texte seulement : l'inscription ; taille (px, facultatif) ; cadre: true pour une plaque
 *   rot      rotation en degrés (facultatif)
 *   op       opacité (facultatif ; par défaut objet .58, plan .48, photo .55, tag .26)
 *   bp       'desktop' (plus de 760 px) | 'large' (1024 px et plus : place qu'occupe le texte sur
 *            tablette) | 'xl' (1280 px et plus) | 'tablette' (761 à 1023 px) | 'mobile' (760 px et moins) | 'all' (par défaut)
 *   attache  photo : 'scotch' | 'punaise' | 'deux-punaises' | 'diagonale' | 'quatre-scotchs' | null
 *
 * Règle : aucun élément ne passe sous un texte (vérifier en 1440, 1280, 1024, 768, 390 et 360 px).
 * Positions de départ relevées dans docs/association-v3/reference/maquette/.
 */

// Boîtes et prises de la gaine électrique (la gaine elle-même, continue du plafond au sol : .as-local,
// association.css). Centrées sur la gaine : 44 px du bord droit sur ordinateur, 9 px sur téléphone.
// Repère de la scène du haut de page : depuis le centre, en unités --as-u (association.css), comme les
// affiches des soirées et le logo. Un décor placé ainsi suit la scène quand elle rétrécit, et ne passe
// donc jamais derrière une affiche, de 761 à 1440 px et au-delà.
const u = (n) => `calc(${n} * var(--as-u))`;
const scene = (n) => `calc(50% + ${n} * var(--as-u))`;

// « Rejoindre » : distance depuis le bord droit de la section jusqu'à n px avant le bord gauche de
// l'affichette (250 px de large, colonne centrée de 1440 px au plus, marge de la page + sa marge droite : association.css, .as-affichette).
const avantAffichette = (n) => `calc(max(0px, (100% - 1440px) / 2) + var(--as-marge) + clamp(0px, calc(6vw / var(--zoom-units, 1)), 90px) + ${250 + n}px)`;

const GAINE = {
  boite: (pos, bp = "desktop") => ({ type: "objet", ref: "jbox", bp, ...(bp === "mobile" ? { right: -2, w: 22 } : { right: 21, w: 46 }), ...pos }),
  prise: (pos, bp = "desktop") => ({ type: "objet", ref: "outlet", bp, ...(bp === "mobile" ? { right: -4, w: 26 } : { right: 14, w: 60 }), ...pos }),
  inter: (pos, bp = "desktop") => ({ type: "objet", ref: "switch", bp, ...(bp === "mobile" ? { right: -2, w: 22 } : { right: 21, w: 46 }), ...pos })
};

export const decor = {
  // Haut de page. Le titre et le texte sont en bas de la section (sa hauteur suit l'écran) : ce qui est
  // près d'eux est ancré en bas (bottom) ; ce qui entoure le logo est dans le repère de la scène (scene, u),
  // dans les vides laissés par les affiches : à gauche le tableau électrique et la photo de l'anneau, à
  // droite la photo du booth et l'horloge.
  hero: [
    // Tableau électrique, et sa goulotte qui monte au plafond (dans la maquette, elle descendait vers
    // une prise, sous la photo de l'anneau et le titre)
    // À gauche, entre le texte vertical et les affiches : de la place seulement à partir de 1280 px
    { type: "objet", ref: "fuse", x: scene(-676), top: u(200), w: u(62), bp: "xl" },
    { type: "goulotte", x: scene(-648), top: 78, h: `calc(202 * var(--as-u) - 78px)`, bp: "xl" },
    // Reste d'affiche arrachée, derrière le logo (suit la scène : unité --as-u, association.css)
    { type: "trace", x: "calc(50% - 160 * var(--as-u))", top: "calc(96 * var(--as-u))", w: "calc(140 * var(--as-u))", h: "calc(154 * var(--as-u))", bp: "desktop" },
    { type: "objet", ref: "clock", x: scene(515), top: u(300), w: u(90), bp: "desktop" },
    { type: "objet", ref: "drape", right: 80, bottom: 231, w: 200, bp: "xl" },
    { type: "objet", ref: "cee", right: 90, bottom: 0, w: 70, bp: "large" },
    { type: "objet", ref: "stick", x: 40, bottom: 36, w: 44, bp: "desktop" },
    { type: "photo", src: "assets/img/association/mur/photos/anneau.webp", x: scene(-680), top: u(440), w: u(70), rot: -3, attache: "scotch", bp: "xl" },
    { type: "photo", src: "assets/img/association/mur/photos/booth-vue-haute.webp", x: scene(525), top: u(130), w: u(100), rot: 4, attache: "punaise", bp: "desktop" },
    { type: "tag", src: "assets/img/association/mur/tags/tag-67.webp", x: "calc(50% - 150px)", bottom: 4, w: 70, rot: 6, op: 0.3, bp: "desktop" },
    { type: "tag", src: "assets/img/association/mur/tags/tag-nosleep.webp", x: "calc(50% + 140px)", bottom: 14, w: 140, rot: 3, bp: "desktop" },
    { type: "tag", src: "assets/img/association/mur/tags/tag-tnd-big-320.webp", right: 30, bottom: 0, w: 110, rot: -5, op: 0.24, bp: "mobile" },
    // Sous la 3e affiche, quelle que soit la hauteur de son flyer (au plus 240 unités : association.css)
    GAINE.boite({ top: 500 }, "large"),
    GAINE.prise({ bottom: 20 }),
    GAINE.prise({ bottom: 90 }, "mobile")
  ],
  // Le collectif : tag au-dessus de la photo ; sous la photo, deux photos de soirée et des tags ; au
  // pied du texte, l'étagère du matériel lumière (ancrée en bas, et seulement quand le texte est à
  // côté de la photo : sur tablette, il passe dessous).
  collectif: [
    { type: "trace", right: 110, top: 10, w: 130, h: 150, bp: "large" },
    { type: "tag", src: "assets/img/association/mur/tags/tag-25tnd.webp", x: 24, top: 20, w: 120, rot: -6, op: 0.3, bp: "desktop" },
    { type: "photo", src: "assets/img/association/mur/photos/soiree1.webp", x: 120, bottom: 20, w: 300, rot: -3, attache: "scotch", bp: "large" },
    { type: "photo", src: "assets/img/association/mur/photos/stack.webp", x: 450, bottom: 40, w: 95, rot: 4, attache: "diagonale", bp: "large" },
    { type: "tag", src: "assets/img/association/mur/tags/tag-tnd-white.webp", x: 600, bottom: 130, w: 80, rot: -8, op: 0.22, bp: "large" },
    { type: "objet", ref: "tapes", x: 600, bottom: 20, w: 100, bp: "large" },
    { type: "objet", ref: "sheet", x: 720, bottom: 26, w: 80, bp: "large" },
    { type: "objet", ref: "shelf", right: 90, bottom: 0, w: 480, bp: "large" },
    { type: "objet", ref: "case", right: 320, bottom: 32, w: 220, bp: "large" },
    { type: "objet", ref: "caseT", right: 170, bottom: 32, w: 130, bp: "large" },
    { type: "objet", ref: "phones", right: 70, bottom: 50, w: 80, bp: "large" },
    { type: "texte", texte: "TND6TEM · LIGHT", x: "calc(100% - 500px)", bottom: 80, taille: 15, bp: "large" },
    { type: "texte", texte: "CÂBLES", x: "calc(100% - 280px)", bottom: 106, taille: 13, bp: "large" },
    { type: "texte", texte: "XLR", x: "calc(100% - 280px)", bottom: 88, taille: 13, bp: "large" },
    GAINE.boite({ top: 540 }, "large")
  ],
  // Le crew : le bas de section est ancré en bas (bottom), il suit le nombre de rangées d'affiches.
  // À gauche l'extincteur et sa plaque, l'étagère (caisse, flight case DMX, gaffer) ; à droite la barre
  // de truss et ses trois projecteurs, le truss vertical sur son pied.
  crew: [
    // Les affiches occupent toute la largeur : les photos sont entre l'en-tête et la première rangée
    { type: "photo", src: "assets/img/association/mur/photos/platines.webp", x: -30, top: 190, w: 150, rot: 4, bp: "large" },
    { type: "photo", src: "assets/img/association/mur/photos/enceinte-accrochee.webp", right: 100, top: 160, w: 100, rot: 3, bp: "large" },
    { type: "objet", ref: "cee", x: 50, bottom: 340, w: 70, bp: "large" },
    { type: "texte", texte: "EXTINCT.", cadre: true, x: 60, bottom: 266, taille: 10, bp: "large" },
    { type: "objet", ref: "ext", x: 72, bottom: 92, w: 60, bp: "large" },
    { type: "objet", ref: "shelf", x: 190, bottom: 15, w: 420, bp: "desktop" },
    { type: "objet", ref: "crate", x: 210, bottom: 61, w: 120, bp: "desktop" },
    { type: "objet", ref: "case", x: 350, bottom: 52, w: 160, bp: "desktop" },
    { type: "objet", ref: "tapes", x: 520, bottom: 73, w: 80, bp: "desktop" },
    { type: "texte", texte: "TND6TEM · DMX", x: 382, bottom: 79, taille: 11, bp: "desktop" },
    { type: "objet", ref: "truss", right: 350, bottom: -10, w: 40, rot: 90, bp: "large" },
    { type: "objet", ref: "par", right: 472, bottom: 37, w: 68, bp: "large" },
    { type: "objet", ref: "par", right: 342, bottom: 37, w: 68, bp: "large" },
    { type: "objet", ref: "par", right: 212, bottom: 37, w: 68, bp: "large" },
    { type: "objet", ref: "truss", right: 94, bottom: 80, w: 48, bp: "large" },
    { type: "goulotte", right: 116, bottom: 30, h: 92, rot: 90, bp: "large" },
    { type: "objet", ref: "ext", x: 20, bottom: 20, w: 44, bp: "mobile" },
    { type: "objet", ref: "truss", right: 30, bottom: 0, w: 26, bp: "mobile" },
    GAINE.inter({ top: 220 }),
    GAINE.boite({ bottom: 150 }),
    GAINE.boite({ top: 80 }, "mobile")
  ],
  // L'histoire : en haut à droite (à côté de l'introduction, au-dessus du deuxième chapitre), le plan de
  // la structure anneau et une photo de soirée ; en bas à droite, à côté de « La suite se colle
  // par-dessus. », le tag « sound system ». Entre les chapitres : decor.chapitres, ci-dessous.
  histoire: [
    { type: "plan", ref: "plan-structure-anneau", right: 110, top: 270, w: 258, rot: -1.5, bp: "xl" },
    { type: "photo", src: "assets/img/association/mur/photos/soiree2.webp", x: 600, top: 380, w: 150, rot: -4, attache: "scotch", op: 0.75, bp: "xl" },
    { type: "tag", src: "assets/img/association/mur/tags/tag-soundsys.webp", right: 130, bottom: 40, w: 230, rot: 2, op: 0.28, bp: "desktop" },
    // Téléphone : à droite de « La suite se colle par-dessus. »
    { type: "tag", src: "assets/img/association/mur/tags/tag-67.webp", right: 16, bottom: 36, w: 46, rot: 6, op: 0.3, bp: "mobile" },
    GAINE.prise({ top: 440 }),
    GAINE.boite({ bottom: 230 }, "large"),
    GAINE.prise({ top: 260 }, "mobile"),
    GAINE.boite({ bottom: 220 }, "mobile")
  ],
  // Les chapitres de l'histoire, à partir du deuxième, en boucle (rendu : renderChapitres, mur.js) :
  // posés en face du chapitre, dans la colonne que le zigzag laisse libre (1280 px et plus). Écrits pour
  // un chapitre à gauche : x / right depuis les bords de la liste des chapitres, top depuis le haut du
  // chapitre (son année géante) ; retournés pour un chapitre à droite. Ils restent dans le haut du
  // chapitre (au-dessous du précédent, au-dessus du suivant) et loin du centre, où passe le trait.
  // Sur téléphone (chapitres empilés, 70 px entre eux) : dans l'espace entre deux chapitres, du côté
  // où ne passe pas le trait, ou à côté de l'année géante, du côté où elle laisse le mur libre.
  chapitres: [
    // En face d'un chapitre à droite (II) : la pièce ICE BOILER, sous le chapitre précédent ; sur
    // téléphone, une photo de soirée entre les deux chapitres, du côté où ne passe pas le trait
    [
      { type: "tag", src: "assets/img/association/mur/tags/iceboiler.webp", right: 0, top: 104, w: 300, rot: -3, op: 0.3, bp: "xl" },
      { type: "photo", src: "assets/img/association/mur/photos/soiree2.webp", x: 4, top: -60, w: 70, rot: -3, attache: "scotch", op: 0.75, bp: "mobile" }
    ],
    // En face d'un chapitre à gauche (III) : deux photos backstage (les plus claires : une photo sombre ne
    // montrerait que son cadre, surtout avec quatre scotchs)
    [
      { type: "photo", src: "assets/img/association/mur/photos/structure.webp", right: 30, top: 138, w: 118, rot: 4, attache: "quatre-scotchs", op: 0.75, bp: "xl" },
      { type: "photo", src: "assets/img/association/mur/photos/rig.webp", x: "calc(50% + 210px)", top: 130, w: 100, rot: -3, attache: "punaise", op: 0.75, bp: "xl" },
      { type: "tag", src: "assets/img/association/mur/tags/tag-free.webp", right: 8, top: 10, w: 110, rot: -4, op: 0.3, bp: "mobile" }
    ],
    // En face d'un chapitre à droite (IV) : la régie
    [
      { type: "photo", src: "assets/img/association/mur/photos/regie.webp", right: 420, top: 200, w: 130, rot: 4, attache: "punaise", op: 0.75, bp: "xl" },
      { type: "tag", src: "assets/img/association/mur/tags/tag-nosleep.webp", right: 10, top: 8, w: 96, rot: 3, op: 0.3, bp: "mobile" }
    ]
  ],
  // Ce qu'on fait : en haut à droite, à côté du titre et au-dessus des cartes, le tag TND67 (en couleur,
  // comme dans la maquette) et le plan du portique des stacks
  actions: [
    { type: "tag", src: "assets/img/association/tag-tnd.webp", right: 70, top: 22, w: 250, rot: -8, op: 0.92, bp: "large" },
    // Tablette (cartes en une colonne à gauche) : plus petit, dans la marge droite
    { type: "tag", src: "assets/img/association/tag-tnd.webp", right: 16, top: 10, w: 170, rot: -8, op: 0.92, bp: "tablette" },
    { type: "tag", src: "assets/img/association/tag-tnd.webp", right: 8, top: 4, w: 104, rot: -8, op: 0.92, bp: "mobile" },
    { type: "plan", ref: "plan-portique-stacks", right: 340, top: 4, w: 170, rot: -1, op: 0.45, bp: "xl" },
    GAINE.boite({ top: 180 }, "mobile")
  ],
  // Rejoindre : le sol du local, sous les cartes. Tout est posé sur le sol (bottom 18 = haut du double
  // trait, --as-sol) ou sur un autre objet ; la section laisse de la hauteur au-dessus de l'affichette
  // (association.css) pour que rien ne monte derrière les cartes. Deux groupes :
  // - à gauche (depuis le bord gauche, 1024 px et plus ; les stacks dès la tablette) : deux stacks
  //   (sub + top), le flight case « SUB L » et le rack « FRAGILE » dessus ; au-dessus, le tag « tekno
  //   never dies » et une photo de la salle vide ;
  // - contre l'affichette (depuis son bord gauche : avantAffichette, 1280 px et plus) : deux caisses et
  //   un touret de câble, le tag « TND6TEM » ; à droite de l'affichette, l'échelle contre le mur.
  rejoindre: [
    { type: "objet", ref: "sub", x: 50, bottom: 18, w: 170, bp: "desktop" },
    { type: "objet", ref: "sub", x: 225, bottom: 18, w: 170, bp: "desktop" },
    { type: "objet", ref: "top", x: 80, bottom: 205, w: 110, bp: "desktop" },
    { type: "objet", ref: "top", x: 255, bottom: 205, w: 110, bp: "desktop" },
    { type: "tag", src: "assets/img/association/mur/tags/tag-tnd-long.webp", x: 70, top: 6, w: 270, rot: 2, op: 0.28, bp: "large" },
    { type: "objet", ref: "cable", x: 380, bottom: 10, w: 70, bp: "large" },
    { type: "objet", ref: "case", x: 430, bottom: 18, w: 200, bp: "large" },
    { type: "texte", texte: "TND6TEM · SUB L", x: 454, bottom: 33, taille: 13, bp: "large" },
    { type: "objet", ref: "caseT", x: 466, bottom: 145, w: 118, bp: "large" },
    { type: "texte", texte: "RACK 02", x: 488, bottom: 199, taille: 12, bp: "large" },
    { type: "texte", texte: "FRAGILE", x: 488, bottom: 181, taille: 12, bp: "large" },
    { type: "photo", src: "assets/img/association/mur/photos/salle-vide-1.webp", x: 470, top: 16, w: 120, rot: 3, attache: "punaise", op: 0.75, bp: "large" },
    { type: "objet", ref: "cable", right: avantAffichette(140), bottom: 10, w: 100, rot: 180, bp: "xl" },
    { type: "objet", ref: "crate", right: avantAffichette(30), bottom: 18, w: 120, bp: "xl" },
    { type: "objet", ref: "crate", right: avantAffichette(24), bottom: 95, w: 120, rot: -2, bp: "xl" },
    { type: "objet", ref: "stack", right: avantAffichette(36), bottom: 170, w: 100, bp: "xl" },
    { type: "tag", src: "assets/img/association/mur/tags/tag-tnd6tem.webp", right: avantAffichette(10), top: 40, w: 150, rot: -4, op: 0.28, bp: "xl" },
    { type: "objet", ref: "ladder", right: 66, bottom: 18, w: 84, bp: "xl" },
    // Téléphone : un stack contre l'affichette (220 px + 8 px de marge, association.css), à 8 px de son
    // bord gauche ; sur les écrans les plus étroits, il passe en partie hors du mur plutôt que derrière elle
    { type: "objet", ref: "sub", right: "calc(var(--as-marge) + 236px)", bottom: 14, w: 104, bp: "mobile" },
    { type: "objet", ref: "top", right: "calc(var(--as-marge) + 253px)", bottom: 130, w: 70, bp: "mobile" },
    GAINE.prise({ bottom: 80 }),
    GAINE.prise({ bottom: 70 }, "mobile")
  ]
};
