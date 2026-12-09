import { useEffect, useState } from 'react';
import type { BooleanCategoryStats, BooleanStatsBucket, BooleanStatsBucketUnit, BooleanStatsResponse } from '@shared/booleanStats';
import { api } from '../../api/client';
import { Icon } from '../../components/Icon';
import { formatAxisDate, formatShortDate } from '../../lib/format';
import { useCategories } from '../../state/categories';
import './BooleanStatsSection.css';

/** Whole percentage of yes days, or null when nothing was recorded. */
export function yesShare(yesDays: number, recordedDays: number): number | null {
  return recordedDays === 0 ? null : Math.round((yesDays / recordedDays) * 100);
}

export const plural = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;

/** "Week of 2 Mar" or "March 2026" (clipped buckets name their first day). */
export function bucketLabel(bucket: BooleanStatsBucket, unit: BooleanStatsBucketUnit): string {
  if (unit === 'week') return `Week of ${formatAxisDate(bucket.start)}`;
  const [y, m] = bucket.start.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1, 12));
}

/** Short axis text: "2 Mar" for weeks, "Mar" (or "Mar 2026" with the year) for months. */
function axisLabel(bucket: BooleanStatsBucket, unit: BooleanStatsBucketUnit, withYear: boolean): string {
  if (unit === 'week') return formatAxisDate(bucket.start);
  const [y, m] = bucket.start.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat(undefined, { month: 'short', ...(withYear ? { year: 'numeric' } : {}) }).format(
    new Date(y, m - 1, 1, 12),
  );
}

export function summaryText(stats: Pick<BooleanCategoryStats, 'yesDays' | 'recordedDays'>): string {
  const share = yesShare(stats.yesDays, stats.recordedDays);
  if (share === null) return 'Nothing recorded in this period';
  return `Yes on ${stats.yesDays} of ${plural(stats.recordedDays, 'day')}, ${share}%`;
}

interface ChartProps {
  name: string;
  stats: BooleanCategoryStats;
  unit: BooleanStatsBucketUnit;
}

/** Bars of yes days per week or month, over a faint bar of the recorded days. */
export function YesBarChart({ name, stats, unit }: ChartProps) {
  const { buckets } = stats;
  const scale = Math.max(1, ...buckets.map((b) => b.recordedDays));
  const first = buckets[0];
  const last = buckets[buckets.length - 1];
  const withYear = !!first && !!last && first.start.slice(0, 4) !== last.start.slice(0, 4);
  const per = unit === 'week' ? 'week' : 'month';
  return (
    <figure className="yes-chart">
      <div className="yes-bars" role="img" aria-label={`${name}: yes days per ${per}. ${summaryText(stats)}`}>
        {buckets.map((b) => (
          <div key={b.start} className="yes-bar" title={`${bucketLabel(b, unit)}: yes on ${b.yesDays} of ${plural(b.recordedDays, 'day')}`}>
            <div className="yes-bar-track" style={{ height: `${(b.recordedDays / scale) * 100}%` }}>
              {b.recordedDays > 0 && <span className="yes-bar-count">{b.yesDays}</span>}
              <div className="yes-bar-fill" style={{ height: `${b.recordedDays ? (b.yesDays / b.recordedDays) * 100 : 0}%` }} />
            </div>
          </div>
        ))}
      </div>
      {first && last && (
        <div className="yes-axis muted small" aria-hidden="true">
          <span>{axisLabel(first, unit, withYear)}</span>
          {last !== first && <span>{axisLabel(last, unit, withYear)}</span>}
        </div>
      )}
      <p className="yes-legend muted small" aria-hidden="true">
        <span className="yes-swatch yes-swatch-yes" /> Yes <span className="yes-swatch yes-swatch-recorded" /> Days recorded
      </p>
      <details className="trend-table">
        <summary>Show counts as a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">{unit === 'week' ? 'Week' : 'Month'}</th>
              <th scope="col">Yes</th>
              <th scope="col">Days recorded</th>
            </tr>
          </thead>
          <tbody>
            {buckets.map((b) => (
              <tr key={b.start}>
                <td>{unit === 'week' ? formatShortDate(b.start) : bucketLabel(b, unit)}</td>
                <td>{b.yesDays}</td>
                <td>{b.recordedDays}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/**
 * Trends section with one card per active yes/no property: how often it was
 * yes in the selected period and a bar per week or month. Only days with
 * something recorded count (a property without a value is "no" on them).
 */
export function BooleanStatsSection({ from, to }: { from: string; to: string }) {
  const { active } = useCategories();
  const booleans = active.filter((c) => c.kind === 'boolean');
  const key = booleans.map((c) => c.id).join(',');
  const [data, setData] = useState<BooleanStatsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    api
      .booleanStats(from, to)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Could not load yes/no statistics'));
    return () => {
      cancelled = true;
    };
  }, [key, from, to]);

  if (booleans.length === 0) return null;
  const current = data && data.from === from && data.to === to ? data : null;

  return (
    <section className="boolean-stats" aria-labelledby="boolean-stats-heading">
      <h2 id="boolean-stats-heading">Yes/no properties</h2>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}
      {booleans.map((c) => {
        const stats = current?.categories.find((s) => s.categoryId === c.id);
        const share = stats ? yesShare(stats.yesDays, stats.recordedDays) : null;
        return (
          <section key={c.id} className="card trend-card boolean-stat" aria-labelledby={`yes-stat-${c.id}`}>
            <h3 id={`yes-stat-${c.id}`}>
              <Icon name={c.icon} /> {c.name}
            </h3>
            {stats && current ? (
              <>
                <p className="yes-summary">
                  {share !== null && <strong>{share}%</strong>}{' '}
                  <span>
                    {share === null
                      ? 'Nothing recorded in this period'
                      : `Yes on ${stats.yesDays} of ${plural(stats.recordedDays, 'day')}`}
                  </span>
                </p>
                <YesBarChart name={c.name} stats={stats} unit={current.bucket} />
              </>
            ) : (
              <div className="yes-chart-placeholder" aria-busy="true" />
            )}
          </section>
        );
      })}
    </section>
  );
}
