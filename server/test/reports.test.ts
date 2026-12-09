import { beforeEach, describe, expect, it } from 'vitest';
import { periodRange, shiftPeriod } from '@shared/reports';
import { bestAndWorstDays, summariseRating, weekdayAverages } from '../src/services/reports';
import { createTestApp, type TestContext } from './helpers';

describe('period arithmetic', () => {
  it('finds the week (Monday to Sunday), month and year of a date', () => {
    // 2026-12-09 is a Wednesday.
    expect(periodRange('week', '2026-12-09')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(periodRange('week', '2026-12-07')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(periodRange('week', '2026-12-13')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(periodRange('week', '2026-01-01')).toEqual({ from: '2025-12-29', to: '2026-01-04' });
    expect(periodRange('month', '2024-02-10')).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(periodRange('year', '2026-06-15')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
  });

  it('moves to the previous and next period', () => {
    expect(shiftPeriod('week', '2026-12-09', -1)).toBe('2026-11-30');
    expect(shiftPeriod('week', '2026-12-31', 1)).toBe('2027-01-04');
    expect(shiftPeriod('month', '2026-01-31', -1)).toBe('2025-12-01');
    expect(shiftPeriod('month', '2026-12-15', 1)).toBe('2027-01-01');
    expect(shiftPeriod('year', '2026-07-01', -2)).toBe('2024-01-01');
  });
});

describe('aggregation', () => {
  it('averages per weekday, Monday first, leaving out days without values', () => {
    const result = weekdayAverages([
      { date: '2026-12-07', value: 4 }, // Monday
      { date: '2026-12-14', value: 7 }, // Monday
      { date: '2026-12-08', value: 5 }, // Tuesday
      { date: '2026-12-13', value: 9 }, // Sunday
      { date: '2026-12-06', value: 2 }, // Sunday
      { date: '2026-12-20', value: 2 }, // Sunday
    ]);
    expect(result).toEqual([
      { weekday: 0, average: 5.5, count: 2 },
      { weekday: 1, average: 5, count: 1 },
      { weekday: 2, average: null, count: 0 },
      { weekday: 3, average: null, count: 0 },
      { weekday: 4, average: null, count: 0 },
      { weekday: 5, average: null, count: 0 },
      { weekday: 6, average: 4.33, count: 3 },
    ]);
    expect(weekdayAverages([]).every((w) => w.average === null && w.count === 0)).toBe(true);
  });

  it('summarises a rating with the earliest day winning ties', () => {
    expect(
      summariseRating(1, [
        { date: '2026-01-01', value: 3 },
        { date: '2026-01-02', value: 8 },
        { date: '2026-01-03', value: 8 },
        { date: '2026-01-04', value: 3 },
      ]),
    ).toEqual({
      categoryId: 1,
      average: 5.5,
      count: 4,
      highest: { date: '2026-01-02', value: 8 },
      lowest: { date: '2026-01-01', value: 3 },
    });
    expect(summariseRating(2, [])).toEqual({ categoryId: 2, average: null, count: 0, highest: null, lowest: null });
  });

  it('picks best and worst days with ratings scaled to their own range', () => {
    const ratings = [
      { id: 1, minValue: 1, maxValue: 10 },
      { id: 2, minValue: 0, maxValue: 4 },
    ];
    const { bestDay, worstDay } = bestAndWorstDays(ratings, [
      { date: '2026-01-01', categoryId: 1, value: 10 }, // 1
      { date: '2026-01-01', categoryId: 2, value: 0 }, // 0 -> 0.5
      { date: '2026-01-02', categoryId: 1, value: 7 }, // 0.67
      { date: '2026-01-02', categoryId: 2, value: 3 }, // 0.75 -> 0.71
      { date: '2026-01-03', categoryId: 2, value: 1 }, // 0.25
      { date: '2026-01-04', categoryId: 99, value: 1 }, // unknown category: ignored
    ]);
    expect(bestDay).toEqual({ date: '2026-01-02', score: 0.71, values: { 1: 7, 2: 3 } });
    expect(worstDay).toEqual({ date: '2026-01-03', score: 0.25, values: { 2: 1 } });
    expect(bestAndWorstDays(ratings, [])).toEqual({ bestDay: null, worstDay: null });
  });
});

describe('report API', () => {
  let t: TestContext;
  let mood: number;
  let sick: number;
  let sport: number;

  beforeEach(async () => {
    t = await createTestApp();
    const make = async (body: object) => (await t.call('POST', '/api/categories', body)).body.id as number;
    mood = await make({ name: 'Mood', icon: 'mdi-star', kind: 'rating', minValue: 1, maxValue: 10 });
    sick = await make({ name: 'Sick', icon: 'mdi-bed', kind: 'boolean' });
    sport = await make({ name: 'Sport', icon: 'mdi-run', kind: 'boolean' });
    await make({ name: 'Note', icon: 'mdi-note', kind: 'text' });
    const old = await make({ name: 'Old', icon: 'mdi-history', kind: 'rating' });
    await t.call('PUT', `/api/days/2026-12-08/values/${old}`, { value: 1 });
    await t.call('POST', `/api/categories/${old}/archive`);
  });

  const put = (date: string, id: number, value: number | boolean) =>
    t.call('PUT', `/api/days/${date}/values/${id}`, { value });

  it('returns weekday averages of active ratings in a range', async () => {
    await put('2026-11-30', mood, 4); // Monday
    await put('2026-12-07', mood, 6); // Monday
    await put('2026-12-12', mood, 9); // Saturday
    await put('2026-12-14', mood, 1); // Monday, outside the range
    const res = await t.call('GET', '/api/reports/weekdays?from=2026-11-30&to=2026-12-13');
    expect(res.status).toBe(200);
    expect(res.body.categories).toHaveLength(1);
    const weekdays = res.body.categories[0].weekdays;
    expect(res.body.categories[0].categoryId).toBe(mood);
    expect(weekdays[0]).toEqual({ weekday: 0, average: 5, count: 2 });
    expect(weekdays[5]).toEqual({ weekday: 5, average: 9, count: 1 });
    expect(weekdays[6]).toEqual({ weekday: 6, average: null, count: 0 });
  });

  it('validates the weekday range', async () => {
    expect((await t.call('GET', '/api/reports/weekdays?from=2026-12-10&to=2026-12-01')).status).toBe(400);
    expect((await t.call('GET', '/api/reports/weekdays?from=2026-12-10')).status).toBe(400);
  });

  it('reports a week with averages, yes counts, filled days and best/worst day', async () => {
    await put('2026-12-07', mood, 6);
    await put('2026-12-07', sick, true);
    await put('2026-12-08', mood, 9);
    await put('2026-12-08', sport, true);
    await put('2026-12-09', sport, true); // no rating that day
    await put('2026-12-09', sick, false);
    await put('2026-12-14', mood, 1); // next week
    const res = await t.call('GET', '/api/reports/period?period=week&date=2026-12-09&today=2026-12-10');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      period: 'week',
      from: '2026-12-07',
      to: '2026-12-13',
      countedDays: 4,
      filledDays: 3,
      ratings: [
        {
          categoryId: mood,
          average: 7.5,
          count: 2,
          highest: { date: '2026-12-08', value: 9 },
          lowest: { date: '2026-12-07', value: 6 },
        },
      ],
      properties: [
        { categoryId: sick, yesCount: 1 },
        { categoryId: sport, yesCount: 2 },
      ],
      bestDay: { date: '2026-12-08', values: { [mood]: 9 } },
      worstDay: { date: '2026-12-07', values: { [mood]: 6 } },
    });
  });

  it('counts every day of a past period and none of a future one', async () => {
    const past = await t.call('GET', '/api/reports/period?period=month&date=2026-02-14&today=2026-12-09');
    expect(past.body).toMatchObject({ from: '2026-02-01', to: '2026-02-28', countedDays: 28, filledDays: 0 });
    expect(past.body.bestDay).toBeNull();
    expect(past.body.ratings[0]).toMatchObject({ average: null, count: 0, highest: null });
    const future = await t.call('GET', '/api/reports/period?period=year&date=2027-03-01&today=2026-12-09');
    expect(future.body).toMatchObject({ from: '2027-01-01', to: '2027-12-31', countedDays: 0 });
    const noToday = await t.call('GET', '/api/reports/period?period=year&date=2026-03-01');
    expect(noToday.body.countedDays).toBe(365);
  });

  it('validates the period query', async () => {
    expect((await t.call('GET', '/api/reports/period?period=day&date=2026-12-09')).status).toBe(400);
    expect((await t.call('GET', '/api/reports/period?period=week&date=2026-13-01')).status).toBe(400);
    expect((await t.call('GET', '/api/reports/period?period=week')).status).toBe(400);
  });
});
