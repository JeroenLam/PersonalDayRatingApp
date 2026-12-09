import type { TagOption } from '@shared/types';
import { TAG_OPTIONS_MAX, type TagOptionCreateInput, type TagOptionInput } from '@shared/validation';
import { nowIso, transaction, type Db } from '../db/database';
import { badRequest, conflict } from '../errors';

/**
 * Options of tag list categories (kind `tags`). A day's tags are stored in
 * `entry_value.tags_value` as a JSON array of option ids, so renaming,
 * reordering or archiving an option never touches stored values.
 */

interface OptionRow {
  id: number;
  category_id: number;
  name: string;
  icon: string | null;
  color: string | null;
  sort_order: number;
  archived_at: string | null;
}

const toOption = (r: OptionRow): TagOption => ({
  id: r.id,
  name: r.name,
  icon: r.icon,
  color: r.color,
  sortOrder: r.sort_order,
  archived: r.archived_at !== null,
});

/** Options of every category, keyed by category id, in display order. */
export function optionsByCategory(db: Db): Map<number, TagOption[]> {
  const rows = db.prepare('SELECT * FROM tag_option ORDER BY category_id, sort_order, id').all() as unknown as OptionRow[];
  const map = new Map<number, TagOption[]>();
  for (const r of rows) {
    let list = map.get(r.category_id);
    if (!list) map.set(r.category_id, (list = []));
    list.push(toOption(r));
  }
  return map;
}

export function listOptions(db: Db, categoryId: number): TagOption[] {
  return (
    db.prepare('SELECT * FROM tag_option WHERE category_id = ? ORDER BY sort_order, id').all(categoryId) as unknown as OptionRow[]
  ).map(toOption);
}

/** Days on which an option is chosen. */
export function optionUsage(db: Db, categoryId: number, optionId: number): number {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS count FROM entry_value v, json_each(v.tags_value) t
       WHERE v.category_id = ? AND v.tags_value IS NOT NULL AND t.value = ?`,
    )
    .get(categoryId, optionId) as { count: number };
  return row.count;
}

function assertDistinctNames(options: { name: string; archived?: boolean }[]): void {
  const seen = new Set<string>();
  for (const o of options) {
    if (o.archived) continue;
    const key = o.name.toLowerCase();
    if (seen.has(key)) throw conflict('name_taken', `There is already a tag named "${o.name}"`);
    seen.add(key);
  }
}

/**
 * Replace a category's option list. Options with an `id` are updated (name,
 * icon, colour, archived, position); options without one are added. Existing
 * options left out are deleted, which is only allowed when no day uses them:
 * archive them instead to keep their history.
 */
export function saveOptions(db: Db, categoryId: number, input: TagOptionInput[]): void {
  transaction(db, () => {
    const current = new Map(listOptions(db, categoryId).map((o) => [o.id, o]));
    const ids = input.flatMap((o) => (o.id === undefined ? [] : [o.id]));
    if (new Set(ids).size !== ids.length) throw badRequest('An option is listed twice');
    for (const id of ids) if (!current.has(id)) throw badRequest(`Option ${id} does not belong to this category`);
    const resolved = input.map((o) => {
      const existing = o.id !== undefined ? current.get(o.id) : undefined;
      return { ...o, archived: o.archived ?? existing?.archived ?? false };
    });
    assertDistinctNames(resolved);

    const kept = new Set(ids);
    for (const option of current.values()) {
      if (kept.has(option.id)) continue;
      if (optionUsage(db, categoryId, option.id) > 0) {
        throw conflict('option_in_use', `"${option.name}" is chosen on some days; archive it instead of removing it`);
      }
      db.prepare('DELETE FROM tag_option WHERE id = ?').run(option.id);
    }

    const now = nowIso();
    const update = db.prepare(
      `UPDATE tag_option SET name = ?, icon = ?, color = ?, sort_order = ?, updated_at = ?,
         archived_at = CASE WHEN ? THEN COALESCE(archived_at, ?) ELSE NULL END
       WHERE id = ?`,
    );
    const insert = db.prepare(
      `INSERT INTO tag_option (category_id, name, icon, color, sort_order, archived_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    resolved.forEach((o, position) => {
      const existing = o.id !== undefined ? current.get(o.id) : undefined;
      const icon = o.icon !== undefined ? o.icon : (existing?.icon ?? null);
      const color = o.color !== undefined ? o.color : (existing?.color ?? null);
      if (existing) update.run(o.name, icon, color, position, now, o.archived ? 1 : 0, now, existing.id);
      else insert.run(categoryId, o.name, icon, color, position, o.archived ? now : null, now, now);
    });
  });
}

/**
 * Add one option at the end of the list, e.g. from the day page. Adding the
 * name of an archived option restores that option instead.
 */
export function addOption(db: Db, categoryId: number, input: TagOptionCreateInput): TagOption {
  return transaction(db, () => {
    const options = listOptions(db, categoryId);
    const same = options.filter((o) => o.name.toLowerCase() === input.name.toLowerCase());
    if (same.some((o) => !o.archived)) throw conflict('name_taken', `There is already a tag named "${input.name}"`);
    const now = nowIso();
    const position = options.length === 0 ? 0 : Math.max(...options.map((o) => o.sortOrder)) + 1;
    const archived = same[0];
    if (archived) {
      db.prepare('UPDATE tag_option SET archived_at = NULL, sort_order = ?, updated_at = ? WHERE id = ?').run(
        position,
        now,
        archived.id,
      );
      return listOptions(db, categoryId).find((o) => o.id === archived.id)!;
    }
    if (options.length >= TAG_OPTIONS_MAX) throw badRequest(`A category can have at most ${TAG_OPTIONS_MAX} tags`);
    const { lastInsertRowid } = db
      .prepare(
        `INSERT INTO tag_option (category_id, name, icon, color, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(categoryId, input.name, input.icon ?? null, input.color ?? null, position, now, now);
    return listOptions(db, categoryId).find((o) => o.id === Number(lastInsertRowid))!;
  });
}

/** Parse a stored `tags_value`. */
export function parseTags(raw: string | null): number[] | null {
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === 'number') : null;
  } catch {
    return null;
  }
}
