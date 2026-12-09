import { beforeEach, describe, expect, it } from 'vitest';
import { describeGoal, resolveGoal } from '@shared/goals';
import { computeStreaks, goalProgress, goalToday, periodEnd, periodStart } from '../src/services/goals';
import { setTimeZone } from '../src/services/reminders';
import { createTestApp, type TestContext } from './helpers';

let t: TestContext;
let ids: { rating: number; bool: number; text: number };

beforeEach(async () => {
  t = await createTestApp();
  const make = async (body: object) => (await t.call('POST', '/api/categories', body)).body.id as number;
  ids = {
    rating: await make({ name: 'Day score', icon: 'mdi-star', kind: 'rating' }),
    bool: await make({ name: 'Did exercise', icon: 'mdi-run', kind: 'boolean' }),
    text: await make({ name: 'Notes', icon: 'mdi-note', kind: 'text' }),
  };
});

const put = (date: string, id: number, value: unknown) => t.call('PUT', `/api/days/${date}/values/${id}`, { value });

describe('periods', () => {
  it('starts weeks on Monday, also across a month and year boundary', () => {
    // 2026-03-01 is a Sunday.
    expect(periodStart('2026-03-01', 'week')).toBe('2026-02-23');
    expect(periodEnd('2026-03-01', 'week')).toBe('2026-03-01');
    expect(periodStart('2026-03-02', 'week')).toBe('2026-03-02');
    expect(periodEnd('2026-03-31', 'week')).toBe('2026-04-05');
    expect(periodStart('2027-01-01', 'week')).toBe('2026-12-28');
  });

  it('covers whole months, including leap February', () => {
    expect(periodStart('2028-02-15', 'month')).toBe('2028-02-01');
    expect(periodEnd('2028-02-15', 'month')).toBe('2028-02-29');
    expect(periodEnd('2026-02-15', 'month')).toBe('2026-02-28');
    expect(periodStart('2026-03-09', 'day')).toBe('2026-03-09');
  });
});

describe('computeStreaks', () => {
  it('counts days in a row; today not yet done does not break the streak', () => {
    const dates = ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-05', '2026-03-06'];
    expect(computeStreaks(dates, 'day', 1, '2026-03-07')).toEqual({ current: 2, longest: 3 });
    expect(computeStreaks(dates, 'day', 1, '2026-03-06')).toEqual({ current: 2, longest: 3 });
    // Two days without breaks the current streak.
    expect(computeStreaks(dates, 'day', 1, '2026-03-08')).toEqual({ current: 0, longest: 3 });
  });

  it('counts weeks that reached the target, Monday to Sunday', () => {
    // Week of 23 Feb: Sunday 1 Mar only (1). Week of 2 Mar: 2, 4, 8 (3). Week of 9 Mar: 9, 10, 15 (3).
    const dates = ['2026-03-01', '2026-03-02', '2026-03-04', '2026-03-08', '2026-03-09', '2026-03-10', '2026-03-15'];
    expect(computeStreaks(dates, 'week', 3, '2026-03-15')).toEqual({ current: 2, longest: 2 });
    // In the next week (nothing yet) the streak still stands.
    expect(computeStreaks(dates, 'week', 3, '2026-03-18')).toEqual({ current: 2, longest: 2 });
    // A whole week missed breaks it.
    expect(computeStreaks(dates, 'week', 3, '2026-03-23')).toEqual({ current: 0, longest: 2 });
    // With target 1 the Sunday of the week before also counts.
    expect(computeStreaks(dates, 'week', 1, '2026-03-15')).toEqual({ current: 3, longest: 3 });
  });

  it('counts months by calendar month', () => {
    const dates = ['2026-01-31', '2026-02-01', '2026-02-28', '2026-03-01', '2026-03-31'];
    expect(computeStreaks(dates, 'month', 2, '2026-03-31')).toEqual({ current: 2, longest: 2 });
    expect(computeStreaks(dates, 'month', 1, '2026-04-10')).toEqual({ current: 3, longest: 3 });
    expect(computeStreaks(dates, 'month', 1, '2026-05-01')).toEqual({ current: 0, longest: 3 });
  });

  it('ignores values after the current period and handles no data', () => {
    expect(computeStreaks([], 'week', 1, '2026-03-01')).toEqual({ current: 0, longest: 0 });
    expect(computeStreaks(['2026-04-01'], 'day', 1, '2026-03-01')).toEqual({ current: 0, longest: 0 });
  });
});

describe('time zone', () => {
  it('uses the app time zone for today, so the week can differ', () => {
    // Sunday 1 March 23:30 UTC is already Monday 2 March in Tokyo.
    const now = new Date('2026-03-01T23:30:00Z');
    setTimeZone(t.db, 'UTC');
    expect(goalToday(t.db, now)).toBe('2026-03-01');
    setTimeZone(t.db, 'Asia/Tokyo');
    expect(goalToday(t.db, now)).toBe('2026-03-02');
  });

  it('computes progress for the week of today in that time zone', async () => {
    await t.call('POST', '/api/goals', { categoryId: ids.bool, condition: 'yes', targetCount: 2, period: 'week' });
    await put('2026-02-28', ids.bool, true);
    await put('2026-03-01', ids.bool, true);
    const now = new Date('2026-03-01T23:30:00Z');
    setTimeZone(t.db, 'America/New_York');
    const ny = goalProgress(t.db, undefined, now);
    expect(ny.today).toBe('2026-03-01');
    expect(ny.goals[0]).toMatchObject({ periodStart: '2026-02-23', count: 2, met: true, currentStreak: 1 });
    setTimeZone(t.db, 'Asia/Tokyo');
    const tokyo = goalProgress(t.db, undefined, now);
    expect(tokyo.today).toBe('2026-03-02');
    // A new week has started there: nothing yet, but last week's streak stands.
    expect(tokyo.goals[0]).toMatchObject({ periodStart: '2026-03-02', count: 0, met: false, currentStreak: 1 });
  });
});

describe('resolveGoal and describeGoal', () => {
  const rating = { kind: 'rating' as const, minValue: 1, maxValue: 10 };
  it('validates the condition against the category', () => {
    expect(resolveGoal({ kind: 'text', minValue: null, maxValue: null }, { condition: 'yes', targetCount: 1, period: 'day' }).ok).toBe(false);
    expect(resolveGoal(rating, { condition: 'yes', targetCount: 1, period: 'day' }).ok).toBe(false);
    expect(resolveGoal(rating, { condition: 'atLeast', threshold: 11, targetCount: 1, period: 'day' }).ok).toBe(false);
    expect(resolveGoal(rating, { condition: 'atLeast', targetCount: 8, period: 'week' }).ok).toBe(false);
    expect(resolveGoal(rating, { condition: 'atMost', threshold: 3, targetCount: 5, period: 'day' })).toEqual({
      ok: true,
      goal: { condition: 'atMost', threshold: 3, targetCount: 1, period: 'day' },
    });
  });

  it('describes goals in words', () => {
    expect(describeGoal({ condition: 'yes', threshold: null, targetCount: 3, period: 'week' }, 'Exercise')).toBe(
      'Exercise on 3 days a week',
    );
    expect(describeGoal({ condition: 'atLeast', threshold: 7, targetCount: 5, period: 'month' }, 'Day score')).toBe(
      'Day score ≥ 7 on 5 days a month',
    );
    expect(describeGoal({ condition: 'yes', threshold: null, targetCount: 1, period: 'day' }, 'Ate healthy')).toBe(
      'Ate healthy every day',
    );
  });
});

describe('goals API', () => {
  it('creates, edits, archives, restores and deletes a goal', async () => {
    const created = await t.call('POST', '/api/goals', {
      categoryId: ids.rating,
      condition: 'atLeast',
      threshold: 7,
      targetCount: 5,
      period: 'month',
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ categoryId: ids.rating, threshold: 7, targetCount: 5, period: 'month', active: true });
    const id = created.body.id;

    const edited = await t.call('PATCH', `/api/goals/${id}`, { threshold: 8, period: 'week', targetCount: 3 });
    expect(edited.body).toMatchObject({ threshold: 8, period: 'week', targetCount: 3 });

    expect((await t.call('POST', `/api/goals/${id}/archive`)).body.active).toBe(false);
    expect((await t.call('GET', '/api/goals/progress?date=2026-03-04')).body.goals).toEqual([]);
    expect((await t.call('POST', `/api/goals/${id}/restore`)).body.active).toBe(true);
    expect((await t.call('GET', '/api/goals')).body).toHaveLength(1);

    expect((await t.call('DELETE', `/api/goals/${id}`)).status).toBe(204);
    expect((await t.call('GET', '/api/goals')).body).toEqual([]);
    expect((await t.call('DELETE', `/api/goals/${id}`)).status).toBe(404);
  });

  it('rejects invalid goals', async () => {
    const post = (body: object) => t.call('POST', '/api/goals', body);
    expect((await post({ categoryId: ids.text, condition: 'yes', targetCount: 1, period: 'day' })).status).toBe(400);
    expect((await post({ categoryId: 999, condition: 'yes', targetCount: 1, period: 'day' })).status).toBe(400);
    expect((await post({ categoryId: ids.bool, condition: 'atLeast', threshold: 3, targetCount: 1, period: 'day' })).status).toBe(400);
    expect((await post({ categoryId: ids.rating, condition: 'atLeast', targetCount: 1, period: 'day' })).status).toBe(400);
    expect((await post({ categoryId: ids.bool, condition: 'yes', targetCount: 0, period: 'week' })).status).toBe(400);
    expect((await t.call('PATCH', '/api/goals/1', {})).status).toBe(400);
    expect((await t.call('PATCH', '/api/goals/99', { targetCount: 2 })).status).toBe(404);
  });

  it('reports progress for the period of a date', async () => {
    const goal = (await t.call('POST', '/api/goals', { categoryId: ids.rating, condition: 'atLeast', threshold: 7, targetCount: 2, period: 'week' })).body;
    await put('2026-03-02', ids.rating, 8);
    await put('2026-03-03', ids.rating, 6);
    await put('2026-03-04', ids.rating, 7);
    await put('2026-03-09', ids.rating, 9);
    const res = await t.call('GET', '/api/goals/progress?date=2026-03-05');
    expect(res.status).toBe(200);
    expect(res.body.date).toBe('2026-03-05');
    expect(res.body.goals).toEqual([
      expect.objectContaining({ goal: expect.objectContaining({ id: goal.id }), periodStart: '2026-03-02', periodEnd: '2026-03-08', count: 2, target: 2, met: true }),
    ]);
    const next = await t.call('GET', '/api/goals/progress?date=2026-03-10');
    expect(next.body.goals[0]).toMatchObject({ count: 1, met: false });
    expect((await t.call('GET', '/api/goals/progress?date=nope')).status).toBe(400);
  });

  it('hides goals of archived categories and removes goals with their category', async () => {
    await t.call('POST', '/api/goals', { categoryId: ids.bool, condition: 'yes', targetCount: 1, period: 'day' });
    await t.call('POST', `/api/categories/${ids.bool}/archive`);
    expect((await t.call('GET', '/api/goals/progress')).body.goals).toEqual([]);
    await t.call('POST', `/api/categories/${ids.bool}/restore`);
    expect((await t.call('GET', '/api/goals/progress')).body.goals).toHaveLength(1);
    await t.call('DELETE', `/api/categories/${ids.bool}?confirm=true`);
    expect((await t.call('GET', '/api/goals')).body).toEqual([]);
  });

  it('requires a session', async () => {
    const anon = await createTestApp({ login: false });
    expect((await anon.call('GET', '/api/goals')).status).toBe(401);
  });
});
