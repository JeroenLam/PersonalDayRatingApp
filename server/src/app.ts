import fs from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { APP_VERSION } from '@shared/version';
import type { Config } from './config';
import type { Db } from './db/database';
import { registerErrorHandler } from './errors';
import { authRoutes } from './routes/auth';
import { booleanStatsRoutes } from './routes/booleanStats';
import { categoryRoutes } from './routes/categories';
import { dayRoutes } from './routes/days';
import { goalRoutes } from './routes/goals';
import { groupRoutes } from './routes/groups';
import { insightsRoutes } from './routes/insights';
import { exportRoutes } from './routes/export';
import { backupRoutes } from './routes/backup';
import { notificationRoutes } from './routes/notifications';
import { webPushSender, type PushSender } from './services/push';
import { reportRoutes } from './routes/reports';
import { printReportRoutes } from './routes/printReport';
import { summaryRoutes } from './routes/summary';
import { searchRoutes } from './routes/search';
import { testingRoutes } from './routes/testing';

export interface AppOptions {
  config: Config;
  db: Db;
  /** Sends push notifications; tests pass a fake. */
  pushSender?: PushSender;
}

/** Build the Fastify app. Kept separate from `server.ts` so tests can use `inject`. */
export async function buildApp(opts: AppOptions): Promise<FastifyInstance> {
  const { config, db } = opts;
  const app = Fastify({
    trustProxy: config.trustProxy,
    logger: {
      level: config.logLevel,
      // Never log bodies, headers or query strings: entries are sensitive.
      serializers: {
        req: (req) => ({ method: req.method, url: req.url.split('?')[0] }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    },
  });
  registerErrorHandler(app);
  await app.register(fastifyCookie);
  // Defence in depth: the app sets no third-party content.
  app.addHook('onSend', async (_req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-Frame-Options', 'DENY');
  });
  authRoutes(app, db);

  app.get('/api/health', async () => ({ status: 'ok', version: APP_VERSION }));
  categoryRoutes(app, db);
  groupRoutes(app, db);
  goalRoutes(app, db);
  dayRoutes(app, db);
  summaryRoutes(app, db);
  searchRoutes(app, db);
  booleanStatsRoutes(app, db);
  reportRoutes(app, db);
  insightsRoutes(app, db);
  exportRoutes(app, db);
  printReportRoutes(app, db);
  backupRoutes(app, db, config.dataDir);
  notificationRoutes(app, db, opts.pushSender ?? webPushSender(db, config));
  if (config.testApi) testingRoutes(app, db, config);

  await registerStatic(app, config.staticDir);
  return app;
}

async function registerStatic(app: FastifyInstance, staticDir: string | null): Promise<void> {
  const indexFile = staticDir ? path.join(staticDir, 'index.html') : null;
  const hasStatic = !!indexFile && fs.existsSync(indexFile);
  if (hasStatic && staticDir) {
    await app.register(fastifyStatic, {
      root: staticDir,
      wildcard: false,
      // web build writes .br/.gz copies (scripts/compress-dist.cjs).
      preCompressed: true,
      setHeaders(res, filePath) {
        const rel = path.relative(staticDir, filePath);
        if (rel.startsWith('assets' + path.sep)) {
          res.header('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.header('Cache-Control', 'no-cache');
        }
      },
    });
  }

  app.setNotFoundHandler((req, reply) => {
    const url = req.url.split('?')[0] ?? '/';
    if (req.method === 'GET' && hasStatic && !url.startsWith('/api/') && !path.extname(url)) {
      // Client-side routes all serve the single-page app.
      reply.header('Cache-Control', 'no-cache');
      return reply.sendFile('index.html');
    }
    return reply.code(404).send({ error: 'not_found', message: 'Not found' });
  });
}
