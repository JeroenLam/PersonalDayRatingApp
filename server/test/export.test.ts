import { beforeEach, describe, expect, it } from 'vitest';
import { csvField } from '../src/services/export';
import { createTestApp, TEST_PASSWORD, type TestContext } from './helpers';

/** Minimal RFC 4180 parser, to check the export round-trips. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') (field += '"'), i++;
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') row.push(field), (field = '');
    else if (ch === '\r' && text[i + 1] === '\n') {
      row.push(field), rows.push(row), (row = []), (field = ''), i++;
    } else field += ch;
  }
  return rows;
}

let t: TestContext;
let ids: { rating: number; bool: number; text: number; archived: number };

beforeEach(async () => {
  t = await createTestApp();
  const make = async (body: object) => (await t.call('POST', '/api/categories', body)).body.id as number;
  const group = (await t.call('POST', '/api/groups', { name: 'Health' })).body.id as number;
  ids = {
    rating: await make({ name: 'Day score', icon: 'mdi-star', kind: 'rating' }),
    bool: await make({ name: 'Was sick', icon: 'mdi-bed', kind: 'boolean', groupId: group }),
    text: await make({ name: 'Notes, "quoted"', icon: 'mdi-note', kind: 'text' }),
    archived: await make({ name: 'Old habit', icon: 'mdi-history', kind: 'boolean' }),
  };
  const put = (date: string, id: number, value: unknown) => t.call('PUT', `/api/days/${date}/values/${id}`, { value });
  await put('2026-02-01', ids.rating, 8);
  await put('2026-02-01', ids.bool, false);
  await put('2026-02-01', ids.archived, true);
  await put('2026-01-31', ids.text, 'Line 1, with comma\nLine "2"');
  await t.call('POST', `/api/categories/${ids.archived}/archive`);
  await t.call('PUT', '/api/settings/tracking-start', { date: '2026-01-15' });
});

describe('JSON export', () => {
  it('contains settings, groups, all categories and days, without secrets', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/export.json', headers: await cookieHeader() });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="diary-export-\d{4}-\d{2}-\d{2}\.json"$/);
    const file = res.json();
    expect(file).toMatchObject({ format: 'day-rater-diary', formatVersion: 2, settings: { trackingStartDate: '2026-01-15' } });
    expect(file.groups.map((g: { name: string }) => g.name)).toEqual(['Health']);
    expect(file.categories).toHaveLength(4);
    expect(file.categories.find((c: { id: number }) => c.id === ids.archived).archived).toBe(true);
    expect(file.days).toEqual([
      { date: '2026-01-31', values: { [ids.text]: 'Line 1, with comma\nLine "2"' } },
      { date: '2026-02-01', values: { [ids.rating]: 8, [ids.bool]: false, [ids.archived]: true } },
    ]);
    expect(res.body).not.toMatch(/scrypt|password|token/i);
  });
});

describe('tags in the exports', () => {
  it('lists option names in the CSV and option ids plus options in the JSON', async () => {
    const created = await t.call('POST', '/api/categories', {
      name: 'Activities',
      icon: 'mdi-run',
      kind: 'tags',
      options: [{ name: 'Gym' }, { name: 'Friends', color: 'blue' }, { name: 'Gaming' }],
    });
    const [gym, friends] = created.body.options as { id: number }[];
    await t.call('PUT', `/api/days/2026-02-01/values/${created.body.id}`, { value: [friends!.id, gym!.id] });

    const csv = await t.app.inject({ method: 'GET', url: '/api/export.csv', headers: await cookieHeader() });
    const rows = parseCsv(csv.body.slice(1));
    expect(rows[0]).toContain('Activities');
    const col = rows[0]!.indexOf('Activities');
    expect(rows.map((r) => r[col])).toEqual(['Activities', '', 'Gym; Friends']);

    const json = (await t.app.inject({ method: 'GET', url: '/api/export.json', headers: await cookieHeader() })).json();
    const category = json.categories.find((c: { id: number }) => c.id === created.body.id);
    expect(category.options.map((o: { name: string }) => o.name)).toEqual(['Gym', 'Friends', 'Gaming']);
    expect(json.days[1].values[created.body.id]).toEqual([gym!.id, friends!.id]);
  });
});

describe('CSV export', () => {
  it('has one row per day and one column per category, and round-trips', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/export.csv', headers: await cookieHeader() });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.body.startsWith('﻿')).toBe(true);
    const rows = parseCsv(res.body.slice(1));
    expect(rows).toEqual([
      ['date', 'Day score', 'Was sick', 'Notes, "quoted"', 'Old habit'],
      // Yes/no properties are "no" unless marked yes.
      ['2026-01-31', '', 'no', 'Line 1, with comma\nLine "2"', 'no'],
      ['2026-02-01', '8', 'no', '', 'yes'],
    ]);
  });

  it('quotes only when needed', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField(' padded')).toBe('" padded"');
  });

  it('requires a login', async () => {
    expect((await t.app.inject({ method: 'GET', url: '/api/export.csv' })).statusCode).toBe(401);
    expect((await t.app.inject({ method: 'GET', url: '/api/export.json' })).statusCode).toBe(401);
  });
});

/** The helper's `call` parses JSON; raw responses need the cookie directly. */
async function cookieHeader() {
  const res = await t.app.inject({ method: 'POST', url: '/api/auth/login', payload: { password: TEST_PASSWORD } });
  return { cookie: `diary_session=${res.cookies[0]!.value}` };
}
