import { ALL_DAYS, WEEKDAYS, WEEKEND } from '@shared/fields';

export type Frequency = 'daily' | 'weekdays' | 'weekend' | 'custom';

export const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: 'daily', label: 'Every day' },
  { value: 'weekdays', label: 'Weekdays (Mon–Fri)' },
  { value: 'weekend', label: 'Weekend (Sat–Sun)' },
  { value: 'custom', label: 'Chosen days' },
];

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((d, i) => d === b[i]);

/** The preset matching a set of days (0 = Monday … 6 = Sunday, sorted). */
export function frequencyOf(days: readonly number[]): Frequency {
  if (same(days, ALL_DAYS)) return 'daily';
  if (same(days, WEEKDAYS)) return 'weekdays';
  if (same(days, WEEKEND)) return 'weekend';
  return 'custom';
}

/** Days for a preset; `custom` keeps the current days. */
export function daysFor(frequency: Frequency, current: readonly number[]): number[] {
  switch (frequency) {
    case 'daily':
      return [...ALL_DAYS];
    case 'weekdays':
      return [...WEEKDAYS];
    case 'weekend':
      return [...WEEKEND];
    case 'custom':
      return [...current];
  }
}

/** Toggle one day, never leaving the set empty. */
export function toggleDay(days: readonly number[], day: number): number[] {
  const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
  return next.length ? next.sort((a, b) => a - b) : [...days];
}
