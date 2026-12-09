import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { diffDays } from '@shared/dates';
import {
  PRINT_REPORT_MAX_DAYS,
  type PrintReportBoolean,
  type PrintReportRating,
  type PrintReportResponse,
  type PrintReportText,
} from '@shared/printReport';
import { api } from '../api/client';
import { Icon } from '../components/Icon';
import { ReportChart } from '../components/ReportChart';
import { formatAxisDate, formatLongDate } from '../lib/format';
import {
  formatReportNumber,
  inDisplayOrder,
  parseReportSettings,
  percent,
  REPORT_RANGE_OPTIONS,
  reportQuery,
  textEntriesByDay,
  type ReportSettings,
} from '../lib/printReport';
import { useToday } from '../lib/useToday';
import { useCategories } from '../state/categories';
import '../styles/print-report.css';

const dateText = (d: string) => formatAxisDate(d, true);

/**
 * A printable report of a chosen period for a doctor or therapist: rating
 * charts and averages, yes-day counts and optionally the text entries. The
 * browser prints it or saves it as PDF; print-report.css hides everything else.
 */
export function PrintReportPage() {
  const today = useToday();
  const { active } = useCategories();
  const [params, setParams] = useSearchParams();
  const settings = parseReportSettings(params, today);
  const { from, to, hidden, includeText } = settings;

  const [report, setReport] = useState<PrintReportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .printReport(from, to)
      .then((r) => {
        if (cancelled) return;
        setReport(r);
        setError(null);
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Could not load the report'));
    return () => {
      cancelled = true;
    };
  }, [from, to]);

  const update = (changes: Partial<ReportSettings>) =>
    setParams(reportQuery({ ...settings, ...changes }), { replace: true });
  const toggleCategory = (id: number, include: boolean) => {
    const next = new Set(hidden);
    if (include) next.delete(id);
    else next.add(id);
    update({ hidden: next });
  };

  const ordered = useMemo(
    () => (report ? inDisplayOrder(report.categories, active.map((c) => c.id)) : []),
    [report, active],
  );
  const loaded = report && report.from === from && report.to === to;
  const shown = ordered.filter((c) => !hidden.has(c.categoryId));
  const ratings = shown.filter((c): c is PrintReportRating => c.kind === 'rating');
  const booleans = shown.filter((c): c is PrintReportBoolean => c.kind === 'boolean');
  const texts = includeText ? shown.filter((c): c is PrintReportText => c.kind === 'text') : [];
  const textDays = textEntriesByDay(texts);
  const choosable = ordered.filter((c) => c.kind !== 'text');
  const textCategories = ordered.filter((c) => c.kind === 'text');

  return (
    <div className="page print-report">
      <div className="report-controls">
        <h1>Printable report</h1>
        <p className="muted">
          Choose a period and what to include, then print the report or save it as a PDF to share, for example with a
          doctor or therapist. It shows only your recorded data.
        </p>
        {error && (
          <p className="banner error" role="alert">
            {error}
          </p>
        )}
        <fieldset className="report-fieldset">
          <legend>Period</legend>
          <div className="segmented">
            {REPORT_RANGE_OPTIONS.map((o) => (
              <label key={o.value} className={settings.range === o.value ? 'selected' : ''}>
                <input
                  type="radio"
                  name="report-range"
                  value={o.value}
                  checked={settings.range === o.value}
                  onChange={() => update({ range: o.value })}
                />
                {o.label}
              </label>
            ))}
          </div>
          {settings.range === 'custom' && (
            <div className="report-custom">
              <label>
                From{' '}
                <input
                  type="date"
                  className="input"
                  value={from}
                  max={to}
                  onChange={(e) => e.target.value && update({ from: e.target.value })}
                />
              </label>
              <label>
                To{' '}
                <input
                  type="date"
                  className="input"
                  value={to}
                  min={from}
                  onChange={(e) => e.target.value && update({ to: e.target.value })}
                />
              </label>
              <p className="muted small">At most {Math.floor(PRINT_REPORT_MAX_DAYS / 366)} years.</p>
            </div>
          )}
        </fieldset>

        <fieldset className="report-fieldset">
          <legend>Categories</legend>
          <div className="report-checks">
            {choosable.map((c) => (
              <label key={c.categoryId} className="check-row">
                <input
                  type="checkbox"
                  checked={!hidden.has(c.categoryId)}
                  onChange={(e) => toggleCategory(c.categoryId, e.target.checked)}
                />
                <Icon name={c.icon} /> {c.name}
              </label>
            ))}
          </div>
        </fieldset>

        {textCategories.length > 0 && (
          <fieldset className="report-fieldset">
            <legend>Text entries</legend>
            <label className="check-row">
              <input
                type="checkbox"
                checked={includeText}
                onChange={(e) => update({ includeText: e.target.checked })}
              />
              Include text entries
            </label>
            {includeText && (
              <div className="report-checks">
                {textCategories.map((c) => (
                  <label key={c.categoryId} className="check-row">
                    <input
                      type="checkbox"
                      checked={!hidden.has(c.categoryId)}
                      onChange={(e) => toggleCategory(c.categoryId, e.target.checked)}
                    />
                    <Icon name={c.icon} /> {c.name}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        )}

        <div className="button-row">
          <button type="button" className="button" onClick={() => window.print()} disabled={!loaded}>
            <Icon name="mdi-printer-outline" /> Print / save as PDF
          </button>
        </div>
        <p className="muted small">In the print dialog, choose “Save as PDF” as the printer to get a file.</p>
      </div>

      {!loaded ? (
        <div className="report-sheet card" aria-busy="true" />
      ) : (
        <article className="report-sheet card" aria-labelledby="report-title">
          <header className="report-header">
            <h2 id="report-title">Diary report</h2>
            <p>
              <strong>
                {dateText(from)} – {dateText(to)}
              </strong>{' '}
              ({diffDays(from, to) + 1} {diffDays(from, to) === 0 ? 'day' : 'days'})
            </p>
            <p>
              Days with entries: {report.recordedDays} of {report.periodDays}
            </p>
            <p className="muted small">Created on {formatLongDate(today)}</p>
          </header>

          {ratings.length === 0 && booleans.length === 0 && texts.length === 0 && (
            <p className="muted">Nothing selected. Choose at least one category.</p>
          )}

          {ratings.length > 0 && (
            <section className="report-section" aria-labelledby="report-ratings">
              <h3 id="report-ratings">Ratings</h3>
              <div className="report-table-wrap" tabIndex={0} role="region" aria-label="Ratings table">
                <table className="report-table">
                  <thead>
                    <tr>
                      <th scope="col">Category</th>
                      <th scope="col">Average</th>
                      <th scope="col">Lowest</th>
                      <th scope="col">Highest</th>
                      <th scope="col">Days recorded</th>
                      <th scope="col">Scale</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ratings.map((c) => (
                      <tr key={c.categoryId}>
                        <th scope="row">{c.name}</th>
                        <td>{formatReportNumber(c.average)}</td>
                        <td>{formatReportNumber(c.lowest)}</td>
                        <td>{formatReportNumber(c.highest)}</td>
                        <td>{c.count}</td>
                        <td>
                          {c.minValue}–{c.maxValue}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {ratings.map((c) => (
                <figure key={c.categoryId} className="report-figure">
                  <figcaption>
                    <strong>{c.name}</strong>{' '}
                    <span className="muted small">
                      per day; dashed line: average {formatReportNumber(c.average)}
                    </span>
                  </figcaption>
                  <ReportChart
                    name={c.name}
                    points={c.points}
                    average={c.average}
                    from={from}
                    to={to}
                    min={c.minValue}
                    max={c.maxValue}
                  />
                </figure>
              ))}
            </section>
          )}

          {booleans.length > 0 && (
            <section className="report-section" aria-labelledby="report-booleans">
              <h3 id="report-booleans">Yes/no</h3>
              <p className="report-note muted small">
                Counted over the days with entries; a day not marked yes counts as no.
              </p>
              <div className="report-table-wrap" tabIndex={0} role="region" aria-label="Yes/no table">
                <table className="report-table">
                  <thead>
                    <tr>
                      <th scope="col">Category</th>
                      <th scope="col">Yes days</th>
                      <th scope="col">No days</th>
                      <th scope="col">Yes share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {booleans.map((c) => {
                      const share = percent(c.yesDays, c.yesDays + c.noDays);
                      return (
                        <tr key={c.categoryId}>
                          <th scope="row">{c.name}</th>
                          <td>{c.yesDays}</td>
                          <td>{c.noDays}</td>
                          <td>{share === null ? '–' : `${share}%`}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {texts.length > 0 && (
            <section className="report-section report-texts" aria-labelledby="report-texts">
              <h3 id="report-texts">Text entries</h3>
              {textDays.length === 0 ? (
                <p className="muted">No text entries in this period.</p>
              ) : (
                textDays.map((day) => (
                  <div key={day.date} className="report-day">
                    <h4>{formatLongDate(day.date)}</h4>
                    <dl>
                      {day.entries.map((e) => (
                        <div key={e.categoryId}>
                          <dt>{e.name}</dt>
                          <dd>{e.text}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))
              )}
            </section>
          )}

          <p className="report-footnote muted small">
            This report lists recorded data only. It contains no interpretation or advice.
          </p>
        </article>
      )}
    </div>
  );
}
