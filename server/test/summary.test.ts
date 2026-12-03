import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestContext } from './helpers';

let t: TestContext;
let rating: number;
let text: number;

beforeEach(async () => {
  t = await createTestApp();
  rating = (await t.call('POST', '/api/categories', { name: 'Day score', icon: 'mdi-star', kind: 'rating' })).body.id;
  text = (await t.call('POST', '/api/categories', { name: 'Goals', icon: 'mdi-flag', kind: 'text' })).body.id;
});

const put = (date: string, id: number, value: unknown) => t.call('PUT', `/api/days/${date}/values/${id}`, { value });
const summary = async (today: string) => (await t.call('GET', `/api/summary?today=${today}`)).body;

describe('summary', () => {
  it('is empty with no entries and no start date', async () => {
    expect(await summary('2026-03-10')).toEqual({
      trackingStartDate: null,
      trackingStartIsDefault: true,
      today: '2026-03-10',
      countedDays: 0,
      filledDays: 0,
      missingDates: [],
      todayFilled: false,
    });
  });

  it('starts at the first entry and counts up to yesterday', async () => {
    await put('2026-03-05', rating, 5);
    await put('2026-03-07', text, 'only text counts too');
    await put('2026-03-10', rating, 8);
    const s = await summary('2026-03-10');
    expect(s.trackingStartDate).toBe('2026-03-05');
    expect(s.trackingStartIsDefault).toBe(true);
    expect(s.countedDays).toBe(5); // 5th to 9th
    expect(s.filledDays).toBe(2);
    expect(s.missingDates).toEqual(['2026-03-09', '2026-03-08', '2026-03-06']);
    expect(s.todayFilled).toBe(true);
  });

  it('uses an explicit start date, counting days before the first entry as missing', async () => {
    await put('2026-03-05', rating, 5);
    const set = await t.call('PUT', '/api/settings/tracking-start', { date: '2026-03-03' });
    expect(set.body.trackingStartDate).toBe('2026-03-03');
    const s = await summary('2026-03-06');
    expect(s.trackingStartIsDefault).toBe(false);
    expect(s.missingDates).toEqual(['2026-03-04', '2026-03-03']);
  });

  it('ignores days before a later start date', async () => {
    await put('2026-03-01', rating, 5);
    await t.call('PUT', '/api/settings/tracking-start', { date: '2026-03-08' });
    const s = await summary('2026-03-10');
    expect(s.countedDays).toBe(2);
    expect(s.missingDates).toEqual(['2026-03-09', '2026-03-08']);
  });

  it('counts nothing when the start date is today or later', async () => {
    await t.call('PUT', '/api/settings/tracking-start', { date: '2026-03-10' });
    expect((await summary('2026-03-10')).countedDays).toBe(0);
  });

  it('can reset the start date to the default', async () => {
    await t.call('PUT', '/api/settings/tracking-start', { date: '2026-03-01' });
    const res = await t.call('PUT', '/api/settings/tracking-start', { date: null });
    expect(res.body.trackingStartDate).toBeNull();
    expect((await t.call('GET', '/api/settings')).body.trackingStartDate).toBeNull();
  });

  it('validates input', async () => {
    expect((await t.call('GET', '/api/summary')).status).toBe(400);
    expect((await t.call('PUT', '/api/settings/tracking-start', { date: '2026-13-01' })).status).toBe(400);
  });
});
