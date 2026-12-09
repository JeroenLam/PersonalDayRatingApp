import { describe, expect, it } from 'vitest';
import { migrate, openDatabase, transaction } from '../src/db/database';
import { migrations } from '../src/db/migrations';

const now = '2026-01-01T00:00:00.000Z';

describe('migrations', () => {
  it('applies pending migrations once', () => {
    const db = openDatabase(':memory:');
    expect(migrate(db)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(migrate(db)).toEqual([]);
  });

  it('makes existing text fields full width when adding layout widths (v4)', () => {
    const db = openDatabase(':memory:');
    migrate(db, migrations.filter((m) => m.version < 4));
    const insert = db.prepare(
      `INSERT INTO category (name, icon, kind, min_value, max_value, sort_order, created_at, updated_at)
       VALUES (?, 'mdi-star', ?, ?, ?, 0, ?, ?)`,
    );
    insert.run('Score', 'rating', 1, 10, now, now);
    insert.run('Notes', 'text', null, null, now, now);
    db.prepare(`INSERT INTO category_group (name, sort_order, created_at, updated_at) VALUES ('Work', 0, ?, ?)`).run(now, now);
    expect(migrate(db, migrations.filter((m) => m.version <= 4))).toEqual([4]);
    expect(db.prepare('SELECT name, rating_style, full_width FROM category ORDER BY name').all()).toEqual([
      { name: 'Notes', rating_style: 'buttons', full_width: 1 },
      { name: 'Score', rating_style: 'buttons', full_width: 0 },
    ]);
    expect(db.prepare('SELECT full_width FROM category_group').get()).toEqual({ full_width: 0 });
  });

  it('keeps the day page order when groups and categories start sharing one order (v5)', () => {
    const db = openDatabase(':memory:');
    migrate(db, migrations.filter((m) => m.version < 5));
    const group = db.prepare(`INSERT INTO category_group (name, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?)`);
    group.run('Work', 0, now, now);
    group.run('Health', 1, now, now);
    const cat = db.prepare(
      `INSERT INTO category (name, icon, kind, group_id, sort_order, created_at, updated_at, min_value, max_value)
       VALUES (?, 'mdi-star', ?, ?, ?, ?, ?, ?, ?)`,
    );
    // Old order mixed the kinds; the day page showed ratings, groups, yes/no, text.
    cat.run('Notes', 'text', null, 0, now, now, null, null);
    cat.run('Sick', 'boolean', null, 1, now, now, null, null);
    cat.run('Mood', 'rating', null, 2, now, now, 1, 10);
    cat.run('Office', 'boolean', 1, 3, now, now, null, null);
    cat.run('Late', 'boolean', 1, 4, now, now, null, null);
    expect(migrate(db, migrations.filter((m) => m.version <= 5))).toEqual([5]);
    const rows = db
      .prepare(
        `SELECT name, sort_order AS pos FROM category WHERE group_id IS NULL
         UNION ALL SELECT '[' || name || ']', sort_order FROM category_group ORDER BY pos`,
      )
      .all() as { name: string }[];
    expect(rows.map((r) => r.name)).toEqual(['Mood', '[Work]', '[Health]', 'Sick', 'Notes']);
    const grouped = db.prepare('SELECT name FROM category WHERE group_id = 1 ORDER BY sort_order').all();
    expect(grouped).toEqual([{ name: 'Office' }, { name: 'Late' }]);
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
