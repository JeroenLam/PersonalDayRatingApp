import { useId } from 'react';
import type { Category, EntryValue, Reflection } from '@shared/types';
import { fieldTitle } from '@shared/validation';
import { formatShortDate } from '../lib/format';
import { Icon } from './Icon';
import { BooleanInput, RatingInput, TextInput } from './inputs';
import { useFieldSaver, type SaveStatus } from './useFieldSaver';

interface CategoryFieldProps {
  category: Category;
  all: Category[];
  date: string;
  initial: EntryValue;
  reflection?: Reflection;
  onSaved?: () => void;
}

const STATUS_TEXT: Record<SaveStatus, string> = {
  idle: '',
  pending: 'Editing…',
  saving: 'Saving…',
  saved: 'Saved',
  error: 'Not saved',
};

/** One category's input for a day, with its icon, title and save status. */
export function CategoryField({ category, all, date, initial, reflection, onSaved }: CategoryFieldProps) {
  const titleId = useId();
  const { value, status, error, change, flush, retry } = useFieldSaver(date, category.id, initial, onSaved);
  const title = fieldTitle(category, all);
  const source = category.reflectsCategoryId ? all.find((c) => c.id === category.reflectsCategoryId) : undefined;

  return (
    <section className={`field card kind-${category.kind}`} aria-labelledby={titleId}>
      <header className="field-header">
        <Icon name={category.icon} className="field-icon" />
        <h2 id={titleId} className="field-title">
          {title}
        </h2>
        <span className={`save-status ${status}`} role="status" aria-live="polite">
          {STATUS_TEXT[status]}
        </span>
      </header>

      {reflection && (
        <div className="reflection-source">
          <div className="reflection-label">
            {source?.name ?? 'Linked field'} · {formatShortDate(reflection.date)}
          </div>
          {reflection.value ? (
            <p className="reflection-text">{reflection.value}</p>
          ) : (
            <p className="reflection-empty">Nothing recorded for {formatShortDate(reflection.date)}</p>
          )}
        </div>
      )}

      {category.kind === 'rating' && (
        <RatingInput
          labelledBy={titleId}
          value={typeof value === 'number' ? value : null}
          min={category.minValue ?? 1}
          max={category.maxValue ?? 10}
          onChange={(v) => change(v)}
        />
      )}
      {category.kind === 'boolean' && (
        <BooleanInput labelledBy={titleId} value={typeof value === 'boolean' ? value : null} onChange={(v) => change(v)} />
      )}
      {category.kind === 'text' && (
        <TextInput
          labelledBy={titleId}
          value={typeof value === 'string' ? value : ''}
          placeholder={category.placeholder}
          onChange={(v) => change(v, true)}
          onBlur={flush}
        />
      )}

      {status === 'error' && (
        <p className="field-error" role="alert">
          {error}{' '}
          <button type="button" className="link-button" onClick={retry}>
            Try again
          </button>
        </p>
      )}
    </section>
  );
}
