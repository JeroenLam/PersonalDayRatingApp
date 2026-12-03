import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { addDays, isValidDate } from '@shared/dates';
import type { DayResponse } from '@shared/types';
import { api } from '../api/client';
import { CategoryField } from '../components/CategoryField';
import { Icon } from '../components/Icon';
import { formatLongDate, relativeDay } from '../lib/format';
import { useToday } from '../lib/useToday';
import { useCategories } from '../state/categories';

/** The editor for one day. Without a `:date` route parameter it shows today. */
export function DayPage() {
  const params = useParams<{ date?: string }>();
  const today = useToday();
  const date = params.date ?? today;
  const navigate = useNavigate();
  const { active, all, loading: categoriesLoading, error: categoriesError } = useCategories();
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

      {ready && (
        <div className="fields">
          {active.map((c) => (
            <CategoryField
              key={`${date}:${c.id}`}
              category={c}
              all={all}
              date={date}
              initial={day.values[c.id] ?? null}
              reflection={day.reflections[c.id]}
            />
          ))}
        </div>
      )}
    </div>
  );
}
