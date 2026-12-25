# Page L'association : mode d'emploi

La page `association.html` (« Affichage sauvage ») est un mur de local : des parpaings, une gaine électrique,
du matériel au trait, des photos scotchées, des tags et des affiches collées. Ce document dit **où changer
quoi**. Le brief, les maquettes et les scripts qui ont produit les images sont dans `docs/association-v3/`.

| Je veux… | Où | Mise en ligne |
|---|---|---|
| Ajouter, retirer ou modifier un membre du crew | CMS → **Équipe** | CMS → **Mettre en ligne** |
| Modifier une étape clé (chapitres I, II…) | CMS → **Notre histoire** (+ **Traductions**) | CMS → **Mettre en ligne** |
| Ajouter une soirée dans l'histoire | rien : une soirée passée du CMS apparaît seule | CMS → **Mettre en ligne** |
| Rédiger le titre d'une année ou la phrase d'une soirée | `js/pages/association/histoire.js` (+ `de.js`, `en.js`) | commit, PR vers `main` |
| Ajouter ou retirer une photo du mur | `media-sources/association-mur/` puis `npm run mur-photos` (« Photos du mur ») | commit, PR vers `main` |
| Ajouter un emplacement photo, un tag ou un objet sur le mur | `js/pages/association/decor.js` | commit, PR vers `main` |
| Régénérer un visuel (logo bombé, photo riso, tag…) | `docs/association-v3/outils/` | commit, PR vers `main` |

Les fichiers `js/data/*.js` (équipe, soirées, étapes clés) sont **écrits par le CMS** : ne jamais les modifier
à la main (voir `CLAUDE.md` § 2).

## Les fichiers

| Fichier | Rôle |
|---|---|
| `association.html` | Les sections dans l'ordre : haut de page, 01 Le collectif, 02 Le crew, 03 L'histoire, 04 Ce qu'on fait, Rejoindre. Chaque section porte son calque de décor `<div class="as-mur" data-mur="…">`. |
| `css/components/association.css` | Le mur, les sections, l'histoire, les cartes, l'affichette, le sol. |
| `css/components/affiche.css`, `js/components/affiche.js` | L'affiche de rue d'un membre du crew (photo du CMS vieillie en CSS). |
| `js/pages/association.js` | Remplit la page : affiches des soirées du haut de page, crew, histoire, décor. |
| `js/pages/association/decor.js` | **Le décor du mur, en données seulement.** |
| `js/pages/association/mur.js` | Rendu du décor et répartition des photos du mur (à ne pas modifier pour ajouter un élément). |
| `js/pages/association/mur-photos.js` | **Généré** par `tools/mur-photos.mjs` : manifeste des photos du mur. Ne pas le modifier. |
| `tools/mur-photos.mjs` | Prépare les photos du mur (WebP sans métadonnées, manifeste ; il faut `sharp`, donc `npm install`) ; `--check` est lancé par `npm run validate` et, sans les originaux, n'a besoin d'aucune dépendance (le déploiement valide le site sans `npm ci`). |
| `js/pages/association/chapitres.js` | Calcul des chapitres de l'histoire et tracé du trait. |
| `js/pages/association/histoire.js` | Titres et phrases rédigés de l'histoire, par année. |
| `assets/img/association/` | Images de la page : `logo/`, `crew/`, `mur/` (sprite, `photos/`, `tags/`), `collectif/`, `textures/`, `riso/`. |
| `cms/test/association-histoire.test.mjs`, `association-svg.test.mjs` | Tests des chapitres et du sprite (`npm test`). |

## Ajouter ou retirer un membre

Uniquement dans le CMS : **Équipe** (photo, nom, rôle, missions). L'affiche se fait toute seule :

- la photo est vieillie en CSS (voile, teinte violette, plis et colle) : aucune image à préparer ;
- le modèle d'impression (A, B, C) et la déchirure (v1 à v3) suivent le rang du membre, pour que deux
  affiches voisines ne se ressemblent jamais ;
- le **cadrage** de la photo est celui de la carte de l'équipe (**Modifier la mise en page…** → photo) ;
  sans réglage, la photo est centrée un peu au-dessus du milieu (`50% 30%`) ;
- la grille se réorganise avec le nombre de membres (testée jusqu'à 12) ;
- un clic (ou Entrée) ouvre la même fiche que sur le reste du site ; Échap la ferme.

Le nom et le rôle ne sont jamais imprimés sur l'affiche : ils servent au nom accessible et à la fiche.

## L'histoire

La section « Quatre ans, couche après couche. » se construit seule à partir des données du CMS :

1. **Les étapes clés** (CMS → **Notre histoire**) donnent les premiers chapitres (I, II…), dans l'ordre des
   dates :
   - **Précision de la date** : « Mois » affiche « Juin 2023 », « Jour précis » affiche « 4 décembre 2024 »
     et ajoute le tampon `4.12.2024` ; « Année » affiche « 2023 ».
   - **Illustration** « Photo » (avec une photo choisie) : la photo est collée à côté de la feuille. Les
     autres illustrations (« Étincelles », « Logo ») donnent une feuille seule.
   - Titre et texte se traduisent dans CMS → **Traductions**.
2. **Ensuite, un chapitre par année** qui a des soirées passées (ni annulées ni démos) : ses flyers (3 au
   plus), et l'étiquette Dymo « ≈ 250 pers. » quand la fiche de la soirée donne la fréquentation.
   Une nouvelle année apparaît sans rien toucher : titre « Encore une couche », une phrase par soirée
   écrite automatiquement (« Avril, Center Drop à Niederroedern »).
3. **Le titre** compte les années depuis la première étape clé (« Quatre ans » en 2026, « Cinq ans » en
   2027).

### Rédiger une année (titre, phrases)

Dans `js/pages/association/histoire.js`, une entrée par année ; les soirées sont désignées par leur
**adresse** (slug, celle de `evenement-<slug>.html`) :

```js
2027: {
  titre: "La troisième saison",
  soirees: {
    "ice-boiler-v3-2027": "{mois}, ICE BOILER à {ville}, troisième édition"
  }
}
```

`{mois}` (« Novembre ») et `{ville}` (dernière partie du lieu de la soirée) sont remplis par le script.
Une soirée sans phrase garde la phrase automatique.

Chaque titre et chaque phrase est **une clé de traduction** : l'ajouter, texte français exact avec ses
`{…}`, dans `js/i18n/de.js` **et** `js/i18n/en.js`, par exemple
`"La troisième saison": "Die dritte Saison",`. Une phrase sans traduction s'affiche en français sur les
pages allemandes et anglaises.

Ne jamais écrire ici un fait (date, lieu, chiffre) : les faits viennent du CMS.

## Le décor du mur (`decor.js`)

Une liste par section, du nom de son calque : `hero` (haut de page), `collectif`, `crew`, `histoire`,
`chapitres` (en face des chapitres, à partir du deuxième, en boucle), `actions` (Ce qu'on fait) et
`rejoindre`. Un élément = une ligne. Tout le décor est purement visuel (masqué aux lecteurs d'écran, sans
clic ni focus).

### Les champs

| Champ | Valeur |
|---|---|
| `type` | `objet` (dessin au trait du sprite), `plan` (plan 3D du sprite), `photo`, `tag`, `trace` (reste d'une affiche arrachée : coins sous le scotch et lambeaux de papier clair), `goulotte` (gaine verticale), `texte` (inscription au trait, jamais traduite) |
| `ref` | objet ou plan : nom du symbole dans `assets/img/association/mur/sprite-mur.svg` (`sub`, `top`, `case`, `caseT`, `crate`, `ladder`, `truss`, `cable`, `stack`, `clock`, `cee`, `plan-portique-stacks`…) |
| `src` | tag : chemin depuis la racine du site |
| `slot`, `orientation`, `photo`, `sizes` | photo : un emplacement (« Photos du mur », ci-dessous) |
| `srcset` | tag : fichiers à la taille d'affichage et au double (`"…-600.webp 600w, …-1200.webp 1200w"`), pour un grand tag net sur écran haute densité |
| `x` ou `right` | depuis la gauche ou la droite de la section : nombre en px, ou texte CSS (`"calc(50% + 40px)"`) |
| `top` ou `bottom` | depuis le haut ou le bas de la section (un élément en `bottom` suit le bas quand la section grandit) |
| `w` | largeur en px (la hauteur suit les proportions) |
| `h` | trace et goulotte : hauteur |
| `rot` | rotation en degrés |
| `op` | opacité (par défaut : objet .58, plan .52, photo .55, tag .32) |
| `attache` | photo : `scotch`, `punaise`, `deux-punaises`, `diagonale`, `quatre-scotchs` |
| `bp` | largeurs d'écran où l'élément existe (ci-dessous) |
| `etiquette` | objet `case` ou `caseT` : l'inscription de sa plaque (`\n` pour deux lignes), centrée dedans à une taille qui tient (`PLAQUES` dans `mur.js`) |
| `plein` | objet posé sur un autre trait (boîte, prise, interrupteur de la gaine) : fond plein, le trait de dessous ne se voit pas au travers (`GAINE.*` le met déjà) |
| `texte`, `taille`, `cadre` | texte : l'inscription, sa taille en px, `cadre: true` pour une plaque |

### Les seuils `bp`

| `bp` | Affiché | Pourquoi |
|---|---|---|
| `all` (défaut) | partout | petit élément loin de tout texte (prise, boîte de gaine) |
| `desktop` | plus de 760 px | ordinateur et tablette |
| `tablette` | 761 à 1023 px | variante plus petite d'un élément `large`, quand le texte prend toute la largeur |
| `large` | 1024 px et plus | sous 1024 px, le texte et les cartes passent en une colonne et prennent la place |
| `moyen` | 761 à 1279 px | variante d'un élément `xl`, à une place qui existe encore entre 761 et 1279 px |
| `xl` | 1280 px et plus | marges latérales assez larges pour un élément de plus : entre 1024 et 1279 px, il passerait derrière une affiche ou un texte |
| `mobile` | 760 px et moins | téléphone (et ordinateur zoomé à 200 %) : décor allégé, dans les marges |

Un élément qui doit exister partout mais à une autre place s'écrit deux fois : une ligne `desktop` (ou
`large`) et une ligne `mobile`.

### Exemples

```js
// Un emplacement photo en portrait, punaisé, à droite d'une section, seulement sur grand écran
{ type: "photo", slot: true, orientation: "portrait", right: 120, top: 200, w: 100, rot: 3, attache: "punaise", bp: "xl" },

// Un tag en bas à gauche, sur téléphone
{ type: "tag", src: "assets/img/association/mur/tags/tag-67.webp", x: 10, bottom: 30, w: 60, rot: -4, op: 0.34, bp: "mobile" },

// Un sub posé sur le sol de « Rejoindre » (bottom 18 = haut du sol)
{ type: "objet", ref: "sub", x: 50, bottom: 18, w: 170, bp: "desktop" },

// Un flight case et son étiquette (centrée dans la plaque)
{ type: "objet", ref: "caseT", x: 488, bottom: 160, w: 104, etiquette: "RACK 02\nFRAGILE", bp: "large" },
```

Repères utiles déjà définis en tête de `decor.js` :

- `u(n)` et `scene(n)` (haut de page) : positions dans la scène du logo, qui rétrécit avec la fenêtre ;
  un élément placé ainsi suit les affiches des soirées ;
- `avantAffichette(n)` (Rejoindre) : `n` px avant le bord gauche de l'affichette, à toutes les largeurs ;
- `GAINE.boite({ top })`, `GAINE.prise({ bottom })`, `GAINE.inter({ top })` : boîtes, prises et
  interrupteurs centrés sur la gaine (fond plein) ;
- `colonne(n)` (L'histoire) : `n` px depuis le bord de la colonne de contenu (1440 px au plus), pour
  rester aligné sur les chapitres sur un très grand écran ;
- `ICEBOILER` : `src` et `srcset` du grand tag ICE BOILER (600 et 1200 px).

### Les tailles (en 1440 px)

| Élément | Taille | Opacité | Où |
|---|---|---|---|
| Plan anneau | 400 px | .45 | à droite du chapitre II, au-dessus de son année (`decor.chapitres[0]`) |
| Plan portique | 380 px (`min(380px, 50vw - 350px)`, plus étroit vers 1280) | .45 | en face du chapitre III |
| Plan de salle | 400 px | .45 | en face du chapitre IV |
| Tag ICE BOILER | 400 px | .29 | sous le chapitre I (colonne libre, posé depuis le chapitre II) |
| Petits tags | 80 à 290 px | .32 à .34 | un ou deux par section, jamais près d'un texte |
| Pochoir « TND6TEM » (CSS) | `clamp(120px, 16vw, 240px)` | contour .3 | derrière le néon du crew |

Les plans et le tag ICE BOILER ne s'affichent qu'à partir de 1280 px (`xl`), dans les colonnes libres
du zigzag : aucun ne domine les autres (même taille, même opacité). Sur téléphone, ils sont retirés :
entre les chapitres, chaque vide est traversé par le trait.

Plans et ICE BOILER sont en chargement différé (`loading="lazy"`, plans dans le sprite).

### La scène et les très grands écrans

Tout le décor est posé dans une scène centrée de 1720 px au plus (`--as-scene-max` sur `.as-page`) :
`mur.js` place les éléments dans `.as-mur__scene`, et `--as-bord` (la marge de chaque côté) décale la
gaine, le câble du plafond et le texte vertical. Au-delà, seuls les parpaings, la nuit et les lumières
vont jusqu'aux bords. Le site applique en plus son zoom de mise en page (`--zoom`, `css/style.css`) :
la scène ne se resserre donc qu'au-delà d'environ 2870 px d'écran (ou en dézoomant).

### La lampe du haut de page

La lampe (`.as-projecteur`, sa tige `.as-suspente` et le cône `.as-cone`) est hors de `.as-mur`, devant
le logo : son bord lumineux recouvre un peu l'anneau du tag, puis le cône éclaire le tag. Taille :
`--as-lampe-w` (124 unités de scène, abat-jour d'environ 95 px en 1440) ; hauteur du bord :
`--as-lampe-bord`. Le câble (`.as-cable`) reste au plafond.

Les traces (restes d'affiches) sont en papier clair (#ece6f6, texture de colle) à .16 à .2, avec une
tranche claire le long des déchirures : jamais un aplat gris ni un cadre vide.

### Les règles

1. **Rien sous un texte, rien derrière une affiche, une carte, une feuille ou un flyer**, à toutes les
   largeurs. Vérifier en 1920, 1440, 1366, 1280, 1024, 768, 430, 390, 360 et 320 px, en français **et**
   en allemand (textes plus longs), et avec un zoom du navigateur à 200 %. Si un élément gêne à une
   largeur, le réserver à un seuil plus grand (`xl`) plutôt que de le rapetisser jusqu'à l'illisible.
2. Une photo très sombre ne prend pas l'attache `quatre-scotchs` (on ne verrait qu'un cadre noir) : `mur.js`
   la remplace par `diagonale` quand la luminosité du manifeste est sous .3.
3. Images : WebP, pas plus de deux fois la largeur affichée (une photo de 130 px : 260 à 300 px de
   large). `npm run validate` signale une image du dossier qui n'est plus utilisée.
4. Nouveau symbole dans le sprite : ajouter sa `viewBox` dans `SYMBOLES` (`mur.js`), sinon l'objet n'est
   pas dessiné et la console le signale ; `npm test` (`association-svg.test.mjs`) contrôle le sprite.
5. **Aucun trait ne traverse un objet** : le trait de marqueur de L'histoire passe dans le vide (il part
   de la feuille, de sa Dymo ou, sur téléphone, de ses flyers posés dessous ; il arrive sur le haut ou le
   bord de la feuille suivante, hors de son année géante) ; un objet posé sur la gaine la masque (`plein`).
6. **Aucun objet ne flotte** : posé sur une étagère, le sol ou un autre objet (même `bottom` que le haut
   du support : vérifier au zoom), pendu à un clou ou un crochet (casque, extincteur, gaffer), tenu par
   une attache (photo) ou par un truss (barre, projecteurs) ; une lampe ou un néon a son câble jusqu'au
   plafond ou à la gaine.
7. **Aucun texte de décor ne déborde de son support** (étiquettes dans leur plaque, cotes et cartouche
   dans le cadre du plan) ; un élément du décor des chapitres est retourné pour un chapitre à droite,
   **téléphone compris** : vérifier qu'il ne tombe pas sous l'année géante.
8. **Rien ne sort de l'écran sur téléphone** (320 à 760 px) : ni décor, ni année, ni flyer.
9. Contrôle **à l'œil** en plus des scripts : capture de la page entière et zoom ×2 de chaque objet
   modifié, en Chromium et Firefox ; un recouvrement absent ne prouve pas qu'un dessin est juste.

## Photos du mur

Les photos du mur sont des « relevés » du local : vues de scène, structures, truss, matériel. Les originaux
sont dans `media-sources/association-mur/`, à la racine du dépôt : ce dossier est **ignoré par Git**
(`.gitignore`), les originaux ne sont jamais publiés. Ils restent sur le poste de la personne qui prépare
les photos (en garder une copie dans le dossier partagé de l'association). Le site n'utilise que les WebP
et le manifeste produits par `tools/mur-photos.mjs`, qui sont commités : la page marche après un clone sans
rien lancer.

**Le dépôt est public : aucune photo où une personne est reconnaissable (visage net) sans son accord.**
Les photos en attente d'accord vont dans le sous-dossier `media-sources/association-mur/en-attente/`, que
l'outil ignore.

### Ajouter ou retirer une photo

1. Déposer la photo (JPEG, PNG ou WebP ; HEIC à exporter d'abord en JPEG) dans
   `media-sources/association-mur/`, ou l'en retirer.
2. `npm run mur-photos` : pour chaque photo, orientation EXIF appliquée puis **toutes les métadonnées
   supprimées** (GPS compris), deux WebP (480 et 960 px de large) dans `assets/img/association/mur/photos/`
   (`<nom>-480.webp`, `<nom>-960.webp` : le nom de l'original en minuscules, sans accent), et une ligne du
   manifeste `js/pages/association/mur-photos.js` (taille, orientation, luminosité moyenne). Les WebP d'une
   photo retirée sont supprimés. Ce dossier `photos/` est géré par l'outil seul.
3. Recharger la page (Live Server) : les photos se répartissent dans les emplacements.
4. `npm run validate` vérifie que les originaux, le manifeste et les WebP correspondent (sans les originaux,
   par exemple après un clone, seulement le manifeste et les WebP).

L'ordre des photos est celui des noms des originaux (`image2` avant `image10`) : renommer un original change
sa place, et le nom de ses WebP.

### Les emplacements

Un emplacement est une entrée `photo` de `decor.js` avec `slot: true` :

```js
{ type: "photo", slot: true, orientation: "portrait", right: 120, top: 200, w: 100, rot: 3, attache: "punaise", bp: "xl" },
```

- `orientation` : `paysage` (cadre 4/3), `portrait` (cadre 3/4) ou `any` (cadre carré, toute photo). La
  hauteur du cadre ne dépend que de l'emplacement, jamais de la photo (elle est recadrée) : un emplacement
  vérifié le reste quelle que soit la photo qu'il reçoit.
- `w` en px ; dans le haut de page (repère de la scène, `u(…)`), ajouter `sizes` (largeur approximative en
  px, pour que le navigateur choisisse le bon fichier).
- Les mêmes règles que tout le décor : rien sous un texte, rien derrière une affiche, une attache
  (rien ne flotte), vérifié en français, allemand et anglais.

Répartition (`attribuerPhotos`, `mur.js`) : d'abord les photos épinglées, puis les emplacements `paysage` et
`portrait` (dans l'ordre de `decor.js` : les sections, puis les chapitres), puis les emplacements `any`, chacun
avec la première photo libre de son orientation. Le téléphone (`bp: "mobile"`) et l'ordinateur puisent
chacun dans toutes les photos : une photo peut servir aux deux, jamais deux fois sur le même écran. Un
emplacement sans photo libre ne s'affiche pas. Aujourd'hui : 16 emplacements sur ordinateur, 5 sur
téléphone. L'image d'un emplacement n'est créée (donc téléchargée) que si la largeur correspond à son `bp`,
et elle est ajoutée ou retirée au passage d'un seuil : les largeurs sont recopiées des règles `is-<bp>`
d'`association.css` dans `BP_MASQUE` (`mur.js`), à modifier ensemble.

**Ajouter un emplacement** : une ligne dans la section voulue de `decor.js` (ou dans `decor.chapitres`), puis
vérifier la page à toutes les largeurs avec **tous** les emplacements remplis (un emplacement vide ne
s'affiche pas : il ne se contrôle pas tout seul).

**Épingler une photo** : ajouter `photo: "image12"` (le nom du manifeste) à l'emplacement. Elle n'est plus
donnée à un autre emplacement du même écran. Une photo épinglée absente du manifeste est signalée dans la
console.

**Rotation** : `ROTATION = true` en tête de `decor.js` tire la répartition au hasard à chaque visite, pour
que les photos en trop (plus de photos que d'emplacements) soient vues aussi ; les photos épinglées ne
bougent pas. Par défaut `false` : même rendu à chaque chargement (contrôles, captures).

### Le rendu « relevé »

Une seule règle dans `association.css` (`.as-deco--photo`) : marge papier claire, photo désaturée,
contraste remonté, teinte violet nuit et ombres éclaircies (deux voiles en `color` et `lighten`). La
luminosité du manifeste (`--as-lum`) règle l'éclaircissement : une photo sombre est éclaircie davantage
(jusqu'à ×2), pour que toutes aient la même présence. Ne pas ajouter de réglage propre à une section.

## Régénérer un visuel

Les images de la page ont été produites par les scripts Python de `docs/association-v3/outils/` (numpy,
Pillow, OpenCV). Ils ne font pas partie du site. Leurs chemins d'entrée et de sortie sont ceux de l'outil de
maquette (`/home/claude/mock/…`) : les adapter avant de les lancer.

| Visuel | Script | Sortie dans le site |
|---|---|---|
| Logo tagué à la bombe | `tag.py` (à partir de `assets/img/badge-white.webp` en PNG) | `logo/logo-bombe.webp` (1120 px) et `logo/logo-bombe-620.webp` |
| Calques des affiches du crew (plis, colle, déchirures) | `posterfx.py` | `crew/affiche-fx-1..3.webp`, `crew/affiche-masque-1..3.png` |
| Photos riso (cartes « Ce qu'on fait ») | `riso.py` | `riso/*.webp` |
| Tags (relevé de la bâche ICE BOILER, tags TND…) | `tags.py` | `mur/tags/*.webp` |
| Plans 3D (structure anneau, portique, salle) | `plans.py` | symboles `plan-*` de `mur/sprite-mur.svg` |
| Photos backstage assombries en violet (remplacées par les photos du mur) | `bgproc.py` | aucune |
| Affiches « cuites » de la maquette | `poster.py` | aucune : référence visuelle seulement |

Les images d'origine livrées avec la maquette (`docs/association-v3/assets/`, `reference/affiches-maquette/`
et `reference/badge-white-reference.png`) **ne sont pas dans Git** (`.gitignore`) : elles doublent les images
du site, et les affiches des membres et la photo de groupe n'ont pas à être publiées dans le dépôt (il est
public). Elles restent sur le poste qui a reçu la maquette : les garder dans le dossier partagé de
l'association. Ce sont notamment le logo bombé avant compression, les affiches « cuites » de la maquette et
les photos backstage non retenues (`bar`, `cdj`, `faisceau`, `salle-vide-2`,
`papier-colle-2`, `tag-tnd-big` en 627 px). Sans elles, la maquette HTML de `reference/maquette/` s'ouvre
sans ses images : les captures de `reference/ecrans/` restent la référence.

Après régénération, convertir en WebP et vérifier le poids (le premier écran d'un téléphone doit rester sous
1,2 Mo transférés). Le logo, par exemple, avec `sharp` (déjà installé), à partir de l'original :

```sh
node -e "const s=require('sharp');const src='docs/association-v3/assets/logo/logo-bombe.webp';
s(src).webp({quality:75,alphaQuality:72,effort:6}).toFile('assets/img/association/logo/logo-bombe.webp');
s(src).resize({width:620}).webp({quality:75,alphaQuality:72,effort:6}).toFile('assets/img/association/logo/logo-bombe-620.webp')"
```

La photo de groupe existe en 700, 1000 et 1400 px (`collectif/groupe-2026-700.webp`, `-1000.webp`,
`groupe-2026.webp`) : régénérer les trois si on la change.

## Vérifier avant de proposer un changement

- `npm run validate` et `npm test` ;
- `npm run langues` si le HTML de la page a changé (pages `de/` et `en/`) ;
- la page en 1440 et 390 px au moins, en français et en allemand, puis les largeurs de la règle 1 si le
  décor a changé (et 1100 px, où le trait de L'histoire change de forme) ; le trait après un
  redimensionnement de la fenêtre ;
- aucune erreur dans la console.
