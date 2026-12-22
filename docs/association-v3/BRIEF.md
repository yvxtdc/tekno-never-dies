# Page Association — brief v3 « Affichage sauvage »

> Destinataire : Claude Code, dans le dépôt `tekno-never-dies`, branche `refonte-association-v3`.
> Ce dossier est la référence unique pour la page. Il remplace tous les briefs précédents (« mur réaliste », « relevé au trait »).

---

## 0. Ce qu'on veut

La page Association est **LA page du site** : c'est elle qui présente le collectif. Elle doit donner l'impression d'entrer dans le local de TND la nuit et de lire son histoire sur le mur.

- **Une seule œuvre** : un mur de local dessiné au trait (parpaings, gaines, prises, flight cases, câbles XLR, truss, plans 3D des structures, tags, photos backstage) court du haut au bas de la page, derrière tout. C'est lui qui relie les sections.
- **La lumière par zones** : un projecteur au plafond pour le haut de page, une applique pour le collectif, un néon pour le crew, la lumière rose du dancefloor pour l'histoire et le bas. La nuit partout ailleurs. Les transitions sont douces, jamais coupées net.
- **Effet waw à l'arrivée** : le logo tagué en grand au centre, dans le faisceau, avec les affiches des soirées collées autour.
- **Ton** : un collectif tekno sérieux, qui fait tout lui-même et qui dure. Pas d'« asso de quartier », pas de « né à… ».
- **Le crew** : une affiche de rue par membre, vieillie, glacée, collée à la colle, sans nom imprimé. Un clic ouvre la fiche.
- **L'histoire** : quatre chapitres collés sur le mur, reliés par un trait de marqueur rose.
- **Rejoindre** : un détail, une petite affichette à languettes.

La page doit être **pro et maintenable** : ajouter un membre, un chapitre, une photo ou un tag ne doit demander ni retouche d'image à la main, ni recalcul de positions.

---

## 1. Contenu de ce dossier

| Chemin | Rôle |
|---|---|
| `reference/ecrans/maquette-partie-1..4.png` | Captures de la maquette validée, ordinateur (1440 px) et téléphone (390 px). **C'est le rendu à atteindre.** |
| `reference/maquette/maquette-ordinateur-1440.html` et `maquette-telephone-390.html` | Source de la maquette (format de l'outil de design, positions en px absolus). À lire pour les coordonnées, couleurs, tailles et textes exacts. **Ne pas copier tel quel** : c'est une maquette figée, pas du code de prod. Les chemins `DEPOT:…` désignent des images déjà présentes dans le dépôt. |
| `assets/logo/logo-bombe.webp` | Le logo tagué à la bombe (1120 px, fond transparent). |
| `assets/crew/affiche-fx-1..3.webp` | Calques plis, bulles de colle et reflet glacé, posés au-dessus de la photo de chaque affiche. |
| `assets/crew/affiche-masque-1..3.png` | Masques des coins déchirés (`mask-image`). |
| `assets/crew/affiches-maquette/*.webp` | Affiches « cuites » de la maquette. **Référence visuelle uniquement**, à ne pas utiliser en prod (voir §5). |
| `assets/mur/sprite-mur.svg` | Sprite SVG de tous les objets du mur : `outlet jbox switch nail strip grille coil fuse case caseT sub top ladder truss crate ext exit clock cee phones pass tapes par sheet drape shelf stand stick stack`, plus les plans 3D `plan-structure-anneau`, `plan-portique-stacks` et `plan-salle`, et le motif des parpaings `pp`. |
| `assets/mur/photos/*.webp` | Photos backstage, déjà assombries en violet (décor). |
| `assets/mur/tags/*.webp` | Les tags : `iceboiler` (relevé de la vraie bâche d'ICE BOILER), `tag-tnd-big`, `tag-tnd-long`, `tag-tnd6tem`, `tag-67`, `tag-free`, `tag-nosleep`, `tag-soundsys`, `tag-25tnd`, `tag-tnd-white`. |
| `assets/collectif/groupe-2026.webp` | Photo de groupe traitée (vieillie, violet doux, sans les noms). |
| `assets/textures/papier-colle-1..3.webp` | Grain papier collé, posé sur la photo de groupe et les cartes « Ce qu'on fait ». |
| `assets/riso/*.webp` | Photos riso des cartes « Ce qu'on fait » et du chapitre II. |
| `outils/*.py` | Scripts Python (numpy, Pillow, OpenCV) qui ont produit ces images. Ils servent à régénérer un visuel. **Ils ne font pas partie du site.** |

Les images vont dans `assets/img/association/` en gardant les sous-dossiers : `logo/`, `crew/`, `mur/`, `collectif/`, `textures/` et `riso/`. Les dossiers `reference/` et `outils/` restent dans `docs/association-v3/`.

---

## 2. Règles (rappel de `CLAUDE.md`)

- **Ni commit ni push** sans demande explicite.
- **Ne jamais modifier à la main** les fichiers exportés par le CMS (`js/data/*`, `de/`, `en/`, etc.).
- **Ne jamais lancer `update-cms`** sans autorisation explicite. Si la page a besoin d'un nouveau champ CMS (voir §5.4), **propose-le d'abord**, sans le faire.
- Ne pas lire ni copier `cms/.env`, `.cms-data/`, `*.sqlite`, `import/`, les sauvegardes ou les clés.
- Ne pas fusionner `refonte-association-mur`.
- Vérifier chaque étape **sur ordinateur et sur téléphone**, dans Live Server.
- **Avant de fusionner**, vérifier que l'autorisation de publier la photo de groupe a bien été obtenue.

---

## 3. Étape 0 : remettre la branche au propre

Le travail non commité sur `refonte-association-v3` suit la direction abandonnée (« relevé au trait », copie de Sound system).

1. Annule l'extraction `css/components/plan.css` et `js/components/plan.js` : `nos-actions.html`, `css/components/sound-system.css` et `js/pages/sound-system.js` doivent redevenir **strictement** identiques à la branche (`git diff` vide sur ces fichiers). Supprime les deux nouveaux fichiers.
2. Annule le hero et le chapitre 01 « relevé au trait » dans `association.html`, `css/components/association.css` et `js/pages/association.js`.
3. Supprime `groupe-2026.webp` et `groupe-2026-800.webp` (anciennes conversions) : ils sont remplacés par `assets/img/association/collectif/groupe-2026.webp`.
4. Montre-moi `git status` avant d'aller plus loin.

---

## 4. Architecture cible

Respecte les conventions du dépôt : HTML/CSS/JS natifs, modules ES, sans framework ni build. CSP par page : pas de script ni de style inline nouveaux sans mettre à jour le hash.

```
association.html                        structure sémantique des sections + calques de décor (aria-hidden)
css/components/association.css          la page (réécrite) ; variables locales préfixées --as-
css/components/affiche.css              le composant « affiche de rue » (réutilisable ailleurs)
js/pages/association.js                 initialisation : crew, histoire, décor
js/pages/association/decor.js           CONFIG du décor du mur (données uniquement, voir §6)
js/pages/association/histoire.js        CONFIG des chapitres (données, voir §8)
js/components/affiche.js                rendu d'une affiche à partir d'un membre
assets/img/association/…                images listées au §1
docs/association.md                     mode d'emploi pour l'équipe (voir §12)
```

Préfixe de classes : `as-` (comme `ev-` pour Événements et `fs-` pour la fiche soirée).

**Principe clé** : les sections sont **dans le flux** (pas de hauteur fixe en px, pas de position absolue au niveau de la page). Chaque section porte son propre calque de mur (`.as-mur`), positionné en absolu **dans la section**. Si une section grandit (plus de membres, un chapitre de plus), son décor suit.

---

## 5. Le crew : l'affiche de rue, composant maintenable

### 5.1 Rendu d'une affiche (CSS, aucune image cuite)

Chaque membre affiche **sa photo du CMS**. Le vieillissement est appliqué en CSS par-dessus :

```
.affiche                          wrapper : rotation, décalage, z-index, filter: drop-shadow(0 2px 2px rgba(0,0,0,.55))
  .affiche__papier                mask-image: affiche-masque-{1|2|3} (coins déchirés), aspect-ratio 262/338
    img.affiche__photo            object-fit: cover ; object-position: var(--focus, 50% 30%)
                                  filter: contrast(1.08) saturate(.82) brightness(.92)
    .affiche__teinte              couche #2a1670 en mix-blend-mode: color, opacity .18 (unifie les photos sans trop filtrer)
    .affiche__bandeau             texte imprimé selon le modèle (voir ci-dessous), en HTML
    .affiche__fx                  affiche-fx-{1|2|3}.webp en background, 100 % × 100 % (plis, colle, reflet glacé)
```

Trois modèles alternent selon le rang (`index % 3`), comme dans la maquette :

- **A** : bandeau sombre en bas, « TND6TEM » en Archivo Black blanc + « TEKNO NEVER DIES · SOUND SYSTEM » en rose.
- **B** : bandeau rose en haut, « TEKNO NEVER DIES / LAUTERBOURG », et « TND » en grand avec « 6TEM » plus petit en bas.
- **C** : bas papier clair, « TND6TEM » violet, « COLLECTIF TEKNO · NORD ALSACE » et un cadre « 67 ».

**Aucun nom n'est imprimé sur l'affiche.** Le nom et le rôle ne servent qu'au nom accessible du bouton et à la fiche.

Le masque et le calque fx tournent aussi sur 3 variantes, mais décalés (`(index+1) % 3`), pour que deux affiches voisines ne se ressemblent jamais.

### 5.2 Mise en page, pour n'importe quel nombre de membres

- Une liste `ul` en flex-wrap centrée. Les affiches se chevauchent un peu (marge négative d'environ 12 px), « désordonnées mais pas trop ».
- Rotation et décalage vertical selon un **cycle de 9 réglages** en `:nth-child(9n+k)`, repris de la maquette : rotations `-1.6, 1.2, -.4, 1.8, -1.2, .9, -1.7, .6, -1` deg ; décalages `0, 16, -6, 22, 4, 0, 16, -6, 22` px ; z-index `2,4,1,3,2,3,1,4,2`.
- Largeur : `clamp(150px, 18vw, 262px)`. Sur ordinateur, 5 puis 4 affiches par rangée pour 9 membres. Sur téléphone, 2 colonnes, et une affiche seule en dernière rangée est centrée.
- Avec 10, 12 ou 15 membres, la grille se réorganise seule, sans rien recalculer.

### 5.3 Interaction

- Chaque affiche est un `<button>` dont le nom accessible vaut « {nom}, {rôle} : ouvrir la fiche ». Il ouvre **la fenêtre de fiche existante** (`js/components/team.js`). Ne la réécris pas.
- Au survol et au focus : l'affiche se redresse de 1° et un coin se soulève (petite ombre). Focus visible obligatoire. Rien ne bouge avec `prefers-reduced-motion`.

### 5.4 Données

- La source est **la même que la page actuelle** (données d'équipe exportées par le CMS et lues par `association.js` / `team.js`). Lis-les, ne les modifie pas.
- Membre sans photo : affiche typographique (modèle C, « TND6TEM » en grand), jamais de trou.
- **À proposer, sans le faire** : un champ CMS optionnel « point focal de la photo » (ex. `50% 30%`), lu en `--focus`. Si tu le juges utile, décris le changement CMS et attends mon accord (et celui pour `update-cms`).

---

## 6. Le mur : un décor piloté par des données

### 6.1 Couches, par section, du fond vers l'avant

1. **Parpaings** : motif SVG `pp` (224 × 92) en arrière-plan CSS. Deux niveaux : très faible partout (opacité .08), plus net sous les zones de lumière (.42, via `mask-image` radial).
2. **Structure du local** : plafond et sol (doubles traits), gaine électrique verticale à droite sur toute la hauteur, avec boîtes, prises et interrupteur. Elle doit **traverser toutes les sections** sans coupure : c'est le fil continu.
3. **Objets du sprite** (`<svg><use href="…/sprite-mur.svg#case"/></svg>`) : trait #956aff, opacité .55-.6.
4. **Plans 3D** (`plan-*`) : trait #c1b1ff, opacité .45-.5.
5. **Photos backstage** : opacité .55, `brightness(.72)`. Une sur deux a de quoi tenir : bout de scotch, une ou deux punaises roses, deux scotchs en diagonale ou quatre aux coins. Toujours discret.
6. **Tags** : opacité .22-.3, jamais derrière un texte.
7. **Lumières** : calques en `mix-blend-mode: screen` (dégradés radiaux et coniques). Le faisceau du projecteur du haut de page descend jusque dans « 01 · Le collectif » en s'estompant (`mask-image` linéaire) : **aucune coupure nette entre deux sections**.

Tout le décor est en `aria-hidden="true"` et `pointer-events: none`, et ne capte jamais le focus.

### 6.2 Fichier de configuration `js/pages/association/decor.js`

Le décor est **décrit en données**. Le JS le rend au chargement, dans le `.as-mur` de chaque section. Exemple de format, à affiner :

```js
export const decor = {
  hero: [
    { type: 'objet', ref: 'drape', x: '69%', top: 610, w: 360, bp: 'desktop' },
    { type: 'photo', src: 'mur/photos/anneau.webp', x: 24, top: 600, w: 120, rot: -3, attache: 'scotch' },
    { type: 'tag', src: 'mur/tags/tag-tnd-big.webp', x: '69%', top: 975, w: 190, rot: -4, op: .26 },
  ],
  crew: [ { type: 'objet', ref: 'ext', x: 110, bottom: 90, w: 60, bp: 'all' }, … ],
  …
}
```

- `x` en px ou en %, et `top` **ou** `bottom` : un élément ancré en bas de section reste collé au bas même si la section grandit (indispensable pour le bas du crew).
- `bp: 'desktop' | 'mobile' | 'all'` : le téléphone reçoit un décor allégé.
- `attache: 'scotch' | 'punaise' | 'deux-punaises' | 'quatre-scotchs' | 'diagonale' | null`.
- Positions de départ : **relève-les dans les maquettes de référence** (coordonnées absolues de page, à convertir en coordonnées de section). Les sections de la maquette ordinateur commencent aux y suivants : hero 0, collectif 980, crew 1920, histoire 3180, ce qu'on fait 4740, rejoindre 5520, pied de page 5760.
- Règle à respecter partout : **aucun élément de décor ne passe sous un texte**. Vérifie en 1440, 1280, 1024, 768, 390 et 360.

Avec ce système, ajouter une photo ou un tag tient en une ligne de config. Documente-le dans `docs/association.md`.

---

## 7. Les sections, dans l'ordre

Textes exacts ci-dessous. **Tous passent par l'i18n** (FR/DE/EN, `npm run langues`, puis traductions).

### 7.1 Haut de page (hero), environ 100vh, min 900 px
- Projecteur au plafond (SVG au trait) avec faisceau conique blanc chaud et flaque de lumière sur le tag.
- **Logo bombé** au centre (`logo-bombe.webp`, environ 560 px sur ordinateur et 310 px sur téléphone, rotation -4°). Il garde tous les détails du logo officiel, dont le petit bonhomme au mégaphone. Chargement prioritaire (`fetchpriority="high"`, pas de lazy).
- Affiches des soirées autour, en partie par-dessus, avec scotch : FDM 2025, Center Drop 2026, ICE BOILER v2 2026, ICE BOILER v1 2025, plus la photo riso d'une soirée. **Ce sont des liens** vers les fiches soirées, avec un `aria-label` explicite. Source : les flyers déjà présents dans `assets/img/events/`. Idéalement, prends les dernières soirées dans les données Événements exportées par le CMS plutôt qu'une liste en dur : dis-moi ce que tu choisis.
- Texte vertical à gauche : « Tekno Never Dies — L'association — Lauterbourg ».
- Kicker « L'association —— TND6TEM ». H1 sur deux lignes : « Un collectif. » / « Un son. » (la 2e en dégradé `#f3eeff → #b89cff → #de5cc4`, décalée).
- Bloc à droite, avec un filet à gauche : « Tekno never dies. » + « Collectif tekno et sound system du Nord Alsace. On construit nos soirées de bout en bout : le son, la lumière, la programmation, la nuit. »
- Indicateur « scroll » + petite flèche, **le même composant que sur les autres pages**.
- Optionnel, si le temps le permet : à l'arrivée, le projecteur grésille puis s'allume, puis les affiches se posent l'une après l'autre, en moins de 2 s. Désactivé avec `prefers-reduced-motion`.

### 7.2 01 · Le collectif
- Applique murale qui éclaire la photo.
- Photo de groupe sur papier (cadre papier, scotch, texture `papier-colle-1` à .7), légende « TND6TEM · le collectif · 2026 ».
- H2 « Tout est fait par nous. »
- « TND6TEM, c'est un collectif tekno et un sound system basé à Lauterbourg, dans le Nord Alsace. Une douzaine de membres, un parc son et lumière, et une même idée de la nuit. »
- « On monte la structure, on câble les stacks, on règle la lumière, on programme les DJs, on tient le bar et l'accueil. Le collectif, c'est cette façon de faire. »
- (Les étiquettes « Depuis 2023 / Nord Alsace / Sound system » ont été **supprimées**.)

### 7.3 02 · Le crew
- Pochoir « TND6TEM » géant en contour derrière. Néon au trait avec son halo.
- H2 « Le crew. » + « Ceux qui montent le son, tiennent la lumière, programment et accueillent. Chacun a son affiche sur le mur : clique dessus pour découvrir son rôle. » (sur téléphone : « Touche une affiche… »).
- Les affiches (§5). En bas de section, ancrés en bas : l'extincteur avec sa plaque, l'étagère (caisse, flight case « TND6TEM · DMX », gaffer), la barre de truss horizontale avec 3 projecteurs, et le truss vertical avec son pied.

### 7.4 03 · L'histoire
- H2 « Quatre ans, couche après couche. » + « Sur un mur de local, chaque soirée se colle sur la précédente. Voici la nôtre, chapitre par chapitre : suis le trait. »
- 4 chapitres en zigzag, chacun avec une année géante en contour et une feuille de papier en Special Elite (machine à écrire), reliés par le trait de marqueur rose (`#de5cc4`, 2,6 px, avec des flèches) :
  - **Chapitre I · Juin 2023, « L'idée »** : « Tout commence par une envie partagée : faire vivre la tekno près de chez nous, avec nos propres soirées et notre propre son. »
  - **Chapitre II · 4 décembre 2024, « Le collectif se structure »** : « Une année à réunir l'équipe et le matériel. Le 4 décembre 2024, TND devient officiellement une association. » Avec la photo riso du rig et le tampon « 4.12.2024 ».
  - **Chapitre III · 2025, « Les premières nuits »** : « Juin, la Fête de la musique à Wissembourg. Novembre, la première ICE BOILER à Munchhausen. » Avec les flyers FDM et IB1, et les Dymo « ≈ 150 pers. » et « ≈ 200 pers. ».
  - **Chapitre IV · 2026, « La série continue »** : « Avril, Center Drop à Niederroedern. Novembre, ICE BOILER revient pour une deuxième édition. » Avec les flyers CD et IB2, et le Dymo « ≈ 250 pers. ».
- « La suite se colle par-dessus. »
- Les chapitres viennent de `js/pages/association/histoire.js` (titre, date, texte, visuels, chiffres). Le zigzag (gauche/droite) et le tracé du marqueur sont **calculés** à partir du nombre de chapitres : ajouter un chapitre V ne doit rien casser. Sur téléphone, empile les chapitres, avec une flèche de marqueur entre chacun.

### 7.5 04 · Ce qu'on fait
Inchangé par rapport à la maquette : 3 cartes papier (Les soirées / Le sound system / Les artistes), photos riso, texture `papier-colle-3`, tag TND67, avec leurs liens.

### 7.6 Rejoindre : un détail
Une petite affichette (250 px, rotation 2,5°) à droite au-dessus du sol : « Il reste de la place sur le mur. » + « Coup de main, projet, envie de rejoindre le crew ? » + lien « Nous rejoindre → ». En bas, des languettes verticales `tnd6tem@gmail.com`, dont une arrachée. Les languettes sont décoratives (`aria-hidden`) : **le vrai lien reste le texte**.

### 7.7 Sol et pied de page
Le sol du local (double trait et hachures) se fond dans la nuit par un dégradé. Le pied de page **n'a ni bordure ni fond séparé** : il pose son texte sur ce dégradé, et la transition est presque invisible. Le pied de page lui-même reste le composant commun du site : ne change que son fond, et seulement sur cette page (modificateur).

---

## 8. Responsive
- Points de contrôle : 1440, 1280, 1024, 768, 390 et 360. Respecte le système de zoom téléphone de `style.css` (`--zoom`).
- Sur téléphone : décor allégé (la config `bp`), logo 310 px, crew en 2 colonnes, chapitres empilés, une source de lumière par section.
- Rien ne déborde horizontalement (`overflow-x: clip` sur le calque de décor, pas sur la page).

## 9. Accessibilité
- Un seul `h1`. Les `h2` dans l'ordre. Landmarks corrects.
- Décor en `aria-hidden`. Textes alternatifs utiles sur la photo de groupe et les flyers.
- Contraste AA pour tous les textes sur le mur (les tags et le décor ne passent jamais sous un texte).
- Clavier : tout le crew au Tab, la fiche se ferme avec Échap, le focus revient à l'affiche.
- `prefers-reduced-motion` respecté.

## 10. Performance
- Images en WebP (ou AVIF avec repli WebP), avec `srcset` pour le logo, la photo de groupe et les photos du crew. Décor et photos de fond en `loading="lazy"`.
- Le sprite SVG est chargé une seule fois (`<use href>` externe, ou injection inline au premier rendu si la CSP l'exige : choisis et justifie).
- Budget : moins de 1,5 Mo transférés au premier affichage sur téléphone. Le logo bombé pèse environ 450 Ko : produis une version optimisée (WebP qualité 75, et une variante 620 px pour le téléphone).
- `content-visibility: auto` sur les sections sous la ligne de flottaison, si ça ne casse pas les lumières.

## 11. Vérifications avant de me rendre la main
1. Comparaison visuelle avec `reference/ecrans/` en 1440 et en 390 : liste les écarts restants.
2. `npm run validate`, `npm test`, `npm run langues` : tout au vert. Hash CSP à jour.
3. Avec 12 membres (données simulées **en local uniquement**, jamais dans `js/data`) : la grille du crew et le bas de section tiennent.
4. Avec un chapitre V simulé : le zigzag et le marqueur tiennent.
5. Aucune erreur console. `git diff` vide sur `nos-actions.html` et les fichiers Sound system.
6. Lighthouse sur téléphone : performance ≥ 85, accessibilité ≥ 95.

## 12. `docs/association.md` (à écrire)
Mode d'emploi court pour l'équipe :
- **Ajouter ou retirer un membre** : uniquement dans le CMS (photo, nom, rôle). L'affiche se fait toute seule.
- **Ajouter un chapitre** : une entrée dans `histoire.js` (+ traductions).
- **Ajouter une photo, un tag ou un objet sur le mur** : une ligne dans `decor.js`, avec des exemples.
- **Régénérer un visuel** (logo bombé, photo de fond, tag) : renvoie vers `docs/association-v3/outils/`.

## 13. Comment travailler
Procède **par étapes**, et arrête-toi après chacune pour que je valide dans Live Server :
1. Étape 0 (§3) + plan détaillé et liste des fichiers.
2. Squelette des sections dans le flux + système de décor (§6), avec le mur seul (parpaings, gaine, sol, lumières).
3. Hero.
4. Collectif + Crew (composant affiche).
5. Histoire (données + tracé).
6. Ce qu'on fait + Rejoindre + transition du pied de page.
7. Téléphone, i18n, accessibilité, performance, `docs/association.md`, vérifications du §11.

Pour chaque étape, donne-moi : ce qui est fait, les fichiers touchés, ce qui reste différent de la maquette, et les questions éventuelles.
