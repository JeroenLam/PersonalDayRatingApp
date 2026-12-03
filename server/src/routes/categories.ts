import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { categoryCreateSchema, categoryOrderSchema, categoryUpdateSchema } from '@shared/validation';
import type { Db } from '../db/database';
import {
  archiveCategory,
  categoryUsage,
  createCategory,
  deleteCategory,
  getCategory,
  listCategories,
  reorderCategories,
  restoreCategory,
  updateCategory,
} from '../services/categories';
import { boolQuery, idParam, optionalInt } from './params';

export function categoryRoutes(app: FastifyInstance, db: Db): void {
  app.get('/api/categories', async (req) => {
    const { includeArchived } = z.object({ includeArchived: boolQuery }).parse(req.query);
    return listCategories(db, { includeArchived });
  });

  app.get('/api/categories/:id', async (req) => getCategory(db, idParam.parse((req.params as { id: string }).id)));

  app.post('/api/categories', async (req, reply) => {
    const category = createCategory(db, categoryCreateSchema.parse(req.body));
    return reply.code(201).send(category);
  });

  app.patch('/api/categories/:id', async (req) => {
    const id = idParam.parse((req.params as { id: string }).id);
    return updateCategory(db, id, categoryUpdateSchema.parse(req.body));
  });

  app.get('/api/categories/:id/usage', async (req) => {
    const id = idParam.parse((req.params as { id: string }).id);
    const { min, max } = z.object({ min: optionalInt, max: optionalInt }).parse(req.query);
    return categoryUsage(db, id, min !== undefined && max !== undefined ? { min, max } : undefined);
  });

  app.post('/api/categories/:id/archive', async (req) =>
    archiveCategory(db, idParam.parse((req.params as { id: string }).id)),
  );

  app.post('/api/categories/:id/restore', async (req) =>
    restoreCategory(db, idParam.parse((req.params as { id: string }).id)),
  );

  app.delete('/api/categories/:id', async (req) => {
    const id = idParam.parse((req.params as { id: string }).id);
    const { confirm } = z.object({ confirm: boolQuery }).parse(req.query);
    return deleteCategory(db, id, confirm);
  });

  app.put('/api/categories/order', async (req) => reorderCategories(db, categoryOrderSchema.parse(req.body).ids));
}
