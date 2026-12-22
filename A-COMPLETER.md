# À compléter — liste interne

Fichier de travail pour l'équipe du site : **il n'est pas publié** (exclu dans
`.github/workflows/deploy-pages.yml`) et aucune page n'y renvoie.
Cocher `[x]` quand c'est fait, ou supprimer la ligne. `npm run validate` signale aussi
automatiquement une partie de ces manques (traductions, images inutilisées, plans absents).

Dernière mise à jour : 22 décembre 2026.

## Soirées (`js/data/events.js`)

### Adresses exactes (pour le repère et le plan zoomé « Zoom sur la salle »)
- [ ] **ICE BOILER v1** (22/11/2025) — « Salle des fêtes, Munchhausen » : adresse précise ?
- [ ] **Fête de la musique** (21/06/2025) — « Wissembourg » : lieu exact (place, rue, bar…) ?

Une fois l'adresse connue : la mettre dans `place`, remplacer `venue` par les coordonnées GPS
(`{ lat, lon }`, sans `precise: false`), puis `npm run plans` et `npm run calendar`.

### Fréquentation (« ≈ … personnes », chiffres clés et pastilles)
- [ ] **ICE BOILER v2** (28/11/2026) — à ajouter après la soirée : `"… participant·es"` dans `practical`.

### Photos de la soirée (section « La soirée » et galerie)
- [ ] **Center Drop** (04/04/2026) — aucune photo : 2 photos pour « La soirée » (+ galerie si possible).
- [ ] **Fête de la musique** (21/06/2025) — aucune photo.
- [ ] **ICE BOILER v2** — après la soirée : remplacer les photos de la v1 (légendées « édition
      précédente ») par celles de la v2, et créer sa galerie (`npm run photos`).

Format : `about.photos: [{ src: "assets/img/…webp", caption: "Légende" }]` (2 photos), légendes à
traduire dans `js/i18n/de.js` et `en.js`.

### Autres infos de soirée
- [ ] **Fête de la musique** — horaires des sets (le line-up n'a pas d'horaires : pas de barre
      timetable sur la fiche).
- [ ] **Fête de la musique** — âge minimum / conditions d'entrée (gratuit ?).
- [ ] **Center Drop**, **ICE BOILER v1**, **Fête de la musique** — prix d'entrée (facultatif pour
      une soirée passée).
- [ ] Relire les textes « La soirée » (`about`) des 4 soirées : rédigés à partir des données du
      site, à ajuster selon l'esprit réel de chaque soirée.

## Billets et DJ Contest (CMS → Soirées)
- [ ] **ICE BOILER v2** — vérifier les quatre tarifs repris des anciennes infos pratiques (Early 10 €,
      Regular 13 €, Late 16 €, caisse du soir 18 €) et passer en « Épuisé » ceux qui le sont.
- [ ] **ICE BOILER v2** — DJ Contest : date limite d'envoi des sets : **4 novembre 2026**
      ; adresse = tnd6tem@gmail.com par défaut.
- [ ] Relire les conseils ajoutés aux infos pratiques (bouchons, hydratation, parking…) ; le
      parking n'a été indiqué que pour la salle de Munchhausen.

## Images
- [ ] `assets/img/equipe/presentation.webp` — photo d'équipe utilisée nulle part : l'intégrer
      (page association ?) ou la supprimer.
- [ ] Exporter width/height des flyers dans events.js (CMS) pour supprimer le décalage au chargement
      sur Association, Événements et fiche soirée — nécessite update-cms.
      Contexte : les flyers n'ont pas de dimensions dans `events.js` et leurs formats varient (du carré
      au 9:16) ; la page se rallonge quand ils arrivent. La base du CMS les connaît déjà (`media.width` /
      `media.height`) ; sur Association, une réserve `aspect-ratio: auto 4 / 5` limite seulement le décalage.
- [ ] **CMS V1 des photos du mur (Association)** — branche à part, après la mise en ligne de la page.
      Section « Mur de l'Association » (choix de médias, ordre, actif, emplacement épinglé), migration
      `NNN_mur_photos.sql` : numéro à reprendre au moment voulu (dernière d'origin/main + branches en cours ;
      017 au 22-12-2026). Export `js/data/mur-photos.js` (WebP 480/960 sans métadonnées, luminosité) dans
      `MANAGED_MODULES` / `MANAGED_PATHS` ; la page le lit s'il est non vide, sinon le manifeste de
      `tools/mur-photos.mjs`. Tests (export aller-retour, validation, permissions) ; nécessite update-cms.

## Administratif et légal
- [ ] Numéro **RNA** (W…) dans `mentions-legales.html` (emplacement marqué par un commentaire).
- [ ] Suppression des demandes de contact au plus tard trois ans après le dernier échange (boîte
      mail et Formspree) ; vérifier sous-traitance et transferts internationaux du compte Formspree.
- [ ] Autorisations de publication des photos et informations de l'équipe et des personnes
      photographiées.
- [ ] Désactiver GitHub Pages sur l'ancienne copie `yannismetzinger06-ship-it/tekno-never-dies`
      (contenu en double).
- [ ] Confirmer le QR code d'agenda (`assets/img/agenda-qr.svg`) si l'adresse du site change.
