import { useCallback, useEffect, useId, useState } from 'react';
import {
  describeGoal,
  PERIOD_MAX_TARGET,
  type Goal,
  type GoalCondition,
  type GoalCreateInput,
  type GoalPeriod,
  type GoalProgress,
} from '@shared/goals';
import type { Category } from '@shared/types';
import { api } from '../../api/client';
import { Confirm } from '../../components/Confirm';
import { Icon } from '../../components/Icon';
import { progressText, streakText } from '../../lib/goals';
import { useCategories } from '../../state/categories';

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong');

const PERIOD_OPTIONS: { value: GoalPeriod; label: string }[] = [
  { value: 'day', label: 'Every day' },
  { value: 'week', label: 'Per week (Monday to Sunday)' },
  { value: 'month', label: 'Per month' },
];

/** A sensible starting goal for a category: yes 3 days a week, or a rating near the top. */
export function defaultGoal(category: Category): GoalCreateInput {
  if (category.kind === 'boolean') return { categoryId: category.id, condition: 'yes', threshold: null, targetCount: 3, period: 'week' };
  const min = category.minValue ?? 1;
  const max = category.maxValue ?? 10;
  return {
    categoryId: category.id,
    condition: 'atLeast',
    threshold: Math.max(min, Math.round(min + (max - min) * 0.7)),
    targetCount: 3,
    period: 'week',
  };
}

/** Goals for yes/no properties and ratings: add, edit, archive, restore, delete. */
export function GoalsSection() {
  const { all, active } = useCategories();
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [progress, setProgress] = useState<{ today: string; byId: Map<number, GoalProgress> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const [list, p] = await Promise.all([api.goals(), api.goalProgress()]);
      setGoals(list);
      setProgress({ today: p.today, byId: new Map(p.goals.map((g) => [g.goal.id, g])) });
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
      await load();
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    }
  };

  const eligible = active.filter((c) => c.kind === 'boolean' || c.kind === 'rating');
  const nameOf = (id: number) => all.find((c) => c.id === id)?.name ?? 'Unknown';
  const current = goals?.filter((g) => g.active) ?? [];
  const archived = goals?.filter((g) => !g.active) ?? [];

  return (
    <section className="settings-section" aria-labelledby="goals-heading">
      <h2 id="goals-heading">Goals</h2>
      <p className="muted">
        Set targets for yes/no properties and ratings, such as “Did exercise on 3 days a week”. Progress shows on the day
        page; streaks on the summary page. Weeks run from Monday to Sunday.
      </p>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}
      {goals && current.length === 0 && !adding && <p className="muted">No goals yet.</p>}
      {goals && (
        <ul className="goal-settings-list">
          {current.map((g) => (
            <GoalCard
              key={g.id}
              goal={g}
              label={describeGoal(g, nameOf(g.categoryId))}
              progress={progress?.byId.get(g.id)}
              today={progress?.today ?? ''}
              categories={eligible}
              onSave={(input) => run(() => api.updateGoal(g.id, input))}
              onArchive={() => void run(() => api.archiveGoal(g.id))}
              onDelete={() => void run(() => api.deleteGoal(g.id))}
            />
          ))}
        </ul>
      )}
      {adding && eligible.length > 0 && (
        <div className="card goal-card">
          <h3>New goal</h3>
          <GoalForm
            initial={defaultGoal(eligible[0]!)}
            categories={eligible}
            submitLabel="Add goal"
            onCancel={() => setAdding(false)}
            onSubmit={async (input) => {
              if (await run(() => api.createGoal(input))) setAdding(false);
            }}
          />
        </div>
      )}
      {!adding && (
        <div className="button-row">
          <button type="button" className="button subtle" disabled={eligible.length === 0} onClick={() => setAdding(true)}>
            <Icon name="mdi-flag-plus-outline" /> Add goal
          </button>
        </div>
      )}
      {eligible.length === 0 && <p className="muted small">Goals need a yes/no property or a rating category.</p>}
      {archived.length > 0 && (
        <>
          <h3>Archived goals</h3>
          <ul className="goal-settings-list">
            {archived.map((g) => {
              const label = describeGoal(g, nameOf(g.categoryId));
              return (
                <li key={g.id} className="card goal-card archived" aria-label={label}>
                  <span className="goal-name">{label}</span>
                  <div className="button-row">
                    <button type="button" className="button subtle" onClick={() => void run(() => api.restoreGoal(g.id))}>
                      <Icon name="mdi-restore" /> Restore
                    </button>
                    <button
                      type="button"
                      className="button subtle danger-text"
                      onClick={() => void run(() => api.deleteGoal(g.id))}
                    >
                      <Icon name="mdi-delete-outline" /> Delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function GoalCard({
  goal,
  label,
  progress,
  today,
  categories,
  onSave,
  onArchive,
  onDelete,
}: {
  goal: Goal;
  label: string;
  progress: GoalProgress | undefined;
  today: string;
  categories: Category[];
  onSave: (input: GoalCreateInput) => Promise<boolean>;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="card goal-card" aria-label={label}>
      {editing ? (
        <GoalForm
          initial={goal}
          categories={categories}
          submitLabel="Save goal"
          onCancel={() => setEditing(false)}
          onSubmit={async (input) => {
            if (await onSave(input)) setEditing(false);
          }}
        />
      ) : (
        <>
          <span className="goal-name">{label}</span>
          {progress && (
            <span className="muted small">
              {progressText(progress, today)} · Current streak: {streakText(progress.currentStreak, goal.period)} ·
              Longest: {streakText(progress.longestStreak, goal.period)}
            </span>
          )}
          {confirming ? (
            <Confirm
              message={`Delete the goal “${label}”? Its progress is calculated from your entries, which are kept.`}
              confirmLabel="Delete goal"
              danger
              onCancel={() => setConfirming(false)}
              onConfirm={onDelete}
            />
          ) : (
            <div className="button-row">
              <button type="button" className="button subtle" onClick={() => setEditing(true)}>
                <Icon name="mdi-pencil-outline" /> Edit
              </button>
              <button type="button" className="button subtle" onClick={onArchive}>
                <Icon name="mdi-archive-outline" /> Archive
              </button>
              <button type="button" className="button subtle danger-text" onClick={() => setConfirming(true)}>
                <Icon name="mdi-delete-outline" /> Delete
              </button>
            </div>
          )}
        </>
      )}
    </li>
  );
}

function GoalForm({
  initial,
  categories,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: GoalCreateInput;
  categories: Category[];
  submitLabel: string;
  onSubmit: (input: GoalCreateInput) => Promise<void>;
  onCancel: () => void;
}) {
  const id = useId();
  const [form, setForm] = useState<GoalCreateInput>({
    categoryId: initial.categoryId,
    condition: initial.condition,
    threshold: initial.threshold ?? null,
    targetCount: initial.targetCount,
    period: initial.period,
  });
  const [busy, setBusy] = useState(false);
  // The goal's category may be archived; keep it selectable while editing.
  const category = categories.find((c) => c.id === form.categoryId);
  const isRating = category?.kind === 'rating';
  const maxTarget = PERIOD_MAX_TARGET[form.period];

  const chooseCategory = (catId: number) => {
    const next = categories.find((c) => c.id === catId);
    if (!next) return;
    const d = defaultGoal(next);
    setForm((f) => ({ ...f, categoryId: catId, condition: d.condition, threshold: d.threshold }));
  };

  return (
    <form
      className="goal-form"
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        void onSubmit({ ...form, targetCount: Math.max(1, Math.min(form.targetCount, maxTarget)) }).finally(() => setBusy(false));
      }}
    >
      <div className="form-row">
        <label htmlFor={`${id}-category`}>Category</label>
        <select
          id={`${id}-category`}
          className="input"
          value={form.categoryId}
          onChange={(e) => chooseCategory(Number(e.target.value))}
        >
          {!category && <option value={form.categoryId}>(archived category)</option>}
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      {isRating && (
        <div className="goal-form-row">
          <div className="form-row">
            <label htmlFor={`${id}-condition`}>Rating</label>
            <select
              id={`${id}-condition`}
              className="input"
              value={form.condition}
              onChange={(e) => setForm((f) => ({ ...f, condition: e.target.value as GoalCondition }))}
            >
              <option value="atLeast">At least</option>
              <option value="atMost">At most</option>
            </select>
          </div>
          <div className="form-row">
            <label htmlFor={`${id}-threshold`}>Value</label>
            <input
              id={`${id}-threshold`}
              className="input"
              type="number"
              inputMode="numeric"
              required
              min={category.minValue ?? 1}
              max={category.maxValue ?? 10}
              value={form.threshold ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, threshold: e.target.value === '' ? null : Number(e.target.value) }))}
            />
          </div>
        </div>
      )}
      {category?.kind === 'boolean' && <p className="muted small">Counts the days marked yes.</p>}
      <div className="goal-form-row">
        <div className="form-row">
          <label htmlFor={`${id}-period`}>How often</label>
          <select
            id={`${id}-period`}
            className="input"
            value={form.period}
            onChange={(e) => setForm((f) => ({ ...f, period: e.target.value as GoalPeriod }))}
          >
            {PERIOD_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        {form.period !== 'day' && (
          <div className="form-row">
            <label htmlFor={`${id}-target`}>Days per {form.period}</label>
            <input
              id={`${id}-target`}
              className="input"
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={maxTarget}
              value={form.targetCount || ''}
              onChange={(e) => setForm((f) => ({ ...f, targetCount: Math.trunc(Number(e.target.value)) || 0 }))}
            />
          </div>
        )}
      </div>
      <div className="button-row">
        <button type="button" className="button subtle" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className="button" disabled={busy}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
