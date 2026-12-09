import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestContext } from './helpers';

let t: TestContext;
beforeEach(async () => {
  t = await createTestApp();
});

const rating = { name: 'Day score', icon: 'mdi-star', kind: 'rating' };
const bool = { name: 'Was sick', icon: 'mdi-emoticon-sick', kind: 'boolean' };
const text = { name: 'Goals', icon: 'mdi-flag', kind: 'text', placeholder: 'e.g. walk' };

describe('creating categories', () => {
  it('creates each kind with defaults', async () => {
    const r = await t.call('POST', '/api/categories', rating);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ kind: 'rating', minValue: 1, maxValue: 10, archived: false, sortOrder: 0 });

    const b = await t.call('POST', '/api/categories', bool);
    expect(b.body).toMatchObject({ kind: 'boolean', minValue: null, sortOrder: 1 });

    const x = await t.call('POST', '/api/categories', text);
    expect(x.body).toMatchObject({ kind: 'text', placeholder: 'e.g. walk', reflectsCategoryId: null });

    const list = await t.call('GET', '/api/categories');
    expect(list.body.map((c: { name: string }) => c.name)).toEqual(['Day score', 'Was sick', 'Goals']);
  });

  it('validates name, icon, kind and range', async () => {
    expect((await t.call('POST', '/api/categories', { ...rating, name: ' ' })).status).toBe(400);
    expect((await t.call('POST', '/api/categories', { ...rating, name: 'x'.repeat(61) })).status).toBe(400);
    expect((await t.call('POST', '/api/categories', { ...rating, icon: 'sleep' })).status).toBe(400);
    expect((await t.call('POST', '/api/categories', { ...rating, kind: 'colour' })).status).toBe(400);
    expect((await t.call('POST', '/api/categories', { ...rating, minValue: 5, maxValue: 5 })).status).toBe(400);
    expect((await t.call('POST', '/api/categories', { ...rating, minValue: 1.5 })).status).toBe(400);
  });

  it('keeps names unique among active categories, ignoring case', async () => {
    await t.call('POST', '/api/categories', rating);
    const dup = await t.call('POST', '/api/categories', { ...rating, name: 'DAY SCORE' });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toBe('name_taken');
  });

  it('allows reusing the name of an archived category, but not restoring it then', async () => {
    const first = await t.call('POST', '/api/categories', rating);
    await t.call('POST', `/api/categories/${first.body.id}/archive`);
    expect((await t.call('POST', '/api/categories', rating)).status).toBe(201);
    expect((await t.call('POST', `/api/categories/${first.body.id}/restore`)).status).toBe(409);
  });
});

describe('reflection links', () => {
  it('links a text category to another text category', async () => {
    const goals = await t.call('POST', '/api/categories', text);
    const refl = await t.call('POST', '/api/categories', {
      name: 'Reflection',
      icon: 'mdi-lightbulb',
      kind: 'text',
      reflectsCategoryId: goals.body.id,
    });
    expect(refl.status).toBe(201);
    expect(refl.body.reflectsCategoryId).toBe(goals.body.id);
  });

  it('rejects links to non-text categories, missing ones and itself', async () => {
    const r = await t.call('POST', '/api/categories', rating);
    expect(
      (await t.call('POST', '/api/categories', { ...text, name: 'R', reflectsCategoryId: r.body.id })).status,
    ).toBe(400);
    expect((await t.call('POST', '/api/categories', { ...text, name: 'R', reflectsCategoryId: 999 })).status).toBe(400);
    const x = await t.call('POST', '/api/categories', text);
    expect((await t.call('PATCH', `/api/categories/${x.body.id}`, { reflectsCategoryId: x.body.id })).status).toBe(400);
  });

  it('clears the link when the linked category is deleted', async () => {
    const goals = await t.call('POST', '/api/categories', text);
    const refl = await t.call('POST', '/api/categories', { ...text, name: 'R', reflectsCategoryId: goals.body.id });
    await t.call('DELETE', `/api/categories/${goals.body.id}`);
    expect((await t.call('GET', `/api/categories/${refl.body.id}`)).body.reflectsCategoryId).toBeNull();
  });
});

describe('updating categories', () => {
  it('renames and changes the icon', async () => {
    const c = await t.call('POST', '/api/categories', bool);
    const res = await t.call('PATCH', `/api/categories/${c.body.id}`, { name: 'Sick', icon: 'mdi-bed' });
    expect(res.status).toBe(200);
    expect(res.body.category).toMatchObject({ name: 'Sick', icon: 'mdi-bed' });
  });

  it('rejects fields that do not belong to the kind', async () => {
    const c = await t.call('POST', '/api/categories', bool);
    expect((await t.call('PATCH', `/api/categories/${c.body.id}`, { minValue: 1, maxValue: 5 })).status).toBe(400);
    expect((await t.call('PATCH', `/api/categories/${c.body.id}`, { placeholder: 'x' })).status).toBe(400);
  });

  it('keeps values outside a narrowed range and reports them', async () => {
    const c = await t.call('POST', '/api/categories', rating);
    await t.call('PUT', `/api/days/2026-01-01/values/${c.body.id}`, { value: 9 });
    await t.call('PUT', `/api/days/2026-01-02/values/${c.body.id}`, { value: 3 });

    const preview = await t.call('GET', `/api/categories/${c.body.id}/usage?min=1&max=5`);
    expect(preview.body).toEqual({ valueCount: 2, outOfRangeCount: 1 });

    const res = await t.call('PATCH', `/api/categories/${c.body.id}`, { maxValue: 5 });
    expect(res.body.outOfRangeCount).toBe(1);
    expect((await t.call('GET', '/api/days/2026-01-01')).body.values[c.body.id]).toBe(9);
  });
});

describe('required categories', () => {
  it('are optional by default and can be marked required', async () => {
    const c = await t.call('POST', '/api/categories', { name: 'Mood', icon: 'mdi-star', kind: 'rating' });
    expect(c.body.required).toBe(false);
    const r = await t.call('PATCH', `/api/categories/${c.body.id}`, { required: true });
    expect(r.body.category.required).toBe(true);
    const d = await t.call('POST', '/api/categories', { name: 'Ran', icon: 'mdi-star', kind: 'boolean', required: true });
    expect(d.body.required).toBe(true);
    expect((await t.call('PATCH', `/api/categories/${c.body.id}`, { required: 'yes' })).status).toBe(400);
  });
});

describe('rating style and width', () => {
  it('defaults: buttons, text full width and the rest half width', async () => {
    const rating = await t.call('POST', '/api/categories', { name: 'Mood', icon: 'mdi-star', kind: 'rating' });
    const text = await t.call('POST', '/api/categories', { name: 'Notes', icon: 'mdi-star', kind: 'text' });
    const yesNo = await t.call('POST', '/api/categories', { name: 'Ran', icon: 'mdi-star', kind: 'boolean' });
    expect(rating.body).toMatchObject({ ratingStyle: 'buttons', fullWidth: false });
    expect(text.body).toMatchObject({ ratingStyle: 'buttons', fullWidth: true });
    expect(yesNo.body).toMatchObject({ fullWidth: false });
  });

  it('stores a slider and a width, and keeps them on unrelated updates', async () => {
    const c = await t.call('POST', '/api/categories', {
      name: 'Mood',
      icon: 'mdi-star',
      kind: 'rating',
      ratingStyle: 'slider',
      fullWidth: true,
    });
    expect(c.body).toMatchObject({ ratingStyle: 'slider', fullWidth: true });
    const renamed = await t.call('PATCH', `/api/categories/${c.body.id}`, { name: 'Mood score' });
    expect(renamed.body.category).toMatchObject({ ratingStyle: 'slider', fullWidth: true });
    const back = await t.call('PATCH', `/api/categories/${c.body.id}`, { ratingStyle: 'buttons', fullWidth: false });
    expect(back.body.category).toMatchObject({ ratingStyle: 'buttons', fullWidth: false });
  });

  it('allows a slider only for ratings, and only known styles', async () => {
    const bad = await t.call('POST', '/api/categories', { name: 'X', icon: 'mdi-star', kind: 'text', ratingStyle: 'slider' });
    expect(bad.status).toBe(400);
    const text = await t.call('POST', '/api/categories', { name: 'Notes', icon: 'mdi-star', kind: 'text' });
    expect((await t.call('PATCH', `/api/categories/${text.body.id}`, { ratingStyle: 'slider' })).status).toBe(400);
    const odd = await t.call('POST', '/api/categories', { name: 'Y', icon: 'mdi-star', kind: 'rating', ratingStyle: 'dial' });
    expect(odd.status).toBe(400);
  });
});

describe('archive, restore, delete and reorder', () => {
  it('hides archived categories unless asked', async () => {
    const c = await t.call('POST', '/api/categories', bool);
    await t.call('POST', `/api/categories/${c.body.id}/archive`);
    expect((await t.call('GET', '/api/categories')).body).toHaveLength(0);
    const all = await t.call('GET', '/api/categories?includeArchived=true');
    expect(all.body[0].archived).toBe(true);
    await t.call('POST', `/api/categories/${c.body.id}/restore`);
    expect((await t.call('GET', '/api/categories')).body).toHaveLength(1);
  });

  it('requires confirmation to delete a category with values', async () => {
    const c = await t.call('POST', '/api/categories', bool);
    await t.call('PUT', `/api/days/2026-01-01/values/${c.body.id}`, { value: true });
    const refused = await t.call('DELETE', `/api/categories/${c.body.id}`);
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ error: 'confirmation_required', valueCount: 1 });
    const ok = await t.call('DELETE', `/api/categories/${c.body.id}?confirm=true`);
    expect(ok.body).toEqual({ deletedValues: 1 });
    expect((await t.call('GET', '/api/days')).body.days).toHaveLength(0);
  });

  it('deletes an unused category without confirmation', async () => {
    const c = await t.call('POST', '/api/categories', bool);
    expect((await t.call('DELETE', `/api/categories/${c.body.id}`)).status).toBe(200);
    expect((await t.call('GET', `/api/categories/${c.body.id}`)).status).toBe(404);
  });

  it('reorders a set of items within the places they hold', async () => {
    const a = await t.call('POST', '/api/categories', rating);
    const b = await t.call('POST', '/api/categories', bool);
    const c = await t.call('POST', '/api/categories', text);
    // Swap the first and the last; the middle one keeps its place.
    const cat = (id: number) => ({ type: 'category', id });
    expect((await t.call('PUT', '/api/order', { items: [cat(c.body.id), cat(a.body.id)] })).status).toBe(200);
    const names = (await t.call('GET', '/api/categories')).body.map((x: { name: string }) => x.name);
    expect(names).toEqual(['Goals', 'Was sick', 'Day score']);
    expect(b.status).toBe(201);
    expect((await t.call('PUT', '/api/order', { items: [cat(999)] })).status).toBe(404);
    expect((await t.call('PUT', '/api/order', { items: [cat(a.body.id), cat(a.body.id)] })).status).toBe(400);
    expect((await t.call('PUT', '/api/order', { items: [{ type: 'day', id: 1 }] })).status).toBe(400);
  });

  it('puts a category last when it moves to another group or is restored', async () => {
    const g = await t.call('POST', '/api/groups', { name: 'Work' });
    const a = await t.call('POST', '/api/categories', rating);
    const b = await t.call('POST', '/api/categories', bool);
    const moved = await t.call('PATCH', `/api/categories/${a.body.id}`, { groupId: g.body.id });
    expect(moved.body.category.sortOrder).toBeGreaterThan(b.body.sortOrder);
    await t.call('POST', `/api/categories/${b.body.id}/archive`);
    const restored = await t.call('POST', `/api/categories/${b.body.id}/restore`);
    expect(restored.body.sortOrder).toBeGreaterThan(moved.body.category.sortOrder);
  });
});
