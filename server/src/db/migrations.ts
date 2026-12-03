/**
 * Versioned schema migrations. Append new entries; never edit an applied one.
 * Kept as TypeScript strings so they are bundled into the server build.
 */
export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const migrations: Migration[] = [
  {
    version: 1,
    name: 'init',
    sql: `
      CREATE TABLE category (
        id                   INTEGER PRIMARY KEY,
        name                 TEXT NOT NULL,
        icon                 TEXT NOT NULL,
        kind                 TEXT NOT NULL CHECK (kind IN ('rating', 'boolean', 'text')),
        min_value            INTEGER,
        max_value            INTEGER,
        placeholder          TEXT,
        reflects_category_id INTEGER REFERENCES category(id) ON DELETE SET NULL,
        sort_order           INTEGER NOT NULL,
        archived_at          TEXT,
        created_at           TEXT NOT NULL,
        updated_at           TEXT NOT NULL,
        CHECK (reflects_category_id IS NULL OR reflects_category_id <> id),
        CHECK (kind <> 'rating' OR (min_value IS NOT NULL AND max_value IS NOT NULL AND min_value < max_value))
      );
      CREATE UNIQUE INDEX category_active_name ON category (lower(name)) WHERE archived_at IS NULL;

      CREATE TABLE day (
        date       TEXT PRIMARY KEY CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE entry_value (
        date        TEXT NOT NULL REFERENCES day(date) ON DELETE CASCADE,
        category_id INTEGER NOT NULL REFERENCES category(id) ON DELETE CASCADE,
        num_value   INTEGER,
        bool_value  INTEGER CHECK (bool_value IN (0, 1)),
        text_value  TEXT,
        updated_at  TEXT NOT NULL,
        PRIMARY KEY (date, category_id)
      );
      CREATE INDEX entry_value_category ON entry_value (category_id, date);

      CREATE TABLE settings (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE session (
        token_hash   TEXT PRIMARY KEY,
        created_at   TEXT NOT NULL,
        last_seen_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 2,
    name: 'category groups',
    sql: `
      CREATE TABLE category_group (
        id         INTEGER PRIMARY KEY,
        name       TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX category_group_name ON category_group (lower(name));
      ALTER TABLE category ADD COLUMN group_id INTEGER REFERENCES category_group(id) ON DELETE SET NULL;
    `,
  },
];
