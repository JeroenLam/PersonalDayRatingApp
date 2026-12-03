import { Link } from 'react-router-dom';
import { ratingLegend, BOOLEAN_NO_COLOR, BOOLEAN_YES_COLOR } from '@shared/colors';
import type { RecordedValue } from '@shared/types';
import { dayHighlight, monthGrid, type CalendarMode } from '../lib/calendar';
import { formatLongDate, weekdayNames } from '../lib/format';

interface MonthCalendarProps {
  month: string;
  today: string;
  trackingStart: string | null;
  mode: CalendarMode;
  /** Value per date for the selected property; for "filled" any value marks the day. */
  values: Map<string, RecordedValue>;
}

/** Month grid; each date is a link to its editor with a coloured circle behind the number. */
export function MonthCalendar({ month, today, trackingStart, mode, values }: MonthCalendarProps) {
  const weeks = monthGrid(month);
  const names = weekdayNames();
  return (
    <div className="calendar">
      <table className="calendar-grid">
        <thead>
          <tr>
            {names.map((n) => (
              <th key={n} scope="col">
                {n}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, i) => (
            <tr key={i}>
              {week.map((date, j) => {
                if (!date) return <td key={j} />;
                const h = dayHighlight(mode, date, values.get(date), today, trackingStart);
                return (
                  <td key={date}>
                    <Link
                      to={`/day/${date}`}
                      className={`calendar-day${date === today ? ' today' : ''}${h.color ? ' marked' : ''}`}
                      aria-label={`${formatLongDate(date)}, ${h.text}`}
                      title={h.text}
                    >
                      <span className="calendar-circle" style={h.color ? { background: h.color } : undefined}>
                        {Number(date.slice(8))}
                      </span>
                    </Link>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <CalendarLegend mode={mode} />
    </div>
  );
}

function CalendarLegend({ mode }: { mode: CalendarMode }) {
  const items: { color: string | null; label: string }[] =
    mode.type === 'filled'
      ? [
          { color: BOOLEAN_YES_COLOR, label: 'Filled in' },
          { color: BOOLEAN_NO_COLOR, label: 'Missing' },
        ]
      : mode.type === 'boolean'
        ? [
            { color: BOOLEAN_YES_COLOR, label: 'Yes' },
            { color: BOOLEAN_NO_COLOR, label: 'No' },
            { color: null, label: 'Not recorded' },
          ]
        : [...ratingLegend(mode.min, mode.max).map((l) => ({ color: l.color, label: String(l.value) })), { color: null, label: 'Not recorded' }];
  return (
    <ul className="legend" aria-label="Legend">
      {items.map((item) => (
        <li key={item.label}>
          <span className="legend-swatch" style={item.color ? { background: item.color } : undefined} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
