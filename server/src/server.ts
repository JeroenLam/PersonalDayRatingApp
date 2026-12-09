import path from 'node:path';
import { buildApp } from './app';
import { loadConfig } from './config';
import { migrate, openDatabase } from './db/database';
import { seedIfEmpty } from './seed';
import { DEFAULT_PASSWORD } from '@shared/fields';
import { initPassword } from './services/auth';
import { webPushSender } from './services/push';
import { startReminderScheduler } from './services/reminders';
import { backupDir, startBackupScheduler } from './services/backups';

const config = loadConfig();
let db: ReturnType<typeof openDatabase>;
try {
  db = openDatabase(path.join(config.dataDir, 'diary.db'));
} catch (err) {
  console.error(
    `Cannot open the database in ${config.dataDir}: ${err instanceof Error ? err.message : String(err)}.\n` +
      `Check that this folder exists and is writable by user ${process.getuid?.() ?? '?'}.`,
  );
  process.exit(1);
}
const applied = migrate(db);
const seeded = config.seed && seedIfEmpty(db);

const passwordState = await initPassword(db, config.initialPassword, config.resetPassword);

const app = await buildApp({ config, db });
if (passwordState === 'set') app.log.info('Password set from DIARY_PASSWORD');
if (passwordState === 'reset' || passwordState === 'reset-default') app.log.warn('Password reset on start; all sessions were signed out');
if (passwordState === 'default' || passwordState === 'reset-default') {
  app.log.warn(`DIARY_PASSWORD is not set: log in with the default password "${DEFAULT_PASSWORD}" and choose a new one`);
}
if (config.resetPassword) app.log.warn('DIARY_RESET_PASSWORD is set: unset it so the password is not reset on every start');
if (applied.length) app.log.info(`Applied migrations: ${applied.join(', ')}`);
if (seeded) app.log.info('Seeded starter categories');

const stopReminders = startReminderScheduler(db, webPushSender(db, config), app.log);
const stopBackups = startBackupScheduler(db, backupDir(config.dataDir), app.log);

const shutdown = async (signal: string) => {
  app.log.info(`Received ${signal}, shutting down`);
  stopReminders();
  stopBackups();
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
