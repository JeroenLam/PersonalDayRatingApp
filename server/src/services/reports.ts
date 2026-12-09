import { dateRange, weekdayMondayFirst } from '@shared/dates';
import {
  periodRange,
  type DatedValue,
  type PeriodReportResponse,
  type RatingReport,
  type ReportDay,
  type ReportPeriod,
  type WeekdayAverage,
  type WeekdayAveragesResponse,
} from '@shared/reports';
import type { Category } from '@shared/types';
import type { Db } from '../db/database';
import { listCategories } from './categories';

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Average per weekday (Monday first) of dated values. Days without a value
 * are left out, not counted as zero; `average` is null for a weekday without values.
 */
export function weekdayAverages(points: DatedValue[]): WeekdayAverage[] {
  const sums = Array.from({ length: 7 }, () => ({ sum: 0, count: 0 }));
  for (const p of points) {
    const s = sums[weekdayMondayFirst(p.date)]!;
    s.sum += p.value;
    s.count += 1;
  }
  return sums.map((s, weekday) => ({ weekday, average: s.count ? round2(s.sum / s.count) : null, count: s.count }));
}

/** Average, highest and lowest of one rating's values (sorted by date). */
export function summariseRating(categoryId: number, points: DatedValue[]): RatingReport {
  let highest: DatedValue | null = null;
  let lowest: DatedValue | null = null;
  let sum = 0;
  for (const p of points) {
    sum += p.value;
    if (!highest || p.value > highest.value) highest = p;
    if (!lowest || p.value < lowest.value) lowest = p;
  }
  return {
    categoryId,
    average: points.length ? round2(sum / points.length) : null,
    count: points.length,
    highest,
    lowest,
  };
}

/**
 * Best and worst day by the mean of its ratings, each scaled to 0..1 within its
 * category's range so ratings with different scales weigh the same. Only days
 * with at least one rating count; the earliest day wins a tie.
 */
export function bestAndWorstDays(
  ratings: Pick<Category, 'id' | 'minValue' | 'maxValue'>[],
  values: { date: string; categoryId: number; value: number }[],
): { bestDay: ReportDay | null; worstDay: ReportDay | null } {
  const range = new Map(ratings.map((c) => [c.id, { min: c.minValue ?? 1, max: c.maxValue ?? 10 }]));
  const days = new Map<string, { values: Record<string, number>; scores: number[] }>();
  for (const v of values) {
    const r = range.get(v.categoryId);
    if (!r) continue;
    const day = days.get(v.date) ?? { values: {}, scores: [] };
    day.values[v.categoryId] = v.value;
    day.scores.push(r.max === r.min ? 1 : (v.value - r.min) / (r.max - r.min));
    days.set(v.date, day);
  }
  let bestDay: ReportDay | null = null;
  let worstDay: ReportDay | null = null;
  for (const date of [...days.keys()].sort()) {
    const day = days.get(date)!;
    const report = { date, score: round2(day.scores.reduce((a, b) => a + b, 0) / day.scores.length), values: day.values };
    if (!bestDay || report.score > bestDay.score) bestDay = report;
    if (!worstDay || report.score < worstDay.score) worstDay = report;
  }
  return { bestDay, worstDay };
}

function ratingValues(db: Db, from: string, to: string): { date: string; categoryId: number; value: number }[] {
  return db
    .prepare(
      `SELECT v.date, v.category_id AS categoryId, v.num_value AS value FROM entry_value v
       JOIN category c ON c.id = v.category_id
       WHERE c.kind = 'rating' AND c.archived_at IS NULL AND v.num_value IS NOT NULL AND v.date >= ? AND v.date <= ?
       ORDER BY v.date`,
    )
    .all(from, to) as { date: string; categoryId: number; value: number }[];
}

const byCategory = (values: { date: string; categoryId: number; value: number }[], id: number): DatedValue[] =>
  values.filter((v) => v.categoryId === id).map((v) => ({ date: v.date, value: v.value }));

/** Average of each active rating category per weekday in [from, to] (FR-H9). */
export function getWeekdayAverages(db: Db, from: string, to: string): WeekdayAveragesResponse {
  const values = ratingValues(db, from, to);
  const categories = listCategories(db)
    .filter((c) => c.kind === 'rating')
    .map((c) => ({ categoryId: c.id, weekdays: weekdayAverages(byCategory(values, c.id)) }));
  return { from, to, categories };
}

/**
 * Report for the week, month or year containing `date` (FR-H10). `today` limits
 * the counted days of the current period; without it every day counts.
 */
export function getPeriodReport(db: Db, period: ReportPeriod, date: string, today?: string): PeriodReportResponse {
  const { from, to } = periodRange(period, date);
  const categories = listCategories(db);
  const ratings = categories.filter((c) => c.kind === 'rating');
  const properties = categories.filter((c) => c.kind === 'boolean');
  const values = ratingValues(db, from, to);

  const lastCounted = today && today < to ? today : to;
  const countedDays = lastCounted < from ? 0 : dateRange(from, lastCounted).length;
  const { filled } = db
    .prepare('SELECT COUNT(DISTINCT date) AS filled FROM entry_value WHERE date >= ? AND date <= ?')
    .get(from, to) as { filled: number };

  const yesStmt = db.prepare(
    'SELECT COUNT(*) AS yes FROM entry_value WHERE category_id = ? AND bool_value = 1 AND date >= ? AND date <= ?',
  );
  return {
    period,
    from,
    to,
    countedDays,
    filledDays: filled,
    ratings: ratings.map((c) => summariseRating(c.id, byCategory(values, c.id))),
    properties: properties.map((c) => ({
      categoryId: c.id,
      yesCount: (yesStmt.get(c.id, from, to) as { yes: number }).yes,
    })),
    ...bestAndWorstDays(ratings, values),
  };
}
