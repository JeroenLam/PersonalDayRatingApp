import type { Category, ExportFile, RecordedValue } from '@shared/types';
import { nowIso, type Db } from '../db/database';
import { listCategories } from './categories';
import { rowValue } from './days';
import { listGoals } from './goals';
import { listGroups } from './groups';
import { getSetting, SETTING_TRACKING_START } from './settings';

interface Row {
  date: string;
  category_id: number;
  kind: Category['kind'];
  num_value: number | null;
  bool_value: number | null;
  text_value: string | null;
  tags_value: string | null;
}

/** All days with their recorded values, oldest first. */
function allDays(db: Db): { date: string; values: Map<number, RecordedValue> }[] {
  const rows = db
    .prepare(
      `SELECT v.date, v.category_id, c.kind, v.num_value, v.bool_value, v.text_value, v.tags_value
       FROM entry_value v JOIN category c ON c.id = v.category_id
       ORDER BY v.date, c.sort_order, c.id`,
    )
    .all() as unknown as Row[];
  const days: { date: string; values: Map<number, RecordedValue> }[] = [];
  for (const row of rows) {
    const value = rowValue(row);
    if (value === null) continue;
    let day = days[days.length - 1];
    if (!day || day.date !== row.date) days.push((day = { date: row.date, values: new Map() }));
    day.values.set(row.category_id, value);
  }
  return days;
}

/** Everything except secrets (password hash, sessions). */
export function buildJsonExport(db: Db): ExportFile {
  return {
    format: 'day-rater-diary',
    formatVersion: 2,
    exportedAt: nowIso(),
    settings: { trackingStartDate: getSetting(db, SETTING_TRACKING_START) },
    groups: listGroups(db),
    categories: listCategories(db, { includeArchived: true }),
    goals: listGoals(db),
    days: allDays(db).map((d) => ({ date: d.date, values: Object.fromEntries(d.values) })),
  };
}

/** Quote a CSV field when needed (RFC 4180). */
export function csvField(value: string): string {
  return /[",\r\n]/.test(value) || value !== value.trim() ? `"${value.replace(/"/g, '""')}"` : value;
}

function csvValue(value: RecordedValue | undefined, category: Category): string {
  // Yes/no properties are "no" unless marked yes.
  if (category.kind === 'boolean') return value === true ? 'yes' : 'no';
  if (value === undefined || value === null) return '';
  // Tags: option names in the category's order, separated by "; ".
  if (Array.isArray(value)) {
    const chosen = new Set(value);
    return category.options
      .filter((o) => chosen.has(o.id))
      .map((o) => o.name)
      .join('; ');
  }
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  return String(value);
}

/**
 * One row per day with a value, one column per category (active and archived,
 * in display order). Starts with a UTF-8 byte order mark so spreadsheet apps
 * read accents and emoji correctly; lines end in CRLF.
 */
export function buildCsvExport(db: Db): string {
  const categories = listCategories(db, { includeArchived: true });
  const lines = [['date', ...categories.map((c) => c.name)].map(csvField).join(',')];
  for (const day of allDays(db)) {
    lines.push([day.date, ...categories.map((c) => csvValue(day.values.get(c.id), c))].map(csvField).join(','));
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}
