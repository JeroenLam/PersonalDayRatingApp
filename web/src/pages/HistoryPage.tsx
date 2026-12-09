import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ratingColor, tagColor } from '@shared/colors';
import { isValidDate } from '@shared/dates';
import type { Category, DaySummary } from '@shared/types';
import { fieldTitle } from '@shared/fields';
import { api } from '../api/client';
import { Icon } from '../components/Icon';
import { NoteSearchBox, NoteSearchResults, useNoteSearch } from '../components/NoteSearch';
import { formatLongDate } from '../lib/format';
import { useCategories } from '../state/categories';

const PAGE_SIZE = 20;

/** Days with entries, newest first, with date range and category filters. */
export function HistoryPage() {
  const { active, all } = useCategories();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [days, setDays] = useState<DaySummary[]>([]);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const search = useNoteSearch({ from, to, categoryId });

  const query = useCallback(
    (before?: string) =>
      api.history({
        from: isValidDate(from) ? from : undefined,
        to: isValidDate(to) ? to : undefined,
        categoryId: categoryId ? Number(categoryId) : undefined,
        before,
        limit: PAGE_SIZE,
      }),
    [from, to, categoryId],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    query()
      .then((res) => {
        if (cancelled) return;
        setDays(res.days);
        setNextBefore(res.nextBefore);
        setError(null);
      })
      .catch((err: Error) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [query]);

  const loadMore = async () => {
    if (!nextBefore) return;
    setLoading(true);
    try {
      const res = await query(nextBefore);
      setDays((d) => [...d, ...res.days]);
      setNextBefore(res.nextBefore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load more');
    } finally {
      setLoading(false);
    }
  };

  const filtered = from || to || categoryId;

  return (
    <div className="page history-page">
      <h1>History</h1>
      <NoteSearchBox search={search} />
      <form className="filters card" onSubmit={(e) => e.preventDefault()} aria-label="Filters">
        <label>
          <span>From</span>
          <input className="input" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          <span>To</span>
          <input className="input" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label>
          <span>Category</span>
          <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">All</option>
            {active.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {filtered && (
          <button
            type="button"
            className="button subtle"
            onClick={() => {
              setFrom('');
              setTo('');
              setCategoryId('');
            }}
          >
            Clear
          </button>
        )}
      </form>

      {search.active ? (
        <NoteSearchResults search={search} />
      ) : (
        <>
          {error && (
            <p className="banner error" role="alert">
              {error}
            </p>
          )}
          {!loading && days.length === 0 && !error && (
            <p className="empty">{filtered ? 'No days match these filters.' : 'No entries yet.'}</p>
          )}

          <ol className="history-list">
            {days.map((d) => (
              <li key={d.date}>
                <HistoryDay day={d} active={active} all={all} />
              </li>
            ))}
          </ol>
          {loading && <p className="loading">Loading…</p>}
          {nextBefore && !loading && (
            <button type="button" className="button subtle load-more" onClick={() => void loadMore()}>
              Load older days
            </button>
          )}
        </>
      )}
    </div>
  );
}

function HistoryDay({ day, active, all }: { day: DaySummary; active: Category[]; all: Category[] }) {
  const recorded = active.filter((c) => day.values[c.id] !== undefined);
  const ratings = recorded.filter((c) => c.kind === 'rating');
  // Yes/no properties are "no" unless marked yes: list only the yes ones.
  const booleans = recorded.filter((c) => c.kind === 'boolean' && day.values[c.id] === true);
  const texts = recorded.filter((c) => c.kind === 'text');
  const tagLists = recorded.filter((c) => c.kind === 'tags');
  return (
    <article className="card history-day">
      <header className="history-day-header">
        <h2>
          <Link to={`/day/${day.date}`}>{formatLongDate(day.date)}</Link>
        </h2>
        <Link to={`/day/${day.date}`} className="icon-button" aria-label={`Edit ${formatLongDate(day.date)}`}>
          <Icon name="mdi-pencil-outline" />
        </Link>
      </header>
      {(ratings.length > 0 || booleans.length > 0) && (
        <ul className="chips">
          {ratings.map((c) => {
            const v = Number(day.values[c.id]);
            return (
              <li key={c.id} className="chip rating-chip">
                <Icon name={c.icon} />
                {c.name}
                <strong
                  className="rating-badge"
                  style={{ background: ratingColor(v, c.minValue ?? 1, c.maxValue ?? 10) }}
                >
                  {v}
                </strong>
              </li>
            );
          })}
          {booleans.map((c) => {
            const yes = day.values[c.id] === true;
            return (
              <li key={c.id} className={`chip ${yes ? 'chip-yes' : 'chip-no'}`}>
                <Icon name={c.icon} />
                <span>{c.name}</span>
                <span className="visually-hidden">: {yes ? 'yes' : 'no'}</span>
                <span className={`mdi ${yes ? 'mdi-check' : 'mdi-close'}`} aria-hidden="true" />
              </li>
            );
          })}
        </ul>
      )}
      {tagLists.map((c) => {
        const chosen = new Set(day.values[c.id] as number[]);
        return (
          <div key={c.id} className="history-tags">
            <h3>
              <Icon name={c.icon} /> {c.name}
            </h3>
            <ul className="chips" aria-label={c.name}>
              {c.options
                .filter((o) => chosen.has(o.id))
                .map((o) => {
                  const color = tagColor(o.color);
                  return (
                    <li key={o.id} className="chip tag-chip-static">
                      {color && <span className="tag-dot" style={{ background: color }} aria-hidden="true" />}
                      {o.icon && <Icon name={o.icon} />}
                      {o.name}
                    </li>
                  );
                })}
            </ul>
          </div>
        );
      })}
      {texts.map((c) => (
        <div key={c.id} className="history-text">
          <h3>
            <Icon name={c.icon} /> {fieldTitle(c, all)}
          </h3>
          <p>{String(day.values[c.id])}</p>
        </div>
      ))}
    </article>
  );
}
