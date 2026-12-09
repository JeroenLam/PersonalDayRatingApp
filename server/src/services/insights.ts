import { INSIGHT_MIN_DAYS, type InsightGroup, type InsightsResponse, type PropertyInsight, type RatingInsight } from '@shared/insights';
import type { Db } from '../db/database';
import { listCategories } from './categories';

export interface InsightsInput {
  /** Days with anything recorded (FR-C4); only these count. */
  days: string[];
  /** Rating categories with their scale, in display order. */
  ratings: { id: number; min: number; max: number }[];
  /** Yes/no categories, in display order. */
  properties: { id: number }[];
  /** Rating values by category id, then date. */
  ratingValues: Map<number, Map<string, number>>;
  /** Dates marked yes, by property id. */
  yesDates: Map<number, Set<string>>;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function group(values: number[]): InsightGroup & { raw: number | null } {
  const raw = values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
  return { count: values.length, average: raw === null ? null : round2(raw), raw };
}

/** Pearson correlation coefficient; null with fewer than 2 pairs or when either side does not vary. */
export function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 2 || ys.length !== n) return null;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx;
    const dy = ys[i]! - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  if (sxx === 0 || syy === 0) return null;
  return Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
}

const bySize = (a: number | null, b: number | null) => Math.abs(b ?? 0) - Math.abs(a ?? 0);

/**
 * Compare each rating on days a property is yes against days it is no, and
 * correlate each pair of ratings. Pure, so it can be tested without a database.
 */
export function computeInsights(
  input: InsightsInput,
  minDays = INSIGHT_MIN_DAYS,
): { properties: PropertyInsight[]; ratings: RatingInsight[] } {
  const properties: PropertyInsight[] = [];
  for (const rating of input.ratings) {
    const values = input.ratingValues.get(rating.id) ?? new Map<string, number>();
    const recorded = input.days.filter((d) => values.has(d));
    for (const property of input.properties) {
      const yesSet = input.yesDates.get(property.id) ?? new Set<string>();
      const yes = group(recorded.filter((d) => yesSet.has(d)).map((d) => values.get(d)!));
      const no = group(recorded.filter((d) => !yesSet.has(d)).map((d) => values.get(d)!));
      const diff = yes.raw !== null && no.raw !== null ? yes.raw - no.raw : null;
      const span = rating.max - rating.min;
      properties.push({
        ratingId: rating.id,
        propertyId: property.id,
        yes: { count: yes.count, average: yes.average },
        no: { count: no.count, average: no.average },
        difference: diff === null ? null : round2(diff),
        relativeDifference: diff === null || span <= 0 ? null : round2(diff / span),
        enough: yes.count >= minDays && no.count >= minDays,
      });
    }
  }

  const ratings: RatingInsight[] = [];
  for (let i = 0; i < input.ratings.length; i++) {
    for (let j = i + 1; j < input.ratings.length; j++) {
      const a = input.ratings[i]!;
      const b = input.ratings[j]!;
      const va = input.ratingValues.get(a.id) ?? new Map<string, number>();
      const vb = input.ratingValues.get(b.id) ?? new Map<string, number>();
      const both = input.days.filter((d) => va.has(d) && vb.has(d));
      const r = pearson(
        both.map((d) => va.get(d)!),
        both.map((d) => vb.get(d)!),
      );
      ratings.push({
        aId: a.id,
        bId: b.id,
        count: both.length,
        correlation: r === null ? null : round2(r),
        enough: both.length >= minDays && r !== null,
      });
    }
  }

  // Stable sorts keep category order among equal sizes.
  properties.sort(
    (a, b) => Number(b.enough) - Number(a.enough) || bySize(a.relativeDifference, b.relativeDifference),
  );
  ratings.sort((a, b) => Number(b.enough) - Number(a.enough) || bySize(a.correlation, b.correlation));
  return { properties, ratings };
}

/** Insights over active categories for `from` (null: all time) up to and including `to`. */
export function getInsights(db: Db, from: string | null, to: string): InsightsResponse {
  const start = from ?? '0000-01-01';
  const categories = listCategories(db);
  const ratings = categories
    .filter((c) => c.kind === 'rating')
    .map((c) => ({ id: c.id, min: c.minValue ?? 1, max: c.maxValue ?? 10 }));
  const properties = categories.filter((c) => c.kind === 'boolean').map((c) => ({ id: c.id }));

  const days = (
    db.prepare('SELECT date FROM day WHERE date >= ? AND date <= ? ORDER BY date').all(start, to) as { date: string }[]
  ).map((r) => r.date);

  const ratingValues = new Map<number, Map<string, number>>(ratings.map((r) => [r.id, new Map()]));
  const numRows = db
    .prepare(
      `SELECT category_id, date, num_value FROM entry_value
       WHERE num_value IS NOT NULL AND date >= ? AND date <= ?`,
    )
    .all(start, to) as { category_id: number; date: string; num_value: number }[];
  for (const r of numRows) ratingValues.get(r.category_id)?.set(r.date, r.num_value);

  const yesDates = new Map<number, Set<string>>(properties.map((p) => [p.id, new Set()]));
  const boolRows = db
    .prepare('SELECT category_id, date FROM entry_value WHERE bool_value = 1 AND date >= ? AND date <= ?')
    .all(start, to) as { category_id: number; date: string }[];
  for (const r of boolRows) yesDates.get(r.category_id)?.add(r.date);

  return {
    from,
    to,
    minDays: INSIGHT_MIN_DAYS,
    days: days.length,
    ...computeInsights({ days, ratings, properties, ratingValues, yesDates }),
  };
}
