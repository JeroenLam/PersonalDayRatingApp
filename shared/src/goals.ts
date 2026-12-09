/**
 * Goals: targets for yes/no properties and ratings, such as "Did exercise on
 * 3 days a week" or "Day score ≥ 7 on 5 days a month". Types, validation and
 * wording shared by the server and the web client.
 */
import { z } from 'zod';
import type { Category } from './types';

export const GOAL_PERIODS = ['day', 'week', 'month'] as const;
export type GoalPeriod = (typeof GOAL_PERIODS)[number];

/** `yes` for yes/no properties; `atLeast` / `atMost` a threshold for ratings. */
export const GOAL_CONDITIONS = ['yes', 'atLeast', 'atMost'] as const;
export type GoalCondition = (typeof GOAL_CONDITIONS)[number];

/** The most days a period can hold, so the largest sensible target. */
export const PERIOD_MAX_TARGET: Record<GoalPeriod, number> = { day: 1, week: 7, month: 31 };

export interface Goal {
  id: number;
  categoryId: number;
  condition: GoalCondition;
  /** Rating goals only: the value to reach (`atLeast`) or stay under (`atMost`). */
  threshold: number | null;
  /** Days in each period on which the condition must hold. Always 1 for `day`. */
  targetCount: number;
  period: GoalPeriod;
  /** Archived goals are inactive: kept, but not shown or tracked. */
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Progress of one active goal in the period that holds the requested date. */
export interface GoalProgress {
  goal: Goal;
  /** First and last date of the period (Monday to Sunday for weeks). */
  periodStart: string;
  periodEnd: string;
  /** Days in the period on which the condition holds. */
  count: number;
  target: number;
  met: boolean;
  /** Completed periods in a row up to today; the period in progress counts once met. */
  currentStreak: number;
  longestStreak: number;
}

export interface GoalProgressResponse {
  /** Today in the app's time zone. */
  today: string;
  /** The date the progress periods are for. */
  date: string;
  /** Active goals of active categories. */
  goals: GoalProgress[];
}

const goalFields = {
  categoryId: z.number().int().positive(),
  condition: z.enum(GOAL_CONDITIONS),
  threshold: z.number().int().nullable().optional(),
  targetCount: z.number().int().min(1).max(31),
  period: z.enum(GOAL_PERIODS),
  active: z.boolean().optional(),
};

export const goalCreateSchema = z.object(goalFields);
export type GoalCreateInput = z.infer<typeof goalCreateSchema>;

export const goalUpdateSchema = z
  .object(goalFields)
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), 'Nothing to change');
export type GoalUpdateInput = z.infer<typeof goalUpdateSchema>;

type GoalCategory = Pick<Category, 'kind' | 'minValue' | 'maxValue'>;

/**
 * Check a goal against its category and apply the rules: yes/no properties
 * use `yes` without threshold; ratings `atLeast`/`atMost` with a threshold on
 * their scale; a daily goal has target 1. Returns an error message or the
 * normalised fields.
 */
export function resolveGoal(
  category: GoalCategory,
  input: Pick<Goal, 'condition' | 'targetCount' | 'period'> & { threshold?: number | null },
): { ok: true; goal: Pick<Goal, 'condition' | 'threshold' | 'targetCount' | 'period'> } | { ok: false; message: string } {
  const targetCount = input.period === 'day' ? 1 : input.targetCount;
  if (targetCount > PERIOD_MAX_TARGET[input.period]) {
    return { ok: false, message: `A ${input.period} has at most ${PERIOD_MAX_TARGET[input.period]} days` };
  }
  if (category.kind === 'text' || category.kind === 'tags') return { ok: false, message: 'Goals are for yes/no properties and ratings' };
  if (category.kind === 'boolean') {
    if (input.condition !== 'yes') return { ok: false, message: 'A yes/no goal counts the days marked yes' };
    return { ok: true, goal: { condition: 'yes', threshold: null, targetCount, period: input.period } };
  }
  if (input.condition === 'yes') return { ok: false, message: 'A rating goal needs “at least” or “at most”' };
  const t = input.threshold;
  if (t === null || t === undefined) return { ok: false, message: 'Choose the rating to reach' };
  const min = category.minValue ?? 1;
  const max = category.maxValue ?? 10;
  if (t < min || t > max) return { ok: false, message: `The rating must be between ${min} and ${max}` };
  return { ok: true, goal: { condition: input.condition, threshold: t, targetCount, period: input.period } };
}

/** Whether a recorded value meets the goal's condition. */
export function meetsCondition(goal: Pick<Goal, 'condition' | 'threshold'>, value: unknown): boolean {
  if (goal.condition === 'yes') return value === true;
  if (typeof value !== 'number' || goal.threshold === null) return false;
  return goal.condition === 'atLeast' ? value >= goal.threshold : value <= goal.threshold;
}

/** The condition part, e.g. "Did exercise" or "Day score ≥ 7". */
export function goalSubject(goal: Pick<Goal, 'condition' | 'threshold'>, categoryName: string): string {
  if (goal.condition === 'yes') return categoryName;
  return `${categoryName} ${goal.condition === 'atLeast' ? '≥' : '≤'} ${goal.threshold}`;
}

/** How often, e.g. "every day" or "on 3 days a week". */
export function goalFrequency(goal: Pick<Goal, 'targetCount' | 'period'>): string {
  if (goal.period === 'day') return 'every day';
  return `on ${goal.targetCount} ${goal.targetCount === 1 ? 'day' : 'days'} a ${goal.period}`;
}

/** The whole goal in words, e.g. "Day score ≥ 7 on 5 days a month". */
export function describeGoal(goal: Pick<Goal, 'condition' | 'threshold' | 'targetCount' | 'period'>, categoryName: string): string {
  return `${goalSubject(goal, categoryName)} ${goalFrequency(goal)}`;
}
