import type { ImportPreview, ImportResult } from '@shared/backup';

/** "31 Jan 2026" for a YYYY-MM-DD date. */
function formatDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(y, m - 1, d, 12));
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Parse the text of a chosen file; throws an Error with a readable message. */
export function parseJsonFile(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('This file is not valid JSON. Choose a file made with Export JSON.');
  }
}

/** Lines describing what an export file contains. */
export function describePreview(p: ImportPreview): string[] {
  const lines = [
    `${plural(p.categories, 'category', 'categories')}${p.archivedCategories ? ` (${p.archivedCategories} archived)` : ''}, ${plural(p.groups, 'group')}`,
    p.days === 0
      ? 'No recorded days'
      : `${plural(p.days, 'day')} with ${plural(p.values, 'value')}, from ${formatDate(p.firstDate!)} to ${formatDate(p.lastDate!)}`,
  ];
  if (p.exportedAt) lines.push(`Exported ${new Date(p.exportedAt).toLocaleString()}`);
  return lines;
}

/** What a merge would add, in one sentence. */
export function describeMerge(p: ImportPreview): string {
  const m = p.merge;
  const parts = [
    m.newCategories && plural(m.newCategories, 'new category', 'new categories'),
    m.newGroups && plural(m.newGroups, 'new group'),
    m.newDays && plural(m.newDays, 'new day'),
    m.newValues && plural(m.newValues, 'value'),
  ].filter(Boolean) as string[];
  if (parts.length === 0) return 'Everything in the file is already in your diary.';
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `Adds ${list}.`;
}

export function describeResult(r: ImportResult): string {
  if (r.mode === 'replace') {
    return `Imported ${plural(r.categories, 'category', 'categories')}, ${plural(r.groups, 'group')} and ${plural(r.days, 'day')} with ${plural(r.values, 'value')}.`;
  }
  const kept = r.keptExisting ? ` Kept your value where ${plural(r.keptExisting, 'value differed', 'values differed')}.` : '';
  return `Added ${plural(r.categories, 'category', 'categories')}, ${plural(r.groups, 'group')}, ${plural(r.days, 'day')} and ${plural(r.values, 'value')}.${kept}`;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
