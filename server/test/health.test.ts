import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';

describe('health', () => {
  it('responds ok', async () => {
    const app = await buildApp({ config: { ...loadConfig({}), staticDir: null, logLevel: 'silent' } });
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
    await app.close();
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const app = await buildApp({ config: { ...loadConfig({}), staticDir: null, logLevel: 'silent' } });
    const res = await app.inject({ method: 'GET', url: '/api/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json().error).toBe('not_found');
    await app.close();
  });
});
