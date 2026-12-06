-- Galerie : photo de couverture d'un album (page Galerie : carte de l'album, « À la une », en-tête de
-- l'album). C'est toujours une photo de l'album (vérifié par services/gallery.mjs) ; sans choix, la
-- première photo de l'album sert de couverture. Rien ne change pour les albums existants (NULL).
ALTER TABLE gallery_albums ADD COLUMN cover_media_id INTEGER REFERENCES media(id) ON DELETE SET NULL;
