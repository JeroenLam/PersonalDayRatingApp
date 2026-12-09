import { describe, expect, it } from 'vitest';
import type { Reminder } from '@shared/types';
import { PushFailure, type NotificationPayload, type PushSender, type PushTarget } from '../src/services/push';
import { isDue, localMoment, missingRequired, reminderBody, runDueReminders, setTimeZone } from '../src/services/reminders';
import { createTestApp } from './helpers';

/** A fake push service that records what it was asked to send. */
function fakeSender(fail: (t: PushTarget) => PushFailure | null = () => null) {
  const sent: { endpoint: string; payload: NotificationPayload }[] = [];
  const send: PushSender = async (target, payload) => {
    const err = fail(target);
    if (err) throw err;
    sent.push({ endpoint: target.endpoint, payload });
  };
  return { sent, send };
}

const device = (n: number) => ({
  endpoint: `https://push.example.com/send/${n}`,
  keys: { p256dh: `key-${n}`, auth: `auth-${n}` },
  label: `Phone ${n}`,
});

const reminder = (over: Partial<Reminder> = {}): Reminder => ({
  id: 1,
  time: '20:00',
  days: [0, 1, 2, 3, 4, 5, 6],
  onlyIfNotFilled: false,
  message: null,
  enabled: true,
  createdAt: '',
  updatedAt: '',
  ...over,
});

describe('localMoment', () => {
  it('gives the wall-clock date, time and weekday in a time zone', () => {
    const now = new Date('2026-03-01T22:30:00Z'); // a Sunday in UTC
    expect(localMoment(now, 'UTC')).toEqual({ date: '2026-03-01', time: '22:30', weekday: 6 });
    expect(localMoment(now, 'Europe/Amsterdam')).toEqual({ date: '2026-03-01', time: '23:30', weekday: 6 });
    expect(localMoment(now, 'Asia/Tokyo')).toEqual({ date: '2026-03-02', time: '07:30', weekday: 0 });
    expect(localMoment(new Date('2026-03-01T00:05:00Z'), 'UTC').time).toBe('00:05');
  });
});

describe('isDue', () => {
  const at = (time: string, weekday = 2, date = '2026-03-04') => ({ date, time, weekday });

  it('is due from the reminder time for a short window', () => {
    expect(isDue(reminder(), null, at('19:59'))).toBe(false);
    expect(isDue(reminder(), null, at('20:00'))).toBe(true);
    expect(isDue(reminder(), null, at('20:14'))).toBe(true);
    expect(isDue(reminder(), null, at('20:15'))).toBe(false);
  });

  it('respects the chosen days, the enabled flag and the once-a-day rule', () => {
    expect(isDue(reminder({ days: [5, 6] }), null, at('20:00', 2))).toBe(false);
    expect(isDue(reminder({ days: [5, 6] }), null, at('20:00', 6))).toBe(true);
    expect(isDue(reminder({ enabled: false }), null, at('20:00'))).toBe(false);
    expect(isDue(reminder(), '2026-03-04', at('20:05'))).toBe(false);
    expect(isDue(reminder(), '2026-03-03', at('20:05'))).toBe(true);
  });
});

describe('reminders API', () => {
  it('creates, updates, lists and deletes reminders', async () => {
    const { call } = await createTestApp();
    const created = await call('POST', '/api/reminders', { time: '21:30', days: [4, 0, 0, 2], onlyIfNotFilled: true });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ time: '21:30', days: [0, 2, 4], onlyIfNotFilled: true, enabled: true, message: null });

    const updated = await call('PUT', `/api/reminders/${created.body.id}`, { days: [5, 6], message: '  Write it down  ' });
    expect(updated.body).toMatchObject({ time: '21:30', days: [5, 6], message: 'Write it down' });

    await call('POST', '/api/reminders', { time: '08:00' });
    const settings = (await call('GET', '/api/notifications')).body;
    expect(settings.reminders.map((r: Reminder) => r.time)).toEqual(['08:00', '21:30']);
    expect(settings.reminders[0].days).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(settings.publicKey).toMatch(/^[A-Za-z0-9_-]{80,}$/);
    // The key pair is stored, not regenerated.
    expect((await call('GET', '/api/notifications')).body.publicKey).toBe(settings.publicKey);

    expect((await call('DELETE', `/api/reminders/${created.body.id}`)).status).toBe(204);
    expect((await call('DELETE', `/api/reminders/${created.body.id}`)).status).toBe(404);
  });

  it('validates times, days and time zones', async () => {
    const { call } = await createTestApp();
    expect((await call('POST', '/api/reminders', { time: '24:00' })).status).toBe(400);
    expect((await call('POST', '/api/reminders', { time: '7:00' })).status).toBe(400);
    expect((await call('POST', '/api/reminders', { time: '07:00', days: [] })).status).toBe(400);
    expect((await call('POST', '/api/reminders', { time: '07:00', days: [7] })).status).toBe(400);
    expect((await call('PUT', '/api/notifications/time-zone', { timeZone: 'Mars/Olympus' })).status).toBe(400);
    expect((await call('PUT', '/api/notifications/time-zone', { timeZone: 'Europe/Amsterdam' })).status).toBe(200);
    expect((await call('GET', '/api/notifications')).body.timeZone).toBe('Europe/Amsterdam');
  });

  it('registers devices once per endpoint and removes them', async () => {
    const { call } = await createTestApp();
    const first = await call('POST', '/api/notifications/devices', device(1));
    expect(first.status).toBe(201);
    await call('POST', '/api/notifications/devices', { ...device(1), label: 'Renamed' });
    await call('POST', '/api/notifications/devices', device(2));
    let devices = (await call('GET', '/api/notifications')).body.devices;
    expect(devices.map((d: { label: string }) => d.label)).toEqual(['Renamed', 'Phone 2']);
    expect(JSON.stringify(devices)).not.toContain('auth-1');

    expect((await call('POST', '/api/notifications/devices/remove', { endpoint: device(1).endpoint })).body).toEqual({ removed: 1 });
    expect((await call('DELETE', `/api/notifications/devices/${devices[1].id}`)).status).toBe(204);
    devices = (await call('GET', '/api/notifications')).body.devices;
    expect(devices).toEqual([]);
    expect((await call('POST', '/api/notifications/devices', { ...device(3), endpoint: 'http://insecure.example.com' })).status).toBe(400);
  });

  it('sends a test notification and drops expired subscriptions', async () => {
    const fake = fakeSender((t) =>
      t.endpoint.endsWith('/2') ? new PushFailure('gone', true) : t.endpoint.endsWith('/3') ? new PushFailure('down', false) : null,
    );
    const { call } = await createTestApp({ pushSender: fake.send });
    for (const n of [1, 2, 3]) await call('POST', '/api/notifications/devices', device(n));
    const res = await call('POST', '/api/notifications/test');
    expect(res.body).toEqual({ sent: 1, failed: 1, removed: 1 });
    expect(fake.sent[0]!.payload.body).toContain('Test notification');
    const devices = (await call('GET', '/api/notifications')).body.devices;
    expect(devices.map((d: { label: string }) => d.label)).toEqual(['Phone 1', 'Phone 3']);
    expect(devices[0].lastSuccessAt).not.toBeNull();
  });

  it('requires a login', async () => {
    const { app } = await createTestApp({ login: false });
    expect((await app.inject({ method: 'GET', url: '/api/notifications' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/reminders', payload: { time: '08:00' } })).statusCode).toBe(401);
  });
});

describe('reminderBody', () => {
  it('adds the missing required categories to the message', () => {
    expect(reminderBody('Fill it in', [])).toBe('Fill it in');
    expect(reminderBody(null, ['Mood'])).toBe('How was your day? Take a minute to fill in your diary.\nStill to fill in: Mood');
  });
});

describe('runDueReminders', () => {
  it('sends each due reminder once per day, in the configured time zone', async () => {
    const fake = fakeSender();
    const { call, db } = await createTestApp({ pushSender: fake.send });
    await call('POST', '/api/notifications/devices', device(1));
    await call('POST', '/api/reminders', { time: '21:00', message: 'Evening check-in' });
    await call('POST', '/api/reminders', { time: '21:00', days: [0], message: 'Mondays only' });
    setTimeZone(db, 'Europe/Amsterdam');

    // 20:00 UTC on Wednesday 4 March 2026 is 21:00 in Amsterdam.
    const run = await runDueReminders(db, fake.send, new Date('2026-03-04T20:00:00Z'));
    expect(run).toEqual({ due: 1, skippedFilled: 0, sent: 1 });
    expect(fake.sent.map((s) => s.payload.body)).toEqual(['Evening check-in']);
    expect(fake.sent[0]!.payload).toMatchObject({ url: '/', tag: 'reminder-2026-03-04' });

    expect((await runDueReminders(db, fake.send, new Date('2026-03-04T20:05:00Z'))).due).toBe(0);
    expect((await runDueReminders(db, fake.send, new Date('2026-03-05T20:01:00Z'))).due).toBe(1);
  });

  it('skips "only if not filled" reminders when the day has a value', async () => {
    const fake = fakeSender();
    const { call, db } = await createTestApp({ pushSender: fake.send, seed: true });
    setTimeZone(db, 'UTC');
    await call('POST', '/api/notifications/devices', device(1));
    await call('POST', '/api/reminders', { time: '09:00', onlyIfNotFilled: true });
    const categories = (await call('GET', '/api/categories')).body;
    await call('PUT', `/api/days/2026-03-04/values/${categories[0].id}`, { value: 7 });

    expect(await runDueReminders(db, fake.send, new Date('2026-03-04T09:00:00Z'))).toEqual({ due: 1, skippedFilled: 1, sent: 0 });
    expect(await runDueReminders(db, fake.send, new Date('2026-03-05T09:00:00Z'))).toEqual({ due: 1, skippedFilled: 0, sent: 1 });
  });

  it('with required categories, sends until every required one is filled, and lists what is missing', async () => {
    const fake = fakeSender();
    const { call, db } = await createTestApp({ pushSender: fake.send, seed: true });
    setTimeZone(db, 'UTC');
    await call('POST', '/api/notifications/devices', device(1));
    await call('POST', '/api/notifications/devices', device(2));
    await call('POST', '/api/reminders', { time: '09:00', onlyIfNotFilled: true });
    const categories = (await call('GET', '/api/categories')).body as { id: number; name: string }[];
    const id = (name: string) => categories.find((c) => c.name === name)!.id;
    // A required yes/no property is "no" unless marked yes, so it is never missing.
    for (const name of ['Day score', 'Sleep score', 'Goals for tomorrow', 'Did exercise']) {
      await call('PATCH', `/api/categories/${id(name)}`, { required: true });
    }

    // Something recorded, but not every required category: still sent, to every device.
    await call('PUT', `/api/days/2026-03-04/values/${id('Day score')}`, { value: 7 });
    expect(missingRequired(db, '2026-03-04')).toEqual(['Sleep score', 'Goals for tomorrow']);
    expect(await runDueReminders(db, fake.send, new Date('2026-03-04T09:00:00Z'))).toEqual({ due: 1, skippedFilled: 0, sent: 2 });
    expect(fake.sent[0]!.payload.body).toBe(
      'How was your day? Take a minute to fill in your diary.\nStill to fill in: Sleep score, Goals for tomorrow',
    );

    // All required ratings and text filled: skipped.
    await call('PUT', `/api/days/2026-03-05/values/${id('Day score')}`, { value: 6 });
    await call('PUT', `/api/days/2026-03-05/values/${id('Sleep score')}`, { value: 8 });
    await call('PUT', `/api/days/2026-03-05/values/${id('Goals for tomorrow')}`, { value: 'Walk' });
    expect(await runDueReminders(db, fake.send, new Date('2026-03-05T09:00:00Z'))).toEqual({ due: 1, skippedFilled: 1, sent: 0 });

    // Archived required categories no longer count.
    await call('POST', `/api/categories/${id('Goals for tomorrow')}/archive`);
    expect(missingRequired(db, '2026-03-04')).toEqual(['Sleep score']);
  });

  it('treats only required yes/no properties as "complete when anything is recorded"', async () => {
    const fake = fakeSender();
    const { call, db } = await createTestApp({ pushSender: fake.send, seed: true });
    setTimeZone(db, 'UTC');
    await call('POST', '/api/notifications/devices', device(1));
    await call('POST', '/api/reminders', { time: '09:00', onlyIfNotFilled: true });
    const categories = (await call('GET', '/api/categories')).body as { id: number; name: string }[];
    const exercise = categories.find((c) => c.name === 'Did exercise')!.id;
    await call('PATCH', `/api/categories/${exercise}`, { required: true });
    // No required rating or text: the old rule applies (nothing recorded yet → send).
    expect((await runDueReminders(db, fake.send, new Date('2026-03-04T09:00:00Z'))).sent).toBe(1);
    expect(fake.sent[0]!.payload.body).not.toContain('Still to fill in');
  });

  it('can send again today after the time is changed', async () => {
    const fake = fakeSender();
    const { call, db } = await createTestApp({ pushSender: fake.send });
    setTimeZone(db, 'UTC');
    await call('POST', '/api/notifications/devices', device(1));
    const { id } = (await call('POST', '/api/reminders', { time: '09:00' })).body;
    await runDueReminders(db, fake.send, new Date('2026-03-04T09:00:00Z'));
    await call('PUT', `/api/reminders/${id}`, { time: '10:00' });
    expect((await runDueReminders(db, fake.send, new Date('2026-03-04T10:00:00Z'))).sent).toBe(1);
  });
});
