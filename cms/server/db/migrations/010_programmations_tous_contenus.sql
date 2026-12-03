-- Programmations étendues (services/schedule-targets.mjs) : albums de la galerie, étapes de « Notre
-- histoire » et infos de l'association deviennent programmables comme les soirées. Comme pour les autres
-- contenus (migration 005), chaque ligne reçoit une génération : numéro immuable, jamais réutilisé, qui
-- distingue un contenu supprimé d'un nouveau contenu ayant reçu le même identifiant.
-- Rien de visible ne change : les données existantes sont conservées telles quelles.
ALTER TABLE gallery_albums ADD COLUMN generation INTEGER;
ALTER TABLE history_items ADD COLUMN generation INTEGER;
ALTER TABLE site_info ADD COLUMN generation INTEGER;
INSERT INTO content_generations (entity_type, entity_id)
  SELECT 'album', id FROM gallery_albums UNION ALL SELECT 'timeline', id FROM history_items UNION ALL SELECT 'association', id FROM site_info;
UPDATE gallery_albums SET generation = (SELECT g.id FROM content_generations g WHERE g.entity_type = 'album' AND g.entity_id = gallery_albums.id);
UPDATE history_items SET generation = (SELECT g.id FROM content_generations g WHERE g.entity_type = 'timeline' AND g.entity_id = history_items.id);
UPDATE site_info SET generation = (SELECT g.id FROM content_generations g WHERE g.entity_type = 'association' AND g.entity_id = site_info.id);
CREATE UNIQUE INDEX gallery_albums_generation ON gallery_albums(generation);
CREATE UNIQUE INDEX history_items_generation ON history_items(generation);
CREATE UNIQUE INDEX site_info_generation ON site_info(generation);
CREATE TRIGGER gallery_albums_generation_insert AFTER INSERT ON gallery_albums BEGIN
  INSERT INTO content_generations (entity_type, entity_id) VALUES ('album', NEW.id);
  UPDATE gallery_albums SET generation = last_insert_rowid() WHERE id = NEW.id;
END;
CREATE TRIGGER history_items_generation_insert AFTER INSERT ON history_items BEGIN
  INSERT INTO content_generations (entity_type, entity_id) VALUES ('timeline', NEW.id);
  UPDATE history_items SET generation = last_insert_rowid() WHERE id = NEW.id;
END;
-- Versions déjà enregistrées des étapes (« timeline ») : rattachées à leur génération.
UPDATE revisions SET generation = (SELECT h.generation FROM history_items h WHERE h.id = revisions.entity_id)
  WHERE entity_type = 'timeline' AND generation IS NULL;

-- Types programmables : la contrainte CHECK de scheduled_changes (migration 005) accepte les nouveaux
-- types. SQLite ne modifie pas une contrainte : la table est reconstruite à l'identique, données et
-- numéros conservés. Le journal (scheduled_change_log) la référence avec ON DELETE CASCADE : jamais de
-- DROP d'une table encore référencée (il effacerait le journal). Ordre : renommer les deux tables (la
-- référence suit le renommage), recréer, copier, supprimer l'ancien journal PUIS l'ancienne table.
ALTER TABLE scheduled_change_log RENAME TO scheduled_change_log_v5;
ALTER TABLE scheduled_changes RENAME TO scheduled_changes_v5;
CREATE TABLE scheduled_changes (
  id INTEGER PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('event', 'artist', 'venue', 'faq', 'team', 'album', 'timeline', 'association')),
  entity_id INTEGER NOT NULL,
  -- Génération du contenu visé (voir content_generations) : un identifiant réutilisé par SQLite après
  -- une suppression ne désigne pas le même contenu (la programmation échoue au lieu de le modifier).
  entity_generation INTEGER NOT NULL,
  -- Nom du contenu à la programmation (reste lisible si le contenu est supprimé ensuite).
  entity_label TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  changes TEXT NOT NULL,
  run_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'applied', 'published', 'conflict', 'blocked', 'failed', 'cancelled')),
  depends_on TEXT NOT NULL DEFAULT '[]',
  base_version INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0,
  -- Dernier résultat lisible (motif du conflit, de l'échec, du blocage…) et détails (JSON).
  result TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '{}',
  revision_id INTEGER,
  publication_id INTEGER,
  applied_at TEXT,
  published_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
INSERT INTO scheduled_changes SELECT * FROM scheduled_changes_v5;
CREATE TABLE scheduled_change_log (
  id INTEGER PRIMARY KEY,
  change_id INTEGER NOT NULL REFERENCES scheduled_changes(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
INSERT INTO scheduled_change_log SELECT * FROM scheduled_change_log_v5;
DROP TABLE scheduled_change_log_v5;
DROP TABLE scheduled_changes_v5;
CREATE INDEX scheduled_changes_due ON scheduled_changes(status, run_at, id);
CREATE INDEX scheduled_changes_entity ON scheduled_changes(entity_type, entity_id);
CREATE INDEX scheduled_change_log_change ON scheduled_change_log(change_id, id);
