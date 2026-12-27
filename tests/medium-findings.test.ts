import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { attemptCount, countAttempt, lockAttempts } from '../src/lib/server/authAttempts';
import { signupProfile } from '../src/lib/server/signupProfile';
import { trustedOrigins, secureCookies } from '../src/lib/trustedOrigins';
import { WaitlistSignups } from '../src/collections/WaitlistSignups';
import { Members } from '../src/collections/Members';
import { Users } from '../src/collections/Users';

/* Security audit M-1 to M-4. */

test('M-1: code attempts are counted in the database, so replaying a cookie cannot reset them', async () => {
  const db = new PGlite();
  const payload: any = { db: { pool: { query: (text: string, params?: unknown[]) => db.query(text, params) } } };
  const key = 'signup-code:abc';
  assert.equal(await attemptCount(payload, key), 0);
  // Five wrong guesses, each "replaying" the same original cookie: the server count keeps rising.
  for (let n = 1; n <= 5; n++) assert.equal(await countAttempt(payload, key, 900), n);
  assert.equal(await attemptCount(payload, key), 5);
  // An expired window starts again from one.
  await db.query(`UPDATE auth_attempts SET expires_at = now() - interval '1 minute' WHERE key = $1`, [key]);
  assert.equal(await attemptCount(payload, key), 0);
  assert.equal(await countAttempt(payload, key, 900), 1);
  // A used code is locked for good (single use).
  await lockAttempts(payload, 'verify-code:used', 5, 900);
  assert.equal(await attemptCount(payload, 'verify-code:used'), 5);
  await db.close();
});

test('M-2: sign-up keeps only preference settings; server-owned profile keys are dropped', () => {
  const profile = signupProfile('Sara', {
    legalName: 'Someone else',
    credentials: { brn: '1' },
    trial: true, trialUsed: false, trialEnds: '2099-01-01',
    billing: { subscriptionId: 'sub_x' }, pendingUpgrade: { sessionId: 'cs_x' }, promotion: { code: 'P' },
    credentialReview: { status: 'verified' }, controlRole: 'verifier', authProvider: 'google', googleSubject: 'g',
    passwordSet: true, emailVerified: true, agency: { agencyId: 1 }, agencyBrokerOnboarding: true,
    notifications: { enquiries: true, product: false, nested: { x: 1 } },
    privacy: { showPhone: false, 'bad key': true },
    prefs: { language: 'English', currency: 'AED' },
  });
  assert.deepEqual(profile, {
    legalName: 'Sara',
    credentials: {},
    trial: false,
    notifications: { enquiries: true, product: false },
    privacy: { showPhone: false },
    prefs: { language: 'English', currency: 'AED' },
  });
});

test('M-3: waitlist sign-ups are staff-only and cannot be created through the REST API', () => {
  const access = (op: string, user: any) => (WaitlistSignups.access as any)[op]({ req: { user } });
  assert.equal(access('read', { collection: 'members', id: 1 }), false);
  assert.equal(access('read', null), false);
  assert.equal(access('read', { collection: 'users', id: 1, role: 'verifier' }), true);
  assert.equal(access('create', null), false);
  assert.equal(access('update', { collection: 'users', id: 1, role: 'verifier' }), false);
});

test('M-4: the CSRF allowlist covers every origin the site is served from', () => {
  assert.deepEqual(
    trustedOrigins({ NODE_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'https://emirate08.com/', VERCEL_URL: 'emirate08-git-x.vercel.app' }),
    ['https://emirate08.com', 'https://www.emirate08.com', 'https://emirate08-git-x.vercel.app'],
  );
  assert.deepEqual(
    trustedOrigins({ NODE_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'https://www.emirate08.com', PAYLOAD_CSRF_ORIGINS: 'https://other.ae, nonsense' }),
    ['https://www.emirate08.com', 'https://emirate08.com', 'https://other.ae', 'https://nonsense'],
  );
  assert.ok(trustedOrigins({ NODE_ENV: 'development' }).includes('http://localhost:3000'));
  assert.ok(!trustedOrigins({ NODE_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'https://emirate08.com' }).includes('http://localhost:3000'));
  assert.equal(secureCookies({ NEXT_PUBLIC_SITE_URL: 'https://emirate08.com' }), true);
  assert.equal(secureCookies({ NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' }), false);
  for (const config of [Members, Users]) assert.equal((config.auth as any).cookies.sameSite, 'Lax');
});
