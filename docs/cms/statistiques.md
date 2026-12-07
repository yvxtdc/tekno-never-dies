# CMS Tekno Never Dies — statistiques (GoatCounter)

Le site compte déjà ses visites avec **GoatCounter**, sans cookie (`js/partials.js`, page
Confidentialité). Il compte aussi les clics suivis comme « événements » GoatCounter :
- billetterie ;
- ajout à l'agenda ;
- itinéraire ;
- partage ;
- DJ Contest ;
- galerie : photo agrandie, photo(s) enregistrée(s) ;
- Instagram, e-mail…

Ces clics sont envoyés par `track()` (`js/pages/helpers.js`).

L'onglet **Statistiques** du CMS lit ces chiffres par l'API de GoatCounter, côté serveur. Aucun
deuxième système de comptage n'est ajouté, et rien n'est modifié sur le site public.

## Mise en service

1. Dans GoatCounter (`https://teknoneverdies.goatcounter.com`) : nom d'utilisateur → **API** →
   créer un jeton qui n'a **que** la permission de lecture des statistiques.
2. Sur le serveur du CMS, dans `cms/.env` (jamais versionné) : `CMS_GOATCOUNTER_TOKEN=<jeton>`.
   Facultatif : `CMS_GOATCOUNTER_URL` (déduite de `js/data/site.js`) et `CMS_STATS_SINCE=AAAA-MM-JJ`
   (début du comptage, sinon détecté automatiquement).
3. Redémarrer le service.

Sans jeton, l'onglet l'explique et renvoie vers le tableau de bord GoatCounter. Il n'affiche aucun
chiffre.

Le jeton reste côté serveur : il n'est jamais envoyé au navigateur ni écrit dans une réponse. Les
réponses ne contiennent que des totaux agrégés : aucun visiteur, aucune adresse, aucun identifiant.

## Ce qui est affiché

| Indicateur | Source |
|---|---|
| Visites des pages, interactions suivies | `/api/v0/stats/total` (total moins interactions ; interactions = « événements » GoatCounter) |
| Visites par jour (graphique, table jour par jour) | `/api/v0/stats/hits` (pages seulement) |
| Pages les plus consultées, évolution de chaque page | `/api/v0/stats/hits` (période et période précédente) |
| Provenance d'une page ou d'une fiche soirée (à la demande) | `/api/v0/stats/hits/<page>` |
| Moments des visites : par heure, par jour de la semaine | détail horaire et quotidien de `/api/v0/stats/hits` (pages seulement) |
| Visiteurs : appareils, systèmes, navigateurs, pays, langues, campagnes `utm` | `/api/v0/stats/sizes`, `systems`, `browsers`, `locations`, `languages`, `campaigns` |
| Soirées : visites de la fiche, clics par type | pages `/evenement-<adresse>.html` ; clics « Billetterie · <adresse> », « Ajouter à l'agenda · … », « Itinéraire · … », « Partager · … », « DJ Contest · … », « Galerie · … », « Photo enregistrée · … » (voir ci-dessous) |
| Provenance des visites | `/api/v0/stats/toprefs` |
| Comparaison avec la période précédente | même durée, juste avant |

Les périodes disponibles sont les 7, 30 ou 90 derniers jours, ou une période choisie (366 jours au
plus), découpées en jours à l'heure de Paris. Les unités sont celles de GoatCounter : le CMS reprend
ses compteurs sans les recalculer.

« Nombres / Parts (%) » change seulement l'affichage des classements (choix retenu par le navigateur).
Base des parts, comme dans GoatCounter : total des visites de pages pour les pages ; ensemble des
provenances (ou des valeurs de la dimension) reçues pour la provenance et les visiteurs ; ensemble des
clics suivis pour les autres clics. Si GoatCounter n'a pas tout renvoyé (plus de 100 lignes), aucune
part n'est affichée plutôt qu'une part fausse.

## Fiabilité

- **Indisponible n'est pas zéro.** Une section dont la lecture échoue est affichée « Indisponible »
  avec le motif : délai dépassé (10 s), jeton refusé, limite d'appels (4 par seconde), réponse
  inattendue. Dans une réponse réussie, une page ou un clic absent vaut réellement 0.
  Les jours antérieurs au premier jour compté sont grisés « pas encore compté » dans le graphique,
  pas dessinés comme des jours sans visite.
- **Cache et panne.** Le cache dure 10 minutes. Si GoatCounter ne répond pas, la dernière réponse
  complète de la période est affichée et signalée comme ancienne. Aucune consultation n'est bloquée.
- **Comparaison.** Elle n'est faite que si GoatCounter comptait déjà au début de la période
  précédente. Le premier jour compté est détecté sur 3 ans, ou fixé par `CMS_STATS_SINCE`.
- **Attribution à une soirée : par son adresse.** Le site nomme chaque clic lié à une soirée
  « Catégorie · <adresse de la fiche> » (ex. « Billetterie · ice-boiler-v2-2026 »), avec le titre comme
  libellé lisible dans GoatCounter (`trackEvent`, `js/pages/helpers.js`). L'adresse est l'identifiant
  stable d'une soirée sur le site, et elle est unique : une adresse, même ancienne, ne peut pas être
  reprise par une autre soirée. Les visites et les clics sont rattachés par cette adresse ou par ses
  anciennes adresses (`event_redirects`) : une soirée renommée garde toutes ses statistiques, et deux
  soirées de même titre restent séparées.
- **Galerie.** Une photo agrandie compte « Galerie · <adresse> » et un enregistrement « Photo enregistrée ·
  <adresse> », pour la soirée liée à l'album (`gallerySlug`, `js/pages/galerie.js`) ; album sans soirée :
  « … · ? » (non attribué). Un enregistrement compte **une fois par soirée**, qu'il s'agisse d'une photo ou
  d'une sélection de 50 (GoatCounter ne transmet pas de quantité). Le moyen utilisé est un clic du site,
  sans soirée : « Sélection de photos · zip / Photos / Android / photo seule ». Le partage d'une photo
  compte « Partager · <adresse> » (colonne Partage de la soirée, avec le partage de sa fiche) et, pour le
  site, « Partage · photo de la galerie » ; le bouton « Partager l'album » compte de même « Partager · <adresse> »
  et « Partage · album de la galerie ». Les visites d'un album sont celles de sa page `/galerie-<album>.html`
  (non reliées à la soirée par le CMS). Les anciens noms
  (« Galerie · <titre> », « Galerie · photo enregistrée · <titre> », jusqu'en décembre 2026) sont lus comme
  l'ancien format par titre ci-dessous.
- **Clics enregistrés avant ce format (« Catégorie · <titre> »).** Rien n'est supprimé. Ils restent
  lus, et sont attribués seulement si **une seule** soirée porte ou a porté ce titre (titres de son
  historique de versions compris). La fiche indique combien de clics viennent de cet ancien format.
  Un titre partagé par plusieurs soirées ou inconnu, ou un titre identique à l'adresse d'une autre
  soirée, est listé « non attribué » avec la raison : jamais réparti au hasard.
- **Nom d'une soirée supprimée, repris ensuite.** La base enregistre, pour chaque soirée, chaque adresse
  et chaque titre qu'elle a portés, avec la date à laquelle elle les a pris (table `event_names`, tenue
  par des déclencheurs SQL, donc vraie pour toute écriture). Un nom ne compte pour une soirée qu'à partir
  de cette date (détail jour par jour de GoatCounter). Les jours antérieurs, par exemple ceux d'une
  soirée supprimée dont l'adresse ou le titre a été repris, sont listés « non attribués ».

  Les noms déjà portés lors de la migration 006 n'ont pas de date : tout leur historique revient à la
  soirée qui les porte, comme avant. La base n'a pas d'historique fiable antérieur à cette migration
  (l'import initial ne crée pas de versions).
- **Unicité des adresses.** Une adresse, actuelle ou ancienne, n'appartient qu'à une soirée. Le
  formulaire le contrôle, et des déclencheurs SQL (migration 006) le garantissent pour toute écriture.
  Une soirée supprimée libère ses adresses : le point précédent évite alors toute attribution erronée.
- **Historique.** Les clics ne sont comptés que depuis leur mise en place sur le site : rien n'est
  reconstitué. Pour une soirée publiée dans le CMS après l'import initial, la date de publication est
  indiquée.
- **Moments des visites.** Les heures sont celles du fuseau horaire réglé dans le compte GoatCounter
  (à régler sur Europe/Paris, comme les jours de la période). Sans détail horaire dans la réponse, la
  section est « indisponible », jamais 24 zéros. Les jours de la semaine sont des moyennes par jour
  compté (une période de 30 jours n'a pas autant de lundis que de mardis), sans la journée en cours
  ni les jours d'avant le comptage.
- **Évolution page par page.** Seulement si la comparaison est possible. Une page absente d'une
  période précédente complète vaut 0 (« nouveau ») ; si cette liste a été tronquée, l'évolution est
  inconnue et n'est pas affichée.
- **Visiteurs.** GoatCounter compte ces dimensions par jour UTC : aux bords de la période, leur total
  peut différer de quelques visites des visites de pages. « depuis le site » marque la navigation
  d'une page à l'autre du site (référent `teknoneverdies.fr`), pas une source extérieure.
- **Pas de doublon côté site.** Chaque clic suivi passe par un seul écouteur (`js/partials.js`) ou un
  seul bouton (`js/pages/evenement.js`). Côté CMS, une page renvoyée deux fois par la pagination de
  GoatCounter n'est comptée qu'une fois.

## Limites

- Plus de 500 pages ou clics différents sur une période : seuls les 500 premiers sont détaillés.
  Les totaux restent exacts.
- Les autres analyses (navigateurs, pays, campagnes…) restent consultables dans le tableau de bord
  GoatCounter.
