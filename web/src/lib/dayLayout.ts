import type { Category, CategoryGroup } from '@shared/types';

export type DaySection =
  | { type: 'field'; category: Category }
  | { type: 'group'; group: CategoryGroup; booleans: Category[]; others: Category[] }
  | { type: 'ungrouped-booleans'; title: string; booleans: Category[] };

/**
 * Order of the day editor:
 * 1. ungrouped ratings, 2. groups (in group order), 3. ungrouped yes/no
 * properties as one compact card, 4. ungrouped text fields.
 * Within each part categories keep their own order. Empty groups are skipped.
 */
export function buildDayLayout(active: Category[], groups: CategoryGroup[]): DaySection[] {
  const groupIds = new Set(groups.map((g) => g.id));
  const ungrouped = active.filter((c) => c.groupId === null || !groupIds.has(c.groupId));
  const sections: DaySection[] = [];

  for (const c of ungrouped.filter((c) => c.kind === 'rating')) sections.push({ type: 'field', category: c });

  for (const group of groups) {
    const members = active.filter((c) => c.groupId === group.id);
    if (members.length === 0) continue;
    sections.push({
      type: 'group',
      group,
      booleans: members.filter((c) => c.kind === 'boolean'),
      others: members.filter((c) => c.kind !== 'boolean'),
    });
  }

  const booleans = ungrouped.filter((c) => c.kind === 'boolean');
  if (booleans.length > 0) {
    const taken = groups.some((g) => g.name.toLowerCase() === 'other');
    sections.push({ type: 'ungrouped-booleans', title: taken ? 'Ungrouped' : 'Other', booleans });
  }

  for (const c of ungrouped.filter((c) => c.kind === 'text')) sections.push({ type: 'field', category: c });
  return sections;
}

const COLLAPSED_KEY = 'diary:collapsed-groups';

/** Collapsed groups are remembered per device. */
export function loadCollapsed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

export function saveCollapsed(keys: Set<string>): void {
  try {
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...keys]));
  } catch {
    // Storage may be unavailable (private mode); collapsing still works for this session.
  }
}
