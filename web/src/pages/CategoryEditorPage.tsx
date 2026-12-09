import { lazy, Suspense, useEffect, useId, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CATEGORY_KINDS, type Category, type CategoryKind, type RatingStyle } from '@shared/types';
import { NAME_MAX, PLACEHOLDER_MAX, RATING_DEFAULT_MAX, RATING_DEFAULT_MIN } from '@shared/fields';
import { api } from '../api/client';
import { Confirm } from '../components/Confirm';
import { Icon } from '../components/Icon';
import { MAX_BUTTON_STEPS } from '../components/inputs';
import { draftsError, draftsFrom, draftsToInput, TagOptionsEditor, type OptionDraft } from '../components/TagOptionsEditor';
import { useCategories } from '../state/categories';

const IconPicker = lazy(() => import('../components/IconPicker'));

const KIND_LABELS: Record<CategoryKind, { label: string; hint: string; icon: string }> = {
  rating: { label: 'Rating', hint: 'A score in whole numbers, e.g. 1 to 10', icon: 'mdi-numeric' },
  boolean: { label: 'Yes / No', hint: 'Something that did or did not happen', icon: 'mdi-toggle-switch-outline' },
  text: { label: 'Text', hint: 'Free text, e.g. goals or a reflection', icon: 'mdi-text' },
  tags: { label: 'Tag list', hint: 'Pick several tags per day, e.g. emotions or activities', icon: 'mdi-tag-multiple-outline' },
};

interface FormState {
  name: string;
  icon: string;
  kind: CategoryKind;
  min: string;
  max: string;
  placeholder: string;
  reflectsCategoryId: string;
  groupId: string;
  ratingStyle: RatingStyle;
  /** null: the default for the kind (text full width, the rest half). */
  fullWidth: boolean | null;
  required: boolean;
  /** Tags only. */
  options: OptionDraft[];
}

function initialForm(c?: Category, defaults: { kind?: string | null; group?: string | null } = {}): FormState {
  const kind = CATEGORY_KINDS.find((k) => k === defaults.kind);
  return {
    name: c?.name ?? '',
    icon: c?.icon ?? 'mdi-star-outline',
    kind: c?.kind ?? kind ?? 'rating',
    min: String(c?.minValue ?? RATING_DEFAULT_MIN),
    max: String(c?.maxValue ?? RATING_DEFAULT_MAX),
    placeholder: c?.placeholder ?? '',
    reflectsCategoryId: c?.reflectsCategoryId ? String(c.reflectsCategoryId) : '',
    groupId: c ? (c.groupId ? String(c.groupId) : '') : (defaults.group ?? ''),
    ratingStyle: c?.ratingStyle ?? 'buttons',
    fullWidth: c ? c.fullWidth : null,
    required: c?.required ?? false,
    options: draftsFrom(c?.options ?? []),
  };
}

type Pending =
  | { type: 'range'; outOfRange: number }
  | { type: 'delete'; valueCount: number }
  | null;

/** Create (`/settings/categories/new`) or edit (`/settings/categories/:id`) a category. */
export function CategoryEditorPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const { all, groups, loading, reload } = useCategories();
  const existing = id ? all.find((c) => c.id === Number(id)) : undefined;
  const [form, setForm] = useState<FormState>(() =>
    initialForm(existing, { kind: search.get('kind'), group: search.get('group') }),
  );
  const [loadedId, setLoadedId] = useState<number | null>(existing?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const ids = {
    name: useId(),
    min: useId(),
    max: useId(),
    placeholder: useId(),
    reflects: useId(),
    group: useId(),
    fullWidth: useId(),
    required: useId(),
  };

  // Fill the form once the category list has loaded.
  useEffect(() => {
    if (existing && loadedId !== existing.id) {
      setForm(initialForm(existing));
      setLoadedId(existing.id);
    }
  }, [existing, loadedId]);

  if (id && !existing) {
    return <div className="page">{loading ? <p className="loading">Loading…</p> : <p className="empty">Category not found.</p>}</div>;
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const linkTargets = all.filter((c) => c.kind === 'text' && c.id !== existing?.id);
  const min = Number.parseInt(form.min, 10);
  const max = Number.parseInt(form.max, 10);
  const fullWidth = form.fullWidth ?? form.kind === 'text';
  const tooManyForButtons = Number.isInteger(min) && Number.isInteger(max) && max - min + 1 > MAX_BUTTON_STEPS;
  const selectedGroup = groups.find((g) => String(g.id) === form.groupId);

  const payload = () => ({
    name: form.name.trim(),
    icon: form.icon,
    groupId: form.groupId ? Number(form.groupId) : null,
    fullWidth,
    required: form.required,
    ...(form.kind === 'rating' ? { minValue: min, maxValue: max, ratingStyle: form.ratingStyle } : {}),
    ...(form.kind === 'text'
      ? {
          placeholder: form.placeholder.trim() || null,
          reflectsCategoryId: form.reflectsCategoryId ? Number(form.reflectsCategoryId) : null,
        }
      : {}),
    ...(form.kind === 'tags' ? { options: draftsToInput(form.options) } : {}),
  });

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const save = (skipRangeCheck = false) =>
    run(async () => {
      if (existing) {
        const narrowed =
          existing.kind === 'rating' && (min > (existing.minValue ?? min) || max < (existing.maxValue ?? max));
        if (narrowed && !skipRangeCheck) {
          const usage = await api.categoryUsage(existing.id, { min, max });
          if (usage.outOfRangeCount > 0) {
            setPending({ type: 'range', outOfRange: usage.outOfRangeCount });
            return;
          }
        }
        await api.updateCategory(existing.id, payload());
      } else {
        await api.createCategory({ ...payload(), kind: form.kind });
      }
      await reload();
      navigate('/settings');
    });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (form.kind === 'rating' && !(Number.isInteger(min) && Number.isInteger(max) && min < max)) {
      setError('Minimum must be a whole number lower than the maximum');
      return;
    }
    const optionsError = form.kind === 'tags' ? draftsError(form.options) : null;
    if (optionsError) {
      setError(optionsError);
      return;
    }
    void save();
  };

  const toggleArchive = () =>
    run(async () => {
      if (!existing) return;
      if (existing.archived) await api.restoreCategory(existing.id);
      else await api.archiveCategory(existing.id);
      await reload();
      navigate('/settings');
    });

  const askDelete = () =>
    run(async () => {
      if (!existing) return;
      const usage = await api.categoryUsage(existing.id);
      setPending({ type: 'delete', valueCount: usage.valueCount });
    });

  const doDelete = () =>
    run(async () => {
      if (!existing) return;
      await api.deleteCategory(existing.id, true);
      await reload();
      navigate('/settings');
    });

  return (
    <div className="page">
      <div className="page-header">
        <Link to="/settings" className="icon-button" aria-label="Back to settings">
          <Icon name="mdi-arrow-left" />
        </Link>
        <h1 style={{ flex: 1 }}>{existing ? `Edit ${existing.name}` : 'New category'}</h1>
      </div>

      {existing?.archived && <p className="banner info">This category is archived. Restore it to use it again.</p>}

      <form className="form card" onSubmit={onSubmit} noValidate>
        <div className="form-row">
          <label htmlFor={ids.name}>Name</label>
          <input
            id={ids.name}
            className="input"
            value={form.name}
            maxLength={NAME_MAX}
            required
            onChange={(e) => set('name', e.target.value)}
          />
        </div>

        <fieldset className="form-row">
          <legend>Type</legend>
          {existing ? (
            <p className="muted">
              <Icon name={KIND_LABELS[existing.kind].icon} /> {KIND_LABELS[existing.kind].label} (the type cannot be
              changed)
            </p>
          ) : (
            <div className="kind-options">
              {CATEGORY_KINDS.map((k) => (
                <label key={k} className={`kind-option${form.kind === k ? ' selected' : ''}`}>
                  <input type="radio" name="kind" value={k} checked={form.kind === k} onChange={() => set('kind', k)} />
                  <Icon name={KIND_LABELS[k].icon} />
                  <span>
                    <strong>{KIND_LABELS[k].label}</strong>
                    <small>{KIND_LABELS[k].hint}</small>
                  </span>
                </label>
              ))}
            </div>
          )}
        </fieldset>

        {form.kind === 'rating' && (
          <div className="form-row range-row">
            <div>
              <label htmlFor={ids.min}>Lowest</label>
              <input
                id={ids.min}
                className="input"
                type="number"
                inputMode="numeric"
                step={1}
                value={form.min}
                onChange={(e) => set('min', e.target.value)}
              />
            </div>
            <div>
              <label htmlFor={ids.max}>Highest</label>
              <input
                id={ids.max}
                className="input"
                type="number"
                inputMode="numeric"
                step={1}
                value={form.max}
                onChange={(e) => set('max', e.target.value)}
              />
            </div>
          </div>
        )}

        {form.kind === 'rating' && (
          <fieldset className="form-row">
            <legend>Input</legend>
            <div className="segmented">
              {(['buttons', 'slider'] as const).map((style) => (
                <label key={style} className={form.ratingStyle === style ? 'selected' : ''}>
                  <input
                    type="radio"
                    name="ratingStyle"
                    value={style}
                    checked={form.ratingStyle === style}
                    onChange={() => set('ratingStyle', style)}
                  />
                  <Icon name={style === 'buttons' ? 'mdi-numeric' : 'mdi-tune-variant'} />
                  {style === 'buttons' ? 'Buttons' : 'Slider'}
                </label>
              ))}
            </div>
            {tooManyForButtons && form.ratingStyle === 'buttons' && (
              <small className="muted">
                Ranges of more than {MAX_BUTTON_STEPS} values always use a slider, as the buttons would not fit.
              </small>
            )}
          </fieldset>
        )}

        {form.kind === 'text' && (
          <>
            <div className="form-row">
              <label htmlFor={ids.placeholder}>Example text</label>
              <input
                id={ids.placeholder}
                className="input"
                value={form.placeholder}
                maxLength={PLACEHOLDER_MAX}
                placeholder="Shown in the empty field, e.g. “Go for a walk”"
                onChange={(e) => set('placeholder', e.target.value)}
              />
            </div>
            <div className="form-row">
              <label htmlFor={ids.reflects}>Reflect on</label>
              <select
                id={ids.reflects}
                className="input"
                value={form.reflectsCategoryId}
                onChange={(e) => set('reflectsCategoryId', e.target.value)}
              >
                <option value="">Nothing (plain text field)</option>
                {linkTargets.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <small className="muted">
                A reflection shows the chosen field’s text from the previous day above this field, titled “Reflection
                &lt;title&gt;”.
              </small>
            </div>
          </>
        )}

        {form.kind === 'tags' && (
          <fieldset className="form-row">
            <legend>Tags</legend>
            <TagOptionsEditor options={form.options} onChange={(options) => set('options', options)} />
          </fieldset>
        )}

        <div className="form-row">
          <label htmlFor={ids.group}>Group</label>
          <select
            id={ids.group}
            className="input"
            value={form.groupId}
            onChange={(e) => set('groupId', e.target.value)}
          >
            <option value="">No group</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <small className="muted">Groups are managed in Settings, in the categories and groups tree.</small>
        </div>

        {form.kind !== 'boolean' && (
          <div className="form-row">
            <label className="check-row" htmlFor={ids.required}>
              <input
                id={ids.required}
                type="checkbox"
                checked={form.required}
                onChange={(e) => set('required', e.target.checked)}
              />
              Required
            </label>
            <small className="muted">
              Reminders set to “only if the day is not complete” keep coming until every required category has a value
              and list the ones still missing.
            </small>
          </div>
        )}

        <div className="form-row">
          <label className="check-row" htmlFor={ids.fullWidth}>
            <input
              id={ids.fullWidth}
              type="checkbox"
              checked={fullWidth}
              onChange={(e) => set('fullWidth', e.target.checked)}
            />
            Full width
          </label>
          <small className="muted">
            On wide screens the day page has two columns. A full-width field spans both
            {selectedGroup && !selectedGroup.fullWidth
              ? `. The group “${selectedGroup.name}” is half width, so its fields always use its full width; make the group full width in Settings to place them side by side.`
              : selectedGroup
                ? ` columns of the group “${selectedGroup.name}”.`
                : '.'}
          </small>
        </div>

        <fieldset className="form-row">
          <legend>Icon</legend>
          <Suspense fallback={<p className="loading">Loading icons…</p>}>
            <IconPicker value={form.icon} onChange={(icon) => set('icon', icon)} />
          </Suspense>
        </fieldset>

        {error && (
          <p className="banner error" role="alert">
            {error}
          </p>
        )}

        {pending?.type === 'range' && (
          <Confirm
            message={
              <p>
                {pending.outOfRange} recorded {pending.outOfRange === 1 ? 'value is' : 'values are'} outside {min}–{max}.
                They will be kept and shown with a warning.
              </p>
            }
            confirmLabel="Save anyway"
            busy={busy}
            onCancel={() => setPending(null)}
            onConfirm={() => {
              setPending(null);
              void save(true);
            }}
          />
        )}

        <div className="button-row">
          <button type="submit" className="button" disabled={busy}>
            <Icon name="mdi-content-save-outline" /> {existing ? 'Save' : 'Create'}
          </button>
          <Link to="/settings" className="button subtle">
            Cancel
          </Link>
        </div>
      </form>

      {existing && (
        <section className="card danger-zone">
          <h2>Manage</h2>
          <div className="button-row">
            <button type="button" className="button subtle" onClick={toggleArchive} disabled={busy}>
              <Icon name={existing.archived ? 'mdi-archive-arrow-up-outline' : 'mdi-archive-outline'} />
              {existing.archived ? 'Restore' : 'Archive'}
            </button>
            <button type="button" className="button danger" onClick={askDelete} disabled={busy}>
              <Icon name="mdi-delete-outline" /> Delete
            </button>
          </div>
          <p className="muted">Archiving hides the category but keeps its history. Deleting removes it for good.</p>
          {pending?.type === 'delete' && (
            <Confirm
              danger
              busy={busy}
              message={
                pending.valueCount > 0 ? (
                  <p>
                    Delete “{existing.name}” and its <strong>{pending.valueCount}</strong> recorded{' '}
                    {pending.valueCount === 1 ? 'value' : 'values'}? This cannot be undone.
                  </p>
                ) : (
                  <p>Delete “{existing.name}”? It has no recorded values.</p>
                )
              }
              confirmLabel="Delete"
              onCancel={() => setPending(null)}
              onConfirm={() => void doDelete()}
            />
          )}
        </section>
      )}
    </div>
  );
}
