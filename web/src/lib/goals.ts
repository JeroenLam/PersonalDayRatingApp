import type { GoalPeriod, GoalProgress } from '@shared/goals';
import { formatMonth, formatShortDate } from './format';

/** "3 weeks", "1 day". */
export function streakText(n: number, period: GoalPeriod): string {
  return `${n} ${period}${n === 1 ? '' : 's'}`;
}

/**
 * Progress in its period, relative to today: "2/3 this week", "Done today",
 * "4/5 in March 2026", "1/3 in the week of Mon 2 Mar".
 */
export function progressText(p: GoalProgress, today: string): string {
  const current = p.periodStart <= today && today <= p.periodEnd;
  const { period } = p.goal;
  if (period === 'day') return `${p.met ? 'Done' : 'Not done'}${current ? ' today' : ''}`;
  const when =
    period === 'week'
      ? current
        ? 'this week'
        : `in the week of ${formatShortDate(p.periodStart)}`
      : current
        ? 'this month'
        : `in ${formatMonth(p.periodStart.slice(0, 7))}`;
  return `${p.count}/${p.target} ${when}`;
}

/** Fraction of the target reached, 0 to 1, for a progress bar. */
export const progressFraction = (p: GoalProgress) => Math.min(1, p.target === 0 ? 1 : p.count / p.target);
