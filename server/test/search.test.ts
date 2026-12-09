import { beforeEach, describe, expect, it } from 'vitest';
import { searchTerms } from '@shared/search';
import { migrate, openDatabase } from '../src/db/database';
import { migrations } from '../src/db/migrations';
import { ftsQuery, snippetParts } from '../src/services/search';
import { createTestApp, type TestContext } from './helpers';

let t: TestContext;
let ids: { rating: number; goals: number; notes: number };

beforeEach(async () => {
  t = await createTestApp();
  const make = async (body: object) => (await t.call('POST', '/api/categories', body)).body.id as number;
  ids = {
    rating: await make({ name: 'Day score', icon: 'mdi-star', kind: 'rating' }),
    goals: await make({ name: 'Goals', icon: 'mdi-flag', kind: 'text' }),
    notes: await make({ name: 'Notes', icon: 'mdi-note', kind: 'text' }),
  };
});

const put = (date: string, id: number, value: unknown) => t.call('PUT', `/api/days/${date}/values/${id}`, { value });
const search = async (params: Record<string, string | number>) => {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]): [string, string] => [k, String(v)]));
  return t.call('GET', `/api/search?${qs}`);
};
/** The snippet with matches wrapped in [brackets]. */
const marked = (hit: { snippet: { text: string; match: boolean }[] }) =>
  hit.snippet.map((p) => (p.match ? `[${p.text}]` : p.text)).join('');

describe('query parsing', () => {
  it('splits words and keeps quoted phrases together', () => {
    expect(searchTerms('  walk  "long run" park ')).toEqual([
      { text: 'walk', phrase: false },
      { text: 'long run', phrase: true },
      { text: 'park', phrase: false },
    ]);
  });

  it('drops terms without letters or digits', () => {
    expect(searchTerms('- "" * ...')).toEqual([]);
    expect(ftsQuery('  ')).toBeNull();
  });

  it('quotes every term so FTS5 syntax is inert', () => {
    expect(ftsQuery('walk "long run"')).toBe('"walk"* "long run"');
    expect(ftsQuery('NOT a OR b*')).toBe('"NOT"* "a"* "OR"* "b*"*');
    expect(ftsQuery('say"hi')).toBe('"sayhi"*');
  });

  it('splits marked snippets into parts', () => {
    expect(snippetParts('a \u0002b\u0003 c \u0002d\u0003')).toEqual([
      { text: 'a ', match: false },
      { text: 'b', match: true },
      { text: ' c ', match: false },
      { text: 'd', match: true },
    ]);
    expect(snippetParts('')).toEqual([]);
  });
});

describe('GET /api/search', () => {
  it('finds text entries regardless of case and accents, newest first', async () => {
    await put('2026-03-01', ids.goals, 'Coffee at the Café with Zoë');
    await put('2026-03-02', ids.notes, 'Went to a CAFE again');
    await put('2026-03-03', ids.notes, 'Stayed home');
    await put('2026-03-03', ids.rating, 7);

    const res = await search({ q: 'cafe' });
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.results.map((r: { date: string }) => r.date)).toEqual(['2026-03-02', '2026-03-01']);
    expect(res.body.results[0].categoryId).toBe(ids.notes);
    expect(marked(res.body.results[0])).toBe('Went to a [CAFE] again');
    expect(marked(res.body.results[1])).toBe('Coffee at the [Café] with Zoë');

    expect((await search({ q: 'ZOE' })).body.total).toBe(1);
    expect((await search({ q: 'café' })).body.total).toBe(2);
  });

  it('requires every word and supports prefixes and phrases', async () => {
    await put('2026-03-01', ids.notes, 'A long walk in the park');
    await put('2026-03-02', ids.notes, 'Walking to work, long day');
    await put('2026-03-03', ids.notes, 'The park was closed');

    const dates = async (q: string) =>
      (await search({ q })).body.results.map((r: { date: string }) => r.date);
    expect(await dates('walk')).toEqual(['2026-03-02', '2026-03-01']);
    expect(await dates('walk park')).toEqual(['2026-03-01']);
    expect(await dates('park walk')).toEqual(['2026-03-01']);
    expect(await dates('"long walk"')).toEqual(['2026-03-01']);
    expect(await dates('"long day"')).toEqual(['2026-03-02']);
    expect(await dates('swim')).toEqual([]);
    expect(await dates('NOT OR AND (')).toEqual([]);
  });

  it('keeps the index in sync when entries change, are cleared or deleted', async () => {
    await put('2026-03-01', ids.notes, 'apples');
    expect((await search({ q: 'apples' })).body.total).toBe(1);
    await put('2026-03-01', ids.notes, 'pears');
    expect((await search({ q: 'apples' })).body.total).toBe(0);
    expect((await search({ q: 'pears' })).body.total).toBe(1);
    await put('2026-03-01', ids.notes, null);
    expect((await search({ q: 'pears' })).body.total).toBe(0);

    await put('2026-03-02', ids.goals, 'plums');
    await t.call('DELETE', `/api/categories/${ids.goals}?confirm=true`);
    expect((await search({ q: 'plums' })).body.total).toBe(0);
    expect(t.db.prepare('SELECT count(*) AS n FROM entry_search').get()).toEqual({ n: 0 });
  });

  it('leaves out archived categories', async () => {
    await put('2026-03-01', ids.goals, 'secret plan');
    await t.call('POST', `/api/categories/${ids.goals}/archive`);
    expect((await search({ q: 'secret' })).body.total).toBe(0);
    await t.call('POST', `/api/categories/${ids.goals}/restore`);
    expect((await search({ q: 'secret' })).body.total).toBe(1);
  });

  it('filters by category and date range', async () => {
    await put('2026-03-01', ids.goals, 'run');
    await put('2026-03-02', ids.notes, 'run');
    await put('2026-03-05', ids.notes, 'run');
    const dates = async (params: Record<string, string | number>) =>
      (await search({ q: 'run', ...params })).body.results.map((r: { date: string }) => r.date);
    expect(await dates({ categoryId: ids.notes })).toEqual(['2026-03-05', '2026-03-02']);
    expect(await dates({ from: '2026-03-02', to: '2026-03-04' })).toEqual(['2026-03-02']);
    expect(await dates({ categoryId: ids.goals, from: '2026-03-02' })).toEqual([]);
  });

  it('pages through results', async () => {
    for (let d = 1; d <= 5; d++) await put(`2026-03-0${d}`, ids.notes, `day ${d} gratitude`);
    const first = (await search({ q: 'gratitude', limit: 2 })).body;
    expect(first.total).toBe(5);
    expect(first.results.map((r: { date: string }) => r.date)).toEqual(['2026-03-05', '2026-03-04']);
    expect(first.nextOffset).toBe(2);
    const last = (await search({ q: 'gratitude', limit: 2, offset: 4 })).body;
    expect(last.results.map((r: { date: string }) => r.date)).toEqual(['2026-03-01']);
    expect(last.nextOffset).toBeNull();
  });

  it('shortens long entries to a snippet around the match', async () => {
    const long = `${'filler '.repeat(60)}needle ${'filler '.repeat(60)}`;
    await put('2026-03-01', ids.notes, long);
    const text = marked((await search({ q: 'needle' })).body.results[0]);
    expect(text).toContain('[needle]');
    expect(text.length).toBeLessThan(long.length / 2);
    expect(text.startsWith('…')).toBe(true);
  });

  it('returns nothing for an empty query and validates input', async () => {
    expect((await search({ q: '' })).body).toEqual({ query: '', total: 0, results: [], nextOffset: null });
    expect((await t.call('GET', '/api/search')).status).toBe(400);
    expect((await search({ q: 'x'.repeat(201) })).status).toBe(400);
    expect((await search({ q: 'a', from: '2026-03-05', to: '2026-03-01' })).status).toBe(400);
    expect((await search({ q: 'a', limit: 0 })).status).toBe(400);
  });

  it('requires a session', async () => {
    const anon = await createTestApp({ login: false });
    expect((await anon.call('GET', '/api/search?q=a')).status).toBe(401);
  });
});

describe('search migration', () => {
  it('indexes text entries that existed before it', () => {
    const db = openDatabase(':memory:');
    const isSearch = (m: { name: string }) => m.name.startsWith('full-text search');
    migrate(db, migrations.filter((m) => !isSearch(m)));
    const now = '2026-01-01T00:00:00.000Z';
    db.prepare(
      `INSERT INTO category (id, name, icon, kind, sort_order, created_at, updated_at)
       VALUES (1, 'Notes', 'mdi-note', 'text', 0, ?, ?)`,
    ).run(now, now);
    db.prepare('INSERT INTO day (date, created_at, updated_at) VALUES (?, ?, ?)').run('2026-01-01', now, now);
    db.prepare(
      'INSERT INTO entry_value (date, category_id, text_value, updated_at) VALUES (?, 1, ?, ?)',
    ).run('2026-01-01', 'Ünïcode résumé', now);
    expect(migrate(db)).toHaveLength(1);
    expect(db.prepare(`SELECT date, category_id FROM entry_search WHERE entry_search MATCH 'resume'`).all()).toEqual([
      { date: '2026-01-01', category_id: 1 },
    ]);
  });
});
