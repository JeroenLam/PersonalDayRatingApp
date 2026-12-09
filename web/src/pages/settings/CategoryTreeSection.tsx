import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Category, CategoryGroup } from '@shared/types';
import { fieldTitle, GROUP_NAME_MAX } from '@shared/fields';
import {
  groupMembers,
  moved,
  orderKey,
  topLevelItems,
  type OrderItem,
} from '@shared/layout';
import { api } from '../../api/client';
import { Confirm } from '../../components/Confirm';
import { Icon } from '../../components/Icon';
import { useCategories } from '../../state/categories';

const KIND_TEXT = {
  rating: 'Rating',
  boolean: 'Yes / No',
  text: 'Text',
  tags: 'Tag list',
} as const;

function describe(c: Category, all: Category[]): string {
  const parts: string[] = [KIND_TEXT[c.kind]];
  if (c.kind === 'rating') {
    parts[0] = `Rating ${c.minValue}–${c.maxValue}`;
    if (c.ratingStyle === 'slider') parts.push('slider');
  }
  if (c.kind === 'text' && c.reflectsCategoryId) parts.push(fieldTitle(c, all));
  if (c.kind === 'tags') {
    const count = c.options.filter((o) => !o.archived).length;
    parts.push(`${count} ${count === 1 ? 'tag' : 'tags'}`);
  }
  if (c.required && c.kind !== 'boolean') parts.push('required');
  if (c.fullWidth) parts.push('full width');
  return parts.join(' · ');
}

/**
 * Categories shown as a tree, like the `tree` command. The top level holds the
 * groups (tinted folders with their own actions) and the categories without a
 * group, in the order of the day page; a group's categories hang below it with
 * tree lines. Arrows move an item within its own level.
 */
export function CategoryTreeSection() {
  const { all, active, groups, reload } = useCategories();
  const archived = all.filter((c) => c.archived);
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(
    null,
  );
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

  const top = topLevelItems(active, groups);
  const membersOf = (groupId: number) => groupMembers(active, groupId);
  const groupCount = (g: CategoryGroup) => membersOf(g.id).length;

  const reorder = (items: OrderItem[] | null) => {
    if (items) void run(() => api.reorder(items));
  };
  const moveTop = (index: number, delta: number) =>
    reorder(moved(top, index, delta)?.map(orderKey) ?? null);
  const moveInGroup = (siblings: Category[], index: number, delta: number) =>
    reorder(
      moved(siblings, index, delta)?.map((c) => ({
        type: 'category' as const,
        id: c.id,
      })) ?? null,
    );

  /** Up and down buttons for an item at `index` of a level with `count` items. */
  const arrows = (
    name: string,
    index: number,
    count: number,
    move: (delta: number) => void,
    where: string,
  ) => (
    <>
      <button
        type="button"
        className="icon-button"
        aria-label={`Move ${name} up`}
        title={`Move up ${where}`}
        disabled={busy || index === 0}
        onClick={() => move(-1)}
      >
        <Icon name="mdi-arrow-up" />
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label={`Move ${name} down`}
        title={`Move down ${where}`}
        disabled={busy || index === count - 1}
        onClick={() => move(1)}
      >
        <Icon name="mdi-arrow-down" />
      </button>
    </>
  );

  const categoryRow = (c: Category, controls: ReactNode) => (
    <div className="tree-row category-node">
      <Icon name={c.icon} className="field-icon" />
      <Link to={`/settings/categories/${c.id}`} className="category-name">
        <span>{c.name}</span>
        <small>{describe(c, all)}</small>
      </Link>
      <div className="reorder">{controls}</div>
    </div>
  );

  const addGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    if (await run(() => api.createGroup(newName.trim()))) setNewName('');
  };

  const rename = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (await run(() => api.renameGroup(editing.id, editing.name.trim())))
      setEditing(null);
  };

  const groupChildren = (g: CategoryGroup) => {
    const siblings = membersOf(g.id);
    if (siblings.length === 0) {
      return (
        <li className="tree-leaf tree-empty">
          <span className="muted">No categories yet</span>
        </li>
      );
    }
    return siblings.map((c, i) => (
      <li key={c.id} className="tree-leaf">
        {categoryRow(
          c,
          arrows(
            c.name,
            i,
            siblings.length,
            (d) => moveInGroup(siblings, i, d),
            `in ${g.name}`,
          ),
        )}
      </li>
    ));
  };

  return (
    <section className="settings-section" aria-labelledby="categories-heading">
      <div className="section-header">
        <h2 id="categories-heading">Categories and groups</h2>
        <Link className="button" to="/settings/categories/new">
          <Icon name="mdi-plus" /> Add category
        </Link>
      </div>
      <p className="muted">
        The day page follows this order. Groups show related categories together
        in one collapsible card; categories without a group sit between them.
        Move a category into or out of a group by editing it.
      </p>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}

      <ul className="tree card" aria-label="Categories and groups">
        {top.map((item, ti) => {
          if (item.type === 'category') {
            const c = item.category;
            return (
              <li key={`c${c.id}`} className="tree-branch top-category">
                {categoryRow(
                  c,
                  arrows(
                    c.name,
                    ti,
                    top.length,
                    (d) => moveTop(ti, d),
                    'the list',
                  ),
                )}
              </li>
            );
          }
          const g = item.group;
          return (
            <li key={`g${g.id}`} className="tree-branch">
              <div className="tree-row group-node">
                <Icon name="mdi-folder-outline" className="field-icon" />
                {editing?.id === g.id ? (
                  <form className="inline-form" onSubmit={rename}>
                    <label
                      className="visually-hidden"
                      htmlFor={`group-${g.id}`}
                    >
                      Group name
                    </label>
                    <input
                      id={`group-${g.id}`}
                      className="input"
                      value={editing.name}
                      maxLength={GROUP_NAME_MAX}
                      autoFocus
                      onChange={(e) =>
                        setEditing({ id: g.id, name: e.target.value })
                      }
                    />
                    <button type="submit" className="button" disabled={busy}>
                      Save
                    </button>
                    <button
                      type="button"
                      className="button subtle"
                      onClick={() => setEditing(null)}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <>
                    <div className="category-name">
                      <span>{g.name}</span>
                      <small>
                        Group · {groupCount(g)}{' '}
                        {groupCount(g) === 1 ? 'category' : 'categories'}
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
                        title={
                          g.fullWidth
                            ? 'Full width (tap for half width)'
                            : 'Half width (tap for full width)'
                        }
                        disabled={busy}
                        onClick={() =>
                          void run(() =>
                            api.setGroupFullWidth(g.id, !g.fullWidth),
                          )
                        }
                      >
                        <Icon
                          name={
                            g.fullWidth
                              ? 'mdi-arrow-collapse-horizontal'
                              : 'mdi-arrow-expand-horizontal'
                          }
                        />
                      </button>
                      {arrows(
                        g.name,
                        ti,
                        top.length,
                        (d) => moveTop(ti, d),
                        'the list',
                      )}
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
              <ul
                className="tree-children"
                aria-label={`Categories in ${g.name}`}
              >
                {groupChildren(g)}
              </ul>
            </li>
          );
        })}
        {top.length === 0 && (
          <li className="tree-branch tree-empty-all">
            <span className="muted">
              No categories yet. Add one, or start with a group.
            </span>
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
        <button
          type="submit"
          className="button"
          disabled={busy || !newName.trim()}
        >
          <Icon name="mdi-folder-plus-outline" /> Add group
        </button>
      </form>

      {deleting && (
        <Confirm
          danger
          busy={busy}
          message={
            <p>
              Delete the group “{deleting.name}”? Its {groupCount(deleting)}{' '}
              categories stay where the group was, without a group; no recorded
              values are lost.
            </p>
          }
          confirmLabel="Delete group"
          onCancel={() => setDeleting(null)}
          onConfirm={() =>
            void run(() => api.deleteGroup(deleting.id)).then(() =>
              setDeleting(null),
            )
          }
        />
      )}

      {archived.length > 0 && (
        <details className="archived">
          <summary>Archived ({archived.length})</summary>
          <ul className="category-list card" aria-label="Archived categories">
            {archived.map((c) => (
              <li key={c.id} className="category-row">
                <Icon name={c.icon} className="field-icon muted" />
                <Link
                  to={`/settings/categories/${c.id}`}
                  className="category-name"
                >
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
