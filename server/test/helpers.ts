import type { FastifyInstance, InjectOptions } from 'fastify';
import { buildApp } from '../src/app';
import { loadConfig, type Config } from '../src/config';
import { migrate, openDatabase, type Db } from '../src/db/database';
import { seedIfEmpty } from '../src/seed';
import { initPassword } from '../src/services/auth';
import type { PushSender } from '../src/services/push';

export const TEST_PASSWORD = 'test-password';

export interface TestContext {
  app: FastifyInstance;
  db: Db;
  /** Inject a request and return status and parsed JSON body. */
  call: (method: InjectOptions['method'], url: string, body?: unknown) => Promise<{ status: number; body: any }>;
}

export function testConfig(overrides: Partial<Config> = {}): Config {
  return { ...loadConfig({}), staticDir: null, logLevel: 'silent', ...overrides };
}

/**
 * A fresh app on an in-memory database. Unless `login: false`, the helper logs
 * in first and `call` sends the session cookie.
 */
export async function createTestApp(
  opts: { seed?: boolean; config?: Partial<Config>; login?: boolean; pushSender?: PushSender } = {},
): Promise<TestContext> {
  const db = openDatabase(':memory:');
  migrate(db);
  if (opts.seed) seedIfEmpty(db);
  await initPassword(db, TEST_PASSWORD, false);
  const app = await buildApp({
    config: testConfig(opts.config),
    db,
    pushSender: opts.pushSender ?? (async () => undefined),
  });
  let cookie: string | undefined;
  if (opts.login !== false) {
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { password: TEST_PASSWORD } });
    cookie = `diary_session=${res.cookies.find((c) => c.name === 'diary_session')!.value}`;
  }
  const call: TestContext['call'] = async (method, url, body) => {
    const res = await app.inject({
      method,
      url,
      headers: cookie ? { cookie } : {},
      ...(body !== undefined ? { payload: body as object } : {}),
    });
    let parsed: unknown = res.body;
    try {
      parsed = res.json();
    } catch {
      // not JSON
    }
    return { status: res.statusCode, body: parsed };
  };
  return { app, db, call };
}
