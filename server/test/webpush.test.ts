import { execFileSync } from 'node:child_process';
import { createECDH, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error http_ece ships no types
import ece from 'http_ece';
import { migrate, openDatabase } from '../src/db/database';
import { PushFailure, vapidKeys, webPushSender } from '../src/services/push';

/**
 * The real sender against a local HTTPS "push service": proves the request is
 * encrypted for the device (aes128gcm) and signed with the server's VAPID key.
 */
let dir: string;
let server: Server;
let origin: string;
let previousTls: string | undefined;
const received: { path: string; headers: Record<string, unknown>; body: Buffer }[] = [];

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'diary-push-'));
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '1',
    '-subj', '/CN=localhost', '-keyout', path.join(dir, 'key.pem'), '-out', path.join(dir, 'cert.pem'),
  ], { stdio: 'ignore' });
  server = createServer({ key: readFileSync(path.join(dir, 'key.pem')), cert: readFileSync(path.join(dir, 'cert.pem')) }, (req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      received.push({ path: req.url!, headers: req.headers, body: Buffer.concat(chunks) });
      res.statusCode = req.url!.includes('gone') ? 410 : req.url!.includes('broken') ? 500 : 201;
      res.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `https://127.0.0.1:${(server.address() as AddressInfo).port}`;
  // The certificate is self-signed; trust it for this test only.
  previousTls = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
});

afterAll(() => {
  if (previousTls === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
  else process.env.NODE_TLS_REJECT_UNAUTHORIZED = previousTls;
  server?.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('webPushSender', () => {
  it('sends an encrypted, VAPID-signed notification the device can decrypt', async () => {
    const db = openDatabase(':memory:');
    migrate(db);
    const device = createECDH('prime256v1');
    device.generateKeys();
    const authSecret = randomBytes(16);
    const send = webPushSender(db, { pushSubject: 'mailto:test@example.com', pushProxy: null });
    const payload = { title: 'Day Rater Diary', body: 'Fill in today', url: '/', tag: 't' };

    await send(
      {
        endpoint: `${origin}/push/abc`,
        keys: { p256dh: device.getPublicKey().toString('base64url'), auth: authSecret.toString('base64url') },
      },
      payload,
    );

    const req = received.at(-1)!;
    expect(req.path).toBe('/push/abc');
    expect(req.headers['content-encoding']).toBe('aes128gcm');
    expect(req.headers.ttl).toBe('3600');
    expect(String(req.headers.authorization)).toMatch(new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${vapidKeys(db).publicKey}$`));
    const plain = ece.decrypt(req.body, { version: 'aes128gcm', privateKey: device, authSecret });
    expect(JSON.parse(plain.toString('utf8'))).toEqual(payload);
  });

  it('reports expired subscriptions as gone and other errors as failures', async () => {
    const db = openDatabase(':memory:');
    migrate(db);
    const send = webPushSender(db, { pushSubject: 'mailto:test@example.com', pushProxy: null });
    const device = createECDH('prime256v1');
    device.generateKeys();
    const keys = { p256dh: device.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') };
    const payload = { title: 't', body: 'b', url: '/', tag: 't' };

    const gone = await send({ endpoint: `${origin}/gone`, keys }, payload).catch((e: unknown) => e);
    expect(gone).toBeInstanceOf(PushFailure);
    expect((gone as PushFailure).gone).toBe(true);
    const broken = await send({ endpoint: `${origin}/broken`, keys }, payload).catch((e: unknown) => e);
    expect((broken as PushFailure).gone).toBe(false);
  });
});
