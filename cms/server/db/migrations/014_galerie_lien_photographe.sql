-- Galerie : lien du photographe d'un album (Instagram, site…), affiché sous son nom sur la page de l'album
-- et dans « À la une ». Adresse https:// vérifiée par services/gallery.mjs ; vide = pas de lien.
-- Rien ne change pour les albums existants ('').
ALTER TABLE gallery_albums ADD COLUMN credit_url TEXT NOT NULL DEFAULT '';
