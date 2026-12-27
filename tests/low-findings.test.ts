import assert from 'node:assert/strict';
import { test } from 'node:test';
import http from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { guardedLookup, isPrivateAddress, pinnedFetch } from '../src/lib/server/safeFetch';
import { overLimit } from '../src/lib/server/rateLimit';
import { secretMatches, hasBearerSecret, payloadSecret } from '../src/lib/server/secrets';
import { databaseSsl } from '../src/lib/databaseSsl';

/* Security audit L-1 to L-7. */

test('L-1: every non-public address form is refused, public ones are allowed', () => {
  for (const ip of [
    '127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '100.127.255.255',
    '198.18.0.1', '192.0.0.8', '224.0.0.1', '::', '::1', 'fc00::1', 'fd12::1', 'fe80::1%eth0', 'ff02::1',
    '::ffff:127.0.0.1', '::ffff:7f00:1', '[::ffff:a9fe:a9fe]', '::127.0.0.1', '64:ff9b::7f00:1', '64:ff9b:1::1',
    '2002:7f00:1::', '2001:0:4136:e378::1', '2001:db8::1', 'not-an-ip',
  ]) assert.equal(isPrivateAddress(ip), true, ip);
  for (const ip of ['8.8.8.8', '104.16.0.1', '100.63.255.255', '2606:4700::1111', '::ffff:8.8.8.8', '64:ff9b::808:808', '2002:808:808::'])
    assert.equal(isPrivateAddress(ip), false, ip);
});

test('L-1: the connection itself refuses private addresses (no DNS-rebinding window)', async () => {
  // The socket's own lookup refuses a name that resolves to loopback.
  const refused = await new Promise<any>((resolve) => guardedLookup('localhost', {}, (error: any) => resolve(error)));
  assert.equal(refused?.code, 'EPRIVATEADDR');
  // A local server is never reached, by literal address or by name.
  let hits = 0;
  const server = http.createServer((_req, res) => { hits++; res.end('secret'); });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as any).port;
  await assert.rejects(pinnedFetch(`http://127.0.0.1:${port}/`), /Not a public URL/);
  await assert.rejects(pinnedFetch(`http://[::ffff:7f00:1]:${port}/`), /Not a public URL/);
  await assert.rejects(pinnedFetch(`http://localhost:${port}/`), /Not a public URL/);
  await assert.rejects(pinnedFetch(`http://user:pass@example.com/`), /Not a public URL/);
  server.close();
  assert.equal(hits, 0);
});

test('L-2/L-3: the shared rate limit holds per key and window', async () => {
  const db = new PGlite();
  const payload: any = { db: { pool: { query: (text: string, params?: unknown[]) => db.query(text, params) } } };
  const results = [];
  for (let n = 0; n < 4; n++) results.push(await overLimit(payload, 'enquiry:1.2.3.4', 3, 600));
  assert.deepEqual(results, [false, false, false, true]);
  assert.equal(await overLimit(payload, 'enquiry:5.6.7.8', 3, 600), false);
  // A broken store never blocks the feature.
  const broken: any = { db: { pool: { query: async () => { throw new Error('down'); } } } };
  assert.equal(await overLimit(broken, 'x', 1, 60), false);
  await db.close();
});

test('L-4: the database certificate is verified when a CA is provided', () => {
  const uri = 'postgresql://u:p@db.example.supabase.co:5432/postgres';
  assert.deepEqual(databaseSsl({ DATABASE_URI: uri, DATABASE_SSL_CA: '-----BEGIN CERTIFICATE-----\\nABC\\n-----END CERTIFICATE-----' }), {
    ca: '-----BEGIN CERTIFICATE-----\nABC\n-----END CERTIFICATE-----',
    rejectUnauthorized: true,
  });
  assert.deepEqual(databaseSsl({ DATABASE_URI: uri }), { rejectUnauthorized: false });
  assert.equal(databaseSsl({ DATABASE_URI: 'postgresql://localhost:5432/db' }), false);
  assert.equal(databaseSsl({ DATABASE_URI: uri, DATABASE_SSL: 'false' }), false);
});

test('L-5: machine secrets are compared in constant time and read from the Authorization header only', () => {
  assert.equal(secretMatches('abc', 'abc'), true);
  assert.equal(secretMatches('abc', 'abd'), false);
  assert.equal(secretMatches('abc', 'abcd'), false);
  assert.equal(secretMatches('', ''), false);
  assert.equal(secretMatches('x', undefined), false);
  const request = (headers: Record<string, string>, url = 'https://site/api/revalidate') => new Request(url, { headers });
  assert.equal(hasBearerSecret(request({ authorization: 'Bearer s3cret' }), 's3cret'), true);
  assert.equal(hasBearerSecret(request({ authorization: 'Bearer wrong' }), 's3cret'), false);
  assert.equal(hasBearerSecret(request({}, 'https://site/api/revalidate?secret=s3cret'), 's3cret'), false);
  assert.equal(hasBearerSecret(request({ authorization: 'Bearer s3cret' }), undefined), false);
});

test('L-7: there is no fallback secret', () => {
  const saved = process.env.PAYLOAD_SECRET;
  delete process.env.PAYLOAD_SECRET;
  try {
    assert.throws(() => payloadSecret(), /PAYLOAD_SECRET must be set/);
  } finally {
    if (saved !== undefined) process.env.PAYLOAD_SECRET = saved;
  }
  process.env.PAYLOAD_SECRET = saved ?? 'test-secret';
  assert.equal(payloadSecret(), process.env.PAYLOAD_SECRET);
});
