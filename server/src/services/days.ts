import { addDays } from '@shared/dates';
import type {
  Category,
  CategoryKind,
  DayResponse,
  DaySummary,
  EntryValue,
  HistoryResponse,
  RecordedValue,
  ValuePoint,
} from '@shared/types';
import { validateValue } from '@shared/validation';
import { nowIso, transaction, type Db } from '../db/database';
import { badRequest, conflict } from '../errors';
import { getCategory, listCategories } from './categories';
import { parseTags } from './tags';

interface ValueRow {
  date: string;
  category_id: number;
  kind: CategoryKind;
  num_value: number | null;
  bool_value: number | null;
  text_value: string | null;
  tags_value: string | null;
}

export function rowValue(
  row: Pick<ValueRow, 'kind' | 'num_value' | 'bool_value' | 'text_value' | 'tags_value'>,
): RecordedValue | null {
  switch (row.kind) {
    case 'rating':
      return row.num_value;
    case 'boolean':
      return row.bool_value === null ? null : row.bool_value === 1;
    case 'text':
      return row.text_value;
    case 'tags':
      return parseTags(row.tags_value);
  }
}

const VALUE_SELECT = `
  SELECT v.date, v.category_id, c.kind, v.num_value, v.bool_value, v.text_value, v.tags_value
  FROM entry_value v JOIN category c ON c.id = v.category_id`;

export function getDay(db: Db, date: string): DayResponse {
  const categories = listCategories(db);
  const rows = db.prepare(`${VALUE_SELECT} WHERE v.date = ?`).all(date) as unknown as ValueRow[];
  const byCategory = new Map(rows.map((r) => [r.category_id, rowValue(r)]));

  const values: Record<string, EntryValue> = {};
  for (const c of categories) values[c.id] = byCategory.get(c.id) ?? null;

  const reflections: DayResponse['reflections'] = {};
  const previous = addDays(date, -1);
  const reflecting = categories.filter((c) => c.kind === 'text' && c.reflectsCategoryId !== null);
  if (reflecting.length > 0) {
    const get = db.prepare('SELECT text_value FROM entry_value WHERE date = ? AND category_id = ?');
    for (const c of reflecting) {
      const row = get.get(previous, c.reflectsCategoryId) as { text_value: string | null } | undefined;
      reflections[c.id] = { date: previous, value: row?.text_value ?? null };
    }
  }
  return { date, values, reflections };
}

function normaliseValue(category: Category, value: EntryValue): EntryValue {
  // An empty or whitespace-only text is "not recorded".
  if (category.kind === 'text' && typeof value === 'string' && value.trim() === '') return null;
  // No tags chosen is "not recorded"; stored tags are sorted for stable comparisons.
  if (category.kind === 'tags' && Array.isArray(value)) return value.length === 0 ? null : [...value].sort((a, b) => a - b);
  return value;
}

/** Set (or clear, with null) one value. Creates and removes the day row as needed. */
export function setValue(db: Db, date: string, categoryId: number, raw: EntryValue): EntryValue {
  return transaction(db, () => {
    const category = getCategory(db, categoryId);
    if (category.archived) throw conflict('category_archived', 'This category is archived');
    const value = normaliseValue(category, raw);
    const error = validateValue(category, value);
    // An archived tag can stay on a day that already has it, but cannot be newly chosen.
    if (!error && category.kind === 'tags' && Array.isArray(value)) {
      const stored = db
        .prepare('SELECT tags_value FROM entry_value WHERE date = ? AND category_id = ?')
        .get(date, categoryId) as { tags_value: string | null } | undefined;
      const before = new Set(parseTags(stored?.tags_value ?? null) ?? []);
      const archived = new Set(category.options.filter((o) => o.archived).map((o) => o.id));
      if (value.some((id) => archived.has(id) && !before.has(id))) throw badRequest('This tag is archived');
    }
    if (error) throw badRequest(error);

    const now = nowIso();
    if (value === null) {
      db.prepare('DELETE FROM entry_value WHERE date = ? AND category_id = ?').run(date, categoryId);
      db.prepare('DELETE FROM day WHERE date = ? AND NOT EXISTS (SELECT 1 FROM entry_value WHERE date = ?)').run(
        date,
        date,
      );
      return null;
    }
    db.prepare(
      `INSERT INTO day (date, created_at, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (date) DO UPDATE SET updated_at = excluded.updated_at`,
    ).run(date, now, now);
    db.prepare(
      `INSERT INTO entry_value (date, category_id, num_value, bool_value, text_value, tags_value, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (date, category_id) DO UPDATE SET
         num_value = excluded.num_value, bool_value = excluded.bool_value,
         text_value = excluded.text_value, tags_value = excluded.tags_value, updated_at = excluded.updated_at`,
    ).run(
      date,
      categoryId,
      category.kind === 'rating' ? (value as number) : null,
      category.kind === 'boolean' ? (value ? 1 : 0) : null,
      category.kind === 'text' ? (value as string) : null,
      category.kind === 'tags' ? JSON.stringify(value) : null,
      now,
    );
    return value;
  });
}

export interface HistoryQuery {
  from?: string;
  to?: string;
  categoryId?: number;
  /** Return days strictly before this date (for paging). */
  before?: string;
  limit?: number;
}

/** Days with at least one value for an active category, newest first. */
export function listDays(db: Db, q: HistoryQuery): HistoryResponse {
  const limit = Math.min(Math.max(q.limit ?? 30, 1), 366);
  const conditions = ['c.archived_at IS NULL'];
  const params: (string | number)[] = [];
  if (q.from) (conditions.push('v.date >= ?'), params.push(q.from));
  if (q.to) (conditions.push('v.date <= ?'), params.push(q.to));
  if (q.before) (conditions.push('v.date < ?'), params.push(q.before));
  if (q.categoryId !== undefined) (conditions.push('v.category_id = ?'), params.push(q.categoryId));

  const dates = (
    db
      .prepare(
        `SELECT DISTINCT v.date FROM entry_value v JOIN category c ON c.id = v.category_id
         WHERE ${conditions.join(' AND ')} ORDER BY v.date DESC LIMIT ?`,
      )
      .all(...params, limit + 1) as { date: string }[]
  ).map((r) => r.date);

  const hasMore = dates.length > limit;
  const page = dates.slice(0, limit);
  if (page.length === 0) return { days: [], nextBefore: null };

  const rows = db
    .prepare(
      `${VALUE_SELECT} WHERE c.archived_at IS NULL AND v.date IN (${page.map(() => '?').join(',')})`,
    )
    .all(...page) as unknown as ValueRow[];
  const byDate = new Map<string, DaySummary>(page.map((d) => [d, { date: d, values: {} }]));
  for (const r of rows) {
    const value = rowValue(r);
    if (value !== null) byDate.get(r.date)!.values[r.category_id] = value;
  }
  return { days: page.map((d) => byDate.get(d)!), nextBefore: hasMore ? page[page.length - 1]! : null };
}

/**
 * All recorded values of one category in [from, to], oldest first. A yes/no
 * property is "no" unless marked yes: on every day with any value it is
 * reported, as false when it has no value of its own. Tags work the same way:
 * every day with any value is reported, with an empty list when no tag of the
 * category was chosen.
 */
export function valuesForCategory(db: Db, categoryId: number, from: string, to: string): ValuePoint[] {
  const category = getCategory(db, categoryId);
  if (category.kind === 'boolean') {
    const rows = db
      .prepare(
        `SELECT d.date, v.bool_value FROM day d
         LEFT JOIN entry_value v ON v.date = d.date AND v.category_id = ?
         WHERE d.date >= ? AND d.date <= ? ORDER BY d.date`,
      )
      .all(categoryId, from, to) as { date: string; bool_value: number | null }[];
    return rows.map((r) => ({ date: r.date, value: r.bool_value === 1 }));
  }
  if (category.kind === 'tags') {
    const rows = db
      .prepare(
        `SELECT d.date, v.tags_value FROM day d
         LEFT JOIN entry_value v ON v.date = d.date AND v.category_id = ?
         WHERE d.date >= ? AND d.date <= ? ORDER BY d.date`,
      )
      .all(categoryId, from, to) as { date: string; tags_value: string | null }[];
    return rows.map((r) => ({ date: r.date, value: parseTags(r.tags_value) ?? [] }));
  }
  const rows = db
    .prepare(`${VALUE_SELECT} WHERE v.category_id = ? AND v.date >= ? AND v.date <= ? ORDER BY v.date`)
    .all(categoryId, from, to) as unknown as ValueRow[];
  return rows.flatMap((r) => {
    const value = rowValue(r);
    return value === null ? [] : [{ date: r.date, value }];
  });
}
