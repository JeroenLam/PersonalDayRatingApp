import path from 'node:path';

export interface Config {
  port: number;
  host: string;
  /** Directory holding `diary.db`. */
  dataDir: string;
  /** Built web app to serve, or null to serve the API only. */
  staticDir: string | null;
  /** Initial password. Used only while no password is stored, or when resetPassword is set. */
  initialPassword: string | null;
  /** Replace the stored password with `initialPassword` on start. */
  resetPassword: boolean;
  /** Trust X-Forwarded-* headers from a reverse proxy. */
  trustProxy: boolean;
  /** Seed starter categories into an empty database. */
  seed: boolean;
  logLevel: string;
  /** Enables POST /api/test/reset for end-to-end tests. Never enable in production. */
  testApi: boolean;
  /** Contact for push services (VAPID `sub`): a mailto: or https: URL. */
  pushSubject: string;
  /** Proxy for outgoing push requests, from HTTPS_PROXY. */
  pushProxy: string | null;
}

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT ?? 8080);
  if (!Number.isInteger(port) || port <= 0) throw new Error(`Invalid PORT: ${env.PORT}`);
  return {
    port,
    host: env.HOST ?? '0.0.0.0',
    dataDir: path.resolve(env.DATA_DIR ?? './data'),
    staticDir: env.STATIC_DIR === '' ? null : path.resolve(env.STATIC_DIR ?? './web/dist'),
    initialPassword: env.DIARY_PASSWORD ? env.DIARY_PASSWORD : null,
    resetPassword: bool(env.DIARY_RESET_PASSWORD, false),
    trustProxy: bool(env.TRUST_PROXY, false),
    seed: bool(env.SEED_STARTER_CATEGORIES, true),
    logLevel: env.LOG_LEVEL ?? 'info',
    testApi: bool(env.E2E_TEST_API, false),
    pushSubject: env.PUSH_SUBJECT || 'mailto:day-rater-diary@example.com',
    pushProxy: env.HTTPS_PROXY || env.https_proxy || null,
  };
}
