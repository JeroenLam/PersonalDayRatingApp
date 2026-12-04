import type { Category, CategoryGroup } from './types';

/**
 * Groups and ungrouped categories share one top-level order (their
 * `sortOrder`), so a category without a group can sit between groups.
 * Categories inside a group are ordered among themselves by `sortOrder`.
 */
export type TopLevelItem = { type: 'group'; group: CategoryGroup } | { type: 'category'; category: Category };

/** Reference to an item in `PUT /api/order`. */
export interface OrderItem {
  type: 'group' | 'category';
  id: number;
}

export const orderKey = (item: TopLevelItem): OrderItem =>
  item.type === 'group' ? { type: 'group', id: item.group.id } : { type: 'category', id: item.category.id };

/**
 * The top level in display order: ties are broken groups first, then by id,
 * so the order is always the same. Categories whose group no longer exists
 * count as ungrouped.
 */
export function topLevelItems(categories: Category[], groups: CategoryGroup[]): TopLevelItem[] {
  const groupIds = new Set(groups.map((g) => g.id));
  const items: TopLevelItem[] = [
    ...groups.map((group) => ({ type: 'group' as const, group })),
    ...categories
      .filter((c) => c.groupId === null || !groupIds.has(c.groupId))
      .map((category) => ({ type: 'category' as const, category })),
  ];
  const pos = (i: TopLevelItem) => (i.type === 'group' ? i.group.sortOrder : i.category.sortOrder);
  const id = (i: TopLevelItem) => (i.type === 'group' ? i.group.id : i.category.id);
  return items.sort((a, b) => pos(a) - pos(b) || (a.type === b.type ? 0 : a.type === 'group' ? -1 : 1) || id(a) - id(b));
}

/** The categories of a group in display order. */
export function groupMembers(categories: Category[], groupId: number): Category[] {
  return categories.filter((c) => c.groupId === groupId).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}

/** A copy of `list` with the item at `index` moved by `delta` places, or null when it cannot move. */
export function moved<T>(list: T[], index: number, delta: number): T[] | null {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return null;
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item!);
  return next;
}
