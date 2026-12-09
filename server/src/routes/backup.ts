import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { BACKUP_KEEP_MAX, BACKUP_SCHEDULES, IMPORT_CONFLICTS, IMPORT_MODES, type ImportResult } from '@shared/backup';
import type { Db } from '../db/database';
import { notFound } from '../errors';
import {
  BACKUP_NAME_RE,
  backupDir,
  backupStatus,
  createBackup,
  pruneBackups,
  getBackupSettings,
  setBackupSettings,
} from '../services/backups';
import { parseExport, previewImport, runImport } from '../services/import';

/** Exports with years of notes can be large. */
const IMPORT_BODY_LIMIT = 64 * 1024 * 1024;

const importSchema = z.object({
  mode: z.enum(IMPORT_MODES),
  onConflict: z.enum(IMPORT_CONFLICTS).default('keep'),
  file: z.unknown(),
});

const backupSettingsSchema = z
  .object({
    schedule: z.enum(BACKUP_SCHEDULES).optional(),
    keep: z.number().int().min(1).max(BACKUP_KEEP_MAX).optional(),
  })
  .refine((v) => v.schedule !== undefined || v.keep !== undefined, 'Nothing to change');

export function backupRoutes(app: FastifyInstance, db: Db, dataDir: string): void {
  const dir = backupDir(dataDir);

  app.post('/api/import/preview', { bodyLimit: IMPORT_BODY_LIMIT }, async (req) => {
    const { file } = z.object({ file: z.unknown() }).parse(req.body);
    return previewImport(db, parseExport(file));
  });

  app.post('/api/import', { bodyLimit: IMPORT_BODY_LIMIT }, async (req): Promise<ImportResult> => {
    const input = importSchema.parse(req.body);
    const data = parseExport(input.file);
    // Replacing everything: keep a copy of the data as it was, just in case.
    let backup: string | null = null;
    if (input.mode === 'replace') {
      try {
        backup = createBackup(db, dir, new Date(), 'before-import').name;
        pruneBackups(dir, getBackupSettings(db).keep);
      } catch (err) {
        req.log.error({ err }, 'Backup before import failed');
      }
    }
    return { ...runImport(db, data, input.mode, input.onConflict), backup };
  });

  app.get('/api/backups', async () => backupStatus(db, dir));

  app.put('/api/backups/settings', async (req) => {
    setBackupSettings(db, backupSettingsSchema.parse(req.body));
    pruneBackups(dir, getBackupSettings(db).keep);
    return backupStatus(db, dir);
  });

  app.post('/api/backups', async () => {
    const file = createBackup(db, dir);
    pruneBackups(dir, getBackupSettings(db).keep);
    return { file, status: backupStatus(db, dir) };
  });

  app.get('/api/backups/:name', async (req, reply) => {
    const { name } = z.object({ name: z.string().regex(BACKUP_NAME_RE) }).safeParse(req.params).data ?? {};
    const file = name ? path.join(dir, name) : null;
    if (!file || !fs.existsSync(file)) throw notFound('Backup');
    reply.header('Content-Disposition', `attachment; filename="${name}"`).header('Cache-Control', 'no-store');
    reply.type('application/vnd.sqlite3');
    return reply.send(fs.createReadStream(file));
  });
}
