import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { goalCreateSchema, goalUpdateSchema } from '@shared/goals';
import type { Db } from '../db/database';
import { createGoal, deleteGoal, goalProgress, listGoals, setGoalActive, updateGoal } from '../services/goals';
import { idParam, optionalDate } from './params';

export function goalRoutes(app: FastifyInstance, db: Db): void {
  const idOf = (params: unknown) => z.object({ id: idParam }).parse(params).id;

  app.get('/api/goals', async () => listGoals(db));

  // Progress in the period holding `date` (default: today in the app's time zone).
  app.get('/api/goals/progress', async (req) =>
    goalProgress(db, z.object({ date: optionalDate }).parse(req.query).date),
  );

  app.post('/api/goals', async (req, reply) => reply.code(201).send(createGoal(db, goalCreateSchema.parse(req.body))));

  app.patch('/api/goals/:id', async (req) => updateGoal(db, idOf(req.params), goalUpdateSchema.parse(req.body)));

  app.post('/api/goals/:id/archive', async (req) => setGoalActive(db, idOf(req.params), false));
  app.post('/api/goals/:id/restore', async (req) => setGoalActive(db, idOf(req.params), true));

  app.delete('/api/goals/:id', async (req, reply) => {
    deleteGoal(db, idOf(req.params));
    return reply.code(204).send();
  });
}
