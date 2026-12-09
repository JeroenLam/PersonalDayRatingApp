import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { BooleanStatsResponse } from '@shared/booleanStats';
import type { Db } from '../db/database';
import { badRequest } from '../errors';
import { getBooleanStats } from '../services/booleanStats';
import { dateParam } from './params';

export function booleanStatsRoutes(app: FastifyInstance, db: Db): void {
  app.get('/api/stats/booleans', async (req): Promise<BooleanStatsResponse> => {
    const q = z.object({ from: dateParam, to: dateParam }).parse(req.query);
    if (q.to < q.from) throw badRequest('"to" must not be before "from"');
    return getBooleanStats(db, q.from, q.to);
  });
}
