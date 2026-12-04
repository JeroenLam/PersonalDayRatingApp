import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Category, CategoryGroup } from '@shared/types';
import { fieldTitle, GROUP_NAME_MAX } from '@shared/fields';
import { api } from '../../api/client';
import { Confirm } from '../../components/Confirm';
import { Icon } from '../../components/Icon';
import { useCategories } from '../../state/categories';

const KIND_TEXT = { rating: 'Rating', boolean: 'Yes / No', text: 'Text' } as const;

function describe(c: Category, all: Category[]): string {
  const parts: string[] = [KIND_TEXT[c.kind]];
  if (c.kind === 'rating') {
    parts[0] = `Rating ${c.minValue}–${c.maxValue}`;
    if (c.ratingStyle === 'slider') parts.push('slider');
  }
  if (c.kind === 'text' && c.reflectsCategoryId) parts.push(fieldTitle(c, all));
  if (c.fullWidth) parts.push('full width');
  return parts.join(' · ');
}

/**
 * New global order after swapping two categories that are siblings in the tree.
 * Only their two positions change, so every other category keeps its place.
 */
export function swapInOrder(ids: number[], a: number, b: number): number[] {
  const next = [...ids];
  const i = next.indexOf(a);
  const j = next.indexOf(b);
  if (i < 0 || j < 0) return next;
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

/**
 * Categories shown as a tree under their groups, like the `tree` command:
 * group rows are tinted folders with their own actions, categories hang below
 * them with tree lines, and ungrouped categories sit under "Not in a group".
 */
export function CategoryTreeSection() {
  const { all, active, groups, reload } = useCategories();
  const archived = all.filter((c) => c.archived);
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const [deleting, setDeleting] = useState<CategoryGroup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      await reload();
      setError(null);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const childrenOf = (groupId: number | null) => active.filter((c) => (c.groupId ?? null) === groupId);
  const groupCount = (g: CategoryGroup) => childrenOf(g.id).length;

  const moveCategory = (siblings: Category[], index: number, delta: number) => {
    const other = siblings[index + delta];
    if (!other) return;
    void run(() => api.reorderCategories(swapInOrder(active.map((c) => c.id), siblings[index]!.id, other.id)));
  };

  const moveGroup = (index: number, delta: number) => {
    const ids = groups.map((g) => g.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    void run(() => api.reorderGroups(ids));
  };

  const addGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    if (await run(() => api.createGroup(newName.trim()))) setNewName('');
  };

  const rename = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (await run(() => api.renameGroup(editing.id, editing.name.trim()))) setEditing(null);
  };

  const categoryRows = (siblings: Category[], parent: string) =>
    siblings.length === 0 ? (
      <li className="tree-leaf tree-empty">
        <span className="muted">No categories yet</span>
      </li>
    ) : (
      siblings.map((c, i) => (
        <li key={c.id} className="tree-leaf">
          <div className="tree-row category-node">
            <Icon name={c.icon} className="field-icon" />
            <Link to={`/settings/categories/${c.id}`} className="category-name">
              <span>{c.name}</span>
              <small>{describe(c, all)}</small>
            </Link>
            <div className="reorder">
              <button
                type="button"
                className="icon-button"
                aria-label={`Move ${c.name} up`}
                title={`Move up in ${parent}`}
                disabled={busy || i === 0}
                onClick={() => moveCategory(siblings, i, -1)}
              >
                <Icon name="mdi-arrow-up" />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Move ${c.name} down`}
                title={`Move down in ${parent}`}
                disabled={busy || i === siblings.length - 1}
                onClick={() => moveCategory(siblings, i, 1)}
              >
                <Icon name="mdi-arrow-down" />
              </button>
            </div>
          </div>
        </li>
      ))
    );

  const ungrouped = childrenOf(null);

  return (
    <section className="settings-section" aria-labelledby="categories-heading">
      <div className="section-header">
        <h2 id="categories-heading">Categories and groups</h2>
        <Link className="button" to="/settings/categories/new">
          <Icon name="mdi-plus" /> Add category
        </Link>
      </div>
      <p className="muted">
        Groups show related categories together in one collapsible card on the day page. Move a category to another
        group by editing it.
      </p>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}

      <ul className="tree card" aria-label="Categories and groups">
        {groups.map((g, gi) => (
          <li key={g.id} className="tree-branch">
            <div className="tree-row group-node">
              <Icon name="mdi-folder-outline" className="field-icon" />
              {editing?.id === g.id ? (
                <form className="inline-form" onSubmit={rename}>
                  <label className="visually-hidden" htmlFor={`group-${g.id}`}>
                    Group name
                  </label>
                  <input
                    id={`group-${g.id}`}
                    className="input"
                    value={editing.name}
                    maxLength={GROUP_NAME_MAX}
                    autoFocus
                    onChange={(e) => setEditing({ id: g.id, name: e.target.value })}
                  />
                  <button type="submit" className="button" disabled={busy}>
                    Save
                  </button>
                  <button type="button" className="button subtle" onClick={() => setEditing(null)}>
                    Cancel
                  </button>
                </form>
              ) : (
                <>
                  <div className="category-name">
                    <span>{g.name}</span>
                    <small>
                      Group · {groupCount(g)} {groupCount(g) === 1 ? 'category' : 'categories'}
                      {g.fullWidth ? ' · full width' : ''}
                    </small>
                  </div>
                  <div className="reorder">
                    <Link
                      className="icon-button"
                      to={`/settings/categories/new?group=${g.id}`}
                      aria-label={`Add category to ${g.name}`}
                      title={`Add category to ${g.name}`}
                    >
                      <Icon name="mdi-plus" />
                    </Link>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Rename ${g.name}`}
                      title="Rename"
                      onClick={() => setEditing({ id: g.id, name: g.name })}
                    >
                      <Icon name="mdi-pencil-outline" />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Full width: ${g.name}`}
                      aria-pressed={g.fullWidth}
                      title={g.fullWidth ? 'Full width (tap for half width)' : 'Half width (tap for full width)'}
                      disabled={busy}
                      onClick={() => void run(() => api.setGroupFullWidth(g.id, !g.fullWidth))}
                    >
                      <Icon name={g.fullWidth ? 'mdi-arrow-collapse-horizontal' : 'mdi-arrow-expand-horizontal'} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Move ${g.name} up`}
                      title="Move group up"
                      disabled={busy || gi === 0}
                      onClick={() => moveGroup(gi, -1)}
                    >
                      <Icon name="mdi-arrow-up" />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Move ${g.name} down`}
                      title="Move group down"
                      disabled={busy || gi === groups.length - 1}
                      onClick={() => moveGroup(gi, 1)}
                    >
                      <Icon name="mdi-arrow-down" />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Delete ${g.name}`}
                      title="Delete group"
                      onClick={() => setDeleting(g)}
                    >
                      <Icon name="mdi-delete-outline" />
                    </button>
                  </div>
                </>
              )}
            </div>
            <ul className="tree-children" aria-label={`Categories in ${g.name}`}>
              {categoryRows(childrenOf(g.id), g.name)}
            </ul>
          </li>
        ))}
        {(ungrouped.length > 0 || groups.length === 0) && (
          <li className="tree-branch">
            <div className="tree-row ungrouped-node">
              <Icon name="mdi-folder-open-outline" className="field-icon" />
              <div className="category-name">
                <span>Not in a group</span>
                <small>
                  {ungrouped.length} {ungrouped.length === 1 ? 'category' : 'categories'}
                </small>
              </div>
            </div>
            <ul className="tree-children" aria-label="Categories not in a group">
              {categoryRows(ungrouped, 'Not in a group')}
            </ul>
          </li>
        )}
      </ul>

      <form className="inline-form" onSubmit={addGroup}>
        <label className="visually-hidden" htmlFor="new-group">
          New group name
        </label>
        <input
          id="new-group"
          className="input"
          placeholder="New group, e.g. Sleep"
          value={newName}
          maxLength={GROUP_NAME_MAX}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button type="submit" className="button" disabled={busy || !newName.trim()}>
          <Icon name="mdi-folder-plus-outline" /> Add group
        </button>
      </form>

      {deleting && (
        <Confirm
          danger
          busy={busy}
          message={
            <p>
              Delete the group “{deleting.name}”? Its {groupCount(deleting)} categories move to “Not in a group”; no
              recorded values are lost.
            </p>
          }
          confirmLabel="Delete group"
          onCancel={() => setDeleting(null)}
          onConfirm={() => void run(() => api.deleteGroup(deleting.id)).then(() => setDeleting(null))}
        />
      )}

      {archived.length > 0 && (
        <details className="archived">
          <summary>Archived ({archived.length})</summary>
          <ul className="category-list card" aria-label="Archived categories">
            {archived.map((c) => (
              <li key={c.id} className="category-row">
                <Icon name={c.icon} className="field-icon muted" />
                <Link to={`/settings/categories/${c.id}`} className="category-name">
                  <span>{c.name}</span>
                  <small>{describe(c, all)} · archived</small>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
