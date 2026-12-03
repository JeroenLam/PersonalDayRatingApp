import type { FastifyInstance, InjectOptions } from 'fastify';
import { buildApp } from '../src/app';
import { loadConfig, type Config } from '../src/config';
import { migrate, openDatabase, type Db } from '../src/db/database';
import { seedIfEmpty } from '../src/seed';

export interface TestContext {
  app: FastifyInstance;
  db: Db;
  /** Inject a request and return status and parsed JSON body. */
  call: (method: InjectOptions['method'], url: string, body?: unknown) => Promise<{ status: number; body: any }>;
}

export function testConfig(overrides: Partial<Config> = {}): Config {
  return { ...loadConfig({}), staticDir: null, logLevel: 'silent', ...overrides };
}

export async function createTestApp(opts: { seed?: boolean; config?: Partial<Config> } = {}): Promise<TestContext> {
  const db = openDatabase(':memory:');
  migrate(db);
  if (opts.seed) seedIfEmpty(db);
  const app = await buildApp({ config: testConfig(opts.config), db });
  const call: TestContext['call'] = async (method, url, body) => {
    const res = await app.inject({ method, url, ...(body !== undefined ? { payload: body as object } : {}) });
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
