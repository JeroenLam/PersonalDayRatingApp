import type { CategoryGroup } from '@shared/types';
import type { GroupUpdateInput } from '@shared/validation';
import { nowIso, transaction, type Db } from '../db/database';
import { conflict, notFound } from '../errors';
import { groupMembers, topLevelItems } from '@shared/layout';
import { listCategories } from './categories';
import { nextPosition } from './order';

interface GroupRow {
  id: number;
  name: string;
  full_width: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

const toGroup = (r: GroupRow): CategoryGroup => ({
  id: r.id,
  name: r.name,
  fullWidth: r.full_width === 1,
  sortOrder: r.sort_order,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export function listGroups(db: Db): CategoryGroup[] {
  return (db.prepare('SELECT * FROM category_group ORDER BY sort_order, id').all() as unknown as GroupRow[]).map(
    toGroup,
  );
}

export function getGroup(db: Db, id: number): CategoryGroup {
  const row = db.prepare('SELECT * FROM category_group WHERE id = ?').get(id) as GroupRow | undefined;
  if (!row) throw notFound('Group');
  return toGroup(row);
}

function assertNameFree(db: Db, name: string, exceptId?: number): void {
  const row = db.prepare('SELECT id FROM category_group WHERE lower(name) = lower(?) AND id IS NOT ?').get(name, exceptId ?? null);
  if (row) throw conflict('name_taken', `A group named "${name}" already exists`);
}

export function createGroup(db: Db, name: string, fullWidth = false): CategoryGroup {
  return transaction(db, () => {
    assertNameFree(db, name);
    const next = nextPosition(db);
    const now = nowIso();
    const res = db
      .prepare('INSERT INTO category_group (name, full_width, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(name, fullWidth ? 1 : 0, next, now, now);
    return getGroup(db, Number(res.lastInsertRowid));
  });
}

/** Rename a group and/or change its width. */
export function updateGroup(db: Db, id: number, input: GroupUpdateInput): CategoryGroup {
  return transaction(db, () => {
    const current = getGroup(db, id);
    const name = input.name ?? current.name;
    if (name.toLowerCase() !== current.name.toLowerCase()) assertNameFree(db, name, id);
    const fullWidth = input.fullWidth ?? current.fullWidth;
    db.prepare('UPDATE category_group SET name = ?, full_width = ?, updated_at = ? WHERE id = ?').run(
      name,
      fullWidth ? 1 : 0,
      nowIso(),
      id,
    );
    return getGroup(db, id);
  });
}

export function renameGroup(db: Db, id: number, name: string): CategoryGroup {
  return updateGroup(db, id, { name });
}

/**
 * Delete a group. Its categories become ungrouped and take the group's place
 * in the top-level order; no values are lost.
 */
export function deleteGroup(db: Db, id: number): { ungroupedCategories: number } {
  return transaction(db, () => {
    getGroup(db, id);
    const categories = listCategories(db, { includeArchived: true });
    const members = groupMembers(categories, id);
    // Renumber the top level with the group replaced by its categories.
    const setCat = db.prepare('UPDATE category SET sort_order = ? WHERE id = ?');
    const setGroup = db.prepare('UPDATE category_group SET sort_order = ? WHERE id = ?');
    let pos = 0;
    for (const item of topLevelItems(categories, listGroups(db))) {
      if (item.type === 'category') setCat.run(pos++, item.category.id);
      else if (item.group.id !== id) setGroup.run(pos++, item.group.id);
      else for (const c of members) setCat.run(pos++, c.id);
    }
    db.prepare('DELETE FROM category_group WHERE id = ?').run(id);
    return { ungroupedCategories: members.length };
  });
}
