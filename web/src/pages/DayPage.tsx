import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { addDays, isValidDate } from '@shared/dates';
import type { Category, DayResponse, EntryValue } from '@shared/types';
import { api } from '../api/client';
import { BooleanGrid } from '../components/BooleanToggle';
import { CategoryField } from '../components/CategoryField';
import { DayGoals } from '../components/GoalProgress';
import { GroupCard } from '../components/GroupCard';
import { buildDayLayout, loadCollapsed, saveCollapsed } from '../lib/dayLayout';
import { Icon } from '../components/Icon';
import { formatLongDate, relativeDay } from '../lib/format';
import { useToday } from '../lib/useToday';
import { useCategories } from '../state/categories';

/**
 * Shown on a collapsed group: how many yes/no properties are yes, and how many
 * ratings and text fields are filled in, e.g. "2 yes · 1 of 2 filled".
 */
export function groupSummary(members: Category[], values: DayResponse['values']): string {
  const booleans = members.filter((c) => c.kind === 'boolean');
  const others = members.filter((c) => c.kind !== 'boolean');
  const parts: string[] = [];
  if (booleans.length > 0) parts.push(`${booleans.filter((c) => values[c.id] === true).length} yes`);
  if (others.length > 0) {
    parts.push(`${others.filter((c) => values[c.id] != null && values[c.id] !== '').length} of ${others.length} filled`);
  }
  return parts.join(' · ');
}

/** Which required categories still need a value on this day. Hidden when none are required. */
function RequiredStatus({ categories, values }: { categories: Category[]; values: DayResponse['values'] }) {
  // Yes/no properties are "no" unless marked yes, so they are never missing.
  const required = categories.filter((c) => c.required && c.kind !== 'boolean');
  if (required.length === 0) return null;
  const missing = required.filter((c) => values[c.id] == null || values[c.id] === '');
  return (
    <p className={`required-status${missing.length === 0 ? ' complete' : ''}`} role="status" aria-live="polite">
      <Icon name={missing.length === 0 ? 'mdi-check-circle-outline' : 'mdi-asterisk'} />
      {missing.length === 0
        ? 'All required categories are filled in.'
        : `Still required: ${missing.map((c) => c.name).join(', ')}`}
    </p>
  );
}

/** The editor for one day. Without a `:date` route parameter it shows today. */
export function DayPage() {
  const params = useParams<{ date?: string }>();
  const today = useToday();
  const date = params.date ?? today;
  const navigate = useNavigate();
  const { active, all, groups, loading: categoriesLoading, error: categoriesError } = useCategories();
  const sections = useMemo(() => buildDayLayout(active, groups), [active, groups]);
  const [collapsed, setCollapsed] = useState(loadCollapsed);
  // Keep the loaded day in step with saved values (used for collapsed-group summaries).
  const onSaved = useCallback(
    (categoryId: number, value: EntryValue) =>
      setDay((d) => (d && d.date === date ? { ...d, values: { ...d.values, [categoryId]: value } } : d)),
    [date],
  );
  const toggleCollapsed = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveCollapsed(next);
      return next;
    });
  const [day, setDay] = useState<DayResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const valid = isValidDate(date);

  const load = useCallback(async () => {
    if (!valid) return;
    try {
      setError(null);
      setDay(await api.day(date));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this day');
    }
  }, [date, valid]);

  useEffect(() => {
    void load();
  }, [load]);

  // Left and right arrow keys move between days when not typing.
  useEffect(() => {
    if (!valid) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.altKey || e.ctrlKey || e.metaKey || target.closest('input, textarea, select, [role="radiogroup"]')) return;
      if (e.key === 'ArrowLeft') navigate(`/day/${addDays(date, -1)}`);
      if (e.key === 'ArrowRight') navigate(`/day/${addDays(date, 1)}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [date, navigate, valid]);

  if (!valid) {
    return (
      <div className="page">
        <p className="empty">That is not a valid date.</p>
        <Link to="/">Go to today</Link>
      </div>
    );
  }

  const relative = relativeDay(date, today);
  const ready = day?.date === date && !categoriesLoading;

  return (
    <div className="page day-page">
      <header className="day-header">
        <Link className="icon-button" to={`/day/${addDays(date, -1)}`} aria-label="Previous day" title="Previous day">
          <Icon name="mdi-chevron-left" />
        </Link>
        <div className="day-title">
          {relative && <div className="day-relative">{relative}</div>}
          <h1>{formatLongDate(date)}</h1>
        </div>
        <Link className="icon-button" to={`/day/${addDays(date, 1)}`} aria-label="Next day" title="Next day">
          <Icon name="mdi-chevron-right" />
        </Link>
      </header>
      <div className="day-tools">
        <label className="date-jump">
          <span className="visually-hidden">Go to date</span>
          <Icon name="mdi-calendar-search" />
          <input
            type="date"
            value={date}
            onChange={(e) => isValidDate(e.target.value) && navigate(`/day/${e.target.value}`)}
          />
        </label>
        {date !== today && (
          <Link className="button subtle" to="/">
            <Icon name="mdi-calendar-today" /> Today
          </Link>
        )}
      </div>

      {(error || categoriesError) && (
        <p className="banner error" role="alert">
          {error ?? categoriesError}{' '}
          <button type="button" className="link-button" onClick={() => void load()}>
            Retry
          </button>
        </p>
      )}

      {!ready && !error && <p className="loading">Loading…</p>}

      {ready && active.length === 0 && (
        <div className="empty card">
          <p>You have no categories yet.</p>
          <Link className="button" to="/settings">
            Add categories
          </Link>
        </div>
      )}

      {ready && <RequiredStatus categories={active} values={day.values} />}

      {ready && <DayGoals date={date} values={day.values} />}

      {ready && sections.some((s) => s.type !== 'field') && (
        <p className="hint">Properties are “no” unless you tap them for yes. Tap again to undo.</p>
      )}

      {ready && (
        <div className="fields">
          {sections.map((section) => {
            const field = (c: (typeof active)[number], plain = false) => (
              <CategoryField
                key={`${date}:${c.id}`}
                category={c}
                all={all}
                date={date}
                initial={day.values[c.id] ?? null}
                reflection={day.reflections[c.id]}
                plain={plain}
                onSaved={(v) => onSaved(c.id, v)}
              />
            );
            if (section.type === 'field') return field(section.category);
            const members =
              section.type === 'group' ? [...section.booleans, ...section.others] : section.booleans;
            const summary = groupSummary(members, day.values);
            const key = section.type === 'group' ? `g${section.group.id}` : section.key;
            const title = section.type === 'group' ? section.group.name : section.title;
            return (
              <GroupCard
                key={key}
                title={title}
                collapsed={collapsed.has(key)}
                onToggle={() => toggleCollapsed(key)}
                addHref={
                  section.type === 'group'
                    ? `/settings/categories/new?kind=boolean&group=${section.group.id}`
                    : '/settings/categories/new?kind=boolean'
                }
                summary={summary}
                wide={section.type === 'group' ? section.group.fullWidth : section.booleans.some((c) => c.fullWidth)}
              >
                <BooleanGrid
                  categories={section.booleans}
                  date={date}
                  values={day.values}
                  onSaved={onSaved}
                />
                {section.type === 'group' && section.others.map((c) => field(c, true))}
              </GroupCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
