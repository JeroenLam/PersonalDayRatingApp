import { addDays, diffDays, lastOfMonth, monthOf, weekdayMondayFirst } from '@shared/dates';
import {
  WEEK_BUCKET_MAX_DAYS,
  type BooleanStatsBucket,
  type BooleanStatsBucketUnit,
  type BooleanStatsResponse,
} from '@shared/booleanStats';
import type { Db } from '../db/database';
import { listCategories } from './categories';

/** Weeks for short ranges, months for long ones. */
export function bucketUnit(from: string, to: string): BooleanStatsBucketUnit {
  return diffDays(from, to) + 1 <= WEEK_BUCKET_MAX_DAYS ? 'week' : 'month';
}

/**
 * Split [from, to] into calendar weeks (Monday to Sunday) or calendar months.
 * The first and last bucket are clipped to the range.
 */
export function bucketRanges(from: string, to: string, unit: BooleanStatsBucketUnit): { start: string; end: string }[] {
  const out: { start: string; end: string }[] = [];
  for (let start = from; start <= to; ) {
    const naturalEnd = unit === 'week' ? addDays(start, 6 - weekdayMondayFirst(start)) : lastOfMonth(monthOf(start));
    const end = naturalEnd < to ? naturalEnd : to;
    out.push({ start, end });
    start = addDays(end, 1);
  }
  return out;
}

/**
 * How often each active yes/no property was yes in [from, to]. A property is
 * "no" unless marked yes: every day with anything recorded counts, as no when
 * the property has no value of its own. Days with nothing recorded are left out.
 */
export function getBooleanStats(db: Db, from: string, to: string): BooleanStatsResponse {
  const booleans = listCategories(db).filter((c) => c.kind === 'boolean');
  const recorded = (
    db.prepare('SELECT date FROM day WHERE date >= ? AND date <= ? ORDER BY date').all(from, to) as { date: string }[]
  ).map((r) => r.date);
  const yesRows = db
    .prepare(
      `SELECT v.date, v.category_id FROM entry_value v JOIN day d ON d.date = v.date
       WHERE v.date >= ? AND v.date <= ? AND v.bool_value = 1`,
    )
    .all(from, to) as { date: string; category_id: number }[];
  const yesByCategory = new Map<number, string[]>();
  for (const r of yesRows) {
    const list = yesByCategory.get(r.category_id) ?? [];
    list.push(r.date);
    yesByCategory.set(r.category_id, list);
  }

  const unit = bucketUnit(from, to);
  const ranges = bucketRanges(from, to, unit);
  const countIn = (dates: string[], start: string, end: string) => dates.filter((d) => d >= start && d <= end).length;
  const recordedPerBucket = ranges.map((r) => countIn(recorded, r.start, r.end));

  return {
    from,
    to,
    bucket: unit,
    recordedDays: recorded.length,
    categories: booleans.map((c) => {
      const yes = yesByCategory.get(c.id) ?? [];
      const buckets: BooleanStatsBucket[] = ranges.map((r, i) => ({
        start: r.start,
        end: r.end,
        yesDays: countIn(yes, r.start, r.end),
        recordedDays: recordedPerBucket[i]!,
      }));
      return { categoryId: c.id, yesDays: yes.length, recordedDays: recorded.length, buckets };
    }),
  };
}
