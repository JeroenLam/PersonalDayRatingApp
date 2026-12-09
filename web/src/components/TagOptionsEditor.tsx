import { lazy, Suspense, useState } from 'react';
import { TAG_COLOR_NAMES, tagColor, type TagColor } from '@shared/colors';
import { TAG_NAME_MAX, TAG_OPTIONS_MAX } from '@shared/fields';
import type { TagOption } from '@shared/types';
import type { TagOptionInput } from '@shared/validation';
import { Icon } from './Icon';

const IconPicker = lazy(() => import('./IconPicker'));

/** An option as edited in the category form; new options have no `id` yet. */
export interface OptionDraft {
  key: string;
  id?: number;
  name: string;
  icon: string | null;
  color: string | null;
  archived: boolean;
}

let draftCounter = 0;
const newKey = () => `new-${++draftCounter}`;

export function draftsFrom(options: readonly TagOption[]): OptionDraft[] {
  return options.map((o) => ({ key: `id-${o.id}`, id: o.id, name: o.name, icon: o.icon, color: o.color, archived: o.archived }));
}

/** The `options` field of a category create or update request. */
export function draftsToInput(drafts: readonly OptionDraft[]): TagOptionInput[] {
  return drafts.map((d) => ({
    ...(d.id !== undefined ? { id: d.id } : {}),
    name: d.name.trim(),
    icon: d.icon,
    color: d.color as TagColor | null,
    archived: d.archived,
  }));
}

/** An error message when the drafts cannot be saved, otherwise null. */
export function draftsError(drafts: readonly OptionDraft[]): string | null {
  if (drafts.some((d) => !d.name.trim())) return 'Every tag needs a name';
  if (drafts.some((d) => d.name.includes(';'))) return 'Tag names cannot contain ";"';
  const names = drafts.filter((d) => !d.archived).map((d) => d.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) return 'Two tags have the same name';
  return null;
}

const COLOR_LABELS: Record<string, string> = Object.fromEntries(
  TAG_COLOR_NAMES.map((c) => [c, c[0]!.toUpperCase() + c.slice(1)]),
);

interface TagOptionsEditorProps {
  options: OptionDraft[];
  onChange: (options: OptionDraft[]) => void;
}

/** Add, rename, reorder, colour and archive the options of a tag list category. */
export function TagOptionsEditor({ options, onChange }: TagOptionsEditorProps) {
  const [newName, setNewName] = useState('');
  const [iconFor, setIconFor] = useState<string | null>(null);

  const update = (key: string, changes: Partial<OptionDraft>) =>
    onChange(options.map((o) => (o.key === key ? { ...o, ...changes } : o)));
  const move = (index: number, delta: number) => {
    const next = [...options];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item!);
    onChange(next);
  };
  const add = () => {
    const name = newName.trim();
    if (!name || options.length >= TAG_OPTIONS_MAX) return;
    onChange([...options, { key: newKey(), name, icon: null, color: null, archived: false }]);
    setNewName('');
  };

  return (
    <div className="tag-options">
      {options.length === 0 && <p className="muted">No tags yet. Add the choices below, e.g. happy, anxious, tired.</p>}
      <ul className="tag-option-list">
        {options.map((o, i) => {
          const label = o.name.trim() || `tag ${i + 1}`;
          const color = tagColor(o.color);
          return (
            <li key={o.key} className={`tag-option-row${o.archived ? ' archived' : ''}`}>
              <div className="tag-option-main">
                <span className="tag-dot" style={color ? { background: color } : undefined} aria-hidden="true" />
                <input
                  className="input"
                  aria-label={`Name of tag ${i + 1}`}
                  value={o.name}
                  maxLength={TAG_NAME_MAX}
                  onChange={(e) => update(o.key, { name: e.target.value })}
                />
                {o.archived && <span className="badge">Archived</span>}
              </div>
              <div className="tag-option-actions">
                <select
                  className="input tag-color-select"
                  aria-label={`Colour of ${label}`}
                  value={o.color ?? ''}
                  onChange={(e) => update(o.key, { color: e.target.value || null })}
                >
                  <option value="">No colour</option>
                  {TAG_COLOR_NAMES.map((c) => (
                    <option key={c} value={c}>
                      {COLOR_LABELS[c]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="round-button"
                  aria-label={`Icon of ${label}`}
                  aria-expanded={iconFor === o.key}
                  title="Icon"
                  onClick={() => setIconFor(iconFor === o.key ? null : o.key)}
                >
                  <Icon name={o.icon ?? 'mdi-shape-outline'} />
                </button>
                <button
                  type="button"
                  className="round-button"
                  aria-label={`Move ${label} up`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <Icon name="mdi-arrow-up" />
                </button>
                <button
                  type="button"
                  className="round-button"
                  aria-label={`Move ${label} down`}
                  disabled={i === options.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <Icon name="mdi-arrow-down" />
                </button>
                {o.id !== undefined && (
                  <button
                    type="button"
                    className="round-button"
                    aria-label={o.archived ? `Restore ${label}` : `Archive ${label}`}
                    title={o.archived ? 'Restore' : 'Archive'}
                    onClick={() => update(o.key, { archived: !o.archived })}
                  >
                    <Icon name={o.archived ? 'mdi-archive-arrow-up-outline' : 'mdi-archive-outline'} />
                  </button>
                )}
                <button
                  type="button"
                  className="round-button"
                  aria-label={`Remove ${label}`}
                  title="Remove"
                  onClick={() => onChange(options.filter((x) => x.key !== o.key))}
                >
                  <Icon name="mdi-close" />
                </button>
              </div>
              {iconFor === o.key && (
                <div className="tag-option-icon">
                  <button type="button" className="button subtle" onClick={() => update(o.key, { icon: null })}>
                    No icon
                  </button>
                  <Suspense fallback={<p className="loading">Loading icons…</p>}>
                    <IconPicker value={o.icon ?? 'mdi-shape-outline'} onChange={(icon) => update(o.key, { icon })} />
                  </Suspense>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="inline-form">
        <input
          className="input"
          aria-label="New tag"
          placeholder="New tag, e.g. happy"
          value={newName}
          maxLength={TAG_NAME_MAX}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            // Enter adds the tag instead of submitting the whole form.
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="button subtle" onClick={add} disabled={!newName.trim()}>
          <Icon name="mdi-plus" /> Add tag
        </button>
      </div>
      <small className="muted">
        Archived tags are hidden on the day page but stay in your history. A tag that was chosen on some day cannot be
        removed; archive it instead.
      </small>
    </div>
  );
}
