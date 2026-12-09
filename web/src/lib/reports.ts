import { isValidDate } from '@shared/dates';
import { isReportPeriod, periodRange, shiftPeriod, type ReportPeriod } from '@shared/reports';

export const PERIOD_OPTIONS: { value: ReportPeriod; label: string; noun: string }[] = [
  { value: 'week', label: 'Week', noun: 'week' },
  { value: 'month', label: 'Month', noun: 'month' },
  { value: 'year', label: 'Year', noun: 'year' },
];

function toLocalDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12);
}

/** Full weekday names, Monday first. */
export function longWeekdayNames(): string[] {
  const fmt = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
  // 2024-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2024, 0, 1 + i, 12)));
}

/** "7 – 13 Dec 2026", "December 2026" or "2026". */
export function formatPeriod(period: ReportPeriod, date: string): string {
  const { from, to } = periodRange(period, date);
  if (period === 'year') return from.slice(0, 4);
  if (period === 'month') {
    return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(toLocalDate(from));
  }
  const fmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return fmt.formatRange(toLocalDate(from), toLocalDate(to));
}

/** The period and its first date from the URL; defaults to the current month. */
export function reportSelection(
  params: { period?: string | null; date?: string | null },
  today: string,
): { period: ReportPeriod; date: string } {
  const period = isReportPeriod(params.period) ? params.period : 'month';
  const date = isValidDate(params.date) ? params.date : today;
  return { period, date: periodRange(period, date).from };
}

/** Whether the period after the one containing `date` has started by `today`. */
export function hasNextPeriod(period: ReportPeriod, date: string, today: string): boolean {
  return shiftPeriod(period, date, 1) <= today;
}

/** Share of `part` in `whole` as a whole percentage, or null when `whole` is 0. */
export function percent(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}
