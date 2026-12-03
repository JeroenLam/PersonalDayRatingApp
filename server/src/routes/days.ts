import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { valueBodySchema } from '@shared/validation';
import type { ValuesResponse } from '@shared/types';
import type { Db } from '../db/database';
import { badRequest } from '../errors';
import { getDay, listDays, setValue, valuesForCategory } from '../services/days';
import { dateParam, idParam, optionalDate, optionalInt } from './params';

export function dayRoutes(app: FastifyInstance, db: Db): void {
  app.get('/api/days', async (req) => {
    const q = z
      .object({
        from: optionalDate,
        to: optionalDate,
        before: optionalDate,
        categoryId: optionalInt,
        limit: optionalInt,
      })
      .parse(req.query);
    return listDays(db, q);
  });

  app.get('/api/days/:date', async (req) => getDay(db, dateParam.parse((req.params as { date: string }).date)));

  app.put('/api/days/:date/values/:categoryId', async (req) => {
    const params = req.params as { date: string; categoryId: string };
    const date = dateParam.parse(params.date);
    const categoryId = idParam.parse(params.categoryId);
    const { value } = valueBodySchema.parse(req.body);
    return { date, categoryId, value: setValue(db, date, categoryId, value) };
  });

  app.get('/api/values', async (req): Promise<ValuesResponse> => {
    const q = z.object({ categoryId: idParam, from: dateParam, to: dateParam }).parse(req.query);
    if (q.to < q.from) throw badRequest('"to" must not be before "from"');
    return { ...q, points: valuesForCategory(db, q.categoryId, q.from, q.to) };
  });
}
