/**
 * Versioned schema migrations. Append new entries; never edit an applied one.
 * Kept as TypeScript strings so they are bundled into the server build.
 */
import type { Db } from './database';

export interface Migration {
  version: number;
  name: string;
  sql: string;
  /** Data changes that are easier in code; runs after `sql`, in the same transaction. */
  run?: (db: Db) => void;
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
  {
    version: 3,
    name: 'reminders and push subscriptions',
    sql: `
      CREATE TABLE reminder (
        id                 INTEGER PRIMARY KEY,
        time               TEXT NOT NULL CHECK (time GLOB '[0-2][0-9]:[0-5][0-9]'),
        days               TEXT NOT NULL,
        only_if_not_filled INTEGER NOT NULL DEFAULT 0 CHECK (only_if_not_filled IN (0, 1)),
        message            TEXT,
        enabled            INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
        last_sent_date     TEXT,
        created_at         TEXT NOT NULL,
        updated_at         TEXT NOT NULL
      );
      CREATE TABLE push_subscription (
        id              INTEGER PRIMARY KEY,
        endpoint        TEXT NOT NULL UNIQUE,
        p256dh          TEXT NOT NULL,
        auth            TEXT NOT NULL,
        label           TEXT NOT NULL,
        created_at      TEXT NOT NULL,
        last_success_at TEXT
      );
    `,
  },
  {
    version: 4,
    name: 'rating style and layout width',
    sql: `
      ALTER TABLE category ADD COLUMN rating_style TEXT NOT NULL DEFAULT 'buttons'
        CHECK (rating_style IN ('buttons', 'slider'));
      ALTER TABLE category ADD COLUMN full_width INTEGER NOT NULL DEFAULT 0 CHECK (full_width IN (0, 1));
      UPDATE category SET full_width = 1 WHERE kind = 'text';
      ALTER TABLE category_group ADD COLUMN full_width INTEGER NOT NULL DEFAULT 0 CHECK (full_width IN (0, 1));
    `,
  },
  {
    version: 5,
    name: 'shared top-level order of groups and ungrouped categories',
    sql: '',
    // Groups and ungrouped categories now share one order. Number them so the
    // day page looks as before: ungrouped ratings, groups, ungrouped yes/no,
    // ungrouped text. Grouped categories follow, keeping their order.
    run: (db) => {
      const groups = db.prepare('SELECT id FROM category_group ORDER BY sort_order, id').all() as { id: number }[];
      const cats = db
        .prepare(
          `SELECT c.id, c.kind, g.id AS group_id FROM category c
           LEFT JOIN category_group g ON g.id = c.group_id ORDER BY c.sort_order, c.id`,
        )
        .all() as { id: number; kind: string; group_id: number | null }[];
      const ungrouped = (kind: string) => cats.filter((c) => c.group_id === null && c.kind === kind);
      const setCat = db.prepare('UPDATE category SET sort_order = ? WHERE id = ?');
      const setGroup = db.prepare('UPDATE category_group SET sort_order = ? WHERE id = ?');
      let pos = 0;
      for (const c of ungrouped('rating')) setCat.run(pos++, c.id);
      for (const g of groups) setGroup.run(pos++, g.id);
      for (const c of ungrouped('boolean')) setCat.run(pos++, c.id);
      for (const c of ungrouped('text')) setCat.run(pos++, c.id);
      for (const c of cats.filter((c) => c.group_id !== null)) setCat.run(pos++, c.id);
    },
  },
  {
    version: 6,
    name: 'required categories',
    sql: `ALTER TABLE category ADD COLUMN required INTEGER NOT NULL DEFAULT 0 CHECK (required IN (0, 1));`,
  },
  {
    version: 7,
    name: 'full-text search index on text entries',
    // FTS5 index of every text value, kept in sync by triggers. unicode61 with
    // remove_diacritics folds case and accents, so "cafe" finds "Café".
    sql: `
      CREATE VIRTUAL TABLE entry_search USING fts5(
        body, date UNINDEXED, category_id UNINDEXED,
        tokenize = 'unicode61 remove_diacritics 2'
      );
      INSERT INTO entry_search (body, date, category_id)
        SELECT text_value, date, category_id FROM entry_value WHERE text_value IS NOT NULL;
      CREATE TRIGGER entry_search_insert AFTER INSERT ON entry_value WHEN new.text_value IS NOT NULL BEGIN
        INSERT INTO entry_search (body, date, category_id) VALUES (new.text_value, new.date, new.category_id);
      END;
      CREATE TRIGGER entry_search_update AFTER UPDATE ON entry_value
        WHEN old.text_value IS NOT new.text_value OR old.date <> new.date OR old.category_id <> new.category_id
      BEGIN
        DELETE FROM entry_search WHERE date = old.date AND category_id = old.category_id;
        INSERT INTO entry_search (body, date, category_id)
          SELECT new.text_value, new.date, new.category_id WHERE new.text_value IS NOT NULL;
      END;
      CREATE TRIGGER entry_search_delete AFTER DELETE ON entry_value WHEN old.text_value IS NOT NULL BEGIN
        DELETE FROM entry_search WHERE date = old.date AND category_id = old.category_id;
      END;
    `,
  },
  {
    version: 8,
    name: 'goals',
    sql: `
      CREATE TABLE goal (
        id           INTEGER PRIMARY KEY,
        category_id  INTEGER NOT NULL REFERENCES category(id) ON DELETE CASCADE,
        condition    TEXT NOT NULL CHECK (condition IN ('yes', 'atLeast', 'atMost')),
        threshold    INTEGER,
        target_count INTEGER NOT NULL CHECK (target_count >= 1),
        period       TEXT NOT NULL CHECK (period IN ('day', 'week', 'month')),
        active       INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
        created_at   TEXT NOT NULL,
        updated_at   TEXT NOT NULL,
        CHECK (condition = 'yes' OR threshold IS NOT NULL)
      );
      CREATE INDEX goal_category ON goal (category_id);
    `,
  },
];
