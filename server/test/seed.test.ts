import fs from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { migrate, openDatabase } from '../src/db/database';
import { STARTER_CATEGORIES, seedIfEmpty } from '../src/seed';
import { topLevelItems } from '@shared/layout';
import { listCategories } from '../src/services/categories';
import { listGroups } from '../src/services/groups';

describe('starter categories', () => {
  it('seeds an empty database once, with the reflection linked to the goals', () => {
    const db = openDatabase(':memory:');
    migrate(db);
    expect(seedIfEmpty(db)).toBe(true);
    expect(seedIfEmpty(db)).toBe(false);
    const categories = listCategories(db);
    expect(categories).toHaveLength(STARTER_CATEGORIES.length);
    const goals = categories.find((c) => c.name === 'Goals for tomorrow')!;
    const reflection = categories.find((c) => c.name === 'Reflection')!;
    expect(reflection.reflectsCategoryId).toBe(goals.id);
  });

  it('places ratings first, then the groups, then the text fields', () => {
    const db = openDatabase(':memory:');
    migrate(db);
    seedIfEmpty(db);
    const top = topLevelItems(listCategories(db), listGroups(db)).map((i) =>
      i.type === 'group' ? `[${i.group.name}]` : i.category.name,
    );
    expect(top).toEqual(['Day score', 'Sleep score', '[Health]', '[Work]', 'Goals for tomorrow', 'Reflection']);
  });

  it('uses icons that exist in the bundled MDI font', () => {
    const require = createRequire(import.meta.url);
    const css = fs.readFileSync(require.resolve('@mdi/font/css/materialdesignicons.css'), 'utf8');
    for (const c of STARTER_CATEGORIES) {
      expect(css, c.icon).toContain(`.${c.icon}::before`);
    }
  });
});
