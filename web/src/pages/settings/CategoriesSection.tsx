import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Category, CategoryGroup } from '@shared/types';
import { fieldTitle } from '@shared/validation';
import { api } from '../../api/client';
import { Icon } from '../../components/Icon';
import { useCategories } from '../../state/categories';

const KIND_TEXT = { rating: 'Rating', boolean: 'Yes / No', text: 'Text' } as const;

function describe(c: Category, all: Category[], groups: CategoryGroup[]): string {
  let text: string = KIND_TEXT[c.kind];
  if (c.kind === 'rating') text = `Rating ${c.minValue}–${c.maxValue}`;
  if (c.kind === 'text' && c.reflectsCategoryId) text = `Text · ${fieldTitle(c, all)}`;
  const group = groups.find((g) => g.id === c.groupId);
  return group ? `${text} · ${group.name}` : text;
}

/** List of categories with reordering, and links to edit or add. */
export function CategoriesSection() {
  const { all, active, groups, reload } = useCategories();
  const archived = all.filter((c) => c.archived);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const move = async (index: number, delta: number) => {
    const ids = active.map((c) => c.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    setBusy(true);
    try {
      await api.reorderCategories(ids);
      await reload();
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reorder');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="settings-section" aria-labelledby="categories-heading">
      <div className="section-header">
        <h2 id="categories-heading">Categories</h2>
        <Link className="button" to="/settings/categories/new">
          <Icon name="mdi-plus" /> Add
        </Link>
      </div>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}
      {active.length === 0 && <p className="empty">No active categories. Add one to start tracking.</p>}
      <ul className="category-list card" aria-label="Active categories">
        {active.map((c, i) => (
          <li key={c.id} className="category-row">
            <Icon name={c.icon} className="field-icon" />
            <Link to={`/settings/categories/${c.id}`} className="category-name">
              <span>{c.name}</span>
              <small>{describe(c, all, groups)}</small>
            </Link>
            <div className="reorder">
              <button
                type="button"
                className="icon-button"
                aria-label={`Move ${c.name} up`}
                disabled={busy || i === 0}
                onClick={() => void move(i, -1)}
              >
                <Icon name="mdi-arrow-up" />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Move ${c.name} down`}
                disabled={busy || i === active.length - 1}
                onClick={() => void move(i, 1)}
              >
                <Icon name="mdi-arrow-down" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      {archived.length > 0 && (
        <details className="archived">
          <summary>Archived ({archived.length})</summary>
          <ul className="category-list card" aria-label="Archived categories">
            {archived.map((c) => (
              <li key={c.id} className="category-row">
                <Icon name={c.icon} className="field-icon muted" />
                <Link to={`/settings/categories/${c.id}`} className="category-name">
                  <span>{c.name}</span>
                  <small>{describe(c, all, groups)} · archived</small>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
