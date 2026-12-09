import { Link } from 'react-router-dom';
import type { RecordedValue } from '@shared/types';
import { dayHighlight, yearGrid, type CalendarMode } from '../lib/calendar';
import { formatLongDate, monthNames } from '../lib/format';
import { CalendarLegend } from './MonthCalendar';

interface YearCalendarProps {
  year: string;
  today: string;
  trackingStart: string | null;
  mode: CalendarMode;
  /** Value per date for the selected property; for "filled" any value marks the day. */
  values: Map<string, RecordedValue>;
}

/**
 * Year in Pixels: one small square per day, months as columns and days of the
 * month as rows. Each square links to that day's editor and uses the same
 * colours as the month calendar.
 */
export function YearCalendar({ year, today, trackingStart, mode, values }: YearCalendarProps) {
  const rows = yearGrid(year);
  const months = monthNames();
  return (
    <div className="calendar year-calendar">
      <div className="year-scroll">
        <table className="year-grid" aria-label={`Year in pixels ${year}`}>
          <thead>
            <tr>
              <td />
              {months.map((m) => (
                <th key={m.long} scope="col" abbr={m.long}>
                  {m.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}</th>
                {row.map((date, j) => {
                  if (!date) return <td key={j} className="year-none" />;
                  const h = dayHighlight(mode, date, values.get(date), today, trackingStart);
                  const inactive = date > today || (trackingStart !== null && date < trackingStart);
                  const classes = ['year-pixel'];
                  if (h.color) classes.push('marked');
                  if (inactive) classes.push('inactive');
                  if (date === today) classes.push('today');
                  return (
                    <td key={date}>
                      <Link
                        to={`/day/${date}`}
                        className={classes.join(' ')}
                        aria-label={`${formatLongDate(date)}, ${h.text}`}
                        title={`${formatLongDate(date)}: ${h.text}`}
                        style={h.color ? { background: h.color } : undefined}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <CalendarLegend mode={mode} />
    </div>
  );
}
