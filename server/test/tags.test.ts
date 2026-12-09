import { beforeEach, describe, expect, it } from 'vitest';
import { migrate, openDatabase } from '../src/db/database';
import { migrations } from '../src/db/migrations';
import { missingRequired } from '../src/services/reminders';
import { createTestApp, type TestContext } from './helpers';

let t: TestContext;
const put = (date: string, id: number, value: unknown) => t.call('PUT', `/api/days/${date}/values/${id}`, { value });
const emotions = {
  name: 'Emotions',
  icon: 'mdi-emoticon-outline',
  kind: 'tags',
  options: [{ name: 'Happy', color: 'yellow' }, { name: 'Anxious', icon: 'mdi-alert' }, { name: 'Tired' }],
};

beforeEach(async () => {
  t = await createTestApp();
});

async function createEmotions() {
  const res = await t.call('POST', '/api/categories', emotions);
  expect(res.status).toBe(201);
  const [happy, anxious, tired] = res.body.options as { id: number }[];
  return { id: res.body.id as number, happy: happy!.id, anxious: anxious!.id, tired: tired!.id };
}

describe('tag list categories', () => {
  it('creates a category with options in order', async () => {
    const res = await t.call('POST', '/api/categories', emotions);
    expect(res.body).toMatchObject({ kind: 'tags', minValue: null, fullWidth: false });
    expect(res.body.options).toMatchObject([
      { name: 'Happy', color: 'yellow', icon: null, sortOrder: 0, archived: false },
      { name: 'Anxious', icon: 'mdi-alert', color: null, sortOrder: 1 },
      { name: 'Tired', sortOrder: 2 },
    ]);
    const list = await t.call('GET', '/api/categories');
    expect(list.body[0].options).toHaveLength(3);
  });

  it('validates options', async () => {
    const bad = async (options: unknown[]) => (await t.call('POST', '/api/categories', { ...emotions, options })).status;
    expect(await bad([{ name: ' ' }])).toBe(400);
    expect(await bad([{ name: 'a;b' }])).toBe(400);
    expect(await bad([{ name: 'Happy', color: 'magenta' }])).toBe(400);
    expect(await bad([{ name: 'Happy' }, { name: 'HAPPY' }])).toBe(409);
    const rating = await t.call('POST', '/api/categories', { name: 'Score', icon: 'mdi-star', kind: 'rating', options: [{ name: 'x' }] });
    expect(rating.status).toBe(400);
  });

  it('other kinds have no options', async () => {
    const res = await t.call('POST', '/api/categories', { name: 'Score', icon: 'mdi-star', kind: 'rating' });
    expect(res.body.options).toEqual([]);
  });

  it('renames, reorders, adds and archives options without touching stored values', async () => {
    const c = await createEmotions();
    await put('2026-03-01', c.id, [c.tired, c.happy]);
    const res = await t.call('PATCH', `/api/categories/${c.id}`, {
      options: [
        { id: c.tired, name: 'Exhausted' },
        { id: c.happy, name: 'Happy', archived: true },
        { id: c.anxious, name: 'Anxious' },
        { name: 'Calm', color: 'blue' },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.body.category.options.map((o: { name: string; archived: boolean }) => [o.name, o.archived])).toEqual([
      ['Exhausted', false],
      ['Happy', true],
      ['Anxious', false],
      ['Calm', false],
    ]);
    const day = await t.call('GET', '/api/days/2026-03-01');
    expect(day.body.values[c.id]).toEqual([c.happy, c.tired].sort((a, b) => a - b));
  });

  it('deletes unused options left out of the list, but not used ones', async () => {
    const c = await createEmotions();
    await put('2026-03-01', c.id, [c.happy]);
    const used = await t.call('PATCH', `/api/categories/${c.id}`, { options: [{ id: c.anxious, name: 'Anxious' }] });
    expect(used.status).toBe(409);
    expect(used.body.error).toBe('option_in_use');
    const ok = await t.call('PATCH', `/api/categories/${c.id}`, {
      options: [{ id: c.happy, name: 'Happy' }, { id: c.anxious, name: 'Anxious' }],
    });
    expect(ok.body.category.options.map((o: { id: number }) => o.id)).toEqual([c.happy, c.anxious]);
  });

  it('rejects options of another category', async () => {
    const c = await createEmotions();
    const other = (await t.call('POST', '/api/categories', { ...emotions, name: 'Activities' })).body;
    const res = await t.call('PATCH', `/api/categories/${c.id}`, { options: [{ id: other.options[0].id, name: 'Gym' }] });
    expect(res.status).toBe(400);
  });

  it('adds one option, restoring an archived one with the same name', async () => {
    const c = await createEmotions();
    const added = await t.call('POST', `/api/categories/${c.id}/options`, { name: 'Calm' });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({ name: 'Calm', sortOrder: 3, archived: false });
    expect((await t.call('POST', `/api/categories/${c.id}/options`, { name: 'calm' })).status).toBe(409);

    await t.call('PATCH', `/api/categories/${c.id}`, {
      options: [
        { id: c.happy, name: 'Happy', archived: true },
        { id: c.anxious, name: 'Anxious' },
        { id: c.tired, name: 'Tired' },
        { id: added.body.id, name: 'Calm' },
      ],
    });
    const restored = await t.call('POST', `/api/categories/${c.id}/options`, { name: 'happy' });
    expect(restored.body).toMatchObject({ id: c.happy, name: 'Happy', archived: false });

    const rating = (await t.call('POST', '/api/categories', { name: 'Score', icon: 'mdi-star', kind: 'rating' })).body;
    expect((await t.call('POST', `/api/categories/${rating.id}/options`, { name: 'x' })).status).toBe(400);
  });
});

describe('tag values', () => {
  it('stores a sorted set of option ids; an empty set is "not recorded"', async () => {
    const c = await createEmotions();
    const res = await put('2026-03-01', c.id, [c.tired, c.happy]);
    expect(res.status).toBe(200);
    expect(res.body.value).toEqual([c.happy, c.tired]);
    expect((await t.call('GET', '/api/days/2026-03-01')).body.values[c.id]).toEqual([c.happy, c.tired]);

    expect((await put('2026-03-01', c.id, [])).body.value).toBeNull();
    expect((await t.call('GET', '/api/days/2026-03-01')).body.values[c.id]).toBeNull();
    expect((await t.call('GET', '/api/days')).body.days).toEqual([]);
  });

  it('rejects unknown, duplicate and wrongly typed values', async () => {
    const c = await createEmotions();
    expect((await put('2026-03-01', c.id, [c.happy, c.happy])).status).toBe(400);
    expect((await put('2026-03-01', c.id, [999])).status).toBe(400);
    expect((await put('2026-03-01', c.id, 'Happy')).status).toBe(400);
    expect((await put('2026-03-01', c.id, [1.5])).status).toBe(400);
    const score = (await t.call('POST', '/api/categories', { name: 'Score', icon: 'mdi-star', kind: 'rating' })).body;
    expect((await put('2026-03-01', score.id, [1])).status).toBe(400);
  });

  it('keeps an archived option on a day that has it, but does not allow choosing it again', async () => {
    const c = await createEmotions();
    await put('2026-03-01', c.id, [c.happy]);
    await t.call('PATCH', `/api/categories/${c.id}`, {
      options: [
        { id: c.happy, name: 'Happy', archived: true },
        { id: c.anxious, name: 'Anxious' },
        { id: c.tired, name: 'Tired' },
      ],
    });
    expect((await put('2026-03-01', c.id, [c.happy, c.tired])).status).toBe(200);
    expect((await put('2026-03-02', c.id, [c.happy])).status).toBe(400);
  });

  it('shows tags in history and as a list per day in /api/values, empty on days without tags', async () => {
    const c = await createEmotions();
    const score = (await t.call('POST', '/api/categories', { name: 'Score', icon: 'mdi-star', kind: 'rating' })).body;
    await put('2026-03-01', c.id, [c.happy]);
    await put('2026-03-02', score.id, 5);
    const history = await t.call('GET', `/api/days?categoryId=${c.id}`);
    expect(history.body.days).toEqual([{ date: '2026-03-01', values: { [c.id]: [c.happy] } }]);
    const values = await t.call('GET', `/api/values?categoryId=${c.id}&from=2026-03-01&to=2026-03-03`);
    expect(values.body.points).toEqual([
      { date: '2026-03-01', value: [c.happy] },
      { date: '2026-03-02', value: [] },
    ]);
  });

  it('counts a required tag list as missing until a tag is chosen', async () => {
    const c = await createEmotions();
    await t.call('PATCH', `/api/categories/${c.id}`, { required: true });
    expect(missingRequired(t.db, '2026-03-01')).toEqual(['Emotions']);
    await put('2026-03-01', c.id, [c.anxious]);
    expect(missingRequired(t.db, '2026-03-01')).toEqual([]);
  });

  it('deletes values with the category', async () => {
    const c = await createEmotions();
    await put('2026-03-01', c.id, [c.happy]);
    expect((await t.call('DELETE', `/api/categories/${c.id}?confirm=true`)).body).toEqual({ deletedValues: 1 });
    expect(t.db.prepare('SELECT COUNT(*) AS n FROM tag_option').get()).toEqual({ n: 0 });
  });
});

describe('migration 9 (tag lists)', () => {
  it('allows the tags kind and keeps existing categories, values and foreign keys', () => {
    const db = openDatabase(':memory:');
    migrate(db, migrations.filter((m) => m.version < 9));
    const now = new Date().toISOString();
    db.exec(`INSERT INTO category (id, name, icon, kind, sort_order, created_at, updated_at, full_width)
             VALUES (1, 'Goals', 'mdi-flag', 'text', 0, '${now}', '${now}', 1)`);
    db.exec(`INSERT INTO day (date, created_at, updated_at) VALUES ('2026-01-01', '${now}', '${now}')`);
    db.exec(`INSERT INTO entry_value (date, category_id, text_value, updated_at) VALUES ('2026-01-01', 1, 'Walk', '${now}')`);

    expect(migrate(db)).toEqual([9]);
    expect(db.prepare('SELECT name, full_width FROM category').all()).toEqual([{ name: 'Goals', full_width: 1 }]);
    expect(db.prepare('SELECT text_value, tags_value FROM entry_value').all()).toEqual([{ text_value: 'Walk', tags_value: null }]);
    db.exec(`INSERT INTO category (name, icon, kind, sort_order, created_at, updated_at) VALUES ('Mood', 'mdi-tag', 'tags', 1, '${now}', '${now}')`);
    expect(() =>
      db.exec(`INSERT INTO category (name, icon, kind, sort_order, created_at, updated_at) VALUES ('X', 'mdi-x', 'colour', 2, '${now}', '${now}')`),
    ).toThrow(/CHECK/);
    // Foreign keys still cascade.
    db.exec('DELETE FROM category WHERE id = 1');
    expect(db.prepare('SELECT COUNT(*) AS n FROM entry_value').get()).toEqual({ n: 0 });
    expect(db.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' });
  });
});
