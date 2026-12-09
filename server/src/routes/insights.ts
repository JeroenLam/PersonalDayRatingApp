import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/database';
import { badRequest } from '../errors';
import { getInsights } from '../services/insights';
import { dateParam, optionalDate } from './params';

export function insightsRoutes(app: FastifyInstance, db: Db): void {
  // `to` comes from the client, which knows the user's local date; without `from` it covers all time.
  app.get('/api/insights', async (req) => {
    const q = z.object({ from: optionalDate, to: dateParam }).parse(req.query);
    if (q.from && q.to < q.from) throw badRequest('"to" must not be before "from"');
    return getInsights(db, q.from ?? null, q.to);
  });
}
