-- Extrait audio d'une soirée (facultatif) : quelques secondes d'un set, que l'on peut écouter sur la page
-- Événements (bouton « Écouter un extrait » du billet, ou survol avec « Son au survol »). Sans extrait,
-- rien ne change.
-- Fichiers MP3 contrôlés et nettoyés à l'import (services/audio.mjs : trames MPEG vérifiées une à une,
-- métadonnées ID3 retirées), stockés dans CMS_DATA_DIR/media/audio/<uid>.mp3, publiés tels quels dans
-- assets/audio/cms/ à la mise en ligne. storage = 'repo' : extrait déjà présent dans le dépôt (import initial).
CREATE TABLE audio_files (
  id INTEGER PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  storage TEXT NOT NULL CHECK (storage IN ('upload', 'repo')),
  repo_path TEXT NOT NULL DEFAULT '',
  original_name TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  -- Durée en secondes (calculée sur les trames)
  duration REAL NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
ALTER TABLE events ADD COLUMN audio_id INTEGER REFERENCES audio_files(id) ON DELETE SET NULL;
