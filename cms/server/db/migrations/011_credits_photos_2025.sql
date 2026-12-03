-- Crédit des photos d'ICE BOILER 2025 : jusqu'ici écrit seulement dans le code du site
-- (js/components/photo-credit.js, reconnu au dossier de l'image). Il est reporté dans la médiathèque,
-- où se saisit désormais le crédit de chaque photo : ces photos ne sont plus signalées « Sans crédit ».
-- Rien de visible ne change : le site affiche le même texte (« Crédit photo : … »). Un crédit déjà
-- saisi n'est jamais remplacé.
UPDATE media SET credit = 'Jennifer Samtmann (Nebula Studio)'
  WHERE storage = 'repo' AND repo_path LIKE 'assets/img/gallery/2025/ice-boiler/%' AND credit = '';
