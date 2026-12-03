import { useState, type FormEvent } from 'react';
import type { CategoryGroup } from '@shared/types';
import { GROUP_NAME_MAX } from '@shared/validation';
import { api } from '../../api/client';
import { Confirm } from '../../components/Confirm';
import { Icon } from '../../components/Icon';
import { useCategories } from '../../state/categories';

/** Create, rename, reorder and delete the groups shown on the day editor. */
export function GroupsSection() {
  const { groups, all, reload } = useCategories();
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

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    if (await run(() => api.createGroup(newName.trim()))) setNewName('');
  };

  const rename = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (await run(() => api.renameGroup(editing.id, editing.name.trim()))) setEditing(null);
  };

  const move = (index: number, delta: number) => {
    const ids = groups.map((g) => g.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    void run(() => api.reorderGroups(ids));
  };

  const memberCount = (g: CategoryGroup) => all.filter((c) => c.groupId === g.id).length;

  return (
    <section className="settings-section" aria-labelledby="groups-heading">
      <div className="section-header">
        <h2 id="groups-heading">Groups</h2>
      </div>
      <p className="muted">
        Groups show related categories together in one collapsible card, e.g. Work, Health or Sleep. Choose a
        category’s group when you edit it.
      </p>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}
      {groups.length > 0 && (
        <ul className="category-list card" aria-label="Groups">
          {groups.map((g, i) => (
            <li key={g.id} className="category-row">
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
                      {memberCount(g)} {memberCount(g) === 1 ? 'category' : 'categories'}
                    </small>
                  </div>
                  <div className="reorder">
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Rename ${g.name}`}
                      onClick={() => setEditing({ id: g.id, name: g.name })}
                    >
                      <Icon name="mdi-pencil-outline" />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Move ${g.name} up`}
                      disabled={busy || i === 0}
                      onClick={() => move(i, -1)}
                    >
                      <Icon name="mdi-arrow-up" />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Move ${g.name} down`}
                      disabled={busy || i === groups.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <Icon name="mdi-arrow-down" />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Delete ${g.name}`}
                      onClick={() => setDeleting(g)}
                    >
                      <Icon name="mdi-delete-outline" />
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {deleting && (
        <Confirm
          danger
          busy={busy}
          message={
            <p>
              Delete the group “{deleting.name}”? Its {memberCount(deleting)} categories become ungrouped; no recorded
              values are lost.
            </p>
          }
          confirmLabel="Delete group"
          onCancel={() => setDeleting(null)}
          onConfirm={() => void run(() => api.deleteGroup(deleting.id)).then(() => setDeleting(null))}
        />
      )}
      <form className="inline-form" onSubmit={add}>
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
          <Icon name="mdi-plus" /> Add group
        </button>
      </form>
    </section>
  );
}
