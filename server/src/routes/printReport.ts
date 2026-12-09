import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { diffDays } from '@shared/dates';
import { PRINT_REPORT_MAX_DAYS, type PrintReportResponse } from '@shared/printReport';
import type { Db } from '../db/database';
import { badRequest } from '../errors';
import { getPrintReport } from '../services/printReport';
import { dateParam } from './params';

export function printReportRoutes(app: FastifyInstance, db: Db): void {
  app.get('/api/print-report', async (req, reply): Promise<PrintReportResponse> => {
    const q = z.object({ from: dateParam, to: dateParam }).parse(req.query);
    if (q.to < q.from) throw badRequest('"to" must not be before "from"');
    if (diffDays(q.from, q.to) + 1 > PRINT_REPORT_MAX_DAYS) {
      throw badRequest(`The period can be at most ${PRINT_REPORT_MAX_DAYS} days`);
    }
    // Diary contents: keep them out of shared caches.
    reply.header('Cache-Control', 'no-store');
    return getPrintReport(db, q.from, q.to);
  });
}
