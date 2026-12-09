import { addDays, firstOfMonth, lastOfMonth, monthOf, weekdayMondayFirst } from '@shared/dates';
import {
  goalCreateSchema,
  goalUpdateSchema,
  resolveGoal,
  type Goal,
  type GoalCondition,
  type GoalCreateInput,
  type GoalPeriod,
  type GoalProgress,
  type GoalProgressResponse,
  type GoalUpdateInput,
} from '@shared/goals';
import { nowIso, type Db } from '../db/database';
import { badRequest, notFound } from '../errors';
import { findCategory } from './categories';
import { getTimeZone, localMoment } from './reminders';

interface GoalRow {
  id: number;
  category_id: number;
  condition: GoalCondition;
  threshold: number | null;
  target_count: number;
  period: GoalPeriod;
  active: number;
  created_at: string;
  updated_at: string;
}

const toGoal = (r: GoalRow): Goal => ({
  id: r.id,
  categoryId: r.category_id,
  condition: r.condition,
  threshold: r.threshold,
  targetCount: r.target_count,
  period: r.period,
  active: r.active === 1,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

/** All goals, archived (inactive) ones included, oldest first. */
export function listGoals(db: Db): Goal[] {
  return (db.prepare('SELECT * FROM goal ORDER BY id').all() as unknown as GoalRow[]).map(toGoal);
}

export function getGoal(db: Db, id: number): Goal {
  const row = db.prepare('SELECT * FROM goal WHERE id = ?').get(id) as GoalRow | undefined;
  if (!row) throw notFound('Goal');
  return toGoal(row);
}

function resolve(db: Db, fields: Pick<Goal, 'categoryId' | 'condition' | 'threshold' | 'targetCount' | 'period'>) {
  const category = findCategory(db, fields.categoryId);
  if (!category) throw badRequest('Unknown category');
  const result = resolveGoal(category, fields);
  if (!result.ok) throw badRequest(result.message);
  return result.goal;
}

export function createGoal(db: Db, raw: GoalCreateInput): Goal {
  const input = goalCreateSchema.parse(raw);
  const goal = resolve(db, { ...input, threshold: input.threshold ?? null });
  const now = nowIso();
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO goal (category_id, condition, threshold, target_count, period, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(input.categoryId, goal.condition, goal.threshold, goal.targetCount, goal.period, input.active === false ? 0 : 1, now, now);
  return getGoal(db, Number(lastInsertRowid));
}

export function updateGoal(db: Db, id: number, raw: GoalUpdateInput): Goal {
  const current = getGoal(db, id);
  const input = goalUpdateSchema.parse(raw);
  const categoryId = input.categoryId ?? current.categoryId;
  const goal = resolve(db, {
    categoryId,
    condition: input.condition ?? current.condition,
    threshold: input.threshold === undefined ? current.threshold : input.threshold,
    targetCount: input.targetCount ?? current.targetCount,
    period: input.period ?? current.period,
  });
  const active = input.active ?? current.active;
  db.prepare(
    `UPDATE goal SET category_id = ?, condition = ?, threshold = ?, target_count = ?, period = ?, active = ?, updated_at = ?
     WHERE id = ?`,
  ).run(categoryId, goal.condition, goal.threshold, goal.targetCount, goal.period, active ? 1 : 0, nowIso(), id);
  return getGoal(db, id);
}

export function setGoalActive(db: Db, id: number, active: boolean): Goal {
  getGoal(db, id);
  db.prepare('UPDATE goal SET active = ?, updated_at = ? WHERE id = ?').run(active ? 1 : 0, nowIso(), id);
  return getGoal(db, id);
}

export function deleteGoal(db: Db, id: number): void {
  getGoal(db, id);
  db.prepare('DELETE FROM goal WHERE id = ?').run(id);
}

// ---- Periods and streaks ----

/** First date of the period holding `date`. Weeks start on Monday. */
export function periodStart(date: string, period: GoalPeriod): string {
  if (period === 'week') return addDays(date, -weekdayMondayFirst(date));
  if (period === 'month') return firstOfMonth(monthOf(date));
  return date;
}

/** Last date of the period holding `date`. */
export function periodEnd(date: string, period: GoalPeriod): string {
  if (period === 'week') return addDays(periodStart(date, 'week'), 6);
  if (period === 'month') return lastOfMonth(monthOf(date));
  return date;
}

/** Start of the period before the one starting at `start`. */
const previousPeriod = (start: string, period: GoalPeriod) => periodStart(addDays(start, -1), period);
const nextPeriod = (start: string, period: GoalPeriod) => addDays(periodEnd(start, period), 1);

/** Number of dates in `metDates` per period, keyed by the period's first date. */
export function countByPeriod(metDates: Iterable<string>, period: GoalPeriod): Map<string, number> {
  const counts = new Map<string, number>();
  for (const d of metDates) {
    const start = periodStart(d, period);
    counts.set(start, (counts.get(start) ?? 0) + 1);
  }
  return counts;
}

/**
 * Current and longest run of periods in a row that reached the target, up to
 * the period holding `today`. The period in progress adds to the current
 * streak once it is met; while it is not yet met it does not break it.
 */
export function computeStreaks(
  metDates: string[],
  period: GoalPeriod,
  target: number,
  today: string,
): { current: number; longest: number } {
  const counts = countByPeriod(
    metDates.filter((d) => d <= periodEnd(today, period)),
    period,
  );
  const met = (start: string) => (counts.get(start) ?? 0) >= target;
  const starts = [...counts.keys()].sort();
  const thisPeriod = periodStart(today, period);
  let longest = 0;
  let run = 0;
  if (starts.length > 0) {
    for (let p = starts[0]!; p <= thisPeriod; p = nextPeriod(p, period)) {
      run = met(p) ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
  }
  let current = 0;
  let p = met(thisPeriod) ? thisPeriod : previousPeriod(thisPeriod, period);
  while (met(p)) {
    current++;
    p = previousPeriod(p, period);
  }
  return { current, longest };
}

/** Dates on which a goal's condition holds, oldest first. */
function metDates(db: Db, goal: Goal): string[] {
  const where =
    goal.condition === 'yes' ? 'bool_value = 1' : goal.condition === 'atLeast' ? 'num_value >= ?' : 'num_value <= ?';
  const args = goal.condition === 'yes' ? [goal.categoryId] : [goal.categoryId, goal.threshold];
  const rows = db
    .prepare(`SELECT date FROM entry_value WHERE category_id = ? AND ${where} ORDER BY date`)
    .all(...args) as { date: string }[];
  return rows.map((r) => r.date);
}

/** Today in the app's time zone (the same one reminders use). */
export function goalToday(db: Db, now: Date = new Date()): string {
  return localMoment(now, getTimeZone(db)).date;
}

export function progressFor(goal: Goal, dates: string[], date: string, today: string): GoalProgress {
  const start = periodStart(date, goal.period);
  const end = periodEnd(date, goal.period);
  const count = dates.filter((d) => d >= start && d <= end).length;
  const streaks = computeStreaks(dates, goal.period, goal.targetCount, today);
  return {
    goal,
    periodStart: start,
    periodEnd: end,
    count,
    target: goal.targetCount,
    met: count >= goal.targetCount,
    currentStreak: streaks.current,
    longestStreak: streaks.longest,
  };
}

/**
 * Progress of every active goal of an active category in the period holding
 * `date` (default: today), with streaks up to today.
 */
export function goalProgress(db: Db, date?: string, now: Date = new Date()): GoalProgressResponse {
  const today = goalToday(db, now);
  const on = date ?? today;
  const rows = db
    .prepare(
      `SELECT g.* FROM goal g JOIN category c ON c.id = g.category_id
       WHERE g.active = 1 AND c.archived_at IS NULL ORDER BY g.id`,
    )
    .all() as unknown as GoalRow[];
  const goals = rows.map((r) => {
    const goal = toGoal(r);
    return progressFor(goal, metDates(db, goal), on, today);
  });
  return { today, date: on, goals };
}
