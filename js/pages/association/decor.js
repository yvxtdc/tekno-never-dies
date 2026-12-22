/**
 * Page L'association : le décor du mur, en données seulement (rendu : mur.js ; mode d'emploi :
 * docs/association.md). Une entrée par section, du nom de son calque <div class="as-mur" data-mur="…">.
 *
 * Un élément :
 *   type     'objet' (symbole du sprite, trait violet) | 'plan' (plan 3D du sprite, trait lavande)
 *            | 'photo' (emplacement d'une photo du mur, ci-dessous) | 'tag' | 'trace' (reste d'une affiche arrachée : coins de
 *            papier sous leur scotch, lambeaux déchirés) | 'goulotte' (gaine électrique verticale, 7 px de
 *            large) | 'texte' (marquage au trait : plaque ; jamais traduit)
 *   ref      objet ou plan : identifiant du symbole dans assets/img/association/mur/sprite-mur.svg
 *   src      photo ou tag : chemin complet depuis la racine du site
 *            (ex. 'assets/img/association/mur/photos/anneau.webp' : npm run validate le reconnaît)
 *   srcset   tag agrandi (facultatif) : le fichier à la taille d'affichage et celui au double, pour les
 *            écrans haute densité ; w sert alors d'attribut sizes (en px ou en vw, pas en %)
 *   etiquette objet 'case' ou 'caseT' : l'inscription de sa plaque (« \n » : deux lignes), centrée à
 *            une taille qui tient (mur.js, PLAQUES ; jamais traduite)
 *   plein    objet posé sur la gaine : fond plein qui la cache (GAINE ci-dessous)
 *   x        depuis la gauche de la section, en px (nombre) ou en % (texte) ; ou right, depuis la droite
 *   top      depuis le haut de la section, en px ; ou bottom, depuis le bas (l'élément suit le bas de
 *            la section quand elle grandit)
 *   w        largeur en px (la hauteur suit les proportions) ; inutile pour une goulotte
 *   h        trace et goulotte seulement : hauteur en px
 *   texte    texte seulement : l'inscription ; taille (px, facultatif) ; cadre: true pour une plaque
 *   rot      rotation en degrés (facultatif)
 *   op       opacité (facultatif ; par défaut objet .58, plan .52, photo .55, tag .32)
 *   bp       'desktop' (plus de 760 px) | 'large' (1024 px et plus : place qu'occupe le texte sur
 *            tablette) | 'xl' (1280 px et plus) | 'tablette' (761 à 1023 px) | 'moyen' (761 à 1279 px :
 *            là où le décor 'xl' manque) | 'mobile' (760 px et moins) | 'all' (par défaut)
 *   attache  photo : 'scotch' | 'punaise' | 'deux-punaises' | 'diagonale' | 'quatre-scotchs' | null
 *            (quatre scotchs : remplacés par la diagonale sur une photo sombre, mur.js)
 *
 * Un emplacement photo : { type: 'photo', slot: true, orientation, w, x | right, top | bottom, rot, attache,
 * bp } ; il reçoit une photo du manifeste js/pages/association/mur-photos.js (généré par
 * npm run mur-photos à partir de media-sources/association-mur/), répartie par mur.js :
 *   orientation 'paysage' (cadre 4/3) | 'portrait' (cadre 3/4) | 'any' (cadre carré, toute photo) : la
 *            hauteur du cadre ne dépend que de l'emplacement, jamais de la photo (la photo est recadrée)
 *   photo    facultatif : id d'une photo du manifeste (ex. 'image12'), épinglée à cet emplacement
 *   sizes    facultatif : largeur d'affichage pour le navigateur quand w n'est pas un nombre (ex. u(70))
 * Plus d'emplacements que de photos : ceux qui restent vides ne s'affichent pas.
 *
 * Règles (docs/association.md, « Règles du décor ») : aucun élément ne passe sous un texte ; aucun trait
 * (gaine, câble, trait de l'histoire) ne traverse un objet ; aucun objet ne flotte sans attache (clou,
 * crochet, sol, étagère) ; aucune inscription ne déborde de son support ; rien ne sort de l'écran sur
 * téléphone. Vérifier à l'œil en 1440, 1280, 1024, 768, 390 et 360 px.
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

// Colonne du texte (1440 px au plus, centrée, marges de la page) : n px depuis son bord gauche (x) ou
// droit (right). Le décor placé ainsi suit les textes de 1280 px à 1920 px et au-delà.
const colonne = (n) => `calc(max(0px, (100% - 1440px) / 2) + var(--as-marge) + ${n}px)`;

// Posés sur la gaine : un fond plein (plein) la cache derrière eux
const GAINE = {
  boite: (pos, bp = "desktop") => ({ type: "objet", ref: "jbox", plein: true, bp, ...(bp === "mobile" ? { right: -2, w: 22 } : { right: 21, w: 46 }), ...pos }),
  prise: (pos, bp = "desktop") => ({ type: "objet", ref: "outlet", plein: true, bp, ...(bp === "mobile" ? { right: -4, w: 26 } : { right: 14, w: 60 }), ...pos }),
  inter: (pos, bp = "desktop") => ({ type: "objet", ref: "switch", plein: true, bp, ...(bp === "mobile" ? { right: -2, w: 22 } : { right: 21, w: 46 }), ...pos })
};

// Tag ICE BOILER, la vraie pièce relevée sur la bâche : un fichier à la taille d'affichage, un au double
const ICEBOILER = {
  src: "assets/img/association/mur/tags/iceboiler-600.webp",
  srcset: "assets/img/association/mur/tags/iceboiler-600.webp 600w, assets/img/association/mur/tags/iceboiler-1200.webp 1200w"
};

// Photos du mur : false = même répartition à chaque chargement (contrôles, captures) ; true = répartition
// tirée au hasard à chaque visite, pour que les photos en trop (plus de photos que d'emplacements) soient
// vues aussi. Les photos épinglées (photo: 'id') ne bougent pas.
export const ROTATION = false;

export const decor = {
  // Haut de page. Le titre et le texte sont en bas de la section (sa hauteur suit l'écran) : ce qui est
  // près d'eux est ancré en bas (bottom) ; ce qui entoure le logo est dans le repère de la scène (scene, u),
  // dans les vides laissés par les affiches : à gauche le tableau électrique et la photo de l'anneau, à
  // droite la photo du booth et l'horloge. Le câble du projecteur (association.html) longe le plafond
  // jusqu'à la boîte du haut de la gaine.
  hero: [
    // Tableau électrique, et sa goulotte qui monte au plafond
    // À gauche, entre le texte vertical et les affiches : de la place seulement à partir de 1280 px
    { type: "objet", ref: "fuse", x: scene(-676), top: u(200), w: u(62), bp: "xl" },
    { type: "goulotte", x: scene(-648), top: 78, h: `calc(202 * var(--as-u) - 78px)`, bp: "xl" },
    { type: "objet", ref: "clock", x: scene(515), top: u(300), w: u(90), bp: "desktop" },
    { type: "objet", ref: "drape", right: 80, bottom: 231, w: 200, bp: "xl" },
    { type: "objet", ref: "cee", right: 90, bottom: 0, w: 70, bp: "large" },
    { type: "objet", ref: "stick", x: 40, bottom: 36, w: 44, bp: "desktop" },
    { type: "photo", slot: true, orientation: "portrait", x: scene(-680), top: u(440), w: u(70), sizes: "70px", rot: -3, attache: "scotch", bp: "xl" },
        // 1024 px et plus : en dessous, la scène est trop basse, la photo toucherait le câble du plafond
    { type: "photo", slot: true, orientation: "portrait", x: scene(500), top: u(140), w: u(100), sizes: "100px", rot: 4, attache: "punaise", bp: "large" },
    { type: "tag", src: "assets/img/association/mur/tags/tag-67.webp", x: "calc(50% - 120px)", bottom: 2, w: 80, rot: 6, op: 0.34, bp: "desktop" },
    { type: "tag", src: "assets/img/association/mur/tags/tag-nosleep.webp", x: "calc(50% + 140px)", bottom: 4, w: 156, rot: 3, bp: "desktop" },
    { type: "tag", src: "assets/img/association/mur/tags/tag-tnd-big-320.webp", right: 30, bottom: 0, w: 120, rot: -5, bp: "mobile" },
    // La boîte où arrive le câble du projecteur, en haut de la gaine
    GAINE.boite({ top: 84 }),
    GAINE.boite({ top: 64 }, "mobile"),
    // Sous la 3e affiche, quelle que soit la hauteur de son flyer (au plus 240 unités : association.css)
    GAINE.boite({ top: 500 }, "large"),
    GAINE.prise({ bottom: 20 }),
    GAINE.prise({ bottom: 90 }, "mobile")
  ],
  // Le collectif : en haut à droite, le reste d'une affiche arrachée ; sous la photo, deux photos de
  // soirée (une seule sous 1280 px, la gaffer aussi : sinon elles touchent la caisse) et le tag 25 TND ;
  // au pied du texte, une étagère large et basse (caisse « LIGHT », caisse
  // de câbles, casque au clou), seulement quand le texte est à côté de la photo (1024 px et plus).
  collectif: [
    { type: "trace", right: 110, top: 10, w: 120, h: 140, rot: 3, bp: "large" },
    { type: "tag", src: "assets/img/association/mur/tags/tag-25tnd.webp", x: 24, top: 20, w: 140, rot: -6, bp: "desktop" },
    { type: "photo", slot: true, orientation: "paysage", x: colonne(470), top: 22, w: 120, rot: -2, attache: "scotch", bp: "xl" },
    { type: "photo", slot: true, orientation: "portrait", right: 262, top: 18, w: 92, rot: 3, attache: "punaise", bp: "xl" },
    { type: "photo", slot: true, orientation: "paysage", x: 110, bottom: 26, w: 250, rot: -3, attache: "scotch", bp: "large" },
    { type: "photo", slot: true, orientation: "portrait", x: 400, bottom: 34, w: 104, rot: 4, attache: "diagonale", bp: "xl" },
    { type: "objet", ref: "tapes", x: 560, bottom: 30, w: 96, bp: "xl" },
    { type: "objet", ref: "shelf", right: 60, bottom: 2, w: 560, bp: "large" },
    { type: "objet", ref: "case", right: 360, bottom: 34, w: 200, etiquette: "TND6TEM · LIGHT", bp: "large" },
    { type: "objet", ref: "caseT", right: 220, bottom: 34, w: 104, etiquette: "CÂBLES\nXLR", bp: "large" },
    { type: "objet", ref: "phones", right: 100, bottom: 60, w: 76, bp: "large" },
    GAINE.boite({ top: 540 }, "large")
  ],
  // Le crew : le bas de section est ancré en bas (bottom), il suit le nombre de rangées d'affiches.
  // À gauche l'extincteur et sa plaque, l'étagère (caisse, flight case DMX, gaffer) ; à droite la barre
  // de truss et ses trois projecteurs, tenue par le truss vertical sur son pied.
  crew: [
    // Les affiches occupent toute la largeur : les photos sont entre l'en-tête et la première rangée
    { type: "photo", slot: true, orientation: "paysage", x: -30, top: 176, w: 136, rot: 4, attache: "scotch", bp: "large" },
    { type: "photo", slot: true, orientation: "portrait", right: 100, top: 160, w: 100, rot: 3, attache: "punaise", bp: "large" },
    // Sous le titre (quelle que soit sa langue) et au-dessus de la barre lumineuse
    { type: "photo", slot: true, orientation: "paysage", x: colonne(400), top: 166, w: 92, rot: -3, attache: "scotch", bp: "xl" },
    // Téléphone : sous les affiches, entre l'extincteur et le truss
    { type: "photo", slot: true, orientation: "any", x: 118, bottom: 26, w: 100, rot: 2, attache: "scotch", bp: "mobile" },
    { type: "objet", ref: "cee", x: 50, bottom: 340, w: 70, bp: "large" },
    { type: "texte", texte: "EXTINCT.", cadre: true, x: 60, bottom: 266, taille: 10, bp: "large" },
    { type: "objet", ref: "ext", x: 72, bottom: 92, w: 60, bp: "large" },
    { type: "objet", ref: "shelf", x: 190, bottom: 15, w: 376, bp: "desktop" },
    { type: "objet", ref: "crate", x: 204, bottom: 44, w: 110, bp: "desktop" },
    { type: "objet", ref: "case", x: 326, bottom: 44, w: 150, etiquette: "TND6TEM · DMX", bp: "desktop" },
    { type: "objet", ref: "tapes", x: 486, bottom: 73, w: 70, bp: "desktop" },
    // Barre horizontale (truss tourné : 300 px de long, de right 140 à right 440, entre 120 et 160 px du
    // bas) : son bout droit est tenu par le truss vertical (right 94 à 142, hors des affiches), posé sur
    // son pied ; les trois projecteurs pendent sous la barre, le dernier à l'écart du pied
    { type: "objet", ref: "truss", right: 270, bottom: -10, w: 40, rot: 90, bp: "large" },
    { type: "objet", ref: "par", right: 384, bottom: 37, w: 68, bp: "large" },
    { type: "objet", ref: "par", right: 284, bottom: 37, w: 68, bp: "large" },
    { type: "objet", ref: "par", right: 184, bottom: 37, w: 68, bp: "large" },
    { type: "objet", ref: "truss", right: 94, bottom: 80, w: 48, bp: "large" },
    { type: "goulotte", right: 116, bottom: 30, h: 92, rot: 90, bp: "large" },
    { type: "objet", ref: "ext", x: 20, bottom: 20, w: 44, bp: "mobile" },
    { type: "objet", ref: "truss", right: 30, bottom: 0, w: 26, bp: "mobile" },
    GAINE.inter({ top: 220 }),
    GAINE.boite({ bottom: 150 }),
    GAINE.boite({ top: 80 }, "mobile")
  ],
  // L'histoire, à partir de 1280 px (en dessous, les chapitres descendent en escalier : décor allégé).
  // Trois plans de même taille (400 px environ, opacité .45), chacun près du chapitre dont il parle, et
  // le tag ICE BOILER : ils sont posés avec les chapitres (decor.chapitres, ci-dessous) pour les suivre
  // quand l'introduction change de hauteur. Ici : le pass CREW au clou, à droite de l'introduction.
  histoire: [
    { type: "objet", ref: "pass", x: colonne(600), top: 250, w: 74, bp: "xl" },
    // Sous le pass, entre l'introduction et le plan de l'anneau, au-dessus du départ du trait
    { type: "photo", slot: true, orientation: "any", x: colonne(480), top: 350, w: 112, rot: -2, attache: "scotch", bp: "xl" },
    // Tablette et petit ordinateur (761 à 1279 px) : le tag « sound system » en bas à gauche, à côté du
    // dernier chapitre
    { type: "tag", src: "assets/img/association/mur/tags/tag-soundsys.webp", x: 40, bottom: 30, w: 240, rot: 2, bp: "moyen" },
    GAINE.prise({ top: 440 }),
    GAINE.boite({ bottom: 230 }, "large"),
    GAINE.prise({ top: 260 }, "mobile"),
    GAINE.boite({ bottom: 220 }, "mobile")
  ],
  // Les chapitres de l'histoire, à partir du deuxième, en boucle (rendu : renderChapitres, mur.js).
  // Écrits pour un chapitre à gauche : x / right depuis les bords de la liste des chapitres, top depuis le
  // haut du chapitre (son année géante) ; retournés pour un chapitre à droite (x ↔ right). Ils restent
  // hors du trait. Un chapitre de plus reprend la liste au début : vérifier alors sa place.
  // Sur téléphone (chapitres empilés, 70 px entre eux, chaque vide traversé par le trait) : presque rien.
  chapitres: [
    // Chapitre II (2024, l'association est créée, le collectif s'équipe), à droite :
    // - au-dessus de lui, du même côté (x, retourné : à droite), le plan de la structure anneau ;
    // - en face (right, retourné : à gauche), sous le chapitre I, le tag ICE BOILER, juste avant le
    //   chapitre III (2025, la première ICE BOILER) ;
    // - sur téléphone, une photo de soirée entre les deux chapitres, du côté où ne passe pas le trait.
    [
      { type: "plan", ref: "plan-structure-anneau", x: 20, top: -350, w: 400, rot: -1.5, op: 0.45, bp: "xl" },
      { type: "tag", ...ICEBOILER, right: 0, top: 70, w: 400, rot: -3, op: 0.29, bp: "xl" },
      { type: "photo", slot: true, orientation: "paysage", x: 4, top: -60, w: 70, rot: -3, attache: "scotch", bp: "mobile" },
      // En face (retourné : à gauche), sous le chapitre I et à gauche du trait, une photo de la salle
      { type: "photo", slot: true, orientation: "portrait", right: 494, top: 155, w: 100, rot: -3, attache: "punaise", bp: "xl" }
    ],
    // Chapitre III (2025), à gauche : en face, sous le chapitre II et hors du trait, le plan du portique
    [
      // 370 px en 1440, 380 au-delà ; plus étroit en dessous, pour rester à droite du trait qui arrive sur la feuille
      { type: "plan", ref: "plan-portique-stacks", right: 10, top: 36, w: "calc(min(380px, 50vw - 350px))", rot: -1, op: 0.45, bp: "xl" },
      // Entre la feuille et le plan, à l'écart du trait qui descend de la feuille
      { type: "photo", slot: true, orientation: "portrait", right: 404, top: 180, w: 100, rot: 3, attache: "scotch", bp: "xl" },
      // Téléphone : au-dessus du chapitre III, à droite du trait, sous le tampon du chapitre II
      { type: "photo", slot: true, orientation: "any", right: 4, top: -52, w: 66, rot: 3, attache: "punaise", bp: "mobile" }
      // Sur téléphone, rien : à côté de l'année, un élément toucherait la flèche qui arrive sur la feuille
    ],
    // Chapitre IV (2026), à droite : en face, sous les flyers du chapitre précédent et hors du trait, le
    // plan de salle d'ICE BOILER et une photo du montage
    [
      { type: "plan", ref: "plan-salle", right: 14, top: 134, w: 400, rot: 1, op: 0.45, bp: "xl" },
      { type: "photo", slot: true, orientation: "any", right: 452, top: 160, w: 104, rot: 4, attache: "quatre-scotchs", bp: "xl" },
      // Téléphone (retourné : à droite) : au-dessus du chapitre IV, à droite du trait, sous les flyers
      { type: "photo", slot: true, orientation: "portrait", x: 4, top: -86, w: 70, rot: 3, attache: "scotch", bp: "mobile" }
      // Sur téléphone, rien : le décor y est aussi retourné, il tomberait sous l'année géante
    ]
  ],
  // Ce qu'on fait : en haut à droite, à côté du titre et au-dessus des cartes, le tag TND67 (en couleur,
  // comme dans la maquette)
  actions: [
    { type: "tag", src: "assets/img/association/tag-tnd.webp", right: 70, top: 22, w: 250, rot: -8, op: 0.92, bp: "large" },
    // Après le titre (le plus long : « Was wir machen. ») et avant le tag
    { type: "photo", slot: true, orientation: "any", x: colonne(752), top: 34, w: 96, rot: 3, attache: "deux-punaises", bp: "xl" },
    // Tablette (cartes en une colonne à gauche) : plus petit, dans la marge droite
    { type: "tag", src: "assets/img/association/tag-tnd.webp", right: 16, top: 10, w: 170, rot: -8, op: 0.92, bp: "tablette" },
    { type: "tag", src: "assets/img/association/tag-tnd.webp", right: 8, top: 4, w: 104, rot: -8, op: 0.92, bp: "mobile" },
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
    { type: "tag", src: "assets/img/association/mur/tags/tag-tnd-long.webp", x: 70, top: 6, w: 290, rot: 2, bp: "large" },
    { type: "objet", ref: "cable", x: 380, bottom: 10, w: 70, bp: "large" },
    { type: "objet", ref: "case", x: 430, bottom: 18, w: 200, etiquette: "TND6TEM · SUB L", bp: "large" },
    { type: "objet", ref: "caseT", x: 466, bottom: 145, w: 118, etiquette: "RACK 02\nFRAGILE", bp: "large" },
    { type: "photo", slot: true, orientation: "paysage", x: 470, top: 16, w: 120, rot: 3, attache: "punaise", bp: "large" },
    // Entre la photo de la salle et le tag TND6TEM, au-dessus du rack
    { type: "photo", slot: true, orientation: "portrait", x: 598, top: 4, w: 76, rot: -3, attache: "scotch", bp: "xl" },
    // Téléphone : au-dessus du stack
    { type: "photo", slot: true, orientation: "any", x: 26, top: 2, w: 48, rot: -3, attache: "punaise", bp: "mobile" },
    // Deux caisses empilées d'aplomb (celle du dessus pleine : elle cache ce qui dépasse de celle du
    // dessous) ; à côté, le touret de câble posé au sol, son câble qui file vers la gauche
    { type: "objet", ref: "crate", right: avantAffichette(30), bottom: 18, w: 120, bp: "xl" },
    { type: "objet", ref: "crate", right: avantAffichette(30), bottom: 95, w: 120, plein: true, bp: "xl" },
    { type: "objet", ref: "stack", right: avantAffichette(166), bottom: 18, w: 96, bp: "xl" },
    { type: "objet", ref: "cable", right: avantAffichette(256), bottom: 10, w: 100, rot: 180, bp: "xl" },
    { type: "tag", src: "assets/img/association/mur/tags/tag-tnd6tem.webp", right: avantAffichette(10), top: 40, w: 170, rot: -4, bp: "xl" },
    { type: "objet", ref: "ladder", right: 66, bottom: 18, w: 84, bp: "xl" },
    // Téléphone : un stack contre l'affichette (220 px + 8 px de marge, association.css), à 8 px de son
    // bord gauche ; sur les écrans les plus étroits, il passe en partie hors du mur plutôt que derrière elle
    { type: "objet", ref: "sub", right: "calc(var(--as-marge) + 236px)", bottom: 14, w: 104, bp: "mobile" },
    { type: "objet", ref: "top", right: "calc(var(--as-marge) + 253px)", bottom: 130, w: 70, bp: "mobile" },
    GAINE.prise({ bottom: 80 }),
    GAINE.prise({ bottom: 70 }, "mobile")
  ]
};
