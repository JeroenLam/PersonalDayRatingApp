import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { REPORT_PERIODS } from '@shared/reports';
import type { Db } from '../db/database';
import { badRequest } from '../errors';
import { getPeriodReport, getWeekdayAverages } from '../services/reports';
import { dateParam, optionalDate } from './params';

export function reportRoutes(app: FastifyInstance, db: Db): void {
  app.get('/api/reports/weekdays', async (req) => {
    const { from, to } = z.object({ from: dateParam, to: dateParam }).parse(req.query);
    if (to < from) throw badRequest('"to" must not be before "from"');
    return getWeekdayAverages(db, from, to);
  });

  // `today` comes from the client, which knows the user's local date.
  app.get('/api/reports/period', async (req) => {
    const q = z.object({ period: z.enum(REPORT_PERIODS), date: dateParam, today: optionalDate }).parse(req.query);
    return getPeriodReport(db, q.period, q.date, q.today);
  });
}
