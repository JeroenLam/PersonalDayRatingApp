import { addDays } from '@shared/dates';
import type { InsightsResponse, PropertyInsight, RatingInsight } from '@shared/insights';

export type InsightPeriod = '30' | '90' | '365' | 'all';
export const INSIGHT_PERIODS: { value: InsightPeriod; label: string }[] = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
  { value: 'all', label: 'All time' },
];

export const isInsightPeriod = (v: string | null): v is InsightPeriod => INSIGHT_PERIODS.some((p) => p.value === v);

/** The dates for a period ending today; `from` is null for all time. */
export function insightRange(period: InsightPeriod, today: string): { from: string | null; to: string } {
  return { from: period === 'all' ? null : addDays(today, -(Number(period) - 1)), to: today };
}

/** Number with at most one decimal: 1.4, 2, 0.3. */
export const formatNumber = (n: number) => n.toFixed(1).replace(/\.0$/, '');

/** Differences smaller than this read as "about the same" and are not listed. */
const MIN_SHOWN_DIFFERENCE = 0.05;
/** Correlations smaller than this read as "no clear link" and are not listed. */
const MIN_SHOWN_CORRELATION = 0.1;

export interface InsightLists {
  higher: PropertyInsight[];
  lower: PropertyInsight[];
  together: RatingInsight[];
  /**
   * Pairs left out because one group has fewer than `minDays` days, but with at
   * least one day on each side. Pairs with nothing to compare are not listed.
   */
  uncertainProperties: PropertyInsight[];
  uncertainRatings: RatingInsight[];
}

/** Split the server's sorted pairs into the lists shown on the page. */
export function insightLists(data: InsightsResponse, limit = 5): InsightLists {
  const enough = data.properties.filter((p) => p.enough && p.difference !== null);
  return {
    higher: enough.filter((p) => p.difference! >= MIN_SHOWN_DIFFERENCE).slice(0, limit),
    lower: enough.filter((p) => p.difference! <= -MIN_SHOWN_DIFFERENCE).slice(0, limit),
    together: data.ratings
      .filter((r) => r.enough && r.correlation !== null && Math.abs(r.correlation) >= MIN_SHOWN_CORRELATION)
      .slice(0, limit),
    uncertainProperties: data.properties.filter((p) => !p.enough && p.difference !== null),
    uncertainRatings: data.ratings.filter((r) => !r.enough && r.count >= 2),
  };
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
const average = (n: number | null) => (n === null ? '–' : formatNumber(n));

/** E.g. `Sleep score averages 1.4 higher on days with "Exercised"`. */
export function propertySentence(p: PropertyInsight, rating: string, property: string): string {
  const d = p.difference ?? 0;
  return `${rating} averages ${formatNumber(Math.abs(d))} ${d >= 0 ? 'higher' : 'lower'} on days with “${property}”`;
}

/** E.g. `7.2 with (12 days), 5.8 without (18 days)`. */
export function propertyDetail(p: PropertyInsight): string {
  return `${average(p.yes.average)} with (${days(p.yes.count)}), ${average(p.no.average)} without (${days(p.no.count)})`;
}

/** Neutral label for a pair with too little data, e.g. `Day score with “Was sick”`. */
export const propertyLabel = (rating: string, property: string) => `${rating} with “${property}”`;

export function ratingSentence(r: RatingInsight, a: string, b: string): string {
  const c = r.correlation ?? 0;
  if (Math.abs(c) < MIN_SHOWN_CORRELATION) return `${a} and ${b} show no clear link`;
  return c > 0 ? `${a} and ${b} tend to go up and down together` : `${a} and ${b} tend to move in opposite directions`;
}

export function ratingDetail(r: RatingInsight): string {
  return `correlation ${r.correlation === null ? '–' : r.correlation.toFixed(2)}, ${days(r.count)} with both`;
}
