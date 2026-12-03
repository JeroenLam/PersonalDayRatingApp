import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestContext } from './helpers';

let dir: string;
let t: TestContext;
const js = 'console.log("hello");'.repeat(100);

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'diary-static-'));
  mkdirSync(path.join(dir, 'assets'));
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Diary</title>');
  writeFileSync(path.join(dir, 'assets', 'app.js'), js);
  writeFileSync(path.join(dir, 'assets', 'app.js.br'), brotliCompressSync(js));
  t = await createTestApp({ config: { staticDir: dir }, login: false });
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('static files', () => {
  it('serves pre-compressed assets with a long cache when the browser accepts them', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/assets/app.js', headers: { 'accept-encoding': 'br, gzip' } });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-encoding']).toBe('br');
    expect(res.headers['cache-control']).toContain('immutable');
    const plain = await t.app.inject({ method: 'GET', url: '/assets/app.js' });
    expect(plain.headers['content-encoding']).toBeUndefined();
    expect(plain.body).toBe(js);
  });

  it('serves the app for client-side routes without a login, but not the API', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/trends' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.body).toContain('<title>Diary</title>');
    expect((await t.app.inject({ method: 'GET', url: '/api/nope' })).statusCode).toBe(401);
  });
});
