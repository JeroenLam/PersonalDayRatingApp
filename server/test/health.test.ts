import { describe, expect, it } from 'vitest';
import { createTestApp } from './helpers';

describe('health', () => {
  it('responds ok', async () => {
    const { call } = await createTestApp();
    expect(await call('GET', '/api/health')).toEqual({ status: 200, body: { status: 'ok' } });
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const { call } = await createTestApp();
    const res = await call('GET', '/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('not_found');
  });
});
