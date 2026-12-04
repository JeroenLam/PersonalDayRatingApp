import type { Category, CategoryGroup } from '@shared/types';
import { groupMembers, topLevelItems } from '@shared/layout';

export type DaySection =
  | { type: 'field'; category: Category }
  | { type: 'group'; group: CategoryGroup; booleans: Category[]; others: Category[] }
  | { type: 'ungrouped-booleans'; key: string; title: string; booleans: Category[] };

/**
 * Sections of the day editor, in the order set in Settings: groups and
 * ungrouped categories share one top-level order. Ungrouped yes/no properties
 * next to each other share one compact card. Empty groups are skipped.
 */
export function buildDayLayout(active: Category[], groups: CategoryGroup[]): DaySection[] {
  const sections: DaySection[] = [];
  const otherTitle = groups.some((g) => g.name.toLowerCase() === 'other') ? 'Ungrouped' : 'Other';

  for (const item of topLevelItems(active, groups)) {
    if (item.type === 'group') {
      const members = groupMembers(active, item.group.id);
      if (members.length === 0) continue;
      sections.push({
        type: 'group',
        group: item.group,
        booleans: members.filter((c) => c.kind === 'boolean'),
        others: members.filter((c) => c.kind !== 'boolean'),
      });
      continue;
    }
    const c = item.category;
    if (c.kind !== 'boolean') {
      sections.push({ type: 'field', category: c });
      continue;
    }
    const last = sections[sections.length - 1];
    if (last?.type === 'ungrouped-booleans') last.booleans.push(c);
    else sections.push({ type: 'ungrouped-booleans', key: `u${c.id}`, title: otherTitle, booleans: [c] });
  }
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
