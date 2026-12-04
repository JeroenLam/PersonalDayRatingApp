import type { FastifyInstance } from 'fastify';
import type { NotificationSettings, PushDevice, PushResult } from '@shared/types';
import {
  pushSubscriptionSchema,
  pushUnsubscribeSchema,
  reminderCreateSchema,
  reminderUpdateSchema,
  timeZoneSchema,
} from '@shared/validation';
import { nowIso, type Db } from '../db/database';
import { notFound } from '../errors';
import { sendToAllDevices, vapidKeys, type PushSender } from '../services/push';
import {
  createReminder,
  deleteReminder,
  getTimeZone,
  listReminders,
  setTimeZone,
  updateReminder,
} from '../services/reminders';
import { idParam } from './params';
import { z } from 'zod';

interface DeviceRow {
  id: number;
  label: string;
  created_at: string;
  last_success_at: string | null;
}

const toDevice = (r: DeviceRow): PushDevice => ({
  id: r.id,
  label: r.label,
  createdAt: r.created_at,
  lastSuccessAt: r.last_success_at,
});

export function notificationRoutes(app: FastifyInstance, db: Db, send: PushSender): void {
  const devices = () =>
    (db.prepare('SELECT id, label, created_at, last_success_at FROM push_subscription ORDER BY id').all() as unknown as DeviceRow[]).map(
      toDevice,
    );
  const idOf = (params: unknown) => z.object({ id: idParam }).parse(params).id;

  app.get(
    '/api/notifications',
    async (): Promise<NotificationSettings> => ({
      publicKey: vapidKeys(db).publicKey,
      timeZone: getTimeZone(db),
      reminders: listReminders(db),
      devices: devices(),
    }),
  );

  app.put('/api/notifications/time-zone', async (req) => {
    const { timeZone } = timeZoneSchema.parse(req.body);
    setTimeZone(db, timeZone);
    return { timeZone };
  });

  // Subscribing again from the same browser updates its keys and label.
  app.post('/api/notifications/devices', async (req, reply): Promise<PushDevice> => {
    const sub = pushSubscriptionSchema.parse(req.body);
    db.prepare(
      `INSERT INTO push_subscription (endpoint, p256dh, auth, label, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, label = excluded.label`,
    ).run(sub.endpoint, sub.keys.p256dh, sub.keys.auth, sub.label, nowIso());
    reply.code(201);
    return toDevice(
      db.prepare('SELECT id, label, created_at, last_success_at FROM push_subscription WHERE endpoint = ?').get(sub.endpoint) as unknown as DeviceRow,
    );
  });

  app.post('/api/notifications/devices/remove', async (req) => {
    const { endpoint } = pushUnsubscribeSchema.parse(req.body);
    const { changes } = db.prepare('DELETE FROM push_subscription WHERE endpoint = ?').run(endpoint);
    return { removed: Number(changes) };
  });

  app.delete('/api/notifications/devices/:id', async (req, reply) => {
    const { changes } = db.prepare('DELETE FROM push_subscription WHERE id = ?').run(idOf(req.params));
    if (!changes) throw notFound('Device not found');
    reply.code(204);
  });

  app.post(
    '/api/notifications/test',
    async (req): Promise<PushResult> =>
      sendToAllDevices(
        db,
        send,
        { title: 'Day Rater Diary', body: 'Test notification: reminders will arrive like this.', url: '/settings', tag: 'test' },
        (err) => req.log.warn({ err }, 'Test notification failed'),
      ),
  );

  app.post('/api/reminders', async (req, reply) => {
    const reminder = createReminder(db, reminderCreateSchema.parse(req.body));
    reply.code(201);
    return reminder;
  });

  app.put('/api/reminders/:id', async (req) => updateReminder(db, idOf(req.params), reminderUpdateSchema.parse(req.body)));

  app.delete('/api/reminders/:id', async (req, reply) => {
    deleteReminder(db, idOf(req.params));
    reply.code(204);
  });
}
