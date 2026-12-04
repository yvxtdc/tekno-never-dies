-- Comptes : photo de profil (facultative) et préférences de l'interface d'administration.
-- La photo est stockée dans la base (WebP 256 × 256, une dizaine de Ko) : elle suit les sauvegardes et
-- restaurations de la base, sans dossier supplémentaire à sauvegarder. Sans photo : l'initiale du nom.
-- Préférences (JSON) : langue de l'interface (fr, de, en), taille du texte, animations réduites.
-- Rien ne change pour les comptes existants : pas de photo, préférences par défaut (français).
ALTER TABLE users ADD COLUMN avatar BLOB;
ALTER TABLE users ADD COLUMN avatar_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN preferences TEXT NOT NULL DEFAULT '{}';
