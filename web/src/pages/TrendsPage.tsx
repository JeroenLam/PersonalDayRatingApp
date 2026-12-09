import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { StatsResponse, ValuesResponse } from '@shared/types';
import { api } from '../api/client';
import { Icon } from '../components/Icon';
import { TrendChart } from '../components/TrendChart';
import { formatAverage, numericPoints, rangeDates, RANGE_OPTIONS, type TrendRange } from '../lib/trends';
import { useToday } from '../lib/useToday';
import { useCategories } from '../state/categories';
import { BooleanStatsSection } from './trends/BooleanStatsSection';
import { WeekdaySection } from './trends/WeekdaySection';
import { InsightsSection } from './trends/InsightsSection';

const PERIOD_LABEL: Record<number, string> = { 7: '7 days', 30: '30 days', 365: '1 year' };

export function TrendsPage() {
  const today = useToday();
  const { active, loading } = useCategories();
  const [params, setParams] = useSearchParams();
  const range = (RANGE_OPTIONS.some((o) => o.value === params.get('range')) ? params.get('range') : '30') as TrendRange;
  const { from, to } = rangeDates(range, today, { from: params.get('from'), to: params.get('to') });
  const ratings = active.filter((c) => c.kind === 'rating');

  const [series, setSeries] = useState<Map<number, ValuesResponse>>(new Map());
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ratingKey = ratings.map((c) => c.id).join(',');

  useEffect(() => {
    let cancelled = false;
    api
      .stats(today)
      .then((s) => !cancelled && setStats(s))
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Could not load averages'));
    return () => {
      cancelled = true;
    };
  }, [today, ratingKey]);

  useEffect(() => {
    let cancelled = false;
    const ids = ratingKey ? ratingKey.split(',').map(Number) : [];
    Promise.all(ids.map((id) => api.values(id, from, to)))
      .then((list) => {
        if (cancelled) return;
        setSeries(new Map(list.map((v) => [v.categoryId, v])));
        setError(null);
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Could not load values'));
    return () => {
      cancelled = true;
    };
  }, [ratingKey, from, to]);

  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) next.set(k, v);
    setParams(next, { replace: true });
  };

  return (
    <div className="page trends-page">
      <div className="page-header">
        <h1>Trends</h1>
        <Link className="button subtle" to="/reports">
          <Icon name="mdi-file-chart-outline" /> Reports
        </Link>
      </div>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}
      <fieldset className="trend-filters">
        <legend className="visually-hidden">Period</legend>
        <div className="segmented">
          {RANGE_OPTIONS.map((o) => (
            <label key={o.value} className={range === o.value ? 'selected' : ''}>
              <input
                type="radio"
                name="range"
                value={o.value}
                checked={range === o.value}
                onChange={() => update(o.value === 'custom' ? { range: o.value, from, to } : { range: o.value })}
              />
              {o.label}
            </label>
          ))}
        </div>
        {range === 'custom' && (
          <div className="trend-custom">
            <label>
              From{' '}
              <input type="date" className="input" value={from} max={to} onChange={(e) => e.target.value && update({ from: e.target.value })} />
            </label>
            <label>
              To{' '}
              <input type="date" className="input" value={to} min={from} onChange={(e) => e.target.value && update({ to: e.target.value })} />
            </label>
          </div>
        )}
      </fieldset>

      {!loading && ratings.length === 0 && (
        <p className="muted">
          No rating categories yet. <Link to="/settings/categories/new?kind=rating">Add one</Link> to see trends.
        </p>
      )}

      {ratings.map((c) => {
        const values = series.get(c.id);
        const periods = stats?.averages.find((a) => a.categoryId === c.id)?.periods ?? [];
        return (
          <section key={c.id} className="card trend-card" aria-labelledby={`trend-${c.id}`}>
            <h2 id={`trend-${c.id}`}>
              <Icon name={c.icon} /> {c.name}
            </h2>
            <dl className="trend-averages">
              {periods.map((p) => (
                <div key={p.days}>
                  <dt>Average {PERIOD_LABEL[p.days] ?? `${p.days} days`}</dt>
                  <dd>
                    <strong>{formatAverage(p.average)}</strong>{' '}
                    <span className="muted small">
                      {p.count} {p.count === 1 ? 'day' : 'days'}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
            {values && values.from === from && values.to === to ? (
              <TrendChart
                name={c.name}
                points={numericPoints(values.points)}
                from={from}
                to={to}
                min={c.minValue ?? 1}
                max={c.maxValue ?? 10}
              />
            ) : (
              <div className="trend-chart-placeholder" aria-busy="true" />
            )}
          </section>
        );
      })}

      <BooleanStatsSection from={from} to={to} />
      <WeekdaySection from={from} to={to} ratings={ratings} />
      <InsightsSection />
      <p>
        <Link className="button subtle" to="/print">
          <Icon name="mdi-printer-outline" /> Printable report
        </Link>
      </p>
    </div>
  );
}
