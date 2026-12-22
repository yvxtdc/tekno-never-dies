/**
 * Page L'association, « 03 · L'histoire » : les textes rédigés des chapitres par année (III, IV…).
 *
 * Les faits ne sont pas ici : ils viennent du CMS. Les premiers chapitres sont les étapes clés
 * (js/data/histoire.js : date, titre, texte, photo) ; ensuite, un chapitre par année qui a des soirées
 * passées (js/data/events.js : flyers, dates, lieux, fréquentation pour le Dymo). Ce fichier ne donne
 * que le titre d'une année et, par soirée (slug), la phrase qui la raconte.
 *
 *   annee: {
 *     titre: "Les premières nuits",
 *     soirees: { "slug-de-la-soiree": "{mois}, la première ICE BOILER à {ville}" }
 *   }
 *
 * {mois} (« Juin ») et {ville} (dernière partie du lieu de la soirée) sont remplis par le script.
 * Une année absente, ou une soirée sans phrase, se raconte seule : titre « Encore une couche » et
 * « {mois}, {titre} à {ville} » (chapitres.js). Une nouvelle année apparaît donc sans rien toucher ;
 * on l'enrichit ensuite ici. Chaque titre et chaque phrase est une clé de js/i18n/de.js et en.js
 * (texte exact, avec ses {…}) : les y ajouter, puis npm run traductions.
 */
export const ANNEES = {
  2025: {
    titre: "Les premières nuits",
    soirees: {
      "fete-musique-wissembourg-2025": "{mois}, la Fête de la musique à {ville}",
      "ice-boiler-v1-2025": "{mois}, la première ICE BOILER à {ville}"
    }
  },
  2026: {
    titre: "La série continue",
    soirees: {
      "center-drop-2026": "{mois}, Center Drop à {ville}",
      "ice-boiler-v2-2026": "{mois}, ICE BOILER revient pour une deuxième édition"
    }
  }
};
