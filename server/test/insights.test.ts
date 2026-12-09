import { addDays } from '@shared/dates';
import { beforeEach, describe, expect, it } from 'vitest';
import { computeInsights, pearson } from '../src/services/insights';
import { createTestApp, type TestContext } from './helpers';

describe('pearson', () => {
  it('gives 1, -1 and null for perfect, inverse and constant series', () => {
    expect(pearson([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(pearson([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1);
    expect(pearson([1, 2, 3], [5, 5, 5])).toBeNull();
    expect(pearson([1], [1])).toBeNull();
  });

  it('matches a known value', () => {
    expect(pearson([1, 2, 3, 4, 5], [2, 1, 4, 3, 5])).toBeCloseTo(0.8);
  });
});

describe('computeInsights', () => {
  const days = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05', '2026-01-06'];
  const values = (list: (number | null)[]) =>
    new Map(list.flatMap((v, i) => (v === null ? [] : [[days[i]!, v] as [string, number]])));

  it('compares yes days with no days and counts days without the property as no', () => {
    const result = computeInsights(
      {
        days,
        ratings: [{ id: 1, min: 1, max: 10 }],
        properties: [{ id: 10 }],
        ratingValues: new Map([[1, values([8, 6, 4, 2, null, 5])]]),
        yesDates: new Map([[10, new Set(['2026-01-01', '2026-01-02', '2026-01-05'])]]),
      },
      2,
    );
    expect(result.properties).toEqual([
      {
        ratingId: 1,
        propertyId: 10,
        yes: { count: 2, average: 7 },
        no: { count: 3, average: 3.67 },
        difference: 3.33,
        relativeDifference: 0.37,
        enough: true,
      },
    ]);
  });

  it('marks pairs with too few days in a group and sorts them last', () => {
    const result = computeInsights({
      days,
      ratings: [
        { id: 1, min: 1, max: 10 },
        { id: 2, min: 1, max: 5 },
      ],
      properties: [{ id: 10 }],
      ratingValues: new Map([
        [1, values([9, 1, 1, 1, 1, 1])],
        [2, values([5, 1, 1, 1, 1, 1])],
      ]),
      yesDates: new Map([[10, new Set(['2026-01-01'])]]),
    }, 1);
    // Rating 2 (scale 1-5) moves 4 of 4 steps, rating 1 (1-10) 8 of 9: relative size decides.
    expect(result.properties.map((p) => [p.ratingId, p.difference, p.relativeDifference])).toEqual([
      [2, 4, 1],
      [1, 8, 0.89],
    ]);
    const strict = computeInsights({
      days,
      ratings: [{ id: 1, min: 1, max: 10 }],
      properties: [{ id: 10 }, { id: 11 }],
      ratingValues: new Map([[1, values([9, 1, 1, 1, 1, 1])]]),
      yesDates: new Map([
        [10, new Set(['2026-01-01'])],
        [11, new Set()],
      ]),
    });
    expect(strict.properties.every((p) => !p.enough)).toBe(true);
    const none = strict.properties.find((p) => p.propertyId === 11)!;
    expect(none.yes).toEqual({ count: 0, average: null });
    expect(none.difference).toBeNull();
  });

  it('correlates rating pairs on days with both values', () => {
    const result = computeInsights({
      days,
      ratings: [
        { id: 1, min: 1, max: 10 },
        { id: 2, min: 1, max: 10 },
        { id: 3, min: 1, max: 10 },
      ],
      properties: [],
      ratingValues: new Map([
        [1, values([1, 2, 3, 4, 5, 6])],
        [2, values([2, 4, 6, 8, 10, null])],
        [3, values([6, 5, 4, 3, 2, 2])],
      ]),
      yesDates: new Map(),
    });
    expect(result.ratings.map((r) => [r.aId, r.bId, r.count, r.correlation, r.enough])).toEqual([
      [1, 2, 5, 1, true],
      [2, 3, 5, -1, true],
      [1, 3, 6, -0.98, true],
    ]);
  });
});

describe('GET /api/insights', () => {
  let t: TestContext;
  let mood: number;
  let sleep: number;
  let sport: number;
  let sick: number;

  beforeEach(async () => {
    t = await createTestApp();
    const make = async (body: object) => (await t.call('POST', '/api/categories', body)).body.id as number;
    mood = await make({ name: 'Mood', icon: 'mdi-star', kind: 'rating' });
    sleep = await make({ name: 'Sleep', icon: 'mdi-sleep', kind: 'rating' });
    sport = await make({ name: 'Sport', icon: 'mdi-run', kind: 'boolean' });
    sick = await make({ name: 'Sick', icon: 'mdi-bed', kind: 'boolean' });
    const archived = await make({ name: 'Old', icon: 'mdi-history', kind: 'boolean' });
    await t.call('POST', `/api/categories/${archived}/archive`);
  });

  const put = (date: string, id: number, value: number | boolean) =>
    t.call('PUT', `/api/days/${date}/values/${id}`, { value });

  it('returns pairs with counts and averages for active categories', async () => {
    const start = '2026-03-01';
    for (let i = 0; i < 10; i++) {
      const date = addDays(start, i);
      const sporty = i % 2 === 0;
      await put(date, mood, sporty ? 8 : 5);
      await put(date, sleep, sporty ? 7 : 6);
      if (sporty) await put(date, sport, true);
    }
    // A day with only "Sick" recorded counts for the property but has no ratings.
    await put('2026-03-20', sick, true);
    // Outside the period.
    await put('2026-02-01', mood, 1);

    const res = await t.call('GET', `/api/insights?from=${start}&to=2026-03-31`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ from: start, to: '2026-03-31', minDays: 5, days: 11 });
    expect(res.body.properties).toHaveLength(4);
    expect(res.body.properties[0]).toEqual({
      ratingId: mood,
      propertyId: sport,
      yes: { count: 5, average: 8 },
      no: { count: 5, average: 5 },
      difference: 3,
      relativeDifference: 0.33,
      enough: true,
    });
    const sickMood = res.body.properties.find((p: { ratingId: number; propertyId: number }) =>
      p.ratingId === mood && p.propertyId === sick);
    expect(sickMood).toMatchObject({ yes: { count: 0, average: null }, no: { count: 10 }, enough: false });
    expect(res.body.ratings).toEqual([{ aId: mood, bId: sleep, count: 10, correlation: 1, enough: true }]);

    const all = await t.call('GET', '/api/insights?to=2026-03-31');
    expect(all.body.from).toBeNull();
    expect(all.body.days).toBe(12);
  });

  it('validates the dates', async () => {
    expect((await t.call('GET', '/api/insights')).status).toBe(400);
    expect((await t.call('GET', '/api/insights?from=2026-03-02&to=2026-03-01')).status).toBe(400);
    expect((await t.call('GET', '/api/insights?from=2026-02-30&to=2026-03-01')).status).toBe(400);
  });
});
