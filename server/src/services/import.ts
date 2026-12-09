import { z } from 'zod';
import type { ImportConflict, ImportMode, ImportPreview, ImportResult, MergePlan } from '@shared/backup';
import { GOAL_CONDITIONS, GOAL_PERIODS, resolveGoal, type GoalCondition, type GoalPeriod } from '@shared/goals';
import { CATEGORY_KINDS, RATING_STYLES, type CategoryKind, type RatingStyle, type RecordedValue, type TagOption } from '@shared/types';
import { dateSchema, resolveKindFields, validateValue } from '@shared/validation';
import { GROUP_NAME_MAX, ICON_RE, NAME_MAX, PLACEHOLDER_MAX, RATING_LIMIT, TAG_NAME_MAX, TAG_OPTIONS_MAX } from '@shared/fields';
import { TAG_COLOR_NAMES } from '@shared/colors';
import { nowIso, transaction, type Db } from '../db/database';
import { badRequest } from '../errors';
import { rowValue } from './days';
import { nextPosition } from './order';
import { getSetting, setSetting, SETTING_TRACKING_START } from './settings';

/**
 * The export format this version writes (`ExportFile.formatVersion`).
 * 1: categories, groups, days. 2: adds tag list options and values, and goals.
 */
export const CURRENT_FORMAT_VERSION = 2;

const ratingBound = z.number().int().min(-RATING_LIMIT).max(RATING_LIMIT);
const timestamp = z.string().max(40).optional();

const optionSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(1).max(TAG_NAME_MAX).refine((n) => !n.includes(';'), 'Tag names cannot contain ";"'),
  icon: z.string().regex(ICON_RE).nullable().optional(),
  color: z.enum(TAG_COLOR_NAMES).nullable().optional(),
  sortOrder: z.number().int(),
  archived: z.boolean().optional(),
});

const goalSchema = z.object({
  id: z.number().int().positive(),
  categoryId: z.number().int().positive(),
  condition: z.enum(GOAL_CONDITIONS),
  threshold: z.number().int().nullable().optional(),
  targetCount: z.number().int().min(1).max(31),
  period: z.enum(GOAL_PERIODS),
  active: z.boolean().optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
});

// Fields added over time are optional; older files get the defaults.
const groupSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(1).max(GROUP_NAME_MAX),
  fullWidth: z.boolean().optional(),
  sortOrder: z.number().int(),
  createdAt: timestamp,
  updatedAt: timestamp,
});

const categorySchema = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(1).max(NAME_MAX),
  icon: z.string().regex(ICON_RE),
  kind: z.enum(CATEGORY_KINDS),
  minValue: ratingBound.nullable().optional(),
  maxValue: ratingBound.nullable().optional(),
  placeholder: z.string().max(PLACEHOLDER_MAX).nullable().optional(),
  reflectsCategoryId: z.number().int().positive().nullable().optional(),
  groupId: z.number().int().positive().nullable().optional(),
  ratingStyle: z.enum(RATING_STYLES).optional(),
  fullWidth: z.boolean().optional(),
  required: z.boolean().optional(),
  sortOrder: z.number().int(),
  archived: z.boolean().optional(),
  options: z.array(optionSchema).max(TAG_OPTIONS_MAX).optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
});

const fileSchema = z.object({
  exportedAt: z.string().max(40).optional(),
  settings: z.object({ trackingStartDate: dateSchema.nullable().optional() }).optional(),
  groups: z.array(groupSchema).optional(),
  categories: z.array(categorySchema),
  goals: z.array(goalSchema).optional(),
  days: z.array(
    z.object({
      date: dateSchema,
      values: z.record(z.string(), z.union([z.number(), z.boolean(), z.string(), z.array(z.number())])),
    }),
  ),
});

interface ImportGroup {
  id: number;
  name: string;
  fullWidth: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface ImportCategory {
  id: number;
  name: string;
  icon: string;
  kind: CategoryKind;
  minValue: number | null;
  maxValue: number | null;
  placeholder: string | null;
  reflectsCategoryId: number | null;
  groupId: number | null;
  ratingStyle: RatingStyle;
  fullWidth: boolean;
  required: boolean;
  sortOrder: number;
  archived: boolean;
  /** Tag lists only: the options, by their id in the file. */
  options: TagOption[];
  createdAt: string;
  updatedAt: string;
}

interface ImportGoal {
  id: number;
  categoryId: number;
  condition: GoalCondition;
  threshold: number | null;
  targetCount: number;
  period: GoalPeriod;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A validated export file, converted to the current format. */
export interface ImportData {
  formatVersion: number;
  exportedAt: string | null;
  trackingStartDate: string | null;
  groups: ImportGroup[];
  categories: ImportCategory[];
  goals: ImportGoal[];
  /** Only days with at least one value, oldest first. */
  days: { date: string; values: Map<number, RecordedValue> }[];
  notes: string[];
}

const invalid = (message: string) => badRequest(`Invalid export file: ${message}`);

/**
 * Check an uploaded export and convert it to the current format. Rejects
 * files that are not a Day Rater Diary export, have an unknown or newer
 * format version, or contain inconsistent data, with a message saying why.
 */
export function parseExport(raw: unknown): ImportData {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw) || (raw as { format?: unknown }).format !== 'day-rater-diary') {
    throw badRequest('This is not a Day Rater Diary export. Choose a JSON file made with Export JSON.');
  }
  const version = (raw as { formatVersion?: unknown }).formatVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw badRequest('This export has an unknown format version and cannot be imported.');
  }
  if (version > CURRENT_FORMAT_VERSION) {
    throw badRequest(
      `This export was made by a newer version of the app (format ${version}; this version reads up to ${CURRENT_FORMAT_VERSION}). Update the app, then import again.`,
    );
  }
  // Format 1 has no tag lists and no goals; both are optional below.
  const parsed = fileSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    throw invalid(`${issue.path.join('.') || 'file'}: ${issue.message}`);
  }
  const file = parsed.data;
  const notes: string[] = [];
  const now = nowIso();

  if (!file.groups) notes.push('The file has no groups (made before groups existed).');
  const groups: ImportGroup[] = (file.groups ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    fullWidth: g.fullWidth ?? false,
    sortOrder: g.sortOrder,
    createdAt: g.createdAt ?? now,
    updatedAt: g.updatedAt ?? now,
  }));
  const groupIds = new Set<number>();
  const groupNames = new Set<string>();
  for (const g of groups) {
    if (groupIds.has(g.id)) throw invalid(`group id ${g.id} appears twice`);
    if (groupNames.has(g.name.toLowerCase())) throw invalid(`two groups are named "${g.name}"`);
    groupIds.add(g.id);
    groupNames.add(g.name.toLowerCase());
  }

  let defaulted = 0;
  const categories: ImportCategory[] = file.categories.map((c) => {
    if (c.ratingStyle === undefined || c.fullWidth === undefined || c.required === undefined) defaulted++;
    const resolved = resolveKindFields(c.kind, c);
    if (!resolved.ok) throw invalid(`category "${c.name}": ${resolved.message}`);
    if (c.groupId != null && !groupIds.has(c.groupId)) throw invalid(`category "${c.name}" is in a group that is not in the file`);
    return {
      id: c.id,
      name: c.name,
      icon: c.icon,
      kind: c.kind,
      ...resolved.fields,
      groupId: c.groupId ?? null,
      ratingStyle: c.kind === 'rating' ? (c.ratingStyle ?? 'buttons') : 'buttons',
      fullWidth: c.fullWidth ?? c.kind === 'text',
      required: c.kind !== 'boolean' && (c.required ?? false),
      sortOrder: c.sortOrder,
      archived: c.archived ?? false,
      options:
        c.kind === 'tags'
          ? (c.options ?? []).map((o) => ({
              id: o.id,
              name: o.name,
              icon: o.icon ?? null,
              color: o.color ?? null,
              sortOrder: o.sortOrder,
              archived: o.archived ?? false,
            }))
          : [],
      createdAt: c.createdAt ?? now,
      updatedAt: c.updatedAt ?? now,
    };
  });
  for (const c of categories) {
    const optionIds = new Set<number>();
    const optionNames = new Set<string>();
    for (const o of c.options) {
      if (optionIds.has(o.id)) throw invalid(`category "${c.name}" has tag id ${o.id} twice`);
      if (optionNames.has(o.name.toLowerCase())) throw invalid(`category "${c.name}" has two tags named "${o.name}"`);
      optionIds.add(o.id);
      optionNames.add(o.name.toLowerCase());
    }
  }
  if (defaulted > 0) notes.push(`${defaulted} ${defaulted === 1 ? 'category gets' : 'categories get'} the default layout settings (made with an older version).`);

  const byId = new Map<number, ImportCategory>();
  const activeNames = new Set<string>();
  for (const c of categories) {
    if (byId.has(c.id)) throw invalid(`category id ${c.id} appears twice`);
    byId.set(c.id, c);
    if (!c.archived) {
      if (activeNames.has(c.name.toLowerCase())) throw invalid(`two active categories are named "${c.name}"`);
      activeNames.add(c.name.toLowerCase());
    }
  }
  for (const c of categories) {
    if (c.reflectsCategoryId === null) continue;
    const target = byId.get(c.reflectsCategoryId);
    if (!target || target.kind !== 'text' || target.id === c.id) {
      throw invalid(`category "${c.name}" reflects on a category that is missing or not a text category`);
    }
  }

  const seen = new Set<string>();
  const days: ImportData['days'] = [];
  for (const day of file.days) {
    if (seen.has(day.date)) throw invalid(`day ${day.date} appears twice`);
    seen.add(day.date);
    const values = new Map<number, RecordedValue>();
    for (const [key, value] of Object.entries(day.values)) {
      const category = byId.get(Number(key));
      if (!/^\d+$/.test(key) || !category) throw invalid(`day ${day.date} has a value for unknown category ${key}`);
      // An empty text is "not recorded".
      if (category.kind === 'text' && typeof value === 'string' && value.trim() === '') continue;
      // Ratings outside the current range can exist after the range changed: keep them.
      const error = validateValue(
        { kind: category.kind, minValue: -RATING_LIMIT, maxValue: RATING_LIMIT, options: category.options },
        value,
      );
      if (error) throw invalid(`day ${day.date}, "${category.name}": ${error}`);
      // An empty tag list is "not recorded".
      if (Array.isArray(value) && value.length === 0) continue;
      values.set(category.id, value);
    }
    if (values.size > 0) days.push({ date: day.date, values });
  }
  days.sort((a, b) => a.date.localeCompare(b.date));

  const goalIds = new Set<number>();
  const goals: ImportGoal[] = (file.goals ?? []).map((g) => {
    if (goalIds.has(g.id)) throw invalid(`goal id ${g.id} appears twice`);
    goalIds.add(g.id);
    const category = byId.get(g.categoryId);
    if (!category) throw invalid(`goal ${g.id} is for a category that is not in the file`);
    const resolved = resolveGoal(category, { ...g, threshold: g.threshold ?? null });
    if (!resolved.ok) throw invalid(`goal for "${category.name}": ${resolved.message}`);
    return {
      id: g.id,
      categoryId: g.categoryId,
      ...resolved.goal,
      active: g.active ?? true,
      createdAt: g.createdAt ?? now,
      updatedAt: g.updatedAt ?? now,
    };
  });

  return {
    formatVersion: version,
    exportedAt: file.exportedAt ?? null,
    trackingStartDate: file.settings?.trackingStartDate ?? null,
    groups,
    categories,
    goals,
    days,
    notes,
  };
}

const insertDay = (db: Db, date: string, now: string) =>
  db.prepare('INSERT INTO day (date, created_at, updated_at) VALUES (?, ?, ?) ON CONFLICT (date) DO NOTHING').run(date, now, now);

function writeValue(db: Db, date: string, categoryId: number, kind: CategoryKind, value: RecordedValue, now: string): void {
  db.prepare(
    `INSERT INTO entry_value (date, category_id, num_value, bool_value, text_value, tags_value, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (date, category_id) DO UPDATE SET
       num_value = excluded.num_value, bool_value = excluded.bool_value,
       text_value = excluded.text_value, tags_value = excluded.tags_value, updated_at = excluded.updated_at`,
  ).run(
    date,
    categoryId,
    kind === 'rating' ? (value as number) : null,
    kind === 'boolean' ? (value ? 1 : 0) : null,
    kind === 'text' ? (value as string) : null,
    kind === 'tags' ? JSON.stringify(value) : null,
    now,
  );
}

/** Add a tag option to a category; returns its id. `id` keeps the file's id (replace mode). */
function insertOption(db: Db, categoryId: number, o: TagOption, id: number | null, sortOrder: number, now: string): number {
  const res = db
    .prepare(
      `INSERT INTO tag_option (id, category_id, name, icon, color, sort_order, archived_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, categoryId, o.name, o.icon, o.color, sortOrder, o.archived ? now : null, now, now);
  return Number(res.lastInsertRowid);
}

/** Tag ids mapped to the database's option ids, sorted (the stored form). */
const mapTags = (ids: number[], map: Map<number, number>) => ids.map((id) => map.get(id)!).sort((a, b) => a - b);

function insertGoal(db: Db, g: ImportGoal, id: number | null, categoryId: number): void {
  db.prepare(
    `INSERT INTO goal (id, category_id, condition, threshold, target_count, period, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, categoryId, g.condition, g.threshold, g.targetCount, g.period, g.active ? 1 : 0, g.createdAt, g.updatedAt);
}

function insertCategory(db: Db, c: ImportCategory, fields: { id: number | null; name: string; groupId: number | null; sortOrder: number }): number {
  const res = db
    .prepare(
      `INSERT INTO category (id, name, icon, kind, min_value, max_value, placeholder, reflects_category_id, group_id,
         rating_style, full_width, required, sort_order, archived_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      fields.id,
      fields.name,
      c.icon,
      c.kind,
      c.minValue,
      c.maxValue,
      c.placeholder,
      fields.groupId,
      c.ratingStyle,
      c.fullWidth ? 1 : 0,
      c.required ? 1 : 0,
      fields.sortOrder,
      c.archived ? c.updatedAt : null,
      c.createdAt,
      c.updatedAt,
    );
  return Number(res.lastInsertRowid);
}

const setReflection = (db: Db, id: number, target: number) =>
  db.prepare('UPDATE category SET reflects_category_id = ? WHERE id = ?').run(target, id);

/** Replace all diary data (categories, groups, days, tracking start) with the file. Keeps password, sessions and reminders. */
function replaceAll(db: Db, data: ImportData): Omit<ImportResult, 'backup'> {
  return transaction(db, () => {
    db.exec('DELETE FROM entry_value; DELETE FROM day; DELETE FROM goal; DELETE FROM tag_option; DELETE FROM category; DELETE FROM category_group;');
    const now = nowIso();
    const insertGroup = db.prepare(
      'INSERT INTO category_group (id, name, full_width, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    );
    for (const g of data.groups) insertGroup.run(g.id, g.name, g.fullWidth ? 1 : 0, g.sortOrder, g.createdAt, g.updatedAt);
    for (const c of data.categories) insertCategory(db, c, { id: c.id, name: c.name, groupId: c.groupId, sortOrder: c.sortOrder });
    for (const c of data.categories) if (c.reflectsCategoryId !== null) setReflection(db, c.id, c.reflectsCategoryId);
    for (const c of data.categories) for (const o of c.options) insertOption(db, c.id, o, o.id, o.sortOrder, now);
    for (const g of data.goals) insertGoal(db, g, g.id, g.categoryId);
    const kinds = new Map(data.categories.map((c) => [c.id, c.kind]));
    let values = 0;
    for (const day of data.days) {
      insertDay(db, day.date, now);
      for (const [id, value] of day.values) {
        writeValue(db, day.date, id, kinds.get(id)!, value, now);
        values++;
      }
    }
    setSetting(db, SETTING_TRACKING_START, data.trackingStartDate);
    return {
      mode: 'replace',
      categories: data.categories.length,
      groups: data.groups.length,
      days: data.days.length,
      values,
      keptExisting: 0,
    };
  });
}

/** A free name for a new active category: "Name (imported)", "Name (imported 2)", ... */
function freeName(db: Db, name: string): string {
  const taken = (n: string) => !!db.prepare('SELECT 1 FROM category WHERE lower(name) = lower(?) AND archived_at IS NULL').get(n);
  if (!taken(name)) return name;
  for (let i = 1; ; i++) {
    const suffix = i === 1 ? ' (imported)' : ` (imported ${i})`;
    const candidate = name.slice(0, NAME_MAX - suffix.length) + suffix;
    if (!taken(candidate)) return candidate;
  }
}

interface MergeOutcome extends MergePlan {
  values: number;
  keptExisting: number;
}

/**
 * Add what is missing. Groups are matched by name, categories by name and
 * kind (active ones first); unmatched ones are added at the end, renamed to
 * "Name (imported)" when an active category of another kind has the name. Existing
 * categories and groups are not changed. A value for a field that is empty is
 * added; a different value is a conflict, settled by `onConflict`.
 */
function merge(db: Db, data: ImportData, onConflict: ImportConflict): MergeOutcome {
  return transaction(db, () => {
    const now = nowIso();
    const out: MergeOutcome = { newCategories: 0, newGroups: 0, newDays: 0, newValues: 0, conflicts: 0, values: 0, keptExisting: 0 };

    const groupMap = new Map<number, number>();
    for (const g of data.groups) {
      const existing = db.prepare('SELECT id FROM category_group WHERE lower(name) = lower(?)').get(g.name) as { id: number } | undefined;
      if (existing) {
        groupMap.set(g.id, existing.id);
        continue;
      }
      const res = db
        .prepare('INSERT INTO category_group (name, full_width, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run(g.name, g.fullWidth ? 1 : 0, nextPosition(db), g.createdAt, g.updatedAt);
      groupMap.set(g.id, Number(res.lastInsertRowid));
      out.newGroups++;
    }

    // Import in display order, so new categories keep their relative order.
    const ordered = [...data.categories].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    const catMap = new Map<number, number>();
    const created: ImportCategory[] = [];
    for (const c of ordered) {
      const existing = db
        .prepare(
          // Also match a copy added by an earlier merge as "Name (imported)".
          `SELECT id FROM category
           WHERE kind = ? AND (lower(name) = lower(?) OR lower(substr(name, 1, length(?) + 10)) = lower(? || ' (imported'))
           ORDER BY lower(name) <> lower(?), archived_at IS NOT NULL, id LIMIT 1`,
        )
        .get(c.kind, c.name, c.name, c.name, c.name) as { id: number } | undefined;
      if (existing) {
        catMap.set(c.id, existing.id);
        continue;
      }
      const name = c.archived ? c.name : freeName(db, c.name);
      const groupId = c.groupId === null ? null : (groupMap.get(c.groupId) ?? null);
      catMap.set(c.id, insertCategory(db, c, { id: null, name, groupId, sortOrder: nextPosition(db) }));
      created.push(c);
      out.newCategories++;
    }
    for (const c of created) {
      if (c.reflectsCategoryId !== null) setReflection(db, catMap.get(c.id)!, catMap.get(c.reflectsCategoryId)!);
    }

    // Tag options: matched by name within the category, missing ones added at the end.
    const optionMap = new Map<number, Map<number, number>>();
    for (const c of data.categories) {
      if (c.kind !== 'tags') continue;
      const id = catMap.get(c.id)!;
      const map = new Map<number, number>();
      const existing = db.prepare('SELECT id, name, sort_order FROM tag_option WHERE category_id = ?').all(id) as {
        id: number;
        name: string;
        sort_order: number;
      }[];
      let next = existing.reduce((m, o) => Math.max(m, o.sort_order + 1), 0);
      for (const o of [...c.options].sort((a, b) => a.sortOrder - b.sortOrder)) {
        const match = existing.find((e) => e.name.toLowerCase() === o.name.toLowerCase());
        map.set(o.id, match ? match.id : insertOption(db, id, o, null, next++, now));
      }
      optionMap.set(c.id, map);
    }

    // Goals: added unless the category already has the same goal.
    for (const g of data.goals) {
      const categoryId = catMap.get(g.categoryId)!;
      const same = db
        .prepare(
          `SELECT 1 FROM goal WHERE category_id = ? AND condition = ? AND threshold IS ? AND target_count = ? AND period = ?`,
        )
        .get(categoryId, g.condition, g.threshold, g.targetCount, g.period);
      if (!same) insertGoal(db, g, null, categoryId);
    }

    const kinds = new Map(data.categories.map((c) => [c.id, c.kind]));
    const getValue = db.prepare(
      `SELECT c.kind, v.num_value, v.bool_value, v.text_value, v.tags_value FROM entry_value v
       JOIN category c ON c.id = v.category_id WHERE v.date = ? AND v.category_id = ?`,
    );
    for (const day of data.days) {
      const dayExists = !!db.prepare('SELECT 1 FROM day WHERE date = ?').get(day.date);
      if (!dayExists) {
        out.newDays++;
        insertDay(db, day.date, now);
      }
      for (const [importedId, imported] of day.values) {
        const id = catMap.get(importedId)!;
        const kind = kinds.get(importedId)!;
        const value = Array.isArray(imported) ? mapTags(imported, optionMap.get(importedId)!) : imported;
        const row = getValue.get(day.date, id) as Parameters<typeof rowValue>[0] | undefined;
        const current = row ? rowValue(row) : null;
        if (current === null) {
          out.newValues++;
        } else if (JSON.stringify(current) === JSON.stringify(value)) {
          continue;
        } else {
          out.conflicts++;
          if (onConflict === 'keep') {
            out.keptExisting++;
            continue;
          }
        }
        writeValue(db, day.date, id, kind, value, now);
        out.values++;
      }
    }
    if (data.trackingStartDate && !getSetting(db, SETTING_TRACKING_START)) {
      setSetting(db, SETTING_TRACKING_START, data.trackingStartDate);
    }
    return out;
  });
}

class DryRun extends Error {
  constructor(readonly outcome: MergeOutcome) {
    super('dry run');
  }
}

/** What the file holds, and what a merge would do (computed by merging and rolling back). */
export function previewImport(db: Db, data: ImportData): ImportPreview {
  let plan: MergeOutcome;
  try {
    transaction(db, () => {
      throw new DryRun(merge(db, data, 'keep'));
    });
    throw new Error('unreachable');
  } catch (err) {
    if (!(err instanceof DryRun)) throw err;
    plan = err.outcome;
  }
  return {
    formatVersion: data.formatVersion,
    exportedAt: data.exportedAt,
    categories: data.categories.length,
    archivedCategories: data.categories.filter((c) => c.archived).length,
    groups: data.groups.length,
    days: data.days.length,
    values: data.days.reduce((n, d) => n + d.values.size, 0),
    firstDate: data.days[0]?.date ?? null,
    lastDate: data.days[data.days.length - 1]?.date ?? null,
    trackingStartDate: data.trackingStartDate,
    notes: data.notes,
    merge: {
      newCategories: plan.newCategories,
      newGroups: plan.newGroups,
      newDays: plan.newDays,
      newValues: plan.newValues,
      conflicts: plan.conflicts,
    },
  };
}

/** Import in one transaction: nothing changes when it fails. */
export function runImport(db: Db, data: ImportData, mode: ImportMode, onConflict: ImportConflict = 'keep'): Omit<ImportResult, 'backup'> {
  if (mode === 'replace') return replaceAll(db, data);
  const out = merge(db, data, onConflict);
  return {
    mode: 'merge',
    categories: out.newCategories,
    groups: out.newGroups,
    days: out.newDays,
    values: out.values,
    keptExisting: out.keptExisting,
  };
}
