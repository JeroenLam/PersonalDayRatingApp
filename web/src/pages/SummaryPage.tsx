import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { addMonths, firstOfMonth, isValidDate, isValidMonth, lastOfMonth, monthOf } from '@shared/dates';
import type { RecordedValue, SummaryResponse } from '@shared/types';
import { api } from '../api/client';
import { GoalsOverview } from '../components/GoalProgress';
import { Icon } from '../components/Icon';
import { MonthCalendar } from '../components/MonthCalendar';
import { YearCalendar } from '../components/YearCalendar';
import { choiceMode, choiceValue, isValidYear, propertyChoices } from '../lib/calendar';
import { formatLongDate, formatMonth, formatShortDate } from '../lib/format';
import { useToday } from '../lib/useToday';
import { useCategories } from '../state/categories';

const MISSING_PREVIEW = 14;

export function SummaryPage() {
  const today = useToday();
  const { active } = useCategories();
  const [params, setParams] = useSearchParams();
  const month = isValidMonth(params.get('month')) ? params.get('month')! : monthOf(today);
  const property = params.get('property') ?? 'filled';
  const view = params.get('view') === 'year' ? 'year' : 'month';
  const year = isValidYear(params.get('year')) ? params.get('year')! : month.slice(0, 4);

  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [values, setValues] = useState<Map<string, RecordedValue>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [showAllMissing, setShowAllMissing] = useState(false);
  const [editingStart, setEditingStart] = useState(false);
  const [startInput, setStartInput] = useState('');

  const selectable = useMemo(() => propertyChoices(active), [active]);
  const selected = selectable.find((c) => c.value === property);
  const mode = useMemo(() => choiceMode(selected), [selected]);

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await api.summary(today));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the summary');
    }
  }, [today]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    let cancelled = false;
    const from = view === 'year' ? `${year}-01-01` : firstOfMonth(month);
    const to = view === 'year' ? `${year}-12-31` : lastOfMonth(month);
    const load = async () => {
      try {
        let map: Map<string, RecordedValue>;
        if (selected) {
          const res = await api.values(selected.category.id, from, to);
          map = new Map(res.points.map((p) => [p.date, choiceValue(selected, p.value)]));
        } else {
          const res = await api.history({ from, to, limit: 366 });
          map = new Map(res.days.map((d) => [d.date, true]));
        }
        if (!cancelled) setValues(map);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the calendar');
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [view, month, year, selected]);

  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) next.set(k, v);
    setParams(next, { replace: true });
  };

  const saveStart = async (date: string | null) => {
    try {
      await api.setTrackingStart(date);
      setEditingStart(false);
      await loadSummary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the start date');
    }
  };

  const missing = summary?.missingDates ?? [];
  const shownMissing = showAllMissing ? missing : missing.slice(0, MISSING_PREVIEW);
  const percent = summary && summary.countedDays > 0 ? Math.round((summary.filledDays / summary.countedDays) * 100) : null;
  // The calendar's "missing" marks only make sense from the effective start date.
  const calendarStart = summary?.trackingStartDate ?? null;

  return (
    <div className="page summary-page">
      <h1>Summary</h1>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}

      <section className="card summary-card" aria-labelledby="completeness-heading">
        <h2 id="completeness-heading">Filled in</h2>
        {!summary && <p className="loading">Loading…</p>}
        {summary && (
          <>
            <div className="tracking-start">
              {editingStart ? (
                <form
                  className="inline-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (isValidDate(startInput)) void saveStart(startInput);
                  }}
                >
                  <label htmlFor="tracking-start">Tracking since</label>
                  <input
                    id="tracking-start"
                    className="input"
                    type="date"
                    max={today}
                    value={startInput}
                    onChange={(e) => setStartInput(e.target.value)}
                  />
                  <button type="submit" className="button" disabled={!isValidDate(startInput)}>
                    Save
                  </button>
                  <button type="button" className="button subtle" onClick={() => void saveStart(null)}>
                    Use first entry
                  </button>
                  <button type="button" className="button subtle" onClick={() => setEditingStart(false)}>
                    Cancel
                  </button>
                </form>
              ) : (
                <p>
                  {summary.trackingStartDate ? (
                    <>
                      Tracking since <strong>{formatLongDate(summary.trackingStartDate)}</strong>
                      {summary.trackingStartIsDefault && <span className="muted"> (your first entry)</span>}
                    </>
                  ) : (
                    'No entries yet.'
                  )}{' '}
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => {
                      setStartInput(summary.trackingStartDate ?? today);
                      setEditingStart(true);
                    }}
                  >
                    Change
                  </button>
                </p>
              )}
            </div>

            {summary.countedDays > 0 && (
              <div className="stats">
                <div className="stat">
                  <span className="stat-value">
                    {summary.filledDays}/{summary.countedDays}
                  </span>
                  <span className="stat-label">days filled in</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{percent}%</span>
                  <span className="stat-label">complete</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{missing.length}</span>
                  <span className="stat-label">missing</span>
                </div>
              </div>
            )}
            {summary.countedDays > 0 && (
              <div className="progress" role="progressbar" aria-valuenow={percent ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label="Days filled in">
                <div className="progress-bar" style={{ width: `${percent ?? 0}%` }} />
              </div>
            )}
            <p className="muted">
              {summary.todayFilled ? (
                <>
                  <Icon name="mdi-check-circle-outline" /> Today is filled in.
                </>
              ) : (
                <>
                  Today is not filled in yet. <Link to="/">Fill in today</Link>
                </>
              )}
            </p>

            {summary.countedDays > 0 && missing.length === 0 && (
              <p className="all-done">
                <Icon name="mdi-party-popper" /> Every day is filled in.
              </p>
            )}
            {missing.length > 0 && (
              <>
                <h3>Missing days</h3>
                <ul className="missing-list" aria-label="Missing days">
                  {shownMissing.map((d) => (
                    <li key={d}>
                      <Link to={`/day/${d}`} className="chip">
                        <Icon name="mdi-calendar-alert" /> {formatShortDate(d)}
                      </Link>
                    </li>
                  ))}
                </ul>
                {missing.length > MISSING_PREVIEW && (
                  <button type="button" className="link-button" onClick={() => setShowAllMissing((v) => !v)}>
                    {showAllMissing ? 'Show fewer' : `Show all ${missing.length}`}
                  </button>
                )}
              </>
            )}
          </>
        )}
      </section>

      <section className="card calendar-card" aria-labelledby="calendar-heading">
        <fieldset className="calendar-view">
          <legend className="visually-hidden">Calendar view</legend>
          <div className="segmented">
            {(['month', 'year'] as const).map((v) => (
              <label key={v} className={view === v ? 'selected' : ''}>
                <input type="radio" name="calendar-view" value={v} checked={view === v} onChange={() => update({ view: v })} />
                {v === 'month' ? 'Month' : 'Year'}
              </label>
            ))}
          </div>
        </fieldset>
        {view === 'month' ? (
          <div className="calendar-header">
            <button
              type="button"
              className="icon-button"
              aria-label="Previous month"
              onClick={() => update({ month: addMonths(month, -1) })}
            >
              <Icon name="mdi-chevron-left" />
            </button>
            <h2 id="calendar-heading">{formatMonth(month)}</h2>
            <button
              type="button"
              className="icon-button"
              aria-label="Next month"
              onClick={() => update({ month: addMonths(month, 1) })}
            >
              <Icon name="mdi-chevron-right" />
            </button>
          </div>
        ) : (
          <div className="calendar-header">
            <button
              type="button"
              className="icon-button"
              aria-label="Previous year"
              onClick={() => update({ year: String(Number(year) - 1) })}
            >
              <Icon name="mdi-chevron-left" />
            </button>
            <h2 id="calendar-heading">{year}</h2>
            <button
              type="button"
              className="icon-button"
              aria-label="Next year"
              onClick={() => update({ year: String(Number(year) + 1) })}
            >
              <Icon name="mdi-chevron-right" />
            </button>
          </div>
        )}
        <label className="property-select">
          <span>Highlight</span>
          <select className="input" value={selected ? selected.value : 'filled'} onChange={(e) => update({ property: e.target.value })}>
            <option value="filled">Filled in</option>
            {active.map((c) => {
              const choices = selectable.filter((p) => p.category.id === c.id);
              if (choices.length === 0) return null;
              if (c.kind !== 'tags') {
                return (
                  <option key={c.id} value={choices[0]!.value}>
                    {choices[0]!.label}
                  </option>
                );
              }
              return (
                <optgroup key={c.id} label={c.name}>
                  {choices.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </label>
        {view === 'month' ? (
          <MonthCalendar month={month} today={today} trackingStart={calendarStart} mode={mode} values={values} />
        ) : (
          <YearCalendar year={year} today={today} trackingStart={calendarStart} mode={mode} values={values} />
        )}
      </section>

      <GoalsOverview />
    </div>
  );
}
