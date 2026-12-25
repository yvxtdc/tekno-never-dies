-- Teasing de la prochaine soirée (écran « Teasing », services/teaser.mjs) : les premiers indices d'une
-- soirée pas encore annoncée, affichés dans l'imprimante à billets de la page Événements. Une seule ligne
-- (id = 1), désactivée au départ : rien ne change sur le site tant que personne ne l'active.
-- Chaque info a un état : visible (shown), floutée (blurred : le site n'en reçoit que la longueur des
-- mots, jamais le texte) ou cachée (hidden). Exporté dans js/data/teaser.js. Programmable comme les
-- autres contenus : dévoiler une info à une date.
CREATE TABLE teaser (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  active INTEGER NOT NULL DEFAULT 0 CHECK (active IN (0, 1)),
  title TEXT NOT NULL DEFAULT '',
  title_state TEXT NOT NULL DEFAULT 'hidden' CHECK (title_state IN ('shown', 'blurred', 'hidden')),
  -- Date de la soirée (AAAA-MM-JJ) ; la précision dit ce qui s'affiche : la date, le mois ou la saison
  date TEXT NOT NULL DEFAULT '',
  date_precision TEXT NOT NULL DEFAULT 'day' CHECK (date_precision IN ('day', 'month', 'season')),
  date_state TEXT NOT NULL DEFAULT 'hidden' CHECK (date_state IN ('shown', 'blurred', 'hidden')),
  -- Lieu, en une ligne (ex. « Munchhausen ») : pas de traduction (nom de lieu)
  place TEXT NOT NULL DEFAULT '',
  place_state TEXT NOT NULL DEFAULT 'hidden' CHECK (place_state IN ('shown', 'blurred', 'hidden')),
  -- Line-up : [{ "name": "…", "state": "shown" | "blurred" | "hidden" }] (un état par nom)
  lineup TEXT NOT NULL DEFAULT '[]',
  -- Styles : ["Techno", "Trance"…], un état pour la liste
  genres TEXT NOT NULL DEFAULT '[]',
  genres_state TEXT NOT NULL DEFAULT 'hidden' CHECK (genres_state IN ('shown', 'blurred', 'hidden')),
  version INTEGER NOT NULL DEFAULT 1,
  generation INTEGER,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL
);
INSERT INTO teaser (id, updated_at) VALUES (1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

-- Génération (voir migration 005) : comme les infos de l'association, contenu unique numéroté une fois.
INSERT INTO content_generations (entity_type, entity_id) VALUES ('teaser', 1);
UPDATE teaser SET generation = (SELECT g.id FROM content_generations g WHERE g.entity_type = 'teaser' AND g.entity_id = 1);
CREATE UNIQUE INDEX teaser_generation ON teaser(generation);

-- Types programmables : la contrainte CHECK de scheduled_changes accepte « teaser ». Même reconstruction
-- que la migration 010 (données et numéros conservés ; le journal est recréé avant de supprimer
-- l'ancienne table, jamais de DROP d'une table encore référencée).
ALTER TABLE scheduled_change_log RENAME TO scheduled_change_log_v10;
ALTER TABLE scheduled_changes RENAME TO scheduled_changes_v10;
CREATE TABLE scheduled_changes (
  id INTEGER PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('event', 'artist', 'venue', 'faq', 'team', 'album', 'timeline', 'association', 'teaser')),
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
INSERT INTO scheduled_changes SELECT * FROM scheduled_changes_v10;
CREATE TABLE scheduled_change_log (
  id INTEGER PRIMARY KEY,
  change_id INTEGER NOT NULL REFERENCES scheduled_changes(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
INSERT INTO scheduled_change_log SELECT * FROM scheduled_change_log_v10;
DROP TABLE scheduled_change_log_v10;
DROP TABLE scheduled_changes_v10;
CREATE INDEX scheduled_changes_due ON scheduled_changes(status, run_at, id);
CREATE INDEX scheduled_changes_entity ON scheduled_changes(entity_type, entity_id);
CREATE INDEX scheduled_change_log_change ON scheduled_change_log(change_id, id);
