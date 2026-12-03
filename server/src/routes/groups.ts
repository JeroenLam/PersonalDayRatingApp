import type { FastifyInstance } from 'fastify';
import { groupCreateSchema, groupOrderSchema, groupUpdateSchema } from '@shared/validation';
import type { Db } from '../db/database';
import { createGroup, deleteGroup, listGroups, renameGroup, reorderGroups } from '../services/groups';
import { idParam } from './params';

export function groupRoutes(app: FastifyInstance, db: Db): void {
  app.get('/api/groups', async () => listGroups(db));

  app.post('/api/groups', async (req, reply) =>
    reply.code(201).send(createGroup(db, groupCreateSchema.parse(req.body).name)),
  );

  app.patch('/api/groups/:id', async (req) =>
    renameGroup(db, idParam.parse((req.params as { id: string }).id), groupUpdateSchema.parse(req.body).name),
  );

  app.delete('/api/groups/:id', async (req) => deleteGroup(db, idParam.parse((req.params as { id: string }).id)));

  app.put('/api/groups/order', async (req) => reorderGroups(db, groupOrderSchema.parse(req.body).ids));
}
