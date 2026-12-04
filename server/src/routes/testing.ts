import type { FastifyInstance } from 'fastify';
import { transaction, type Db } from '../db/database';
import type { Config } from '../config';
import { seedIfEmpty } from '../seed';
import { setPassword } from '../services/auth';
import { SETTING_PASSWORD_HASH, SETTING_PASSWORD_SOURCE } from '../services/settings';

/**
 * Test-only endpoint to reset data between end-to-end tests. Registered only
 * when E2E_TEST_API is set. Keeps sessions and restores DIARY_PASSWORD as the
 * password, so a test that changes it does not affect the next one.
 */
export function testingRoutes(app: FastifyInstance, db: Db, config: Config): void {
  app.post('/api/test/reset', async () => {
    transaction(db, () => {
      db.exec('DELETE FROM entry_value; DELETE FROM day; DELETE FROM category; DELETE FROM category_group; DELETE FROM reminder; DELETE FROM push_subscription;');
      db.prepare('DELETE FROM settings WHERE key NOT IN (?, ?)').run(SETTING_PASSWORD_HASH, SETTING_PASSWORD_SOURCE);
    });
    seedIfEmpty(db);
    if (config.initialPassword) await setPassword(db, config.initialPassword, 'env');
    return { ok: true };
  });
}
