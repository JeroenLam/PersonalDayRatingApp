import { addDays, diffDays } from '@shared/dates';
import { formatAxisDate, formatShortDate } from '../lib/format';
import { formatAverage, segments, type NumericPoint } from '../lib/trends';

const W = 700;
const H = 180;
const PAD = { top: 10, right: 12, bottom: 24, left: 30 };

interface Props {
  name: string;
  points: NumericPoint[];
  average: number | null;
  from: string;
  to: string;
  min: number;
  max: number;
}

/**
 * Static line chart for the printable report: no hover, fixed proportions,
 * and drawn in the text colour with a dashed average so it stays readable in
 * black and white. Days without a value break the line.
 */
export function ReportChart({ name, points, average, from, to, min, max }: Props) {
  const spanDays = diffDays(from, to);
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (date: string) => PAD.left + (spanDays === 0 ? plotW / 2 : (diffDays(from, date) / spanDays) * plotW);
  const y = (v: number) => PAD.top + (max === min ? plotH / 2 : (1 - (v - min) / (max - min)) * plotH);
  const runs = segments(points);
  const ticks = [...new Set([min, Math.round((min + max) / 2), max])];
  const xLabels = [from, addDays(from, Math.round(spanDays / 2)), to].filter((d, i, a) => a.indexOf(d) === i);
  const label =
    points.length === 0
      ? `${name}: no values from ${formatShortDate(from)} to ${formatShortDate(to)}`
      : `${name}: ${points.length} values from ${formatShortDate(from)} to ${formatShortDate(to)}, average ${formatAverage(average)}`;

  return (
    <svg className="report-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {ticks.map((t) => (
        <g key={t} className="report-chart-grid">
          <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
          <text x={PAD.left - 8} y={y(t)} dy="0.35em" textAnchor="end">
            {t}
          </text>
        </g>
      ))}
      {xLabels.map((d, i) => (
        <text
          key={d}
          className="report-chart-axis"
          x={x(d)}
          y={H - 6}
          textAnchor={xLabels.length === 1 ? 'middle' : i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle'}
        >
          {formatAxisDate(d, spanDays > 300)}
        </text>
      ))}
      {average !== null && (
        <line className="report-chart-average" x1={PAD.left} x2={W - PAD.right} y1={y(average)} y2={y(average)} />
      )}
      {runs.map((run) =>
        run.length > 1 ? (
          <polyline
            key={run[0]!.date}
            className="report-chart-line"
            points={run.map((p) => `${x(p.date)},${y(p.value)}`).join(' ')}
          />
        ) : null,
      )}
      {runs.flatMap((run) =>
        run
          .filter(() => spanDays <= 31 || run.length === 1)
          .map((p) => <circle key={p.date} className="report-chart-dot" cx={x(p.date)} cy={y(p.value)} r={3.5} />),
      )}
    </svg>
  );
}
