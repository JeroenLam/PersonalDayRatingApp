import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AuthStatus } from '@shared/types';
import { DEFAULT_PASSWORD } from '@shared/fields';
import { loginSchema, passwordChangeSchema } from '@shared/validation';
import type { Db } from '../db/database';
import { HttpError } from '../errors';
import {
  AttemptLimiter,
  checkPassword,
  createSession,
  findSession,
  mustChangePassword,
  passwordConfigured,
  revokeAllSessions,
  revokeSession,
  setPassword,
  touchSession,
} from '../services/auth';

export const SESSION_COOKIE = 'diary_session';
/** Browsers cap cookie lifetime at 400 days; the cookie is renewed daily while used, so it never expires in practice. */
const COOKIE_MAX_AGE_S = 400 * 24 * 60 * 60;
const RENEW_AFTER_MS = 24 * 60 * 60 * 1000;

/** Routes that never need a session. */
const PUBLIC_API = new Set(['/api/health', '/api/auth/status', '/api/auth/login', '/api/test/reset']);
/** The only routes available while the default password must still be changed. */
const DURING_FORCED_CHANGE = new Set(['/api/auth/password', '/api/auth/logout']);

function setSessionCookie(req: FastifyRequest, reply: FastifyReply, token: string): void {
  reply.setCookie(SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'strict',
    // `protocol` honours X-Forwarded-Proto when TRUST_PROXY is set.
    secure: req.protocol === 'https',
    maxAge: COOKIE_MAX_AGE_S,
  });
}

export function authRoutes(app: FastifyInstance, db: Db): void {
  const limiter = new AttemptLimiter();

  app.addHook('onRequest', async (req, reply) => {
    const url = req.url.split('?')[0]!;
    if (!url.startsWith('/api/') || PUBLIC_API.has(url)) return;
    const token = req.cookies[SESSION_COOKIE];
    const session = findSession(db, token);
    if (!session || !token) throw new HttpError(401, 'unauthorized', 'Please log in');
    if (!DURING_FORCED_CHANGE.has(url) && mustChangePassword(db)) {
      throw new HttpError(403, 'password_change_required', 'Choose a new password first');
    }
    if (Date.now() - Date.parse(session.lastSeenAt) > RENEW_AFTER_MS) {
      touchSession(db, token);
      setSessionCookie(req, reply, token);
    }
  });

  const status = (authenticated: boolean): AuthStatus => ({
    authenticated,
    passwordConfigured: passwordConfigured(db),
    mustChangePassword: authenticated && mustChangePassword(db),
  });

  app.get('/api/auth/status', async (req) => status(!!findSession(db, req.cookies[SESSION_COOKIE])));

  app.post('/api/auth/login', async (req, reply) => {
    if (!passwordConfigured(db)) {
      throw new HttpError(503, 'not_configured', 'No password is set. Set DIARY_PASSWORD and restart the app.');
    }
    const key = req.ip;
    if (limiter.isBlocked(key)) {
      throw new HttpError(429, 'too_many_attempts', 'Too many attempts. Wait a minute and try again.');
    }
    const { password } = loginSchema.parse(req.body);
    if (!(await checkPassword(db, password))) {
      limiter.recordFailure(key);
      throw new HttpError(401, 'wrong_password', 'Wrong password');
    }
    limiter.reset(key);
    setSessionCookie(req, reply, createSession(db));
    return status(true);
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    if (token) revokeSession(db, token);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.post('/api/auth/password', async (req, reply) => {
    const { currentPassword, newPassword } = passwordChangeSchema.parse(req.body);
    if (!(await checkPassword(db, currentPassword))) {
      throw new HttpError(400, 'wrong_password', 'The current password is wrong');
    }
    if (newPassword === currentPassword || newPassword === DEFAULT_PASSWORD) {
      throw new HttpError(400, 'same_password', 'Choose a password different from the current and the default one');
    }
    await setPassword(db, newPassword, 'app');
    // Sign out every device, then keep this one signed in with a fresh session.
    revokeAllSessions(db);
    setSessionCookie(req, reply, createSession(db));
    return { ok: true };
  });
}
