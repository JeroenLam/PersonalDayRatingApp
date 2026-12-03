import path from 'node:path';
import { buildApp } from './app';
import { loadConfig } from './config';
import { migrate, openDatabase } from './db/database';
import { seedIfEmpty } from './seed';

const config = loadConfig();
const db = openDatabase(path.join(config.dataDir, 'diary.db'));
const applied = migrate(db);
const seeded = config.seed && seedIfEmpty(db);

const app = await buildApp({ config, db });
if (applied.length) app.log.info(`Applied migrations: ${applied.join(', ')}`);
if (seeded) app.log.info('Seeded starter categories');

const shutdown = async (signal: string) => {
  app.log.info(`Received ${signal}, shutting down`);
  await app.close();
  db.close();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await app.listen({ port: config.port, host: config.host });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
