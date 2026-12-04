import { describe, expect, it } from 'vitest';
import { migrate, openDatabase, transaction } from '../src/db/database';

const now = '2026-01-01T00:00:00.000Z';

describe('migrations', () => {
  it('applies pending migrations once', () => {
    const db = openDatabase(':memory:');
    expect(migrate(db)).toEqual([1, 2, 3]);
    expect(migrate(db)).toEqual([]);
  });

  it('rolls back a failing migration completely', () => {
    const db = openDatabase(':memory:');
    migrate(db);
    const bad = [{ version: 99, name: 'bad', sql: 'CREATE TABLE half_done (x INTEGER); SELECT * FROM missing_table;' }];
    expect(() => migrate(db, bad)).toThrow();
    const table = db.prepare("SELECT name FROM sqlite_master WHERE name = 'half_done'").get();
    expect(table).toBeUndefined();
    const version = db.prepare('SELECT version FROM schema_migrations WHERE version = 99').get();
    expect(version).toBeUndefined();
  });
});

describe('schema constraints', () => {
  const insert = (db: ReturnType<typeof openDatabase>, kind: string, extra = '') =>
    db.exec(
      `INSERT INTO category (name, icon, kind, sort_order, created_at, updated_at ${extra ? ', min_value, max_value' : ''})
       VALUES ('x${Math.random()}', 'mdi-x', '${kind}', 0, '${now}', '${now}' ${extra})`,
    );

  it('rejects unknown kinds', () => {
    const db = openDatabase(':memory:');
    migrate(db);
    expect(() => insert(db, 'colour')).toThrow(/CHECK/);
  });

  it('requires a valid range for ratings', () => {
    const db = openDatabase(':memory:');
    migrate(db);
    expect(() => insert(db, 'rating')).toThrow(/CHECK/);
    expect(() => insert(db, 'rating', ', 5, 5')).toThrow(/CHECK/);
    expect(() => insert(db, 'rating', ', 1, 10')).not.toThrow();
  });

  it('rejects a category reflecting on itself', () => {
    const db = openDatabase(':memory:');
    migrate(db);
    insert(db, 'text');
    expect(() => db.exec('UPDATE category SET reflects_category_id = id')).toThrow(/CHECK/);
  });

  it('cascades value deletion with the category', () => {
    const db = openDatabase(':memory:');
    migrate(db);
    insert(db, 'boolean');
    db.exec(`INSERT INTO day VALUES ('2026-01-01', '${now}', '${now}')`);
    db.exec(`INSERT INTO entry_value (date, category_id, bool_value, updated_at) VALUES ('2026-01-01', 1, 1, '${now}')`);
    db.exec('DELETE FROM category WHERE id = 1');
    expect(db.prepare('SELECT COUNT(*) AS n FROM entry_value').get()).toEqual({ n: 0 });
  });
});

describe('transaction', () => {
  it('rolls back on error and supports nesting', () => {
    const db = openDatabase(':memory:');
    db.exec('CREATE TABLE t (x INTEGER)');
    transaction(db, () => {
      db.exec('INSERT INTO t VALUES (1)');
      expect(() =>
        transaction(db, () => {
          db.exec('INSERT INTO t VALUES (2)');
          throw new Error('inner');
        }),
      ).toThrow('inner');
    });
    expect(db.prepare('SELECT x FROM t').all().map((r) => r.x)).toEqual([1]);
  });
});
