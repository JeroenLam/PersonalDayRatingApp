import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { InsightsResponse, PropertyInsight, RatingInsight } from '@shared/insights';
import { api } from '../../api/client';
import {
  INSIGHT_PERIODS,
  insightLists,
  insightRange,
  isInsightPeriod,
  propertyDetail,
  propertyLabel,
  propertySentence,
  ratingDetail,
  ratingSentence,
  type InsightPeriod,
} from '../../lib/insights';
import { useToday } from '../../lib/useToday';
import { useCategories } from '../../state/categories';

/**
 * Which yes/no properties and ratings go together (FR-H13–FR-H16). The period
 * is kept in the `insights` search parameter, separate from the chart range.
 */
export function InsightsSection() {
  const today = useToday();
  const { active } = useCategories();
  const [params, setParams] = useSearchParams();
  const raw = params.get('insights');
  const period: InsightPeriod = isInsightPeriod(raw) ? raw : '90';
  const { from, to } = insightRange(period, today);
  const [data, setData] = useState<InsightsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const categoryKey = active.map((c) => `${c.id}:${c.kind}`).join(',');

  useEffect(() => {
    let cancelled = false;
    api
      .insights(from, to)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError(null);
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Could not load insights'));
    return () => {
      cancelled = true;
    };
  }, [from, to, categoryKey]);

  const names = new Map(active.map((c) => [c.id, c.name]));
  if (!active.some((c) => c.kind === 'rating')) return null;

  const setPeriod = (value: InsightPeriod) => {
    const next = new URLSearchParams(params);
    next.set('insights', value);
    setParams(next, { replace: true });
  };

  const current = data && data.from === from && data.to === to ? data : null;
  const lists = current ? insightLists(current) : null;
  const known = (p: PropertyInsight) => names.has(p.ratingId) && names.has(p.propertyId);
  const knownPair = (r: RatingInsight) => names.has(r.aId) && names.has(r.bId);
  // Uncertain pairs get a neutral label instead of a finding.
  const property = (p: PropertyInsight, uncertain = false) => {
    const [r, q] = [names.get(p.ratingId)!, names.get(p.propertyId)!];
    return (
      <li key={`${p.ratingId}-${p.propertyId}`}>
        <span>{uncertain ? propertyLabel(r, q) : propertySentence(p, r, q)}</span>
        <span className="muted small">{propertyDetail(p)}</span>
      </li>
    );
  };
  const rating = (r: RatingInsight, uncertain = false) => {
    const [a, b] = [names.get(r.aId)!, names.get(r.bId)!];
    return (
      <li key={`${r.aId}-${r.bId}`}>
        <span>{uncertain ? `${a} and ${b}` : ratingSentence(r, a, b)}</span>
        <span className="muted small">{ratingDetail(r)}</span>
      </li>
    );
  };
  const uncertain = lists
    ? [...lists.uncertainProperties.filter(known), ...lists.uncertainRatings.filter(knownPair)]
    : [];

  return (
    <section className="card insights-card" aria-labelledby="insights-title" aria-busy={!current && !error}>
      <h2 id="insights-title">Insights</h2>
      <p className="muted small insights-note">
        Which ratings and yes/no properties tend to go together in your entries. Going together does not mean one
        causes the other; these are plain averages of what you recorded, not a medical interpretation. Properties
        never or always marked yes in the period are not compared.
      </p>
      <fieldset className="insights-period">
        <legend className="visually-hidden">Insights period</legend>
        <div className="segmented">
          {INSIGHT_PERIODS.map((o) => (
            <label key={o.value} className={period === o.value ? 'selected' : ''}>
              <input
                type="radio"
                name="insights-period"
                value={o.value}
                checked={period === o.value}
                onChange={() => setPeriod(o.value)}
              />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}
      {current && lists && (
        <>
          {current.days === 0 ? (
            <p className="muted">Nothing recorded in this period.</p>
          ) : (
            <>
              <InsightList title="Higher ratings" empty="No property goes with clearly higher ratings yet.">
                {lists.higher.filter(known).map((p) => property(p))}
              </InsightList>
              <InsightList title="Lower ratings" empty="No property goes with clearly lower ratings yet.">
                {lists.lower.filter(known).map((p) => property(p))}
              </InsightList>
              {current.ratings.length > 0 && (
                <InsightList title="Ratings that move together" empty="No pair of ratings moves together clearly yet.">
                  {lists.together.filter(knownPair).map((r) => rating(r))}
                </InsightList>
              )}
            </>
          )}
          {uncertain.length > 0 && (
            <details className="insights-uncertain">
              <summary>
                {uncertain.length} {uncertain.length === 1 ? 'pair is' : 'pairs are'} left out: fewer than{' '}
                {current.minDays} days on either side, so the result is uncertain
              </summary>
              <ul className="insights-list">
                {uncertain.map((u) => ('propertyId' in u ? property(u, true) : rating(u, true)))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}

function InsightList({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  const id = `insights-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  return (
    <div className="insights-group">
      <h3 id={id}>{title}</h3>
      {children.length ? (
        <ul className="insights-list" aria-labelledby={id}>
          {children}
        </ul>
      ) : (
        <p className="muted small">{empty}</p>
      )}
    </div>
  );
}
