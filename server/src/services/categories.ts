import type { Category, CategoryKind, CategoryUsage, RatingStyle, TagOption } from '@shared/types';
import {
  resolveKindFields,
  type CategoryCreateInput,
  type CategoryUpdateInput,
} from '@shared/validation';
import { nowIso, transaction, type Db } from '../db/database';
import { badRequest, conflict, notFound } from '../errors';
import { nextPosition } from './order';
import { listOptions, optionsByCategory, saveOptions } from './tags';

interface CategoryRow {
  id: number;
  name: string;
  icon: string;
  kind: CategoryKind;
  min_value: number | null;
  max_value: number | null;
  placeholder: string | null;
  reflects_category_id: number | null;
  group_id: number | null;
  rating_style: RatingStyle;
  full_width: number;
  required: number;
  sort_order: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

function toCategory(row: CategoryRow, options: TagOption[]): Category {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    kind: row.kind,
    minValue: row.min_value,
    maxValue: row.max_value,
    placeholder: row.placeholder,
    reflectsCategoryId: row.reflects_category_id,
    groupId: row.group_id,
    ratingStyle: row.rating_style,
    fullWidth: row.full_width === 1,
    required: row.required === 1,
    options: row.kind === 'tags' ? options : [],
    sortOrder: row.sort_order,
    archived: row.archived_at !== null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listCategories(db: Db, opts: { includeArchived?: boolean } = {}): Category[] {
  const where = opts.includeArchived ? '' : 'WHERE archived_at IS NULL';
  const rows = db.prepare(`SELECT * FROM category ${where} ORDER BY sort_order, id`).all() as unknown as CategoryRow[];
  const options = optionsByCategory(db);
  return rows.map((r) => toCategory(r, options.get(r.id) ?? []));
}

export function findCategory(db: Db, id: number): Category | null {
  const row = db.prepare('SELECT * FROM category WHERE id = ?').get(id) as CategoryRow | undefined;
  return row ? toCategory(row, row.kind === 'tags' ? listOptions(db, id) : []) : null;
}

export function getCategory(db: Db, id: number): Category {
  const category = findCategory(db, id);
  if (!category) throw notFound('Category');
  return category;
}

function assertNameFree(db: Db, name: string, exceptId?: number): void {
  const row = db
    .prepare('SELECT id FROM category WHERE lower(name) = lower(?) AND archived_at IS NULL AND id IS NOT ?')
    .get(name, exceptId ?? null);
  if (row) throw conflict('name_taken', `A category named "${name}" already exists`);
}

function assertReflectionTarget(db: Db, targetId: number | null, selfId?: number): void {
  if (targetId === null) return;
  if (targetId === selfId) throw badRequest('A category cannot reflect on itself');
  const target = findCategory(db, targetId);
  if (!target) throw badRequest('The linked category does not exist');
  if (target.kind !== 'text') throw badRequest('A reflection can only link to a text category');
}

function assertRatingStyle(kind: CategoryKind, style: RatingStyle | undefined): void {
  if (style === 'slider' && kind !== 'rating') throw badRequest('Only rating categories can use a slider');
}

function assertOptions(kind: CategoryKind, options: unknown[] | undefined): void {
  if (kind !== 'tags' && options && options.length > 0) throw badRequest('Only tag list categories have options');
}

function assertGroup(db: Db, groupId: number | null | undefined): void {
  if (groupId == null) return;
  if (!db.prepare('SELECT 1 FROM category_group WHERE id = ?').get(groupId)) throw badRequest('The group does not exist');
}

export function createCategory(db: Db, input: CategoryCreateInput): Category {
  const resolved = resolveKindFields(input.kind, input);
  if (!resolved.ok) throw badRequest(resolved.message);
  const { fields } = resolved;
  return transaction(db, () => {
    assertNameFree(db, input.name);
    assertReflectionTarget(db, fields.reflectsCategoryId);
    assertGroup(db, input.groupId);
    assertRatingStyle(input.kind, input.ratingStyle);
    assertOptions(input.kind, input.options);
    const next = nextPosition(db);
    const now = nowIso();
    const result = db
      .prepare(
        `INSERT INTO category (name, icon, kind, min_value, max_value, placeholder, reflects_category_id,
           group_id, rating_style, full_width, required, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.name,
        input.icon,
        input.kind,
        fields.minValue,
        fields.maxValue,
        fields.placeholder,
        fields.reflectsCategoryId,
        input.groupId ?? null,
        input.ratingStyle ?? 'buttons',
        // Text fields need room; everything else starts at half width.
        (input.fullWidth ?? input.kind === 'text') ? 1 : 0,
        input.required ? 1 : 0,
        next,
        now,
        now,
      );
    const id = Number(result.lastInsertRowid);
    if (input.kind === 'tags' && input.options) saveOptions(db, id, input.options);
    return getCategory(db, id);
  });
}

/** Count of stored values, and of rating values outside [min, max]. */
export function categoryUsage(db: Db, id: number, range?: { min: number; max: number }): CategoryUsage {
  const category = getCategory(db, id);
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM entry_value WHERE category_id = ?').get(id) as {
    count: number;
  };
  let outOfRangeCount = 0;
  if (category.kind === 'rating') {
    const min = range?.min ?? category.minValue!;
    const max = range?.max ?? category.maxValue!;
    outOfRangeCount = (
      db
        .prepare('SELECT COUNT(*) AS count FROM entry_value WHERE category_id = ? AND (num_value < ? OR num_value > ?)')
        .get(id, min, max) as { count: number }
    ).count;
  }
  return { valueCount: count, outOfRangeCount };
}

export function updateCategory(
  db: Db,
  id: number,
  input: CategoryUpdateInput,
): { category: Category; outOfRangeCount: number } {
  return transaction(db, () => {
    const current = getCategory(db, id);
    const kindInput = {
      minValue: input.minValue !== undefined ? input.minValue : current.minValue,
      maxValue: input.maxValue !== undefined ? input.maxValue : current.maxValue,
      placeholder: input.placeholder !== undefined ? input.placeholder : current.placeholder,
      reflectsCategoryId: input.reflectsCategoryId !== undefined ? input.reflectsCategoryId : current.reflectsCategoryId,
    };
    if (current.kind !== 'rating' && (input.minValue != null || input.maxValue != null)) {
      throw badRequest('Only rating categories have a range');
    }
    if (current.kind !== 'text' && (input.placeholder != null || input.reflectsCategoryId != null)) {
      throw badRequest('Only text categories have example text or a reflection link');
    }
    const resolved = resolveKindFields(current.kind, kindInput);
    if (!resolved.ok) throw badRequest(resolved.message);
    const { fields } = resolved;

    const name = input.name ?? current.name;
    if (!current.archived && name.toLowerCase() !== current.name.toLowerCase()) assertNameFree(db, name, id);
    if (fields.reflectsCategoryId !== current.reflectsCategoryId) assertReflectionTarget(db, fields.reflectsCategoryId, id);
    const groupId = input.groupId !== undefined ? input.groupId : current.groupId;
    if (groupId !== current.groupId) assertGroup(db, groupId);
    assertRatingStyle(current.kind, input.ratingStyle);
    assertOptions(current.kind, input.options);
    if (current.kind === 'tags' && input.options) saveOptions(db, id, input.options);

    // Moved to another group (or out of one): place it last there.
    if (groupId !== current.groupId) {
      db.prepare('UPDATE category SET sort_order = ? WHERE id = ?').run(nextPosition(db), id);
    }
    db.prepare(
      `UPDATE category SET name = ?, icon = ?, min_value = ?, max_value = ?, placeholder = ?,
         reflects_category_id = ?, group_id = ?, rating_style = ?, full_width = ?, required = ?, updated_at = ? WHERE id = ?`,
    ).run(
      name,
      input.icon ?? current.icon,
      fields.minValue,
      fields.maxValue,
      fields.placeholder,
      fields.reflectsCategoryId,
      groupId,
      input.ratingStyle ?? current.ratingStyle,
      (input.fullWidth ?? current.fullWidth) ? 1 : 0,
      (input.required ?? current.required) ? 1 : 0,
      nowIso(),
      id,
    );
    const category = getCategory(db, id);
    const outOfRangeCount = category.kind === 'rating' ? categoryUsage(db, id).outOfRangeCount : 0;
    return { category, outOfRangeCount };
  });
}

export function archiveCategory(db: Db, id: number): Category {
  getCategory(db, id);
  db.prepare('UPDATE category SET archived_at = COALESCE(archived_at, ?), updated_at = ? WHERE id = ?').run(
    nowIso(),
    nowIso(),
    id,
  );
  return getCategory(db, id);
}

export function restoreCategory(db: Db, id: number): Category {
  return transaction(db, () => {
    const category = getCategory(db, id);
    if (!category.archived) return category;
    assertNameFree(db, category.name, id);
    // Restored categories come back last, so they never share a place with another item.
    db.prepare('UPDATE category SET archived_at = NULL, sort_order = ?, updated_at = ? WHERE id = ?').run(
      nextPosition(db),
      nowIso(),
      id,
    );
    return getCategory(db, id);
  });
}

/** Delete a category. When it has values, `confirm` must be true; the values are deleted with it. */
export function deleteCategory(db: Db, id: number, confirm: boolean): { deletedValues: number } {
  return transaction(db, () => {
    const { valueCount } = categoryUsage(db, id);
    if (valueCount > 0 && !confirm) {
      throw conflict('confirmation_required', `This category has ${valueCount} recorded values`, { valueCount });
    }
    db.prepare('DELETE FROM category WHERE id = ?').run(id);
    // Remove days that no longer hold any value.
    db.prepare('DELETE FROM day WHERE date NOT IN (SELECT DISTINCT date FROM entry_value)').run();
    return { deletedValues: valueCount };
  });
}
