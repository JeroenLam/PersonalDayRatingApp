import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestContext } from './helpers';

let t: TestContext;
let mood: number;
let sick: number;
let notes: number;

beforeEach(async () => {
  t = await createTestApp();
  const make = async (body: object) => (await t.call('POST', '/api/categories', body)).body.id as number;
  mood = await make({ name: 'Mood', icon: 'mdi-star', kind: 'rating', minValue: 1, maxValue: 5 });
  sick = await make({ name: 'Sick', icon: 'mdi-bed', kind: 'boolean' });
  notes = await make({ name: 'Notes', icon: 'mdi-note', kind: 'text' });
  const archived = await make({ name: 'Old', icon: 'mdi-history', kind: 'rating' });
  await t.call('PUT', `/api/days/2026-03-02/values/${archived}`, { value: 3 });
  await t.call('POST', `/api/categories/${archived}/archive`);
});

const put = (date: string, id: number, value: unknown) => t.call('PUT', `/api/days/${date}/values/${id}`, { value });
const report = async (from: string, to: string) => {
  const res = await t.call('GET', `/api/print-report?from=${from}&to=${to}`);
  expect(res.status).toBe(200);
  return res.body;
};
const byId = (body: { categories: { categoryId: number }[] }, id: number) =>
  body.categories.find((c) => c.categoryId === id) as any;

describe('GET /api/print-report', () => {
  it('leaves tag lists out', async () => {
    const tags = (await t.call('POST', '/api/categories', { name: 'Feelings', icon: 'mdi-tag', kind: 'tags', options: [{ name: 'Happy' }] }))
      .body as { id: number; options: { id: number }[] };
    await put('2026-03-01', tags.id, [tags.options[0]!.id]);
    const body = await report('2026-03-01', '2026-03-07');
    expect(byId(body, tags.id)).toBeUndefined();
    expect(byId(body, mood)).toBeDefined();
  });

  it('lists active categories with rating statistics, yes/no counts and text entries', async () => {
    await put('2026-03-01', mood, 2);
    await put('2026-03-03', mood, 5);
    await put('2026-03-04', mood, 4);
    await put('2026-03-01', sick, true);
    await put('2026-03-04', notes, 'Long walk');
    await put('2026-03-10', mood, 1); // outside the period

    const body = await report('2026-03-01', '2026-03-07');
    expect(body.from).toBe('2026-03-01');
    expect(body.periodDays).toBe(7);
    // 1, 2 (archived category only), 3 and 4 March.
    expect(body.recordedDays).toBe(4);
    expect(body.categories.map((c: { name: string }) => c.name)).toEqual(['Mood', 'Sick', 'Notes']);

    expect(byId(body, mood)).toMatchObject({
      kind: 'rating',
      minValue: 1,
      maxValue: 5,
      count: 3,
      average: 3.67,
      lowest: 2,
      highest: 5,
      points: [
        { date: '2026-03-01', value: 2 },
        { date: '2026-03-03', value: 5 },
        { date: '2026-03-04', value: 4 },
      ],
    });
    // "No" unless marked yes: every other recorded day counts as no.
    expect(byId(body, sick)).toMatchObject({ kind: 'boolean', yesDays: 1, noDays: 3 });
    expect(byId(body, notes)).toMatchObject({ kind: 'text', entries: [{ date: '2026-03-04', text: 'Long walk' }] });
  });

  it('gives nulls and zeros for an empty period', async () => {
    const body = await report('2025-01-01', '2025-01-01');
    expect(body.periodDays).toBe(1);
    expect(body.recordedDays).toBe(0);
    expect(byId(body, mood)).toMatchObject({ count: 0, average: null, lowest: null, highest: null, points: [] });
    expect(byId(body, sick)).toMatchObject({ yesDays: 0, noDays: 0 });
    expect(byId(body, notes).entries).toEqual([]);
  });

  it('validates the period and needs a login', async () => {
    expect((await t.call('GET', '/api/print-report?from=2026-03-02&to=2026-03-01')).status).toBe(400);
    expect((await t.call('GET', '/api/print-report?from=2026-03-01')).status).toBe(400);
    expect((await t.call('GET', '/api/print-report?from=2000-01-01&to=2026-03-01')).status).toBe(400);
    const res = await t.app.inject({ method: 'GET', url: '/api/print-report?from=2026-03-01&to=2026-03-01' });
    expect(res.statusCode).toBe(401);
  });

  it('sends Cache-Control: no-store', async () => {
    const login = await t.app.inject({ method: 'POST', url: '/api/auth/login', payload: { password: 'test-password' } });
    const cookie = login.cookies.find((c) => c.name === 'diary_session')!;
    const res = await t.app.inject({
      method: 'GET',
      url: '/api/print-report?from=2026-03-01&to=2026-03-01',
      cookies: { diary_session: cookie.value },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
  });
});
