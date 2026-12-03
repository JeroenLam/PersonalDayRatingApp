import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { trackingStartSchema } from '@shared/validation';
import type { SettingsResponse } from '@shared/types';
import type { Db } from '../db/database';
import { getSetting, SETTING_PASSWORD_SOURCE } from '../services/settings';
import { getStats } from '../services/stats';
import { getSummary, getTrackingStart, setTrackingStart } from '../services/summary';
import { dateParam } from './params';

export function summaryRoutes(app: FastifyInstance, db: Db): void {
  const settings = (): SettingsResponse => ({
    trackingStartDate: getTrackingStart(db),
    passwordSource: getSetting(db, SETTING_PASSWORD_SOURCE) as SettingsResponse['passwordSource'],
  });

  // `today` comes from the client, which knows the user's local date.
  app.get('/api/summary', async (req) => getSummary(db, z.object({ today: dateParam }).parse(req.query).today));

  app.get('/api/stats', async (req) => getStats(db, z.object({ today: dateParam }).parse(req.query).today));

  app.get('/api/settings', async () => settings());

  app.put('/api/settings/tracking-start', async (req) => {
    setTrackingStart(db, trackingStartSchema.parse(req.body).date);
    return settings();
  });
}
