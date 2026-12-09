import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { SEARCH_QUERY_MAX, type SearchResponse } from '@shared/search';
import type { Db } from '../db/database';
import { badRequest } from '../errors';
import { searchEntries } from '../services/search';
import { optionalDate } from './params';

export function searchRoutes(app: FastifyInstance, db: Db): void {
  app.get('/api/search', async (req): Promise<SearchResponse> => {
    const q = z
      .object({
        q: z.string().max(SEARCH_QUERY_MAX),
        categoryId: z.coerce.number().int().positive().optional(),
        from: optionalDate,
        to: optionalDate,
        offset: z.coerce.number().int().min(0).optional(),
        limit: z.coerce.number().int().min(1).max(100).optional(),
      })
      .parse(req.query);
    if (q.from && q.to && q.to < q.from) throw badRequest('"to" must not be before "from"');
    return searchEntries(db, q);
  });
}
