import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icon';

/** Downloads of all diary data. Plain links: the browser sends the session cookie. */
export function DataSection() {
  return (
    <section className="settings-section" aria-labelledby="data-heading">
      <h2 id="data-heading">Your data</h2>
      <div className="card export-card">
        <p className="muted">
          Download everything you have recorded. The export contains no password. For a full backup of the database,
          see the README.
        </p>
        <div className="button-row">
          <a className="button" href="/api/export.csv" download>
            <Icon name="mdi-file-delimited-outline" /> Export CSV
          </a>
          <a className="button subtle" href="/api/export.json" download>
            <Icon name="mdi-code-json" /> Export JSON
          </a>
          <Link className="button subtle" to="/print">
            <Icon name="mdi-printer-outline" /> Printable report
          </Link>
        </div>
        <p className="muted small">
          CSV opens in a spreadsheet: one row per day, one column per category. JSON contains your categories, groups
          and settings too. The printable report shows a chosen period on paper or as a PDF, for example for a doctor
          or therapist.
        </p>
      </div>
    </section>
  );
}
