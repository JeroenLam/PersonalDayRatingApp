import { useId } from 'react';
import type { Category, EntryValue, Reflection } from '@shared/types';
import { fieldTitle } from '@shared/fields';
import { api } from '../api/client';
import { formatShortDate } from '../lib/format';
import { useOptionalCategories } from '../state/categories';
import { Icon } from './Icon';
import { RatingInput, TextInput } from './inputs';
import { TagInput } from './TagInput';
import { useFieldSaver, type SaveStatus } from './useFieldSaver';

interface CategoryFieldProps {
  category: Category;
  all: Category[];
  date: string;
  initial: EntryValue;
  reflection?: Reflection;
  onSaved?: (value: EntryValue) => void;
  /** Render without card chrome, e.g. inside a group card. */
  plain?: boolean;
}

const STATUS_TEXT: Record<SaveStatus, string> = {
  idle: '',
  pending: 'Editing…',
  saving: 'Saving…',
  saved: 'Saved',
  error: 'Not saved',
};

/** A rating, text or tag list input for a day, with its icon, title and save status. Yes/no properties use BooleanToggle. */
export function CategoryField({ category, all, date, initial, reflection, onSaved, plain }: CategoryFieldProps) {
  const titleId = useId();
  const { value, status, error, change, flush, retry } = useFieldSaver(date, category.id, initial, onSaved);
  const title = fieldTitle(category, all);
  const reloadCategories = useOptionalCategories()?.reload;
  const source = category.reflectsCategoryId ? all.find((c) => c.id === category.reflectsCategoryId) : undefined;

  return (
    <section
      className={`field ${plain ? 'plain' : 'card'} kind-${category.kind}${category.fullWidth ? ' wide' : ''}`}
      aria-labelledby={titleId}
    >
      <header className="field-header">
        <Icon name={category.icon} className="field-icon" />
        <h2 id={titleId} className="field-title">
          {title}
          {category.required && (
            <span className="required-mark" title="Required">
              <span aria-hidden="true">*</span>
              <span className="visually-hidden"> (required)</span>
            </span>
          )}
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
          display={category.ratingStyle}
          onChange={(v) => change(v)}
        />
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

      {category.kind === 'tags' && (
        <TagInput
          labelledBy={titleId}
          name={category.name}
          options={category.options}
          value={Array.isArray(value) ? value : []}
          onChange={(v) => change(v)}
          onAdd={async (name) => {
            const option = await api.addTagOption(category.id, name);
            void reloadCategories?.();
            return option;
          }}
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
