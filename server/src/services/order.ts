import type { OrderItem } from '@shared/layout';
import { transaction, type Db } from '../db/database';
import { badRequest, notFound } from '../errors';

/**
 * Groups and categories share one position counter, so groups and ungrouped
 * categories can be ordered together. The next free position puts an item last.
 */
export function nextPosition(db: Db): number {
  const { next } = db
    .prepare(
      `SELECT COALESCE(MAX(p), -1) + 1 AS next FROM (
         SELECT MAX(sort_order) AS p FROM category UNION ALL SELECT MAX(sort_order) FROM category_group)`,
    )
    .get() as { next: number };
  return next;
}

const TABLE = { group: 'category_group', category: 'category' } as const;

/**
 * Reorder a set of items: they take the positions they hold now, in the given
 * order, so nothing outside the set moves. The client sends a whole level at
 * once (every top-level item, or every category of one group).
 */
export function applyOrder(db: Db, items: OrderItem[]): void {
  transaction(db, () => {
    const keys = new Set(items.map((i) => `${i.type}:${i.id}`));
    if (keys.size !== items.length) throw badRequest('Duplicate items in order');
    const positions = items.map((item) => {
      const row = db.prepare(`SELECT sort_order FROM ${TABLE[item.type]} WHERE id = ?`).get(item.id) as
        | { sort_order: number }
        | undefined;
      if (!row) throw notFound(`${item.type === 'group' ? 'Group' : 'Category'} ${item.id}`);
      return row.sort_order;
    });
    positions.sort((a, b) => a - b);
    // Equal positions (older data) would leave the order undecided: make them distinct.
    for (let i = 1; i < positions.length; i++) positions[i] = Math.max(positions[i]!, positions[i - 1]! + 1);
    items.forEach((item, i) =>
      db.prepare(`UPDATE ${TABLE[item.type]} SET sort_order = ? WHERE id = ?`).run(positions[i]!, item.id),
    );
  });
}
