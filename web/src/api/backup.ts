import type {
  BackupFile,
  BackupSchedule,
  BackupStatus,
  ImportConflict,
  ImportMode,
  ImportPreview,
  ImportResult,
} from '@shared/backup';
import { request } from './client';

/** Import of a JSON export, and automatic database backups. */
export const backupApi = {
  previewImport: (file: unknown) => request<ImportPreview>('POST', '/api/import/preview', { file }),
  runImport: (file: unknown, mode: ImportMode, onConflict: ImportConflict) =>
    request<ImportResult>('POST', '/api/import', { file, mode, onConflict }),
  status: () => request<BackupStatus>('GET', '/api/backups'),
  backUpNow: () => request<{ file: BackupFile; status: BackupStatus }>('POST', '/api/backups'),
  setSettings: (input: { schedule?: BackupSchedule; keep?: number }) =>
    request<BackupStatus>('PUT', '/api/backups/settings', input),
  downloadUrl: (name: string) => `/api/backups/${encodeURIComponent(name)}`,
};
