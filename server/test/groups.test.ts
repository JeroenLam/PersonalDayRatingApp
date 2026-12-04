import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestContext } from './helpers';

let t: TestContext;
beforeEach(async () => {
  t = await createTestApp();
});

describe('groups', () => {
  it('creates, lists, renames and reorders groups', async () => {
    const a = await t.call('POST', '/api/groups', { name: 'Work' });
    expect(a.status).toBe(201);
    const b = await t.call('POST', '/api/groups', { name: 'Health' });
    expect(b.body.sortOrder).toBe(1);
    expect((await t.call('PATCH', `/api/groups/${a.body.id}`, { name: 'Job' })).body.name).toBe('Job');
    await t.call('PUT', '/api/order', {
      items: [
        { type: 'group', id: b.body.id },
        { type: 'group', id: a.body.id },
      ],
    });
    expect((await t.call('GET', '/api/groups')).body.map((g: { name: string }) => g.name)).toEqual(['Health', 'Job']);
  });

  it('orders groups and ungrouped categories together', async () => {
    const work = await t.call('POST', '/api/groups', { name: 'Work' });
    const mood = await t.call('POST', '/api/categories', { name: 'Mood', icon: 'mdi-star', kind: 'rating' });
    const health = await t.call('POST', '/api/groups', { name: 'Health' });
    // One shared counter: each new item is placed after everything else.
    expect([work.body.sortOrder, mood.body.sortOrder, health.body.sortOrder]).toEqual([0, 1, 2]);
    await t.call('PUT', '/api/order', {
      items: [
        { type: 'category', id: mood.body.id },
        { type: 'group', id: health.body.id },
        { type: 'group', id: work.body.id },
      ],
    });
    const groups = (await t.call('GET', '/api/groups')).body as { name: string; sortOrder: number }[];
    const cats = (await t.call('GET', '/api/categories')).body as { name: string; sortOrder: number }[];
    expect(cats[0]!.sortOrder).toBe(0);
    expect(groups.map((g) => [g.name, g.sortOrder])).toEqual([
      ['Health', 1],
      ['Work', 2],
    ]);
  });

  it('puts the categories of a deleted group where the group was', async () => {
    const first = await t.call('POST', '/api/categories', { name: 'First', icon: 'mdi-star', kind: 'rating' });
    const g = await t.call('POST', '/api/groups', { name: 'Work' });
    const last = await t.call('POST', '/api/categories', { name: 'Last', icon: 'mdi-star', kind: 'rating' });
    for (const name of ['B', 'A']) {
      const c = await t.call('POST', '/api/categories', { name, icon: 'mdi-star', kind: 'boolean' });
      await t.call('PATCH', `/api/categories/${c.body.id}`, { groupId: g.body.id });
    }
    await t.call('DELETE', `/api/groups/${g.body.id}`);
    const cats = (await t.call('GET', '/api/categories')).body as { name: string }[];
    expect(cats.map((c) => c.name)).toEqual(['First', 'B', 'A', 'Last']);
    expect(first.status + last.status).toBe(402);
  });

  it('sets a group to full width and back, separately from its name', async () => {
    const g = await t.call('POST', '/api/groups', { name: 'Work' });
    expect(g.body.fullWidth).toBe(false);
    const wide = await t.call('PATCH', `/api/groups/${g.body.id}`, { fullWidth: true });
    expect(wide.body).toMatchObject({ name: 'Work', fullWidth: true });
    const renamed = await t.call('PATCH', `/api/groups/${g.body.id}`, { name: 'Job' });
    expect(renamed.body).toMatchObject({ name: 'Job', fullWidth: true });
    expect((await t.call('POST', '/api/groups', { name: 'Health', fullWidth: true })).body.fullWidth).toBe(true);
    expect((await t.call('PATCH', `/api/groups/${g.body.id}`, {})).status).toBe(400);
    // Renaming to the same name in another case is not a clash with itself.
    expect((await t.call('PATCH', `/api/groups/${g.body.id}`, { name: 'JOB' })).status).toBe(200);
  });

  it('keeps names unique and validates them', async () => {
    await t.call('POST', '/api/groups', { name: 'Work' });
    expect((await t.call('POST', '/api/groups', { name: 'work' })).status).toBe(409);
    expect((await t.call('POST', '/api/groups', { name: '' })).status).toBe(400);
    expect((await t.call('PATCH', '/api/groups/999', { name: 'x' })).status).toBe(404);
  });

  it('assigns categories to groups and ungroups them when the group is deleted', async () => {
    const g = await t.call('POST', '/api/groups', { name: 'Work' });
    const c = await t.call('POST', '/api/categories', {
      name: 'Home office',
      icon: 'mdi-home',
      kind: 'boolean',
      groupId: g.body.id,
    });
    expect(c.body.groupId).toBe(g.body.id);
    await t.call('PUT', `/api/days/2026-01-01/values/${c.body.id}`, { value: true });

    const del = await t.call('DELETE', `/api/groups/${g.body.id}`);
    expect(del.body).toEqual({ ungroupedCategories: 1 });
    expect((await t.call('GET', `/api/categories/${c.body.id}`)).body.groupId).toBeNull();
    expect((await t.call('GET', '/api/days/2026-01-01')).body.values[c.body.id]).toBe(true);
  });

  it('moves a category between groups and rejects unknown groups', async () => {
    const g = await t.call('POST', '/api/groups', { name: 'Work' });
    const c = await t.call('POST', '/api/categories', { name: 'Sport', icon: 'mdi-run', kind: 'boolean' });
    expect(c.body.groupId).toBeNull();
    const moved = await t.call('PATCH', `/api/categories/${c.body.id}`, { groupId: g.body.id });
    expect(moved.body.category.groupId).toBe(g.body.id);
    const ungrouped = await t.call('PATCH', `/api/categories/${c.body.id}`, { groupId: null });
    expect(ungrouped.body.category.groupId).toBeNull();
    expect((await t.call('PATCH', `/api/categories/${c.body.id}`, { groupId: 999 })).status).toBe(400);
    expect(
      (await t.call('POST', '/api/categories', { name: 'X', icon: 'mdi-run', kind: 'boolean', groupId: 999 })).status,
    ).toBe(400);
  });

  it('seeds starter groups', async () => {
    const seeded = await createTestApp({ seed: true });
    const groups = (await seeded.call('GET', '/api/groups')).body;
    expect(groups.map((g: { name: string }) => g.name)).toEqual(['Health', 'Work']);
    const cats = (await seeded.call('GET', '/api/categories')).body;
    const sick = cats.find((c: { name: string }) => c.name === 'Was sick');
    expect(sick.groupId).toBe(groups[0].id);
  });
});
