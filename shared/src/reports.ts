/**
 * Weekday averages and period reports (FR-H9 to FR-H12): shared types and the
 * calendar arithmetic for weeks (Monday first), months and years.
 */
import { addDays, addMonths, lastOfMonth, weekdayMondayFirst } from './dates';

export const REPORT_PERIODS = ['week', 'month', 'year'] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export function isReportPeriod(value: unknown): value is ReportPeriod {
  return typeof value === 'string' && (REPORT_PERIODS as readonly string[]).includes(value);
}

/** First and last date of the week (Monday to Sunday), month or year that contains `date`. */
export function periodRange(period: ReportPeriod, date: string): { from: string; to: string } {
  switch (period) {
    case 'week': {
      const from = addDays(date, -weekdayMondayFirst(date));
      return { from, to: addDays(from, 6) };
    }
    case 'month':
      return { from: `${date.slice(0, 7)}-01`, to: lastOfMonth(date.slice(0, 7)) };
    case 'year':
      return { from: `${date.slice(0, 4)}-01-01`, to: `${date.slice(0, 4)}-12-31` };
  }
}

/** The first date of the period `steps` periods before (negative) or after the one containing `date`. */
export function shiftPeriod(period: ReportPeriod, date: string, steps: number): string {
  const { from } = periodRange(period, date);
  switch (period) {
    case 'week':
      return addDays(from, 7 * steps);
    case 'month':
      return `${addMonths(from.slice(0, 7), steps)}-01`;
    case 'year':
      return `${String(Number(from.slice(0, 4)) + steps).padStart(4, '0')}-01-01`;
  }
}

export interface WeekdayAverage {
  /** 0 = Monday ... 6 = Sunday. */
  weekday: number;
  average: number | null;
  /** Number of days with a value. */
  count: number;
}

export interface WeekdayAveragesResponse {
  from: string;
  to: string;
  categories: { categoryId: number; weekdays: WeekdayAverage[] }[];
}

export interface DatedValue {
  date: string;
  value: number;
}

export interface RatingReport {
  categoryId: number;
  average: number | null;
  count: number;
  /** Highest and lowest value; the earliest day wins a tie. */
  highest: DatedValue | null;
  lowest: DatedValue | null;
}

export interface PropertyReport {
  categoryId: number;
  /** Days marked yes. On the other filled-in days the property counts as no. */
  yesCount: number;
}

export interface ReportDay {
  date: string;
  /** Mean of the day's ratings, each scaled to 0..1 within its category's range. */
  score: number;
  /** Rating values of the day by category id. */
  values: Record<string, number>;
}

export interface PeriodReportResponse {
  period: ReportPeriod;
  from: string;
  to: string;
  /** Days of the period up to and including today (all days for a past period). */
  countedDays: number;
  /** Days in the period with any recorded value. */
  filledDays: number;
  ratings: RatingReport[];
  properties: PropertyReport[];
  bestDay: ReportDay | null;
  worstDay: ReportDay | null;
}
