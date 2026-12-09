import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseExport, runImport } from '../src/services/import';
import { createTestApp, type TestContext } from './helpers';

let t: TestContext;
let dataDir: string;
let ids: Record<'rating' | 'slider' | 'bool' | 'text' | 'reflect' | 'archived', number>;
let groupId: number;

/** Data that uses every exported feature: groups, kinds, rating style, width, required, order, archived, text links. */
async function fill(ctx: TestContext) {
  const make = async (body: object) => {
    const res = await ctx.call('POST', '/api/categories', body);
    expect(res.status).toBe(201);
    return res.body.id as number;
  };
  const group = (await ctx.call('POST', '/api/groups', { name: 'Health' })).body.id as number;
  await ctx.call('PATCH', `/api/groups/${group}`, { fullWidth: true });
  const local = {
    rating: await make({ name: 'Day score', icon: 'mdi-star', kind: 'rating', minValue: 0, maxValue: 5, required: true }),
    slider: await make({ name: 'Energy', icon: 'mdi-flash', kind: 'rating', ratingStyle: 'slider', groupId: group, fullWidth: true }),
    bool: await make({ name: 'Was sick', icon: 'mdi-bed', kind: 'boolean', groupId: group }),
    text: await make({ name: 'Plan', icon: 'mdi-note', kind: 'text', placeholder: 'What to do', fullWidth: false }),
    reflect: 0,
    archived: await make({ name: 'Old habit', icon: 'mdi-history', kind: 'boolean' }),
  };
  local.reflect = await make({ name: 'How did it go', icon: 'mdi-note-check', kind: 'text', reflectsCategoryId: local.text });
  const put = (date: string, id: number, value: unknown) => ctx.call('PUT', `/api/days/${date}/values/${id}`, { value });
  await put('2026-02-01', local.rating, 4);
  await put('2026-02-01', local.slider, 7);
  await put('2026-02-01', local.bool, false);
  await put('2026-02-01', local.archived, true);
  await put('2026-01-31', local.text, 'Line 1\nLine "2"');
  await put('2026-02-01', local.reflect, 'Fine');
  await put('2026-02-03', local.bool, true);
  // Put the text category first in the order.
  const order = (await ctx.call('GET', '/api/categories')).body as { id: number; groupId: number | null }[];
  const top = [{ type: 'category', id: local.text }, { type: 'group', id: group }];
  for (const c of order) if (c.groupId === null && c.id !== local.text) top.push({ type: 'category', id: c.id });
  expect((await ctx.call('PUT', '/api/order', { items: top })).status).toBe(200);
  await ctx.call('POST', `/api/categories/${local.archived}/archive`);
  await ctx.call('PUT', '/api/settings/tracking-start', { date: '2026-01-15' });
  return { local, group };
}

const exportFile = async (ctx: TestContext) => (await ctx.call('GET', '/api/export.json')).body;
const withoutTime = ({ exportedAt: _, ...rest }: Record<string, unknown>) => rest;

beforeEach(async () => {
  dataDir = mkdtempSync(path.join(tmpdir(), 'diary-import-'));
  t = await createTestApp({ config: { dataDir } });
  ({ local: ids, group: groupId } = await fill(t));
});
afterEach(() => rmSync(dataDir, { recursive: true, force: true }));

describe('import preview', () => {
  it('describes the file and what a merge would do', async () => {
    const file = await exportFile(t);
    const res = await t.call('POST', '/api/import/preview', { file });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      formatVersion: 2,
      exportedAt: file.exportedAt,
      categories: 6,
      archivedCategories: 1,
      groups: 1,
      days: 3,
      values: 7,
      firstDate: '2026-01-31',
      lastDate: '2026-02-03',
      trackingStartDate: '2026-01-15',
      notes: [],
      merge: { newCategories: 0, newGroups: 0, newDays: 0, newValues: 0, conflicts: 0 },
    });
    // A preview changes nothing.
    expect(withoutTime(await exportFile(t))).toEqual(withoutTime(file));
  });

  it('rejects files that are not an export, or of an unknown or newer version', async () => {
    const file = await exportFile(t);
    const preview = (f: unknown) => t.call('POST', '/api/import/preview', { file: f });
    expect((await preview({ hello: 1 })).body.message).toMatch(/not a Day Rater Diary export/);
    expect((await preview([1, 2])).body.message).toMatch(/not a Day Rater Diary export/);
    expect((await preview({ ...file, formatVersion: 3 })).body.message).toMatch(/newer version of the app \(format 3/);
    expect((await preview({ ...file, formatVersion: 0 })).body.message).toMatch(/unknown format version/);
    expect((await preview({ ...file, formatVersion: undefined })).status).toBe(400);
  });

  it('rejects inconsistent data with a message saying where', async () => {
    const file = await exportFile(t);
    const bad = async (f: unknown) => {
      const res = await t.call('POST', '/api/import/preview', { file: f });
      expect(res.status).toBe(400);
      return res.body.message as string;
    };
    expect(await bad({ ...file, days: [{ date: '2026-13-01', values: {} }] })).toMatch(/days\.0\.date/);
    expect(await bad({ ...file, days: [{ date: '2026-01-01', values: { 999: 3 } }] })).toMatch(/unknown category 999/);
    expect(await bad({ ...file, days: [{ date: '2026-01-01', values: { [ids.bool]: 'yes' } }] })).toMatch(/Was sick/);
    expect(await bad({ ...file, days: [{ date: '2026-01-01', values: { [ids.rating]: 2.5 } }] })).toMatch(/whole number/);
    expect(await bad({ ...file, days: [file.days[0], file.days[0]] })).toMatch(/appears twice/);
    expect(await bad({ ...file, categories: [...file.categories, { ...file.categories[0] }] })).toMatch(/appears twice/);
    const dupName = file.categories.map((c: { id: number }) => (c.id === ids.slider ? { ...c, name: 'day SCORE' } : c));
    expect(await bad({ ...file, categories: dupName })).toMatch(/two active categories/);
    expect(await bad({ ...file, groups: [] })).toMatch(/group that is not in the file/);
    const badLink = file.categories.map((c: { id: number }) => (c.id === ids.reflect ? { ...c, reflectsCategoryId: ids.rating } : c));
    expect(await bad({ ...file, categories: badLink })).toMatch(/reflects on/);
  });

  it('converts an older export without groups and layout fields', async () => {
    const file = await exportFile(t);
    const old = {
      format: 'day-rater-diary',
      formatVersion: 1,
      exportedAt: file.exportedAt,
      settings: file.settings,
      categories: file.categories.map(
        ({ groupId: _g, ratingStyle: _r, fullWidth: _f, required: _q, ...c }: Record<string, unknown>) => c,
      ),
      days: file.days,
    };
    const preview = await t.call('POST', '/api/import/preview', { file: old });
    expect(preview.status).toBe(200);
    expect(preview.body.groups).toBe(0);
    expect(preview.body.notes).toEqual([
      'The file has no groups (made before groups existed).',
      '6 categories get the default layout settings (made with an older version).',
    ]);
    expect((await t.call('POST', '/api/import', { mode: 'replace', file: old })).status).toBe(200);
    const cats = (await t.call('GET', '/api/categories?includeArchived=true')).body as Record<string, unknown>[];
    expect(cats.find((c) => c.id === ids.text)).toMatchObject({ fullWidth: true, ratingStyle: 'buttons', required: false, groupId: null });
    expect(cats.find((c) => c.id === ids.slider)).toMatchObject({ fullWidth: false, ratingStyle: 'buttons' });
  });
});

describe('import, replace mode', () => {
  it('round-trips: export, import into an empty app, export again gives the same data', async () => {
    const file = await exportFile(t);
    const other = await createTestApp({ seed: true, config: { dataDir } });
    await other.call('PUT', '/api/settings/tracking-start', { date: '2020-01-01' });
    const res = await other.call('POST', '/api/import', { mode: 'replace', file });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ mode: 'replace', categories: 6, groups: 1, days: 3, values: 7, keptExisting: 0 });
    expect(res.body.backup).toMatch(/^diary-[\d-]+-before-import\.db$/);
    expect(withoutTime(await exportFile(other))).toEqual(withoutTime(file));

    // The app works normally on the imported data.
    const day = (await other.call('GET', '/api/days/2026-02-02')).body;
    expect(day.reflections[ids.reflect]).toEqual({ date: '2026-02-01', value: null });
    expect((await other.call('GET', '/api/days/2026-02-01')).body.values[ids.rating]).toBe(4);
    expect((await other.call('PUT', `/api/days/2026-02-05/values/${ids.text}`, { value: 'More' })).status).toBe(200);
    expect((await other.call('POST', '/api/categories', { name: 'New', icon: 'mdi-star', kind: 'rating' })).body.id).toBeGreaterThan(ids.reflect);
  });

  it('keeps the login, reminders and the password', async () => {
    await t.call('POST', '/api/reminders', { time: '20:00' });
    const file = await exportFile(t);
    expect((await t.call('POST', '/api/import', { mode: 'replace', file })).status).toBe(200);
    expect((await t.call('GET', '/api/notifications')).body.reminders).toHaveLength(1);
    expect((await t.call('GET', '/api/auth/status')).body.authenticated).toBe(true);
  });

  it('changes nothing when the import fails', async () => {
    const before = await exportFile(t);
    // Invalid files are rejected before anything is written.
    const res = await t.call('POST', '/api/import', { mode: 'replace', file: { ...before, days: [{ date: '2026-03-01', values: { 999: 1 } }] } });
    expect(res.status).toBe(400);
    expect(withoutTime(await exportFile(t))).toEqual(withoutTime(before));
    // A failure halfway (here a value for a category that is not inserted) rolls everything back.
    const data = parseExport(before);
    data.days.push({ date: '2026-03-01', values: new Map([[999, 1]]) });
    expect(() => runImport(t.db, data, 'replace')).toThrow();
    expect(() => runImport(t.db, data, 'merge')).toThrow();
    expect(withoutTime(await exportFile(t))).toEqual(withoutTime(before));
  });
});

describe('import, merge mode', () => {
  async function otherDiary() {
    const other = await createTestApp({ config: { dataDir } });
    const make = async (body: object) => (await other.call('POST', '/api/categories', body)).body.id as number;
    const score = await make({ name: 'day score', icon: 'mdi-star', kind: 'rating', minValue: 0, maxValue: 5 });
    const mood = await make({ name: 'Mood', icon: 'mdi-emoticon', kind: 'rating' });
    const plan = await make({ name: 'Plan', icon: 'mdi-note', kind: 'boolean' }); // same name, other kind
    await other.call('PUT', `/api/days/2026-02-01/values/${score}`, { value: 2 }); // conflict
    await other.call('PUT', `/api/days/2026-02-02/values/${score}`, { value: 3 }); // new day
    await other.call('PUT', `/api/days/2026-02-03/values/${mood}`, { value: 9 }); // new value on an existing day
    await other.call('PUT', `/api/days/2026-01-31/values/${plan}`, { value: true });
    return exportFile(other);
  }

  it('previews and adds missing categories, days and values, keeping existing values on conflict', async () => {
    const file = await otherDiary();
    const preview = (await t.call('POST', '/api/import/preview', { file })).body;
    expect(preview.merge).toEqual({ newCategories: 2, newGroups: 0, newDays: 1, newValues: 3, conflicts: 1 });

    const res = await t.call('POST', '/api/import', { mode: 'merge', onConflict: 'keep', file });
    expect(res.body).toMatchObject({ mode: 'merge', categories: 2, groups: 0, days: 1, values: 3, keptExisting: 1, backup: null });
    const cats = (await t.call('GET', '/api/categories')).body as { id: number; name: string; kind: string }[];
    const mood = cats.find((c) => c.name === 'Mood')!;
    const plan2 = cats.find((c) => c.name === 'Plan (imported)')!;
    expect(plan2.kind).toBe('boolean');
    expect((await t.call('GET', '/api/days/2026-02-01')).body.values[ids.rating]).toBe(4);
    expect((await t.call('GET', '/api/days/2026-02-02')).body.values[ids.rating]).toBe(3);
    expect((await t.call('GET', '/api/days/2026-02-03')).body.values).toMatchObject({ [mood.id]: 9, [ids.bool]: true });
    expect((await t.call('GET', '/api/days/2026-01-31')).body.values).toMatchObject({ [plan2.id]: true, [ids.text]: 'Line 1\nLine "2"' });
    // Existing settings are kept.
    expect((await t.call('GET', '/api/settings')).body.trackingStartDate).toBe('2026-01-15');

    // Importing the same file again adds nothing.
    const again = (await t.call('POST', '/api/import/preview', { file })).body.merge;
    expect(again).toEqual({ newCategories: 0, newGroups: 0, newDays: 0, newValues: 0, conflicts: 1 });
  });

  it('takes the imported value on conflict when asked', async () => {
    const file = await otherDiary();
    const res = await t.call('POST', '/api/import', { mode: 'merge', onConflict: 'replace', file });
    expect(res.body).toMatchObject({ values: 4, keptExisting: 0 });
    expect((await t.call('GET', '/api/days/2026-02-01')).body.values[ids.rating]).toBe(2);
  });

  it('adds missing groups and text links, and values of archived categories', async () => {
    const file = await exportFile(t);
    const other = await createTestApp({ config: { dataDir } });
    const res = await other.call('POST', '/api/import', { mode: 'merge', file });
    expect(res.body).toMatchObject({ categories: 6, groups: 1, days: 3, values: 7 });
    const after = await exportFile(other);
    expect(after.groups.map((g: { name: string; fullWidth: boolean }) => [g.name, g.fullWidth])).toEqual([['Health', true]]);
    const byName = (name: string) => after.categories.find((c: { name: string }) => c.name === name);
    expect(byName('How did it go').reflectsCategoryId).toBe(byName('Plan').id);
    expect(byName('Energy')).toMatchObject({ ratingStyle: 'slider', fullWidth: true, groupId: after.groups[0].id });
    expect(byName('Old habit').archived).toBe(true);
    expect(after.days).toHaveLength(3);
    expect(after.settings.trackingStartDate).toBe('2026-01-15');
    expect(groupId).toBeGreaterThan(0);
  });
});

describe('tag lists and goals (format 2)', () => {
  async function addTagsAndGoal(ctx: TestContext, options: string[]) {
    const res = await ctx.call('POST', '/api/categories', {
      name: 'Feelings',
      icon: 'mdi-tag',
      kind: 'tags',
      options: options.map((name) => ({ name })),
    });
    expect(res.status).toBe(201);
    const category = res.body as { id: number; options: { id: number; name: string }[] };
    const optionId = (name: string) => category.options.find((o) => o.name === name)!.id;
    return { category, optionId };
  }

  it('round-trips tag lists, their values and goals in replace mode', async () => {
    const { category, optionId } = await addTagsAndGoal(t, ['Happy', 'Tired', 'Calm']);
    await t.call('PUT', `/api/days/2026-02-01/values/${category.id}`, { value: [optionId('Tired'), optionId('Happy')] });
    const goal = await t.call('POST', '/api/goals', { categoryId: ids.bool, condition: 'yes', targetCount: 2, period: 'week' });
    expect(goal.status).toBe(201);
    const file = await exportFile(t);
    expect(file.goals).toHaveLength(1);
    expect(file.categories.find((c: { id: number }) => c.id === category.id).options).toHaveLength(3);

    const otherDir = mkdtempSync(path.join(tmpdir(), 'diary-import-'));
    const other = await createTestApp({ config: { dataDir: otherDir } });
    try {
      expect((await other.call('POST', '/api/import', { file, mode: 'replace' })).status).toBe(200);
      expect(withoutTime(await exportFile(other))).toEqual(withoutTime(file));
    } finally {
      rmSync(otherDir, { recursive: true, force: true });
    }
  });

  it('merges tags by name, adds missing tags and goals, and skips a goal that exists', async () => {
    const { category, optionId } = await addTagsAndGoal(t, ['Happy', 'Tired']);
    await t.call('PUT', `/api/days/2026-02-05/values/${category.id}`, { value: [optionId('Happy')] });
    await t.call('POST', '/api/goals', { categoryId: ids.bool, condition: 'yes', targetCount: 2, period: 'week' });
    const file = await exportFile(t);

    // The target already has "Feelings" with other ids and only one of the tags, and the same goal.
    const otherDir = mkdtempSync(path.join(tmpdir(), 'diary-import-'));
    const other = await createTestApp({ config: { dataDir: otherDir } });
    try {
      const target = await addTagsAndGoal(other, ['Calm', 'tired']);
      const sick = (await other.call('POST', '/api/categories', { name: 'Was sick', icon: 'mdi-bed', kind: 'boolean' })).body.id;
      await other.call('POST', '/api/goals', { categoryId: sick, condition: 'yes', targetCount: 2, period: 'week' });
      const res = await other.call('POST', '/api/import', { file, mode: 'merge' });
      expect(res.status).toBe(200);
      const feelings = (await other.call('GET', '/api/categories')).body.find((c: { id: number }) => c.id === target.category.id);
      expect(feelings.options.map((o: { name: string }) => o.name)).toEqual(['Calm', 'tired', 'Happy']);
      const happy = feelings.options.find((o: { name: string }) => o.name === 'Happy').id;
      const day = (await other.call('GET', '/api/days/2026-02-05')).body;
      expect(day.values[target.category.id]).toEqual([happy]);
      expect((await other.call('GET', '/api/goals')).body).toHaveLength(1);
    } finally {
      rmSync(otherDir, { recursive: true, force: true });
    }
  });

  it('rejects a tag value that is not one of the category\'s tags', async () => {
    const { category, optionId } = await addTagsAndGoal(t, ['Happy']);
    await t.call('PUT', `/api/days/2026-02-05/values/${category.id}`, { value: [optionId('Happy')] });
    const file = await exportFile(t);
    const day = file.days.find((d: { date: string }) => d.date === '2026-02-05');
    day.values[category.id] = [999999];
    const res = await t.call('POST', '/api/import/preview', { file });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/2026-02-05, "Feelings": Unknown tag/);
  });
});

it('requires a login', async () => {
  const anon = await createTestApp({ login: false, config: { dataDir } });
  expect((await anon.call('POST', '/api/import/preview', { file: {} })).status).toBe(401);
  expect((await anon.call('POST', '/api/import', { mode: 'merge', file: {} })).status).toBe(401);
  expect((await anon.call('GET', '/api/backups')).status).toBe(401);
});
