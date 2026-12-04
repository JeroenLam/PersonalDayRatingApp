import type { CategoryCreateInput } from '@shared/validation';
import { transaction, type Db } from './db/database';
import { createCategory, updateCategory } from './services/categories';
import { createGroup } from './services/groups';
import { applyOrder } from './services/order';

/** Starter groups and the starter categories placed in them. */
export const STARTER_GROUPS: Record<string, string[]> = {
  Health: ['Was sick', 'Ate healthy', 'Did exercise'],
  Work: ['Had work', 'Worked from home', 'Work travel'],
};

/** Starter categories (FR-C11). The user can edit, archive or delete them. */
export const STARTER_CATEGORIES: CategoryCreateInput[] = [
  { name: 'Day score', icon: 'mdi-emoticon-happy-outline', kind: 'rating', minValue: 1, maxValue: 10 },
  { name: 'Sleep score', icon: 'mdi-sleep', kind: 'rating', minValue: 1, maxValue: 10 },
  { name: 'Was sick', icon: 'mdi-emoticon-sick-outline', kind: 'boolean' },
  { name: 'Had work', icon: 'mdi-briefcase-outline', kind: 'boolean' },
  { name: 'Worked from home', icon: 'mdi-home-account', kind: 'boolean' },
  { name: 'Work travel', icon: 'mdi-train-car', kind: 'boolean' },
  { name: 'Ate healthy', icon: 'mdi-food-apple-outline', kind: 'boolean' },
  { name: 'Did exercise', icon: 'mdi-run', kind: 'boolean' },
  {
    name: 'Goals for tomorrow',
    icon: 'mdi-flag-checkered',
    kind: 'text',
    placeholder: 'e.g. Go for a walk at lunch, call mum, finish the report',
  },
  {
    name: 'Reflection',
    icon: 'mdi-head-lightbulb-outline',
    kind: 'text',
    placeholder: 'How did yesterday’s goals go?',
  },
];

/** Insert the starter groups and categories when the database has none. Returns true when seeded. */
export function seedIfEmpty(db: Db): boolean {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM category').get() as { count: number };
  if (count > 0) return false;
  transaction(db, () => {
    const created = STARTER_CATEGORIES.map((input) => createCategory(db, input));
    const goals = created.find((c) => c.name === 'Goals for tomorrow');
    const reflection = created.find((c) => c.name === 'Reflection');
    if (goals && reflection) updateCategory(db, reflection.id, { reflectsCategoryId: goals.id });
    const groups = Object.entries(STARTER_GROUPS).map(([groupName, members]) => {
      const group = createGroup(db, groupName);
      for (const c of created.filter((c) => members.includes(c.name))) updateCategory(db, c.id, { groupId: group.id });
      return group;
    });
    // Top level: ratings, then the groups, then the text fields.
    const top = (kind: string) => created.filter((c) => c.kind === kind).map((c) => ({ type: 'category' as const, id: c.id }));
    applyOrder(db, [...top('rating'), ...groups.map((g) => ({ type: 'group' as const, id: g.id })), ...top('text')]);
  });
  return true;
}
