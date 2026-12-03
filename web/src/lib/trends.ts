import { addDays, diffDays, isValidDate } from '@shared/dates';
import type { ValuePoint } from '@shared/types';

export type TrendRange = '7' | '30' | '365' | 'custom';
export const RANGE_OPTIONS: { value: TrendRange; label: string }[] = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '365', label: '1 year' },
  { value: 'custom', label: 'Custom' },
];

/** The date span for a range choice; custom falls back to 30 days when invalid. */
export function rangeDates(
  range: TrendRange,
  today: string,
  custom: { from?: string | null; to?: string | null } = {},
): { from: string; to: string } {
  if (range === 'custom' && isValidDate(custom.from) && isValidDate(custom.to) && custom.from! <= custom.to!) {
    return { from: custom.from!, to: custom.to! };
  }
  const days = range === 'custom' ? 30 : Number(range);
  return { from: addDays(today, -(days - 1)), to: today };
}

export interface NumericPoint {
  date: string;
  value: number;
}

/**
 * Split points (sorted by date) into runs of consecutive days. A missing day
 * starts a new run, so the chart shows a break instead of a line across it.
 */
export function segments(points: NumericPoint[]): NumericPoint[][] {
  const runs: NumericPoint[][] = [];
  for (const p of points) {
    const run = runs[runs.length - 1];
    const last = run?.[run.length - 1];
    if (run && last && diffDays(last.date, p.date) === 1) run.push(p);
    else runs.push([p]);
  }
  return runs;
}

export function numericPoints(points: ValuePoint[]): NumericPoint[] {
  return points.flatMap((p) => (typeof p.value === 'number' ? [{ date: p.date, value: p.value }] : []));
}

export function mean(points: NumericPoint[]): number | null {
  return points.length ? points.reduce((s, p) => s + p.value, 0) / points.length : null;
}

export const formatAverage = (n: number | null) => (n === null ? '–' : n.toFixed(1).replace(/\.0$/, ''));
