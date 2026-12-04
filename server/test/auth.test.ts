import { describe, expect, it } from 'vitest';
import { AttemptLimiter, hashPassword, verifyPassword, initPassword, checkPassword } from '../src/services/auth';
import { migrate, openDatabase } from '../src/db/database';
import { getSetting, SETTING_PASSWORD_HASH, SETTING_PASSWORD_SOURCE } from '../src/services/settings';
import { DEFAULT_PASSWORD } from '@shared/fields';
import { createTestApp, TEST_PASSWORD } from './helpers';

const cookieOf = (res: { cookies: { name: string; value: string }[] }) => {
  const c = res.cookies.find((x) => x.name === 'diary_session');
  return c ? `diary_session=${c.value}` : undefined;
};

describe('password hashing', () => {
  it('verifies the right password and rejects others', async () => {
    const hash = await hashPassword('correct horse');
    expect(hash).toMatch(/^scrypt\$/);
    expect(hash).not.toContain('correct horse');
    expect(await verifyPassword('correct horse', hash)).toBe(true);
    expect(await verifyPassword('wrong horse', hash)).toBe(false);
    expect(await verifyPassword('x', 'garbage')).toBe(false);
  });

  it('salts every hash', async () => {
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'));
  });
});

describe('initPassword', () => {
  const fresh = () => {
    const db = openDatabase(':memory:');
    migrate(db);
    return db;
  };

  it('stores DIARY_PASSWORD only when nothing is stored', async () => {
    const db = fresh();
    expect(await initPassword(db, 'first-pass', false)).toBe('set');
    expect(getSetting(db, SETTING_PASSWORD_SOURCE)).toBe('env');
    expect(await initPassword(db, 'other-pass', false)).toBe('kept');
    expect(await checkPassword(db, 'first-pass')).toBe(true);
    expect(await checkPassword(db, 'other-pass')).toBe(false);
  });

  it('falls back to the default password, which must be changed', async () => {
    const db = fresh();
    expect(await initPassword(db, null, false)).toBe('default');
    expect(getSetting(db, SETTING_PASSWORD_SOURCE)).toBe('default');
    expect(await checkPassword(db, DEFAULT_PASSWORD)).toBe(true);
    expect(await initPassword(db, 'later-pass', false)).toBe('kept');
    // A reset without DIARY_PASSWORD goes back to the default password.
    expect(await initPassword(db, null, true)).toBe('reset-default');
    expect(await checkPassword(db, DEFAULT_PASSWORD)).toBe(true);
  });

  it('overwrites the stored password when a reset is requested', async () => {
    const db = fresh();
    await initPassword(db, 'first-pass', false);
    expect(await initPassword(db, 'second-pass', true)).toBe('reset');
    expect(await checkPassword(db, 'second-pass')).toBe(true);
  });
});

describe('AttemptLimiter', () => {
  it('blocks after the limit and frees up after the window', () => {
    const l = new AttemptLimiter(2, 1000);
    l.recordFailure('a', 0);
    expect(l.isBlocked('a', 10)).toBe(false);
    l.recordFailure('a', 20);
    expect(l.isBlocked('a', 30)).toBe(true);
    expect(l.isBlocked('b', 30)).toBe(false);
    expect(l.isBlocked('a', 1100)).toBe(false);
  });
});

describe('auth API', () => {
  it('rejects API calls without a session but keeps health public', async () => {
    const { app } = await createTestApp({ login: false });
    expect((await app.inject({ method: 'GET', url: '/api/categories' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/categories?x=1' })).json().error).toBe('unauthorized');
    expect((await app.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(200);
    expect(
      (await app.inject({ method: 'GET', url: '/api/categories', headers: { cookie: 'diary_session=forged' } })).statusCode,
    ).toBe(401);
  });

  it('logs in, reports status and logs out', async () => {
    const { app } = await createTestApp({ login: false });
    let status = (await app.inject({ method: 'GET', url: '/api/auth/status' })).json();
    expect(status).toEqual({ authenticated: false, passwordConfigured: true, mustChangePassword: false });

    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { password: TEST_PASSWORD } });
    expect(login.statusCode).toBe(200);
    const set = login.cookies.find((c) => c.name === 'diary_session')!;
    expect(set.httpOnly).toBe(true);
    expect(set.sameSite).toBe('Strict');
    expect(set.secure).toBeFalsy();
    expect(set.maxAge).toBeGreaterThan(300 * 24 * 3600);
    const cookie = cookieOf(login)!;

    status = (await app.inject({ method: 'GET', url: '/api/auth/status', headers: { cookie } })).json();
    expect(status.authenticated).toBe(true);
    expect((await app.inject({ method: 'GET', url: '/api/categories', headers: { cookie } })).statusCode).toBe(200);

    await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie } });
    expect((await app.inject({ method: 'GET', url: '/api/categories', headers: { cookie } })).statusCode).toBe(401);
  });

  it('stores only a hash of the session token', async () => {
    const { app, db } = await createTestApp({ login: false });
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { password: TEST_PASSWORD } });
    const token = login.cookies.find((c) => c.name === 'diary_session')!.value;
    const rows = db.prepare('SELECT token_hash FROM session').all() as { token_hash: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.token_hash).not.toBe(token);
  });

  it('marks the cookie Secure behind an HTTPS proxy when TRUST_PROXY is set', async () => {
    const { app } = await createTestApp({ login: false, config: { trustProxy: true } });
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { 'x-forwarded-proto': 'https' },
      payload: { password: TEST_PASSWORD },
    });
    expect(login.cookies.find((c) => c.name === 'diary_session')!.secure).toBe(true);
  });

  it('rejects a wrong password and rate-limits repeated failures', async () => {
    const { app } = await createTestApp({ login: false });
    const attempt = (password: string) => app.inject({ method: 'POST', url: '/api/auth/login', payload: { password } });
    const wrong = await attempt('nope');
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json().error).toBe('wrong_password');
    expect(cookieOf(wrong)).toBeUndefined();
    for (let i = 0; i < 4; i++) await attempt('nope');
    const blocked = await attempt(TEST_PASSWORD);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error).toBe('too_many_attempts');
  });

  it('answers 503 when no password is configured', async () => {
    const { app, db } = await createTestApp({ login: false });
    db.prepare('DELETE FROM settings WHERE key = ?').run(SETTING_PASSWORD_HASH);
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { password: 'x' } });
    expect(res.statusCode).toBe(503);
    expect((await app.inject({ method: 'GET', url: '/api/auth/status' })).json().passwordConfigured).toBe(false);
  });

  it('changes the password and signs out other sessions', async () => {
    const { app, db, call } = await createTestApp();
    const other = cookieOf(
      await app.inject({ method: 'POST', url: '/api/auth/login', payload: { password: TEST_PASSWORD } }),
    )!;

    expect((await call('POST', '/api/auth/password', { currentPassword: 'bad', newPassword: 'new-password-1' })).body.error).toBe(
      'wrong_password',
    );
    expect((await call('POST', '/api/auth/password', { currentPassword: TEST_PASSWORD, newPassword: 'short' })).status).toBe(400);

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/password',
      headers: { cookie: other },
      payload: { currentPassword: TEST_PASSWORD, newPassword: 'new-password-1' },
    });
    expect(res.statusCode).toBe(200);
    const renewed = cookieOf(res)!;
    expect(getSetting(db, SETTING_PASSWORD_SOURCE)).toBe('app');
    expect((await call('GET', '/api/categories')).status).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/categories', headers: { cookie: renewed } })).statusCode).toBe(200);
    expect(await checkPassword(db, 'new-password-1')).toBe(true);
    expect((await app.inject({ method: 'GET', url: '/api/settings', headers: { cookie: renewed } })).json().passwordSource).toBe('app');
  });

  it('sends basic security headers', async () => {
    const { app } = await createTestApp({ login: false });
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
  });

  it('with the default password, allows nothing but a password change', async () => {
    const { app, db } = await createTestApp({ login: false });
    await initPassword(db, null, true);
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { password: DEFAULT_PASSWORD } });
    expect(login.json()).toEqual({ authenticated: true, passwordConfigured: true, mustChangePassword: true });
    const cookie = cookieOf(login)!;
    const get = (url: string, c = cookie) => app.inject({ method: 'GET', url, headers: { cookie: c } });

    const blocked = await get('/api/categories');
    expect(blocked.statusCode).toBe(403);
    expect(blocked.json().error).toBe('password_change_required');
    expect((await get('/api/export.json')).statusCode).toBe(403);
    expect((await get('/api/auth/status')).json().mustChangePassword).toBe(true);

    const change = (newPassword: string) =>
      app.inject({
        method: 'POST',
        url: '/api/auth/password',
        headers: { cookie },
        payload: { currentPassword: DEFAULT_PASSWORD, newPassword },
      });
    expect((await change(DEFAULT_PASSWORD)).json().error).toBe('same_password');
    const ok = await change('my-own-password');
    expect(ok.statusCode).toBe(200);
    const renewed = cookieOf(ok)!;
    expect((await get('/api/categories', renewed)).statusCode).toBe(200);
    expect((await get('/api/auth/status', renewed)).json().mustChangePassword).toBe(false);
    expect(await checkPassword(db, DEFAULT_PASSWORD)).toBe(false);
  });
});

