import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '@shared/version';
import { createTestApp } from './helpers';

describe('health', () => {
  it('responds ok', async () => {
    const { call } = await createTestApp();
    expect(await call('GET', '/api/health')).toEqual({ status: 200, body: { status: 'ok', version: APP_VERSION } });
  });

  it('reports the same version as every package.json', () => {
    for (const dir of ['..', '.', '../web'].map((d) => path.resolve(__dirname, '..', d))) {
      expect(JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')).version, dir).toBe(APP_VERSION);
    }
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const { call } = await createTestApp();
    const res = await call('GET', '/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('not_found');
  });
});
