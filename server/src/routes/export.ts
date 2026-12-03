import type { FastifyInstance } from 'fastify';
import { localDate } from '@shared/dates';
import type { Db } from '../db/database';
import { buildCsvExport, buildJsonExport } from '../services/export';

export function exportRoutes(app: FastifyInstance, db: Db): void {
  const attachment = (ext: string) => `attachment; filename="diary-export-${localDate()}.${ext}"`;

  app.get('/api/export.json', async (_req, reply) => {
    reply.header('Content-Disposition', attachment('json')).header('Cache-Control', 'no-store');
    reply.type('application/json; charset=utf-8');
    return JSON.stringify(buildJsonExport(db), null, 2);
  });

  app.get('/api/export.csv', async (_req, reply) => {
    reply.header('Content-Disposition', attachment('csv')).header('Cache-Control', 'no-store');
    reply.type('text/csv; charset=utf-8');
    return buildCsvExport(db);
  });
}
