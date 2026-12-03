import type { FastifyInstance } from 'fastify';
import { transaction, type Db } from '../db/database';
import { seedIfEmpty } from '../seed';
import { SETTING_PASSWORD_HASH, SETTING_PASSWORD_SOURCE } from '../services/settings';

/**
 * Test-only endpoint to reset data between end-to-end tests. Registered only
 * when E2E_TEST_API is set. Keeps the password and sessions.
 */
export function testingRoutes(app: FastifyInstance, db: Db): void {
  app.post('/api/test/reset', async () => {
    transaction(db, () => {
      db.exec('DELETE FROM entry_value; DELETE FROM day; DELETE FROM category; DELETE FROM category_group;');
      db.prepare('DELETE FROM settings WHERE key NOT IN (?, ?)').run(SETTING_PASSWORD_HASH, SETTING_PASSWORD_SOURCE);
    });
    seedIfEmpty(db);
    return { ok: true };
  });
}
