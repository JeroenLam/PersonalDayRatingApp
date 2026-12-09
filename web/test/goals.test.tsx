import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Goal, GoalProgress } from '@shared/goals';
import type { Category } from '@shared/types';
import { api } from '../src/api/client';
import { progressFraction, progressText, streakText } from '../src/lib/goals';
import { defaultGoal, GoalsSection } from '../src/pages/settings/GoalsSection';

const cat = (over: Partial<Category>): Category => ({
  id: 1,
  name: 'Did exercise',
  icon: 'mdi-run',
  kind: 'boolean',
  minValue: null,
  maxValue: null,
  placeholder: null,
  reflectsCategoryId: null,
  groupId: null,
  ratingStyle: 'buttons',
  fullWidth: false,
  required: false,
  sortOrder: 0,
  archived: false,
  options: [],
  createdAt: '',
  updatedAt: '',
  ...over,
});

const categories = vi.hoisted(() => ({ all: [] as Category[], active: [] as Category[] }));
vi.mock('../src/state/categories', () => ({ useCategories: () => categories }));

const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 1,
  categoryId: 1,
  condition: 'yes',
  threshold: null,
  targetCount: 3,
  period: 'week',
  active: true,
  createdAt: '',
  updatedAt: '',
  ...over,
});

const progress = (over: Partial<GoalProgress> = {}): GoalProgress => ({
  goal: goal(),
  periodStart: '2026-03-02',
  periodEnd: '2026-03-08',
  count: 2,
  target: 3,
  met: false,
  currentStreak: 1,
  longestStreak: 4,
  ...over,
});

describe('goal wording', () => {
  it('describes progress relative to today', () => {
    expect(progressText(progress(), '2026-03-04')).toBe('2/3 this week');
    expect(progressText(progress(), '2026-03-20')).toMatch(/^2\/3 in the week of /);
    const month = progress({ goal: goal({ period: 'month' }), periodStart: '2026-03-01', periodEnd: '2026-03-31' });
    expect(progressText(month, '2026-03-04')).toBe('2/3 this month');
    const day = progress({ goal: goal({ period: 'day' }), periodStart: '2026-03-04', periodEnd: '2026-03-04', met: true });
    expect(progressText(day, '2026-03-04')).toBe('Done today');
    expect(progressText({ ...day, met: false }, '2026-03-05')).toBe('Not done');
  });

  it('formats streaks and the progress fraction', () => {
    expect(streakText(1, 'week')).toBe('1 week');
    expect(streakText(3, 'day')).toBe('3 days');
    expect(progressFraction(progress({ count: 5, target: 3 }))).toBe(1);
  });

  it('picks a sensible default goal', () => {
    expect(defaultGoal(cat({}))).toMatchObject({ condition: 'yes', targetCount: 3, period: 'week' });
    expect(defaultGoal(cat({ id: 2, kind: 'rating', minValue: 1, maxValue: 10 }))).toMatchObject({
      categoryId: 2,
      condition: 'atLeast',
      threshold: 7,
    });
  });
});

describe('GoalsSection', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lists goals with streaks and adds a rating goal', async () => {
    const rating = cat({ id: 2, name: 'Day score', kind: 'rating', minValue: 1, maxValue: 10 });
    categories.all = [cat({}), rating, cat({ id: 3, name: 'Notes', kind: 'text' })];
    categories.active = categories.all;
    vi.spyOn(api, 'goals').mockResolvedValue([goal()]);
    vi.spyOn(api, 'goalProgress').mockResolvedValue({ today: '2026-03-04', date: '2026-03-04', goals: [progress()] });
    const create = vi.spyOn(api, 'createGoal').mockResolvedValue(goal({ id: 2 }));

    render(<GoalsSection />);
    const card = await screen.findByRole('listitem', { name: 'Did exercise on 3 days a week' });
    expect(card).toHaveTextContent('2/3 this week · Current streak: 1 week · Longest: 4 weeks');

    await userEvent.click(screen.getByRole('button', { name: 'Add goal' }));
    const select = screen.getByLabelText('Category');
    // Text categories cannot have goals.
    expect(Array.from((select as HTMLSelectElement).options).map((o) => o.text)).toEqual(['Did exercise', 'Day score']);
    await userEvent.selectOptions(select, 'Day score');
    await userEvent.selectOptions(screen.getByLabelText('How often'), 'month');
    await userEvent.clear(screen.getByLabelText('Days per month'));
    await userEvent.type(screen.getByLabelText('Days per month'), '5');
    await userEvent.click(screen.getByRole('button', { name: 'Add goal' }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({ categoryId: 2, condition: 'atLeast', threshold: 7, targetCount: 5, period: 'month' }),
    );
  });
});
