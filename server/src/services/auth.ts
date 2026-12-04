import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import type { Db } from '../db/database';
import { nowIso } from '../db/database';
import { DEFAULT_PASSWORD } from '@shared/fields';
import { getSetting, setSetting, SETTING_PASSWORD_HASH, SETTING_PASSWORD_SOURCE } from './settings';

const scrypt = (password: string, salt: Buffer, keylen: number, opts: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCb(password, salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))),
  );

const PARAMS = { N: 2 ** 15, r: 8, p: 1 };
const KEYLEN = 64;

/** Hash as `scrypt$N$r$p$<salt b64>$<hash b64>`. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, KEYLEN, { ...PARAMS, maxmem: 128 * PARAMS.N * PARAMS.r * 2 });
  return ['scrypt', PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, saltB64, keyB64] = stored.split('$');
  if (algo !== 'scrypt' || !saltB64 || !keyB64) return false;
  const N = Number(n);
  const R = Number(r);
  const expected = Buffer.from(keyB64, 'base64');
  const key = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length, {
    N,
    r: R,
    p: Number(p),
    maxmem: 128 * N * R * 2,
  });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

export type PasswordSource = 'env' | 'app' | 'default';

export function passwordConfigured(db: Db): boolean {
  return getSetting(db, SETTING_PASSWORD_HASH) !== null;
}

export async function setPassword(db: Db, password: string, source: PasswordSource): Promise<void> {
  setSetting(db, SETTING_PASSWORD_HASH, await hashPassword(password));
  setSetting(db, SETTING_PASSWORD_SOURCE, source);
}

/** True while the built-in default password is in use; then only a password change is allowed. */
export function mustChangePassword(db: Db): boolean {
  return getSetting(db, SETTING_PASSWORD_SOURCE) === 'default';
}

/**
 * On start: when no password is stored yet, or a reset is requested, store
 * DIARY_PASSWORD, or the default password (to be changed at first login) when
 * the variable is not set. After a change in the app the variable is ignored.
 */
export async function initPassword(
  db: Db,
  initial: string | null,
  reset: boolean,
): Promise<'set' | 'default' | 'reset' | 'reset-default' | 'kept'> {
  const configured = passwordConfigured(db);
  if (configured && !reset) return 'kept';
  await setPassword(db, initial ?? DEFAULT_PASSWORD, initial ? 'env' : 'default');
  if (!configured) return initial ? 'set' : 'default';
  revokeAllSessions(db);
  return initial ? 'reset' : 'reset-default';
}

export async function checkPassword(db: Db, password: string): Promise<boolean> {
  const stored = getSetting(db, SETTING_PASSWORD_HASH);
  return stored !== null && verifyPassword(password, stored);
}

// ---- Sessions ----

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Create a session and return its token (only the hash is stored). */
export function createSession(db: Db): string {
  const token = randomBytes(32).toString('base64url');
  const now = nowIso();
  db.prepare('INSERT INTO session (token_hash, created_at, last_seen_at) VALUES (?, ?, ?)').run(hashToken(token), now, now);
  return token;
}

/** Returns the session's last-seen time when valid, otherwise null. */
export function findSession(db: Db, token: string | undefined): { lastSeenAt: string } | null {
  if (!token) return null;
  const row = db.prepare('SELECT last_seen_at FROM session WHERE token_hash = ?').get(hashToken(token)) as
    | { last_seen_at: string }
    | undefined;
  return row ? { lastSeenAt: row.last_seen_at } : null;
}

export function touchSession(db: Db, token: string): void {
  db.prepare('UPDATE session SET last_seen_at = ? WHERE token_hash = ?').run(nowIso(), hashToken(token));
}

export function revokeSession(db: Db, token: string): void {
  db.prepare('DELETE FROM session WHERE token_hash = ?').run(hashToken(token));
}

export function revokeAllSessions(db: Db): void {
  db.exec('DELETE FROM session');
}

// ---- Login rate limit ----

/** Fixed-window limiter: at most `limit` failed attempts per `windowMs` per key. */
export class AttemptLimiter {
  private attempts = new Map<string, number[]>();
  constructor(
    private readonly limit = 5,
    private readonly windowMs = 60_000,
  ) {}

  private recent(key: string, now: number): number[] {
    const list = (this.attempts.get(key) ?? []).filter((t) => now - t < this.windowMs);
    this.attempts.set(key, list);
    return list;
  }

  isBlocked(key: string, now = Date.now()): boolean {
    return this.recent(key, now).length >= this.limit;
  }

  recordFailure(key: string, now = Date.now()): void {
    this.recent(key, now).push(now);
  }

  reset(key: string): void {
    this.attempts.delete(key);
  }
}
