import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { periodRange, shiftPeriod, type PeriodReportResponse, type ReportDay } from '@shared/reports';
import type { Category } from '@shared/types';
import { api } from '../api/client';
import { Icon } from '../components/Icon';
import { formatLongDate, formatShortDate } from '../lib/format';
import { formatPeriod, hasNextPeriod, percent, PERIOD_OPTIONS, reportSelection } from '../lib/reports';
import { formatAverage } from '../lib/trends';
import { useToday } from '../lib/useToday';
import { useCategories } from '../state/categories';

/** Week, month or year report: averages, yes counts, days filled in, best and worst day (FR-H10, FR-H11). */
export function ReportsPage() {
  const today = useToday();
  const { active } = useCategories();
  const [params, setParams] = useSearchParams();
  const { period, date } = reportSelection({ period: params.get('period'), date: params.get('date') }, today);
  const noun = PERIOD_OPTIONS.find((o) => o.value === period)!.noun;
  const isCurrent = periodRange(period, today).from === date;
  const canGoNext = hasNextPeriod(period, date, today);

  const [report, setReport] = useState<PeriodReportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const categoryKey = active.map((c) => `${c.id}:${c.kind}`).join(',');

  useEffect(() => {
    let cancelled = false;
    api
      .periodReport(period, date, today)
      .then((r) => {
        if (cancelled) return;
        setReport(r);
        setError(null);
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Could not load the report'));
    return () => {
      cancelled = true;
    };
  }, [period, date, today, categoryKey]);

  const select = (changes: { period?: string; date?: string }) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) next.set(k, v);
    setParams(next, { replace: true });
  };

  const current = report && report.period === period && report.from === date ? report : null;
  const byId = new Map(active.map((c) => [c.id, c]));

  return (
    <div className="page reports-page">
      <div className="page-header">
        <Link to="/trends" className="icon-button" aria-label="Back to trends">
          <Icon name="mdi-arrow-left" />
        </Link>
        <h1 style={{ flex: 1 }}>Reports</h1>
      </div>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}

      <fieldset className="trend-filters">
        <legend className="visually-hidden">Report period</legend>
        <div className="segmented">
          {PERIOD_OPTIONS.map((o) => (
            <label key={o.value} className={period === o.value ? 'selected' : ''}>
              <input
                type="radio"
                name="period"
                value={o.value}
                checked={period === o.value}
                // From the current period go to the current week/month/year, else to the one the shown period starts in.
                onChange={() => select({ period: o.value, date: periodRange(o.value, isCurrent ? today : date).from })}
              />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="report-nav">
        <button
          type="button"
          className="icon-button"
          aria-label={`Previous ${noun}`}
          onClick={() => select({ date: shiftPeriod(period, date, -1) })}
        >
          <Icon name="mdi-chevron-left" />
        </button>
        <h2 id="report-heading" aria-live="polite">
          {formatPeriod(period, date)}
        </h2>
        <button
          type="button"
          className="icon-button"
          aria-label={`Next ${noun}`}
          disabled={!canGoNext}
          onClick={() => select({ date: shiftPeriod(period, date, 1) })}
        >
          <Icon name="mdi-chevron-right" />
        </button>
      </div>
      {!isCurrent && (
        <p className="report-today">
          <button type="button" className="link-button" onClick={() => select({ date: periodRange(period, today).from })}>
            Go to this {noun}
          </button>
        </p>
      )}

      {!current && !error && <p className="loading">Loading…</p>}
      {current && <ReportBody report={current} byId={byId} noun={noun} />}
    </div>
  );
}

function ReportBody({ report, byId, noun }: { report: PeriodReportResponse; byId: Map<number, Category>; noun: string }) {
  const filledPercent = percent(report.filledDays, report.countedDays);
  const ratings = report.ratings.filter((r) => byId.has(r.categoryId));
  const properties = report.properties.filter((p) => byId.has(p.categoryId));

  return (
    <>
      <section className="card report-card" aria-labelledby="report-filled">
        <h3 id="report-filled">Days filled in</h3>
        {report.countedDays === 0 ? (
          <p className="muted">This {noun} has not started yet.</p>
        ) : (
          <>
            <p>
              <strong className="report-figure">{report.filledDays}</strong> of {report.countedDays}{' '}
              {report.countedDays === 1 ? 'day' : 'days'}
              {filledPercent !== null && <span className="muted"> ({filledPercent}%)</span>}
            </p>
            <div className="progress" aria-hidden="true">
              <div className="progress-bar" style={{ width: `${Math.min(100, filledPercent ?? 0)}%` }} />
            </div>
          </>
        )}
      </section>

      {ratings.length > 0 && (
        <section className="card report-card" aria-labelledby="report-ratings">
          <h3 id="report-ratings">Ratings</h3>
          {ratings.map((r) => {
            const c = byId.get(r.categoryId)!;
            return (
              <div key={r.categoryId} className="report-rating" role="group" aria-label={c.name}>
                <h4>
                  <Icon name={c.icon} /> {c.name}
                </h4>
                <dl className="trend-averages">
                  <div>
                    <dt>Average</dt>
                    <dd>
                      <strong>{formatAverage(r.average)}</strong>{' '}
                      <span className="muted small">
                        {r.count} {r.count === 1 ? 'day' : 'days'}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt>Highest</dt>
                    <dd>
                      <strong>{r.highest?.value ?? '–'}</strong>{' '}
                      {r.highest && <span className="muted small">{formatShortDate(r.highest.date)}</span>}
                    </dd>
                  </div>
                  <div>
                    <dt>Lowest</dt>
                    <dd>
                      <strong>{r.lowest?.value ?? '–'}</strong>{' '}
                      {r.lowest && <span className="muted small">{formatShortDate(r.lowest.date)}</span>}
                    </dd>
                  </div>
                </dl>
              </div>
            );
          })}
        </section>
      )}

      {report.bestDay && report.worstDay && (
        <section className="card report-card" aria-labelledby="report-days">
          <h3 id="report-days">Best and worst day</h3>
          <ul className="report-days">
            <DayItem label="Best day" icon="mdi-arrow-up-bold-circle-outline" day={report.bestDay} byId={byId} />
            {report.worstDay.date !== report.bestDay.date && (
              <DayItem label="Worst day" icon="mdi-arrow-down-bold-circle-outline" day={report.worstDay} byId={byId} />
            )}
          </ul>
          {ratings.length > 1 && (
            <p className="muted small">Based on the average of all ratings, each relative to its own scale.</p>
          )}
        </section>
      )}

      {properties.length > 0 && (
        <section className="card report-card" aria-labelledby="report-properties">
          <h3 id="report-properties">Yes/no properties</h3>
          {report.filledDays === 0 ? (
            <p className="muted">Nothing recorded in this {noun}.</p>
          ) : (
            <ul className="report-properties">
              {properties.map((p) => {
                const c = byId.get(p.categoryId)!;
                const share = percent(p.yesCount, report.filledDays) ?? 0;
                return (
                  <li key={p.categoryId}>
                    <span className="report-property-name">
                      <Icon name={c.icon} /> {c.name}
                    </span>
                    <span className="report-property-count">
                      <strong>{p.yesCount}</strong> of {report.filledDays} {report.filledDays === 1 ? 'day' : 'days'}
                      <span className="muted"> ({share}%)</span>
                    </span>
                    <span className="report-property-bar" aria-hidden="true">
                      <span style={{ width: `${Math.min(100, share)}%` }} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

function DayItem({ label, icon, day, byId }: { label: string; icon: string; day: ReportDay; byId: Map<number, Category> }) {
  const values = Object.entries(day.values)
    .filter(([id]) => byId.has(Number(id)))
    .map(([id, value]) => `${byId.get(Number(id))!.name} ${value}`)
    .join(' · ');
  return (
    <li>
      <Icon name={icon} />
      <span>
        <span className="muted small">{label}</span>{' '}
        <Link to={`/day/${day.date}`}>{formatLongDate(day.date)}</Link>
        <br />
        <span className="small">{values}</span>
      </span>
    </li>
  );
}
