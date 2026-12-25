-- Visuel du billet d'une soirée sur la page Événements (« Les nuits passées ») : au choix, une photo de la
-- médiathèque (pass_media_id) ou une illustration dessinée (pass_scene, identifiant de
-- js/components/pass-scenes.js, vérifié par services/events.mjs). Jamais les deux à la fois.
-- Sans choix (NULL), rien ne change : la couverture de l'album de la soirée, sinon le dessin automatique.
ALTER TABLE events ADD COLUMN pass_media_id INTEGER REFERENCES media(id) ON DELETE SET NULL;
ALTER TABLE events ADD COLUMN pass_scene TEXT;
