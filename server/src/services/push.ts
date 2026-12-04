import * as webpush from 'web-push';
import { WebPushError } from 'web-push';
import type { PushResult } from '@shared/types';
import type { Config } from '../config';
import { nowIso, type Db } from '../db/database';
import { getSetting, setSetting } from './settings';

const SETTING_VAPID_PUBLIC = 'vapid_public_key';
const SETTING_VAPID_PRIVATE = 'vapid_private_key';

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface NotificationPayload {
  title: string;
  body: string;
  /** Page to open when the notification is tapped. */
  url: string;
  /** Notifications with the same tag replace each other. */
  tag: string;
}

/** Thrown by a sender; `gone` means the subscription no longer exists. */
export class PushFailure extends Error {
  constructor(
    message: string,
    readonly gone: boolean,
  ) {
    super(message);
  }
}

export type PushSender = (target: PushTarget, payload: NotificationPayload) => Promise<void>;

/** The server's VAPID key pair, generated and stored on first use. */
export function vapidKeys(db: Db): { publicKey: string; privateKey: string } {
  const publicKey = getSetting(db, SETTING_VAPID_PUBLIC);
  const privateKey = getSetting(db, SETTING_VAPID_PRIVATE);
  if (publicKey && privateKey) return { publicKey, privateKey };
  const keys = webpush.generateVAPIDKeys();
  setSetting(db, SETTING_VAPID_PUBLIC, keys.publicKey);
  setSetting(db, SETTING_VAPID_PRIVATE, keys.privateKey);
  return keys;
}

/** Sends through the browser vendors' push services with Web Push (RFC 8030, VAPID). */
export function webPushSender(db: Db, config: Pick<Config, 'pushSubject' | 'pushProxy'>): PushSender {
  return async (target, payload) => {
    const { publicKey, privateKey } = vapidKeys(db);
    try {
      await webpush.sendNotification(target, JSON.stringify(payload), {
        vapidDetails: { subject: config.pushSubject, publicKey, privateKey },
        TTL: 60 * 60,
        urgency: 'normal',
        timeout: 15_000,
        ...(config.pushProxy ? { proxy: config.pushProxy } : {}),
      });
    } catch (err) {
      const status = err instanceof WebPushError ? err.statusCode : 0;
      throw new PushFailure(
        err instanceof Error ? err.message : String(err),
        status === 404 || status === 410,
      );
    }
  };
}

interface SubscriptionRow {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
}

/**
 * Send one notification to every subscribed device. Expired subscriptions
 * are removed; other failures are counted and logged by the caller.
 */
export async function sendToAllDevices(
  db: Db,
  send: PushSender,
  payload: NotificationPayload,
  onError: (err: unknown) => void = () => undefined,
): Promise<PushResult> {
  const rows = db.prepare('SELECT id, endpoint, p256dh, auth FROM push_subscription').all() as unknown as SubscriptionRow[];
  const result: PushResult = { sent: 0, failed: 0, removed: 0 };
  await Promise.all(
    rows.map(async (row) => {
      try {
        await send({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload);
        db.prepare('UPDATE push_subscription SET last_success_at = ? WHERE id = ?').run(nowIso(), row.id);
        result.sent++;
      } catch (err) {
        if (err instanceof PushFailure && err.gone) {
          db.prepare('DELETE FROM push_subscription WHERE id = ?').run(row.id);
          result.removed++;
        } else {
          result.failed++;
          onError(err);
        }
      }
    }),
  );
  return result;
}
