/** Types for importing a JSON export and for automatic database backups. */

/** `replace`: the file replaces all diary data. `merge`: add what is missing. */
export const IMPORT_MODES = ['merge', 'replace'] as const;
export type ImportMode = (typeof IMPORT_MODES)[number];

/** Merge only: when a day has a different value for the same category, keep the existing one or take the imported one. */
export const IMPORT_CONFLICTS = ['keep', 'replace'] as const;
export type ImportConflict = (typeof IMPORT_CONFLICTS)[number];

/** `POST /api/import/preview`: what the file contains and what each mode would do. */
export interface ImportPreview {
  formatVersion: number;
  exportedAt: string | null;
  /** Archived ones included. */
  categories: number;
  archivedCategories: number;
  groups: number;
  days: number;
  values: number;
  firstDate: string | null;
  lastDate: string | null;
  trackingStartDate: string | null;
  /** Notes about converting an older file, e.g. fields that got their default. */
  notes: string[];
  merge: MergePlan;
}

/** What a merge would add, matched by category and group name. */
export interface MergePlan {
  newCategories: number;
  newGroups: number;
  /** Days that have nothing recorded yet. */
  newDays: number;
  /** Values that fill an empty field. */
  newValues: number;
  /** Values that differ from what is already recorded. */
  conflicts: number;
}

/** `POST /api/import`. */
export interface ImportResult {
  mode: ImportMode;
  categories: number;
  groups: number;
  days: number;
  /** Values written. */
  values: number;
  /** Merge only: conflicting values that kept the existing value. */
  keptExisting: number;
  /** Replace only: the backup made just before, or null when it could not be made. */
  backup: string | null;
}

export const BACKUP_SCHEDULES = ['off', 'daily', 'weekly'] as const;
export type BackupSchedule = (typeof BACKUP_SCHEDULES)[number];
export const BACKUP_KEEP_DEFAULT = 14;
export const BACKUP_KEEP_MAX = 365;

export interface BackupFile {
  name: string;
  size: number;
  createdAt: string;
}

/** `GET /api/backups`. */
export interface BackupStatus {
  schedule: BackupSchedule;
  /** Number of backups kept; older ones are deleted. */
  keep: number;
  /** The last backup made by the app, or null. */
  lastBackupAt: string | null;
  /** Folder inside the container, e.g. `/data/backups`. */
  directory: string;
  /** Newest first. */
  backups: BackupFile[];
}
