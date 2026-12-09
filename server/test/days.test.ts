import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestContext } from './helpers';

let t: TestContext;
let ids: { rating: number; bool: number; goals: number; reflection: number };

beforeEach(async () => {
  t = await createTestApp();
  const make = async (body: object) => (await t.call('POST', '/api/categories', body)).body.id as number;
  const rating = await make({ name: 'Day score', icon: 'mdi-star', kind: 'rating' });
  const bool = await make({ name: 'Was sick', icon: 'mdi-bed', kind: 'boolean' });
  const goals = await make({ name: 'Goals for tomorrow', icon: 'mdi-flag', kind: 'text' });
  const reflection = await make({ name: 'Reflection', icon: 'mdi-lightbulb', kind: 'text', reflectsCategoryId: goals });
  ids = { rating, bool, goals, reflection };
});

const put = (date: string, id: number, value: unknown) => t.call('PUT', `/api/days/${date}/values/${id}`, { value });

describe('reading and writing a day', () => {
  it('returns null for every category on an empty day', async () => {
    const res = await t.call('GET', '/api/days/2026-03-01');
    expect(res.status).toBe(200);
    expect(Object.values(res.body.values)).toEqual([null, null, null, null]);
  });

  it('stores values of each kind', async () => {
    expect((await put('2026-03-01', ids.rating, 7)).body.value).toBe(7);
    await put('2026-03-01', ids.bool, false);
    await put('2026-03-01', ids.goals, 'Walk\nRead');
    const day = (await t.call('GET', '/api/days/2026-03-01')).body;
    expect(day.values[ids.rating]).toBe(7);
    expect(day.values[ids.bool]).toBe(false);
    expect(day.values[ids.goals]).toBe('Walk\nRead');
  });

  it('keeps "not recorded" distinct from "no"', async () => {
    await put('2026-03-01', ids.bool, false);
    expect((await t.call('GET', '/api/days/2026-03-01')).body.values[ids.bool]).toBe(false);
    await put('2026-03-01', ids.bool, null);
    expect((await t.call('GET', '/api/days/2026-03-01')).body.values[ids.bool]).toBeNull();
  });

  it('rejects invalid values', async () => {
    expect((await put('2026-03-01', ids.rating, 11)).status).toBe(400);
    expect((await put('2026-03-01', ids.rating, 0)).status).toBe(400);
    expect((await put('2026-03-01', ids.rating, 5.5)).status).toBe(400);
    expect((await put('2026-03-01', ids.rating, '5')).status).toBe(400);
    expect((await put('2026-03-01', ids.bool, 1)).status).toBe(400);
    expect((await put('2026-03-01', ids.goals, 'x'.repeat(10_001))).status).toBe(400);
    expect((await put('2026-02-30', ids.rating, 5)).status).toBe(400);
    expect((await put('2026-03-01', 999, 5)).status).toBe(404);
  });

  it('treats empty text as not recorded and removes empty days', async () => {
    await put('2026-03-01', ids.goals, '   ');
    expect((await t.call('GET', '/api/days')).body.days).toHaveLength(0);
    await put('2026-03-01', ids.goals, 'x');
    await put('2026-03-01', ids.goals, '');
    expect(t.db.prepare('SELECT COUNT(*) AS n FROM day').get()).toEqual({ n: 0 });
  });

  it('refuses writes to archived categories', async () => {
    await t.call('POST', `/api/categories/${ids.bool}/archive`);
    expect((await put('2026-03-01', ids.bool, true)).status).toBe(409);
  });
});

describe('reflections', () => {
  it('shows the linked category value from the previous day', async () => {
    await put('2026-02-28', ids.goals, 'Call mum');
    const day = (await t.call('GET', '/api/days/2026-03-01')).body;
    expect(day.reflections[ids.reflection]).toEqual({ date: '2026-02-28', value: 'Call mum' });
    expect(day.reflections[ids.goals]).toBeUndefined();
  });

  it('reports nothing recorded on the previous day', async () => {
    const day = (await t.call('GET', '/api/days/2026-01-01')).body;
    expect(day.reflections[ids.reflection]).toEqual({ date: '2025-12-31', value: null });
  });
});

describe('history', () => {
  beforeEach(async () => {
    await put('2026-03-01', ids.rating, 5);
    await put('2026-03-02', ids.bool, true);
    await put('2026-03-04', ids.rating, 8);
    await put('2026-03-04', ids.goals, 'Rest');
  });

  it('lists days with values newest first, skipping empty days', async () => {
    const res = (await t.call('GET', '/api/days')).body;
    expect(res.days.map((d: { date: string }) => d.date)).toEqual(['2026-03-04', '2026-03-02', '2026-03-01']);
    expect(res.days[0].values).toEqual({ [ids.rating]: 8, [ids.goals]: 'Rest' });
    expect(res.nextBefore).toBeNull();
  });

  it('filters by category and date range', async () => {
    const byCat = (await t.call('GET', `/api/days?categoryId=${ids.rating}`)).body.days;
    expect(byCat.map((d: { date: string }) => d.date)).toEqual(['2026-03-04', '2026-03-01']);
    const range = (await t.call('GET', '/api/days?from=2026-03-02&to=2026-03-03')).body.days;
    expect(range.map((d: { date: string }) => d.date)).toEqual(['2026-03-02']);
  });

  it('pages with before', async () => {
    const first = (await t.call('GET', '/api/days?limit=2')).body;
    expect(first.days).toHaveLength(2);
    expect(first.nextBefore).toBe('2026-03-02');
    const second = (await t.call('GET', `/api/days?limit=2&before=${first.nextBefore}`)).body;
    expect(second.days.map((d: { date: string }) => d.date)).toEqual(['2026-03-01']);
    expect(second.nextBefore).toBeNull();
  });

  it('hides archived categories', async () => {
    await t.call('POST', `/api/categories/${ids.bool}/archive`);
    const res = (await t.call('GET', '/api/days')).body;
    expect(res.days.map((d: { date: string }) => d.date)).toEqual(['2026-03-04', '2026-03-01']);
  });

  it('returns values for one category over a range', async () => {
    const res = (await t.call('GET', `/api/values?categoryId=${ids.rating}&from=2026-03-01&to=2026-03-31`)).body;
    expect(res.points).toEqual([
      { date: '2026-03-01', value: 5 },
      { date: '2026-03-04', value: 8 },
    ]);
    expect((await t.call('GET', `/api/values?categoryId=${ids.rating}&from=2026-03-05&to=2026-03-01`)).status).toBe(400);
  });

  it('reports a yes/no property as "no" on every recorded day unless marked yes', async () => {
    await put('2026-04-01', ids.rating, 6); // recorded day, property left alone
    await put('2026-04-02', ids.bool, true);
    await put('2026-04-03', ids.bool, false); // an explicit "no" is still "no"
    const res = (await t.call('GET', `/api/values?categoryId=${ids.bool}&from=2026-04-01&to=2026-04-30`)).body;
    expect(res.points).toEqual([
      { date: '2026-04-01', value: false },
      { date: '2026-04-02', value: true },
      { date: '2026-04-03', value: false },
    ]);
  });
});
