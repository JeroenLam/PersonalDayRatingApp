import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './Icon';

interface GroupCardProps {
  title: string;
  collapsed: boolean;
  onToggle: () => void;
  /** Where the "+" button goes, e.g. a new category in this group. */
  addHref?: string;
  /** Shown in the header when collapsed, e.g. "2 of 5 recorded". */
  summary?: string;
  /** Span the full width of the day page; the body then lays out in two columns. */
  wide?: boolean;
  children: ReactNode;
}

/** A titled, collapsible card holding a group of categories. */
export function GroupCard({ title, collapsed, onToggle, addHref, summary, wide, children }: GroupCardProps) {
  const titleId = useId();
  const bodyId = useId();
  return (
    <section
      className={`group-card card${collapsed ? ' collapsed' : ''}${wide ? ' wide' : ''}`}
      aria-labelledby={titleId}
    >
      <header className="group-header">
        <h2 id={titleId}>{title}</h2>
        {collapsed && summary && <span className="group-summary">{summary}</span>}
        {addHref && (
          <Link className="round-button" to={addHref} aria-label={`Add to ${title}`} title={`Add to ${title}`}>
            <Icon name="mdi-plus" />
          </Link>
        )}
        <button
          type="button"
          className="round-button"
          aria-expanded={!collapsed}
          aria-controls={bodyId}
          aria-label={collapsed ? `Expand ${title}` : `Collapse ${title}`}
          onClick={onToggle}
        >
          <Icon name={collapsed ? 'mdi-chevron-down' : 'mdi-chevron-up'} />
        </button>
      </header>
      <div id={bodyId} className="group-body" hidden={collapsed}>
        {children}
      </div>
    </section>
  );
}
