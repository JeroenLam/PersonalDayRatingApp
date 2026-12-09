import { useEffect, useState } from 'react';
import type { WeekdayAverage, WeekdayAveragesResponse } from '@shared/reports';
import type { Category } from '@shared/types';
import { api } from '../../api/client';
import { Icon } from '../../components/Icon';
import { weekdayNames } from '../../lib/format';
import { longWeekdayNames } from '../../lib/reports';
import { formatAverage } from '../../lib/trends';

interface Props {
  from: string;
  to: string;
  ratings: Category[];
}

/** Average of each rating per weekday in the selected range, as bar charts (FR-H6). */
export function WeekdaySection({ from, to, ratings }: Props) {
  const [data, setData] = useState<WeekdayAveragesResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ratingKey = ratings.map((c) => c.id).join(',');

  useEffect(() => {
    let cancelled = false;
    api
      .weekdayAverages(from, to)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Could not load weekday averages'));
    return () => {
      cancelled = true;
    };
  }, [from, to, ratingKey]);

  if (ratings.length === 0) return null;
  const current = data && data.from === from && data.to === to ? data : null;

  return (
    <section className="card weekday-section" aria-labelledby="weekday-heading">
      <h2 id="weekday-heading">
        <Icon name="mdi-calendar-week" /> Averages by weekday
      </h2>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}
      {!current && !error && <div className="trend-chart-placeholder" aria-busy="true" />}
      {current &&
        ratings.map((c) => {
          const weekdays = current.categories.find((a) => a.categoryId === c.id)?.weekdays;
          if (!weekdays) return null;
          return <WeekdayChart key={c.id} category={c} weekdays={weekdays} />;
        })}
    </section>
  );
}

export function WeekdayChart({ category, weekdays }: { category: Category; weekdays: WeekdayAverage[] }) {
  const short = weekdayNames();
  const long = longWeekdayNames();
  const min = category.minValue ?? 1;
  const max = category.maxValue ?? 10;
  const withValues = weekdays.filter((w) => w.average !== null);
  const best = withValues.reduce<WeekdayAverage | null>((b, w) => (!b || w.average! > b.average! ? w : b), null);
  const worst = withValues.reduce<WeekdayAverage | null>((b, w) => (!b || w.average! < b.average! ? w : b), null);
  const height = (avg: number) => 4 + 96 * (max === min ? 1 : Math.min(1, Math.max(0, (avg - min) / (max - min))));
  const headingId = `weekday-${category.id}`;

  return (
    <div className="weekday-chart">
      <h3 id={headingId}>
        <Icon name={category.icon} /> {category.name}
      </h3>
      {withValues.length === 0 ? (
        <p className="muted">No values in this period.</p>
      ) : (
        <>
          <ol className="weekday-bars" aria-labelledby={headingId}>
            {weekdays.map((w) => (
              <li key={w.weekday} className={best && w.weekday === best.weekday && withValues.length > 1 ? 'best' : undefined}>
                <span className="weekday-value" aria-hidden="true">
                  {formatAverage(w.average)}
                </span>
                <span className="weekday-track" aria-hidden="true">
                  {w.average !== null && <span className="weekday-fill" style={{ height: `${height(w.average)}%` }} />}
                </span>
                <span className="weekday-name" aria-hidden="true">
                  {short[w.weekday]}
                </span>
                <span className="visually-hidden">
                  {w.average === null
                    ? `${long[w.weekday]}: no values`
                    : `${long[w.weekday]}: average ${formatAverage(w.average)} over ${w.count} ${w.count === 1 ? 'day' : 'days'}`}
                </span>
              </li>
            ))}
          </ol>
          {best && worst && best.weekday !== worst.weekday && (
            <p className="muted small weekday-note">
              Highest on {long[best.weekday]} ({formatAverage(best.average)}), lowest on {long[worst.weekday]} (
              {formatAverage(worst.average)}).
            </p>
          )}
        </>
      )}
    </div>
  );
}
