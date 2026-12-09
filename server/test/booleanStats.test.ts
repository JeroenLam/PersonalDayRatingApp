import { beforeEach, describe, expect, it } from 'vitest';
import type { BooleanCategoryStats, BooleanStatsResponse } from '@shared/booleanStats';
import { bucketRanges, bucketUnit } from '../src/services/booleanStats';
import { createTestApp, type TestContext } from './helpers';

let t: TestContext;
let mood: number;
let exercise: number;
let sick: number;
let note: number;

beforeEach(async () => {
  t = await createTestApp();
  const make = async (body: object) => (await t.call('POST', '/api/categories', body)).body.id as number;
  mood = await make({ name: 'Mood', icon: 'mdi-star', kind: 'rating' });
  exercise = await make({ name: 'Exercise', icon: 'mdi-run', kind: 'boolean' });
  sick = await make({ name: 'Sick', icon: 'mdi-bed', kind: 'boolean' });
  note = await make({ name: 'Note', icon: 'mdi-note', kind: 'text' });
});

const put = (date: string, id: number, value: number | boolean | string) =>
  t.call('PUT', `/api/days/${date}/values/${id}`, { value });
const stats = async (from: string, to: string) => {
  const res = await t.call('GET', `/api/stats/booleans?from=${from}&to=${to}`);
  expect(res.status).toBe(200);
  return res.body;
};
const of = (body: BooleanStatsResponse, id: number): BooleanCategoryStats =>
  body.categories.find((c) => c.categoryId === id)!;

describe('bucketRanges', () => {
  it('splits into Monday-to-Sunday weeks clipped to the range', () => {
    // 2026-03-04 is a Wednesday.
    expect(bucketRanges('2026-03-04', '2026-03-17', 'week')).toEqual([
      { start: '2026-03-04', end: '2026-03-08' },
      { start: '2026-03-09', end: '2026-03-15' },
      { start: '2026-03-16', end: '2026-03-17' },
    ]);
    expect(bucketRanges('2026-03-09', '2026-03-09', 'week')).toEqual([{ start: '2026-03-09', end: '2026-03-09' }]);
  });

  it('splits into calendar months clipped to the range', () => {
    expect(bucketRanges('2025-12-15', '2026-03-02', 'month')).toEqual([
      { start: '2025-12-15', end: '2025-12-31' },
      { start: '2026-01-01', end: '2026-01-31' },
      { start: '2026-02-01', end: '2026-02-28' },
      { start: '2026-03-01', end: '2026-03-02' },
    ]);
  });

  it('uses weeks up to 92 days and months beyond', () => {
    expect(bucketUnit('2026-03-04', '2026-03-10')).toBe('week');
    expect(bucketUnit('2026-01-01', '2026-04-02')).toBe('week'); // 92 days
    expect(bucketUnit('2026-01-01', '2026-04-03')).toBe('month');
    expect(bucketUnit('2025-03-11', '2026-03-10')).toBe('month');
  });
});

describe('GET /api/stats/booleans', () => {
  it('counts yes days among recorded days, an unset property counting as no', async () => {
    await put('2026-03-02', exercise, true);
    await put('2026-03-03', exercise, true);
    await put('2026-03-03', sick, true);
    await put('2026-03-04', mood, 7); // recorded day without any yes/no value
    await put('2026-03-05', exercise, false); // an explicit no
    await put('2026-03-06', note, 'Quiet'); // text only still counts as recorded
    // 2026-03-07 and 2026-03-08: nothing recorded, not counted.
    await put('2026-03-09', exercise, true);
    await put('2026-03-20', exercise, true); // outside the range

    const body = await stats('2026-03-02', '2026-03-10');
    expect(body).toMatchObject({ from: '2026-03-02', to: '2026-03-10', bucket: 'week', recordedDays: 6 });
    expect(body.categories.map((c: { categoryId: number }) => c.categoryId)).toEqual([exercise, sick]);
    const ex = of(body, exercise);
    expect(ex).toMatchObject({ yesDays: 3, recordedDays: 6 });
    expect(ex.buckets).toEqual([
      { start: '2026-03-02', end: '2026-03-08', yesDays: 2, recordedDays: 5 },
      { start: '2026-03-09', end: '2026-03-10', yesDays: 1, recordedDays: 1 },
    ]);
    expect(of(body, sick)).toMatchObject({ yesDays: 1, recordedDays: 6 });
  });

  it('matches the per-day values of /api/values', async () => {
    await put('2026-01-05', exercise, true);
    await put('2026-01-06', mood, 5);
    await put('2026-02-10', exercise, true);
    await put('2026-04-01', sick, true);
    const values = (await t.call('GET', `/api/values?categoryId=${exercise}&from=2026-01-01&to=2026-06-30`)).body.points as {
      value: boolean;
    }[];
    const ex = of(await stats('2026-01-01', '2026-06-30'), exercise);
    expect(ex.recordedDays).toBe(values.length);
    expect(ex.yesDays).toBe(values.filter((p) => p.value).length);
    expect(ex.buckets.map((b) => [b.start, b.yesDays, b.recordedDays])).toEqual([
      ['2026-01-01', 1, 2],
      ['2026-02-01', 1, 1],
      ['2026-03-01', 0, 0],
      ['2026-04-01', 0, 1],
      ['2026-05-01', 0, 0],
      ['2026-06-01', 0, 0],
    ]);
  });

  it('gives zero counts without data and leaves out archived properties', async () => {
    await t.call('POST', `/api/categories/${sick}/archive`);
    const body = await stats('2026-03-01', '2026-03-07');
    expect(body.recordedDays).toBe(0);
    expect(body.categories).toEqual([
      {
        categoryId: exercise,
        yesDays: 0,
        recordedDays: 0,
        buckets: [
          { start: '2026-03-01', end: '2026-03-01', yesDays: 0, recordedDays: 0 },
          { start: '2026-03-02', end: '2026-03-07', yesDays: 0, recordedDays: 0 },
        ],
      },
    ]);
  });

  it('validates the range', async () => {
    expect((await t.call('GET', '/api/stats/booleans?from=2026-03-02')).status).toBe(400);
    expect((await t.call('GET', '/api/stats/booleans?from=2026-03-02&to=2026-03-01')).status).toBe(400);
    expect((await t.call('GET', '/api/stats/booleans?from=2026-02-30&to=2026-03-01')).status).toBe(400);
  });

  it('requires a login', async () => {
    const anon = await createTestApp({ login: false });
    expect((await anon.call('GET', '/api/stats/booleans?from=2026-03-01&to=2026-03-02')).status).toBe(401);
  });
});
