import type { FastifyInstance } from 'fastify';
import { groupCreateSchema, groupUpdateSchema, orderSchema } from '@shared/validation';
import type { Db } from '../db/database';
import { createGroup, deleteGroup, listGroups, updateGroup } from '../services/groups';
import { applyOrder } from '../services/order';
import { idParam } from './params';

export function groupRoutes(app: FastifyInstance, db: Db): void {
  app.get('/api/groups', async () => listGroups(db));

  app.post('/api/groups', async (req, reply) => {
    const { name, fullWidth } = groupCreateSchema.parse(req.body);
    return reply.code(201).send(createGroup(db, name, fullWidth));
  });

  app.patch('/api/groups/:id', async (req) =>
    updateGroup(db, idParam.parse((req.params as { id: string }).id), groupUpdateSchema.parse(req.body)),
  );

  app.delete('/api/groups/:id', async (req) => deleteGroup(db, idParam.parse((req.params as { id: string }).id)));

  // One order for groups and categories: see services/order.ts.
  app.put('/api/order', async (req) => {
    applyOrder(db, orderSchema.parse(req.body).items);
    return { ok: true };
  });
}
