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
| Ajouter une photo, un tag ou un objet sur le mur | `js/pages/association/decor.js` | commit, PR vers `main` |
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
| `js/pages/association/mur.js` | Rendu du décor (à ne pas modifier pour ajouter un élément). |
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
| `type` | `objet` (dessin au trait du sprite), `plan` (plan 3D du sprite), `photo`, `tag`, `trace` (affiche arrachée), `goulotte` (gaine verticale), `texte` (inscription au trait, jamais traduite) |
| `ref` | objet ou plan : nom du symbole dans `assets/img/association/mur/sprite-mur.svg` (`sub`, `top`, `case`, `caseT`, `crate`, `ladder`, `truss`, `cable`, `stack`, `clock`, `cee`, `plan-portique-stacks`…) |
| `src` | photo ou tag : chemin depuis la racine du site |
| `x` ou `right` | depuis la gauche ou la droite de la section : nombre en px, ou texte CSS (`"calc(50% + 40px)"`) |
| `top` ou `bottom` | depuis le haut ou le bas de la section (un élément en `bottom` suit le bas quand la section grandit) |
| `w` | largeur en px (la hauteur suit les proportions) |
| `h` | trace et goulotte : hauteur |
| `rot` | rotation en degrés |
| `op` | opacité (par défaut : objet .58, plan .48, photo .55, tag .26) |
| `attache` | photo : `scotch`, `punaise`, `deux-punaises`, `diagonale`, `quatre-scotchs` |
| `bp` | largeurs d'écran où l'élément existe (ci-dessous) |
| `texte`, `taille`, `cadre` | texte : l'inscription, sa taille en px, `cadre: true` pour une plaque |

### Les seuils `bp`

| `bp` | Affiché | Pourquoi |
|---|---|---|
| `all` (défaut) | partout | petit élément loin de tout texte (prise, boîte de gaine) |
| `desktop` | plus de 760 px | ordinateur et tablette |
| `tablette` | 761 à 1023 px | variante plus petite d'un élément `large`, quand le texte prend toute la largeur |
| `large` | 1024 px et plus | sous 1024 px, le texte et les cartes passent en une colonne et prennent la place |
| `xl` | 1280 px et plus | marges latérales assez larges pour un élément de plus : entre 1024 et 1279 px, il passerait derrière une affiche ou un texte |
| `mobile` | 760 px et moins | téléphone (et ordinateur zoomé à 200 %) : décor allégé, dans les marges |

Un élément qui doit exister partout mais à une autre place s'écrit deux fois : une ligne `desktop` (ou
`large`) et une ligne `mobile`.

### Exemples

```js
// Une photo backstage, punaisée, à droite d'une section, seulement sur grand écran
{ type: "photo", src: "assets/img/association/mur/photos/regie.webp", right: 120, top: 200, w: 130, rot: 3, attache: "punaise", op: 0.75, bp: "xl" },

// Un tag discret en bas à gauche, sur téléphone
{ type: "tag", src: "assets/img/association/mur/tags/tag-free.webp", x: 10, bottom: 30, w: 100, rot: -4, op: 0.3, bp: "mobile" },

// Un sub posé sur le sol de « Rejoindre » (bottom 18 = haut du sol)
{ type: "objet", ref: "sub", x: 50, bottom: 18, w: 170, bp: "desktop" },

// Une inscription sur un flight case
{ type: "texte", texte: "RACK 02", x: 488, bottom: 199, taille: 12, bp: "large" },
```

Repères utiles déjà définis en tête de `decor.js` :

- `u(n)` et `scene(n)` (haut de page) : positions dans la scène du logo, qui rétrécit avec la fenêtre ;
  un élément placé ainsi suit les affiches des soirées ;
- `avantAffichette(n)` (Rejoindre) : `n` px avant le bord gauche de l'affichette, à toutes les largeurs ;
- `GAINE.boite({ top })` et `GAINE.prise({ bottom })` : boîtes et prises centrées sur la gaine.

### Les règles

1. **Rien sous un texte, rien derrière une affiche, une carte, une feuille ou un flyer**, à toutes les
   largeurs. Vérifier en 1920, 1440, 1366, 1280, 1024, 768, 430, 390, 360 et 320 px, en français **et**
   en allemand (textes plus longs), et avec un zoom du navigateur à 200 %. Si un élément gêne à une
   largeur, le réserver à un seuil plus grand (`xl`) plutôt que de le rapetisser jusqu'à l'illisible.
2. Une photo très sombre ne prend pas l'attache `quatre-scotchs` (on ne verrait qu'un cadre noir).
3. Images : WebP, pas plus de deux fois la largeur affichée (une photo de 130 px : 260 à 300 px de
   large). `npm run validate` signale une image du dossier qui n'est plus utilisée.
4. Nouveau symbole dans le sprite : ajouter sa `viewBox` dans `SYMBOLES` (`mur.js`), sinon l'objet n'est
   pas dessiné et la console le signale ; `npm test` (`association-svg.test.mjs`) contrôle le sprite.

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
| Photos backstage assombries en violet | `bgproc.py` | `mur/photos/*.webp` |
| Affiches « cuites » de la maquette | `poster.py` | aucune : référence visuelle seulement |

Les images d'origine livrées avec la maquette (`docs/association-v3/assets/`, `reference/affiches-maquette/`
et `reference/badge-white-reference.png`) **ne sont pas dans Git** (`.gitignore`) : elles doublent les images
du site, et les affiches des membres et la photo de groupe n'ont pas à être publiées dans le dépôt (il est
public). Elles restent sur le poste qui a reçu la maquette : les garder dans le dossier partagé de
l'association. Ce sont notamment le logo bombé avant compression, les affiches « cuites » de la maquette et
les photos backstage non retenues (`bache-iceboiler`, `bar`, `cdj`, `faisceau`, `salle-vide-2`,
`papier-colle-2`, `tag-tnd-big` en 627 px). Sans elles, la maquette HTML de `reference/maquette/` s'ouvre
sans ses images : les captures de `reference/ecrans/` restent la référence.

Après régénération, convertir en WebP et vérifier le poids (le premier écran d'un téléphone doit rester sous
1,5 Mo). Le logo, par exemple, avec `sharp` (déjà installé), à partir de l'original :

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
  décor a changé ;
- aucune erreur dans la console.
