import { useEffect, useState } from 'react';
import { describeGoal, type GoalProgressResponse } from '@shared/goals';
import type { DayResponse } from '@shared/types';
import { api } from '../api/client';
import { progressFraction, progressText, streakText } from '../lib/goals';
import { useCategories } from '../state/categories';
import { Icon } from './Icon';

/** Goal rows: what the goal is, progress in its period and, optionally, streaks. */
export function GoalList({ data, streaks = false }: { data: GoalProgressResponse; streaks?: boolean }) {
  const { all } = useCategories();
  return (
    <ul className="goal-list">
      {data.goals.map((p) => {
        const category = all.find((c) => c.id === p.goal.categoryId);
        if (!category) return null;
        const label = describeGoal(p.goal, category.name);
        return (
          <li key={p.goal.id} className={`goal-row${p.met ? ' met' : ''}`} aria-label={label}>
            <Icon name={p.met ? 'mdi-check-circle' : category.icon} className="goal-icon" />
            <div className="goal-text">
              <span className="goal-name">{label}</span>
              <span className="goal-progress">{progressText(p, data.today)}</span>
              <span className="goal-bar" aria-hidden="true">
                <span style={{ width: `${Math.round(progressFraction(p) * 100)}%` }} />
              </span>
              {streaks && (
                <span className="goal-streaks muted small">
                  Current streak: {streakText(p.currentStreak, p.goal.period)} · Longest:{' '}
                  {streakText(p.longestStreak, p.goal.period)}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Goals on the day page: progress in the period holding `date`. Reloads when
 * the day's values change. Hidden when there are no active goals.
 */
export function DayGoals({ date, values }: { date: string; values: DayResponse['values'] }) {
  const [data, setData] = useState<GoalProgressResponse | null>(null);
  const valuesKey = JSON.stringify(values);
  useEffect(() => {
    let cancelled = false;
    api
      .goalProgress(date)
      .then((res) => !cancelled && setData(res))
      .catch(() => !cancelled && setData(null));
    return () => {
      cancelled = true;
    };
  }, [date, valuesKey]);
  if (!data || data.date !== date || data.goals.length === 0) return null;
  return (
    <section className="card goals-card day-goals" aria-label="Goals">
      <GoalList data={data} />
    </section>
  );
}

/** Overview of all active goals with this period's progress and streaks (summary page). */
export function GoalsOverview() {
  const [data, setData] = useState<GoalProgressResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api
      .goalProgress()
      .then(setData)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load goals'));
  }, []);
  return (
    <section className="card summary-card goals-card" aria-labelledby="goals-overview-heading">
      <h2 id="goals-overview-heading">Goals</h2>
      {error && <p className="banner error">{error}</p>}
      {!data && !error && <p className="loading">Loading…</p>}
      {data && data.goals.length === 0 && (
        <p className="muted">No goals yet. Add them under Settings → Goals.</p>
      )}
      {data && data.goals.length > 0 && <GoalList data={data} streaks />}
    </section>
  );
}
