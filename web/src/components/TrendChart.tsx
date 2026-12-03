import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { diffDays, addDays } from '@shared/dates';
import { formatAxisDate, formatShortDate } from '../lib/format';
import { formatAverage, mean, segments, type NumericPoint } from '../lib/trends';

const DEFAULT_WIDTH = 600;
const PAD = { top: 12, right: 12, bottom: 26, left: 30 };

interface Props {
  name: string;
  points: NumericPoint[];
  from: string;
  to: string;
  min: number;
  max: number;
}

/**
 * Line chart of one rating category. Days without a value break the line;
 * a lone value shows as a dot. Hover or tap shows the nearest day's value,
 * and a table view lists every value for screen readers.
 */
export function TrendChart({ name, points, from, to, min, max }: Props) {
  const titleId = useId();
  const [hover, setHover] = useState<number | null>(null);
  // Draw at the real pixel width so axis text keeps its size on small screens.
  const plotRef = useRef<HTMLDivElement>(null);
  const [W, setWidth] = useState(DEFAULT_WIDTH);
  useEffect(() => {
    const el = plotRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry!.contentRect.width);
      if (w > 0) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 480 ? 170 : 200;
  const spanDays = diffDays(from, to);
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (date: string) => PAD.left + (spanDays === 0 ? plotW / 2 : (diffDays(from, date) / spanDays) * plotW);
  const y = (v: number) => PAD.top + (max === min ? plotH / 2 : (1 - (v - min) / (max - min)) * plotH);

  const runs = useMemo(() => segments(points), [points]);
  const byDate = useMemo(() => new Map(points.map((p) => [p.date, p.value])), [points]);
  const avg = mean(points);
  const showAllDots = spanDays <= 31;
  const ticks = [min, Math.round((min + max) / 2), max];
  const xLabels = [from, addDays(from, Math.round(spanDays / 2)), to].filter((d, i, a) => a.indexOf(d) === i);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const day = Math.round(((px - PAD.left) / plotW) * spanDays);
    setHover(Math.max(0, Math.min(spanDays, day)));
  };
  const hoverDate = hover === null ? null : addDays(from, hover);
  const hoverValue = hoverDate ? byDate.get(hoverDate) : undefined;

  const summary =
    points.length === 0
      ? `${name}: no values from ${formatShortDate(from)} to ${formatShortDate(to)}`
      : `${name}: ${points.length} values from ${formatShortDate(from)} to ${formatShortDate(to)}, average ${formatAverage(avg)}`;

  return (
    <figure className="trend-chart">
      <div className="trend-chart-plot" ref={plotRef}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-labelledby={titleId}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
        >
          <title id={titleId}>{summary}</title>
          {ticks.map((t) => (
            <g key={t} className="trend-grid">
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
              <text x={PAD.left - 8} y={y(t)} dy="0.35em" textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {xLabels.map((d, i) => (
            <text
              key={d}
              className="trend-axis"
              x={x(d)}
              y={H - 6}
              textAnchor={xLabels.length === 1 ? 'middle' : i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle'}
            >
              {formatAxisDate(d, spanDays > 300)}
            </text>
          ))}
          {avg !== null && <line className="trend-average" x1={PAD.left} x2={W - PAD.right} y1={y(avg)} y2={y(avg)} />}
          {runs.map((run) =>
            run.length > 1 ? (
              <polyline
                key={run[0]!.date}
                className="trend-line"
                points={run.map((p) => `${x(p.date)},${y(p.value)}`).join(' ')}
              />
            ) : null,
          )}
          {runs.flatMap((run) =>
            run
              .filter(() => showAllDots || run.length === 1)
              .map((p) => <circle key={p.date} className="trend-dot" cx={x(p.date)} cy={y(p.value)} r={4} />),
          )}
          {hoverDate && (
            <g className="trend-hover" aria-hidden="true">
              <line x1={x(hoverDate)} x2={x(hoverDate)} y1={PAD.top} y2={PAD.top + plotH} />
              {hoverValue !== undefined && <circle cx={x(hoverDate)} cy={y(hoverValue)} r={6} />}
            </g>
          )}
        </svg>
        {hoverDate && (
          <div
            className="trend-tooltip"
            style={{ left: `${(x(hoverDate) / W) * 100}%` }}
            data-align={x(hoverDate) > W * 0.7 ? 'end' : x(hoverDate) < W * 0.3 ? 'start' : 'middle'}
          >
            <span className="muted">{formatShortDate(hoverDate)}</span> <strong>{hoverValue ?? 'no value'}</strong>
          </div>
        )}
      </div>
      <details className="trend-table">
        <summary>Show values as a table</summary>
        {points.length === 0 ? (
          <p className="muted">No values in this period.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">{name}</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.date}>
                  <td>{formatShortDate(p.date)}</td>
                  <td>{p.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </details>
    </figure>
  );
}
