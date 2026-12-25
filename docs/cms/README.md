# CMS Tekno Never Dies — installation et utilisation

Le CMS permet de gérer les soirées, le line-up, les artistes, les lieux, les images, la galerie,
la FAQ, l'équipe et les traductions depuis une interface privée, puis de **mettre le site en ligne**
sans toucher au code. Le site public reste statique (GitHub Pages) : le CMS régénère ses fichiers.

- Pourquoi cette architecture : [architecture.md](architecture.md)
- Production, sécurité, sauvegardes : [exploitation.md](exploitation.md)
- Infrastructure Proxmox (hôte, conteneur, G-RAID, inventaire, reconstruction) : [proxmox.md](proxmox.md)

## 1. Prérequis

- **Node.js 22.13 ou plus récent** (24 LTS recommandé) : la base SQLite est intégrée à Node (`node:sqlite`).
- `npm install` (une seule dépendance : `sharp`, pour les images).
- Git (modes de mise en ligne `commit` et `push`).

## 2. Démarrage en local

```sh
npm install
cp cms/.env.example cms/.env          # facultatif : les valeurs par défaut conviennent en local
npm run cms:admin -- import           # reprend les contenus actuels du site dans la base du CMS
npm run cms:admin -- create-user --email vous@exemple.fr --name "Votre nom" --role admin
npm run cms                           # http://localhost:8787/admin/
```

- `import` ne modifie aucun fichier du dépôt. Il vérifie que la première mise en ligne reproduira
  **exactement** les données actuelles (« Vérifié : … »).
- `create-user` affiche un **mot de passe temporaire une seule fois** ; il est à changer à la
  première connexion. Il n'existe aucun compte par défaut ni d'inscription publique.
- Les données (base, images importées, sauvegardes) sont dans `.cms-data/` (ignoré par Git).

En local, `CMS_PUBLISH_MODE=files` (défaut) : « Mettre en ligne » écrit les fichiers du site dans
la copie de travail. Relisez avec `git diff`, puis committez vous-même. Pour voir le site :
`npm start` (ou l'aperçu intégré du CMS : `/preview/site/`).

## 3. Utilisation (pour l'équipe)

| Je veux… | Dans l'administration |
|---|---|
| Annoncer une soirée | **Soirées → Nouvelle soirée** : nom, date, horaires, lieu, billetterie, affiche, line-up. Enregistrer (brouillon), vérifier l'**aperçu**, puis **Publier** et **Mettre en ligne**. |
| Préparer la prochaine édition | Sur une soirée : **Dupliquer** (copie en brouillon avec le line-up). |
| Teaser la prochaine soirée avant de l'annoncer | **Teasing** : cocher « Afficher le teasing sur la page Événements », puis pour chaque indice (nom, date, lieu, styles, chaque nom du line-up) choisir **Visible**, **Floutée** (le visiteur voit qu'il y a quelque chose, le texte n'est jamais publié) ou **Cachée**. La date peut n'indiquer que le mois ou la saison. **Programmer…** dévoile un indice à une date. Le teasing ne remplace pas le billet : une fois la soirée publiée, son billet apparaît et le teasing passe en dessous (« Et la suivante ») ; décocher pour le retirer. |
| Faire entendre une soirée passée | Fiche de la soirée → section **La soirée** → **Extrait audio (facultatif)** : un MP3 de 15 à 30 s (3 Mo et 60 s maximum ; titre, pochette et autres informations du fichier retirés à l'import). Sur la page Événements, un bouton « Écouter un extrait » apparaît sur son billet (et le son au survol, à la souris, si le visiteur l'active). Sans extrait, rien ne change. Vérifier l'accord du ou de la DJ. |
| Choisir l'image du billet d'une soirée passée | Fiche de la soirée → section **Visuels** → **Visuel du billet (page Événements)** : **Automatique** (couverture de l'album lié, sinon un dessin d'après la soirée), l'une des dix illustrations (scène de nuit, coucher de soleil, lasers, mur de son, platines, horizon, free party en forêt, hangar, étoile chromée, givre), **ou** une photo de la médiathèque (paysage de préférence ; affichée en bichromie violet / rose). Utile pour une soirée sans album photo. |
| Programmer une annonce | Carte **Publication → Programmer…** : la soirée reste invisible, puis elle est publiée et le site mis à jour automatiquement à l'heure choisie. |
| Programmer une modification (prix, line-up, infos pratiques, artiste, lieu, équipe, FAQ…) | Modifier le formulaire puis **Programmer…** au lieu d'**Enregistrer** ; suivi dans le menu **Programmations**. Seuls les éléments modifiés sont appliqués, sur la version la plus récente : voir [programmations.md](programmations.md). |
| Annuler une soirée | **Annuler la soirée** : elle reste affichée « Soirée annulée », sans billetterie ; l'agenda des abonnés est mis à jour. |
| Retirer une soirée du site | **Dépublier** (brouillon) ou **Archiver**. Une soirée en ligne ne peut pas être supprimée directement. |
| Modifier le line-up | Section **Line-up** : un passage = un créneau, un ou plusieurs artistes (B2B). Glisser-déposer ou flèches ↑ ↓ pour l'ordre ; **Enchaîner les horaires**, **Trier par horaire**. La frise signale les chevauchements. |
| Indiquer les prix | Section **Billetterie et entrée** → **Tarifs** : un tarif par ligne (Early, Regular, Late…), état « En vente », « Épuisé » (grisé et barré sur le site), « Bientôt » ou « Terminé », fin de vente facultative ; **Ajouter la caisse du soir** (toujours affichée en dernier). Le site les montre dans la section « Billets », avant les infos pratiques. |
| Proposer une place au DJ Contest | Mettre au line-up la fiche artiste **DJ Contest** (case « Artiste mystère » cochée), puis renseigner la section **DJ Contest** de la soirée (date limite, adresse). Sur le site, le nom ouvre une fenêtre qui explique comment envoyer son set. |
| Ajouter un artiste | Depuis le line-up (« Créer l'artiste … ») ou **Artistes**. Le CMS signale les noms proches (doublons). Une photo, un lien Instagram et un style sur la fiche s'affichent dans toutes ses soirées. |
| Corriger une adresse | **Lieux** : la modification s'applique à toutes les soirées de ce lieu. Coordonnées GPS = plans « Y aller ». |
| Importer des photos | **Médiathèque** (glisser-déposer) ou directement depuis un champ image. Renseignez le **texte alternatif** et le **crédit** (photographe) : pastilles « Sans alt » / « Sans crédit », filtres du même nom, rappels dans les contrôles et le suivi des soirées. Le poids affiché est celui de l'original, conservé sur le serveur ; le site reçoit des versions WebP redimensionnées (≈ 150-300 Ko), le poids publié est indiqué dans la fiche de l'image. |
| Saisir un crédit ou un texte alternatif pour beaucoup de photos | **Médiathèque → Sélectionner**, cocher les images (ou « Les N résultats » d'un filtre), **Modifier la sélection…** : seuls les champs cochés sont écrits, les autres informations de chaque image sont conservées ; confirmation si des valeurs déjà saisies seraient remplacées. Une par une : **Enregistrer et suivante →**. |
| Publier un album | **Galerie photo → Nouvel album**, ajouter les photos, choisir la couverture (étoile sur une photo ; sans choix, la première ; elle sert aussi d'image d'aperçu quand on partage l'album), le lien du photographe si besoin (Instagram ou site, affiché sous son nom), cocher « publié », puis le lier à la soirée (champ « Album de la galerie ») : la date et le lieu affichés sur la page Galerie viennent de cette soirée. |
| Placer le texte et les objets d'une carte de l'équipe | **Équipe → Modifier** un membre → **Modifier la mise en page…** : la vraie carte du site, entre ses voisines du bandeau. Glisser à la souris ou au doigt le groupe nom / rôle / missions (ou le séparer en plusieurs groupes) et les objets chromés (**+ Objet** : 3 au plus) ; réglages dans le panneau (alignement, couleurs, taille, rotation, plan, « à cheval sur la carte suivante », masqué sur téléphone). Vérifier les autres largeurs d'écran et le rôle en allemand / anglais, lire les avertissements, puis **Appliquer à la fiche** et **Enregistrer** (ou **Programmer…**) la fiche, et **Mettre en ligne**. La photo n'est pas modifiée. |
| Changer l'e-mail, le téléphone, Instagram, l'adresse du siège, le responsable de publication ou l'hébergeur | **Infos de l'association** (administrateurs ; lecture seule pour les éditeurs), puis **Mise en ligne** : les valeurs sont écrites partout, pages légales comprises, sans casser les traductions. La fonction du responsable et l'adresse de l'hébergeur se traduisent dans **Traductions**. |
| Raconter une étape de l'association | **Notre histoire → Nouvelle étape** : date (jour, mois ou année), titre, texte, illustration (étincelles, logo ou photo). Elle s'intercale par année avec les chapitres des soirées, sur la page L'association. Titre et texte se traduisent dans **Traductions**. |
| Traduire | **Traductions** (ou section Traductions d'une soirée) : allemand et anglais. Sans traduction, le français s'affiche. |
| Savoir s'il faut mettre en ligne | Pastille sur **Mise en ligne** dans le menu (point sur le bouton du menu sur téléphone, « ● » dans le titre de l'onglet) : **À publier** (modifications pas encore sur le site), **En cours**, **Envoi…** (GitHub publie), **Échec** ou **Bloquée** (à ouvrir). Un message le rappelle aussi juste après un enregistrement. Pas de pastille : rien en attente. |
| Mettre le site à jour | **Mise en ligne** : liste ce qui a changé (contenus nommés : Équipe, FAQ…), lance la régénération et la validation complète, affiche le journal, puis **suit le déploiement GitHub Pages** du commit envoyé (« Déployé sur le site », « Déploiement échoué »…). |
| Savoir si une soirée est prête | Fiche → **Vérifier avant publication** (erreurs bloquantes, avertissements, contrôles impossibles) et carte **Suivi de la soirée** ; vue d'ensemble : **Suivi des soirées**. Voir [supervision.md](supervision.md). |
| Clôturer une soirée passée | Carte **Suivi de la soirée** : photos, album, participants, DJ Contest, relecture de l'archive. |
| Savoir si tout fonctionne | **Santé du CMS** (planificateur, mise en ligne, déploiement ; serveur, base et sauvegardes pour les administrateurs). |
| Voir la fréquentation | **Statistiques** (GoatCounter : visites, pages, soirées, clics billetterie / agenda / itinéraire / partage). Voir [statistiques.md](statistiques.md). |
| Revenir en arrière | Carte **Historique** (soirée, artiste, lieu) : comparer les versions, restaurer (nouvelle version, rien n'est effacé). |
| Mettre une photo de profil | **Mon compte** (clic sur son nom en bas du menu) → **Ajouter une photo** / **Changer la photo** / **Retirer la photo**. Facultative : sans photo, l'initiale du nom s'affiche. Un administrateur peut aussi en choisir une à la création d'un compte (**Comptes → Nouveau compte**). Visible seulement dans l'administration. |
| Utiliser l'administration en allemand ou en anglais | **Paramètres → Préférences** : langue de l'interface (français par défaut, Deutsch, English), taille du texte, animations réduites. Réglages enregistrés avec le compte (tous les appareils). Seule l'interface change : les contenus du site restent saisis en français et se traduisent dans **Traductions**. Sur l'écran de connexion, le choix discret sous le formulaire (Français · Deutsch · English) change aussitôt la langue de l'écran ; à la connexion, il devient la langue du compte. Sans choix sur cet écran, c'est la langue du compte qui s'applique. |

Statuts d'une soirée : **Brouillon** (invisible), **Programmé**, **Publié**, **Annulé** (visible avec
mention), **Archivé** (retiré, conservé). « À venir » / « passée » reste calculé par la date.

Rôles : **Administrateur** (tout, y compris comptes, journal, sauvegardes, suppressions définitives)
et **Éditeur** (contenus, médias, publication, mise en ligne).

Menu : **Programmation** (soirées, teasing, suivi, artistes, lieux), **Contenus** (médiathèque, galerie, FAQ, équipe,
Notre histoire, infos de l'association, traductions), **Site** (programmations, mise en ligne),
**Paramètres** (statistiques, santé du CMS, préférences), **Administration** (comptes, journal, sauvegardes :
administrateurs).

Raccourci : **Ctrl/Cmd + S** enregistre la fiche ouverte. Quitter une page avec des modifications non
enregistrées demande confirmation.

## 4. Ce que fait « Mettre en ligne »

1. Exporte les contenus publiés dans `js/data/*.js` et `js/i18n/contenus-*.js` (même format qu'avant)
   et copie les images importées, optimisées en WebP, dans `assets/img/cms/`. Les variantes qui ne servent
   plus y sont retirées ; une image du dépôt déjà présente dans ce dossier (base reconstruite en
   important un site que le CMS publiait déjà) est conservée, puisque c'est elle que le site affiche.
   Les extraits audio des soirées sont copiés tels quels dans `assets/audio/cms/` (ceux qui ne servent
   plus, nommés par le CMS, y sont retirés).
2. Lance les outils existants : `event-pages` (fiches et images d'aperçu), `album-pages` (pages des albums
   `galerie-<album>.html` et leurs images d'aperçu), `generate-calendar`
   (agenda), `maps` (plans des nouveaux lieux, si `CMS_RUN_MAPS=1`), `langues` (pages `de/`, `en/`,
   sitemap), puis `validate`.
3. Selon `CMS_PUBLISH_MODE` : rien de plus (`files`), commit des seuls fichiers gérés (`commit`), ou
   commit puis push vers GitHub, qui déploie le site (`push`).

Garde-fous : si la validation échoue, les fichiers sont restaurés et rien n'est commité ni poussé.
Si un fichier géré (ex. `js/data/events.js`) a été modifié à la main depuis la dernière mise en ligne,
la mise en ligne est bloquée au lieu de l'écraser ; un administrateur peut forcer.

**Après la mise en service du CMS**, ne modifiez plus à la main les fichiers qu'il gère :
`js/data/events.js`, `artistes.js`, `artistes-photos.js`, `faq.js`, `equipe.js`, `galerie.js`,
`teaser.js`, `js/i18n/contenus-de.js`, `contenus-en.js`, `assets/audio/cms/`. Les commandes `npm run photos` et `npm run artistes`
sont remplacées par la médiathèque et la galerie du CMS. `js/data/site.js`, les pages HTML,
`partials/` et les dictionnaires `de.js` / `en.js` restent gérés dans le code.

## 5. Commandes

| Commande | Rôle |
|---|---|
| `npm run cms` | Démarre le serveur (administration, API, aperçu, tâches programmées). |
| `npm run cms:admin -- import` | Import initial depuis le dépôt (base vide uniquement). |
| `npm run cms:admin -- verify` | Compare l'export du CMS aux fichiers `js/data` actuels. |
| `npm run cms:admin -- create-user --email … --name … [--role admin\|editor]` | Crée un compte (mot de passe temporaire affiché une fois). |
| `npm run cms:admin -- reset-password --email …` | Nouveau mot de passe temporaire. |
| `npm run cms:admin -- list-users` | Liste des comptes. |
| `npm run cms:admin -- publish [--force]` | Mise en ligne depuis la ligne de commande. |
| `npm run cms:admin -- backup [--label …]` | Sauvegarde de la base. |
| `npm run cms:admin -- restore <fichier> --yes` | Restauration (serveur arrêté). |
| `npm run cms:admin -- verify-backup [--name …]` | Teste la dernière sauvegarde sur une copie temporaire (base en service non modifiée) ; résultat au tableau de santé. |
| `node cms/bin/restore-test.mjs [--backup …]` | Test de restauration de la sauvegarde **externe** (support monté, variables explicites, n'ouvre pas la base) ; lancé chaque semaine depuis l'hôte Proxmox. [exploitation.md](exploitation.md) § 4 |
| `npm run cms:admin -- status` | État de la base, de la configuration et des modifications en attente. |
| `npm test` | Tests automatisés du CMS (node:test). |
| `npm run validate` | Validation du site public (inchangée). |

Les migrations de base de données sont appliquées automatiquement au démarrage et par chaque
commande (`npm run cms:admin -- migrate` pour les appliquer seules). Une nouvelle migration = un
nouveau fichier `cms/server/db/migrations/NNN_nom.sql` (ne jamais modifier une migration déjà appliquée).

## 6. Configuration (`cms/.env`)

Voir [`cms/.env.example`](../../cms/.env.example), commenté. Principales variables :

| Variable | Défaut | Rôle |
|---|---|---|
| `CMS_PUBLIC_URL` | `http://localhost:8787` | Adresse de l'administration ; en `https://`, les cookies sont `Secure` et préfixés `__Host-`. |
| `CMS_HOST`, `CMS_PORT` | `127.0.0.1`, `8787` | Écoute du serveur. |
| `CMS_DATA_DIR` | `.cms-data` | Base, images importées, sauvegardes. **À sauvegarder.** |
| `CMS_SITE_DIR` | `.` | Copie de travail du site écrite par la mise en ligne. |
| `CMS_PUBLISH_MODE` | `files` | `files`, `commit` ou `push`. |
| `CMS_GIT_REMOTE`, `CMS_GIT_BRANCH` | `origin`, `main` | Destination du push. |
| `CMS_TRUST_PROXY` | `0` | `1` derrière un proxy de confiance (IP réelle pour la limitation des connexions). |
| `CMS_RUN_MAPS` | `1` | Génère les plans OpenStreetMap des nouveaux lieux. |
| `CMS_SESSION_IDLE_MINUTES`, `CMS_SESSION_MAX_HOURS` | `120`, `12` | Expiration des sessions. |
| `CMS_MAX_UPLOAD_MB` | `20` | Taille maximale d'une image. |
| `CMS_BACKUP_EVERY_HOURS`, `CMS_BACKUP_KEEP` | `24`, `30` | Sauvegardes automatiques et rotation. |
| `CMS_DEPLOY_TRACKING`, `CMS_GITHUB_REPO`, `CMS_GITHUB_WORKFLOW`, `CMS_GITHUB_TOKEN` | `1`, déduit du dépôt distant, `deploy-pages.yml`, vide | Suivi du déploiement GitHub Pages (API en lecture ; jeton facultatif, lecture seule). [supervision.md](supervision.md) |
| `CMS_GOATCOUNTER_TOKEN`, `CMS_GOATCOUNTER_URL`, `CMS_STATS_SINCE` | vide | Onglet Statistiques (jeton GoatCounter en lecture, côté serveur). [statistiques.md](statistiques.md) |
| `CMS_EXTERNAL_BACKUP_MAX_HOURS` | `36` | Âge maximal attendu du rapport de `cms/deploy/backup-media.sh`. |
| `CMS_RESTORE_TEST_MAX_HOURS` | `192` | Âge maximal attendu du rapport du test de restauration de la sauvegarde externe. |

## 7. Tests

```sh
npm test            # 100+ tests : authentification, permissions, CRUD, validation, line-up,
                    # médias, export identique, mise en ligne (fichiers, commit, push), aperçu, sauvegardes,
                    # programmations (schedule.test.mjs : conflits, dépendances, reprise, heure d'été…),
                    # déploiements et santé (supervision.test.mjs), vérification et suivi des soirées
                    # (checklist.test.mjs), statistiques (stats.test.mjs) : GitHub et GoatCounter simulés
npm run validate    # site public
```

Les tests créent des bases et des copies du site temporaires (rien n'est écrit dans le dépôt), toutes dans un
dossier `tnd-tests-*` du dossier temporaire du système, propre à chaque fichier de test (`cms/test/temp-dirs.mjs`,
via `tempDir()` de `helpers.mjs`) : il est supprimé à la fin, même si les tests échouent ou sont interrompus
(Ctrl+C, `kill`). Un processus tué sans pouvoir réagir (`kill -9`) laisse le sien : `npm test` supprime au démarrage
(script `pretest`) ceux de plus de 24 h. Un nouveau test crée ses dossiers avec `tempDir()`, jamais `os.tmpdir()`.

## 8. Organisation du code

```
cms/
  server/
    index.mjs, app.mjs, config.mjs   serveur HTTP, contrôles de sécurité, configuration
    db/                              accès SQLite, migrations SQL
    auth/                            mots de passe, sessions, limitation, permissions
    services/                        règles métier (soirées, artistes, lieux, médias, FAQ, équipe…)
    api/                             routes de l'API JSON
    export/                          import initial et export vers js/data
    publish/                         mise en ligne et planificateur (exécute les programmations)
    preview/                         prévisualisation du site
  admin/                             interface (HTML, CSS, modules JS natifs)
  bin/cms.mjs                        ligne de commande d'exploitation
  test/                              tests node:test
  deploy/                            exemples : systemd, Caddy, sauvegarde nocturne
```

Langues de l'administration : l'interface est écrite en français ; `admin/js/lib/i18n.js` traduit les
textes affichés (et placeholder, title, aria-label, alt) d'après `admin/js/i18n/de.js` et `en.js`, clés =
texte français exact, modèles `{1}` pour les valeurs (messages du serveur compris). Un texte ajouté ou modifié
dans une vue ou un message du serveur doit être ajouté aux deux dictionnaires : `node cms/bin/admin-i18n.mjs`
(résumé), `--missing` (à traduire), `--unused` (clés devenues inutiles) ; `npm test` échoue s'il en manque
(`accounts-profile.test.mjs`). Sans traduction, le texte reste en français. Les contenus du site affichés
dans l'administration (titres, réponses…) ne se traduisent pas : `translate="no"` sur leur élément.

Ajouter un type de contenu : migration SQL → service (validation, `version`, révisions) → routes
API (`perm`) → export dans `export/site-data.mjs` et `modules.mjs` → vue d'administration → tests.
