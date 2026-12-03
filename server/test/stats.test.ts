import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestContext } from './helpers';

let t: TestContext;
let mood: number;
let sleep: number;

beforeEach(async () => {
  t = await createTestApp();
  const make = async (body: object) => (await t.call('POST', '/api/categories', body)).body.id as number;
  mood = await make({ name: 'Mood', icon: 'mdi-star', kind: 'rating' });
  sleep = await make({ name: 'Sleep', icon: 'mdi-sleep', kind: 'rating' });
  await make({ name: 'Sick', icon: 'mdi-bed', kind: 'boolean' });
  const archived = await make({ name: 'Old', icon: 'mdi-history', kind: 'rating' });
  await t.call('POST', `/api/categories/${archived}/archive`);
});

const put = (date: string, id: number, value: number) => t.call('PUT', `/api/days/${date}/values/${id}`, { value });
const periods = async (id: number, today = '2026-03-31') => {
  const res = await t.call('GET', `/api/stats?today=${today}`);
  expect(res.status).toBe(200);
  return res.body.averages.find((a: { categoryId: number }) => a.categoryId === id).periods;
};

describe('GET /api/stats', () => {
  it('lists only active rating categories', async () => {
    const res = await t.call('GET', '/api/stats?today=2026-03-31');
    expect(res.body.averages.map((a: { categoryId: number }) => a.categoryId)).toEqual([mood, sleep]);
  });

  it('averages over 7, 30 and 365 days ignoring unrecorded days', async () => {
    await put('2026-03-31', mood, 8); // today
    await put('2026-03-25', mood, 6); // first day of the 7-day window
    await put('2026-03-24', mood, 1); // just outside it
    await put('2025-04-01', mood, 3); // first day of the 365-day window
    await put('2025-03-31', mood, 10); // outside every window
    await put('2026-04-01', mood, 10); // after today
    expect(await periods(mood)).toEqual([
      { days: 7, average: 7, count: 2 },
      { days: 30, average: 5, count: 3 },
      { days: 365, average: 4.5, count: 4 },
    ]);
  });

  it('gives null without values and handles a single point', async () => {
    expect((await periods(sleep))[0]).toEqual({ days: 7, average: null, count: 0 });
    await put('2026-03-30', sleep, 7);
    expect((await periods(sleep))[0]).toEqual({ days: 7, average: 7, count: 1 });
  });

  it('rounds to two decimals and validates today', async () => {
    await put('2026-03-31', mood, 1);
    await put('2026-03-30', mood, 1);
    await put('2026-03-29', mood, 2);
    expect((await periods(mood))[0].average).toBe(1.33);
    expect((await t.call('GET', '/api/stats')).status).toBe(400);
  });
});
