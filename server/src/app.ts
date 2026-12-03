import fs from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import type { Config } from './config';

export interface AppOptions {
  config: Config;
}

/** Build the Fastify app. Kept separate from `server.ts` so tests can use `inject`. */
export async function buildApp({ config }: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    trustProxy: config.trustProxy,
    logger: {
      level: config.logLevel,
      // Never log bodies or headers: entries are sensitive.
      serializers: {
        req: (req) => ({ method: req.method, url: req.url.split('?')[0] }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    },
  });

  app.get('/api/health', async () => ({ status: 'ok' }));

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
