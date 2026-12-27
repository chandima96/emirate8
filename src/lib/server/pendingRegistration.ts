import 'server-only';
import { payloadSecret } from './secrets';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import configPromise from '@payload-config';
import { getPayload } from 'payload';
import { result, isRecord } from './result';
import { authenticate } from './auth';
import { confirmationCodeEmail } from './emailTemplates';
import { attemptCount, countAttempt, lockAttempts } from './authAttempts';
import { MAX_SENDS, sendKey } from './emailVerification';
import { signupProfile } from './signupProfile';
import { pendingInvitationsFor, summarizeInvitation } from './agencyInvitations';

/*
 * Email sign-up without creating the account up front.
 *
 *   start    → the details are checked, a six-digit code is emailed, and the details (password included)
 *              are kept AES-GCM encrypted in a short-lived httpOnly cookie. Nothing is written to the
 *              database and the visitor is not signed in.
 *   resend   → a new code for the same details.
 *   complete → the code matches: the member is created (email already confirmed) and signed in.
 *
 * Leaving the code step therefore leaves no account behind and no signed-in session.
 */
export const PENDING_SIGNUP_COOKIE = 'e08-pending-signup';
const TTL = 15 * 60; // seconds
const MAX_ATTEMPTS = 5;

type PendingSignup = {
  name: string;
  email: string;
  password: string;
  profile: Record<string, unknown>;
  hash: string;
  exp: number;
  tries: number;
};

function secret() {
  return payloadSecret();
}
function key() {
  return createHash('sha256').update(`${secret()}:pending-signup`).digest();
}
function hashCode(code: string, email: string) {
  return createHmac('sha256', `${secret()}:signup-code`).update(`${email}:${code}`).digest('base64url');
}

function encrypt(data: PendingSignup) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((part) => part.toString('base64url')).join('.');
}
function decrypt(value: string | null | undefined): PendingSignup | null {
  if (!value) return null;
  try {
    const [iv, tag, body] = value.split('.').map((part) => Buffer.from(part, 'base64url'));
    const decipher = createDecipheriv('aes-256-gcm', key(), iv);
    decipher.setAuthTag(tag);
    const data = JSON.parse(Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8'));
    return isRecord(data) && typeof data.email === 'string' && typeof data.hash === 'string' ? (data as PendingSignup) : null;
  } catch {
    return null;
  }
}
function readPending(requestHeaders: Headers) {
  const header = requestHeaders.get('cookie') || '';
  const match = header.split(/;\s*/).find((part) => part.startsWith(`${PENDING_SIGNUP_COOKIE}=`));
  const pending = decrypt(match ? decodeURIComponent(match.slice(PENDING_SIGNUP_COOKIE.length + 1)) : null);
  return pending && pending.exp > Date.now() ? pending : null;
}
export function pendingCookie(value: string) {
  return {
    name: PENDING_SIGNUP_COOKIE,
    value,
    httpOnly: true,
    maxAge: value ? TTL : 0,
    path: '/',
    sameSite: 'Lax' as const,
    secure: (process.env.NEXT_PUBLIC_SITE_URL || '').startsWith('https://'),
  };
}

const TOO_MANY_SENDS = 'Too many codes requested. Please wait a few minutes and try again.';
const TOO_MANY_TRIES = 'Too many attempts. Send a new code and try again.';
const attemptsKey = (hash: string) => `signup-code:${hash}`;

/** Emails a new code; null when this address has been sent too many codes recently. */
async function sendCode(name: string, email: string) {
  const config = await configPromise;
  const payload = await getPayload({ config });
  if ((await countAttempt(payload, sendKey(email), TTL)) > MAX_SENDS) return null;
  const code = String(randomInt(100000, 1000000));
  await payload.sendEmail({ to: email, ...confirmationCodeEmail({ name, code }) });
  return hashCode(code, email);
}


/** Checks the sign-up details and emails a code. No account is created yet. */
export async function startRegistration(body: unknown, requestHeaders: Headers) {
  if (!isRecord(body)) return result({ error: 'Invalid sign-up request.' }, { status: 400 });
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (name.length < 2) return result({ error: 'Enter your name.', field: 'name' }, { status: 400 });
  if (password.length < 8 || password.length > 200)
    return result({ error: 'Use a password with at least 8 characters.', field: 'password' }, { status: 400 });

  // Same email checks as registration (format, not already registered).
  const check = await authenticate({ action: 'check-registration-email', email }, requestHeaders);
  if (check.status >= 400) return check;

  let hash: string | null;
  try {
    hash = await sendCode(name, email);
  } catch (error) {
    console.error('[signup] Could not send confirmation email:', error);
    return result({ error: 'We couldn’t send the code right now. Please try again in a moment.' }, { status: 502 });
  }
  if (!hash) return result({ error: TOO_MANY_SENDS }, { status: 429 });
  const profile = signupProfile(name, body.profile);
  const response = result({ ok: true, email });
  response.cookie = pendingCookie(encrypt({ name, email, password, profile, hash, exp: Date.now() + TTL * 1000, tries: 0 }));
  return response;
}

/** Emails a new code for the details waiting to be confirmed. */
export async function resendRegistrationCode(requestHeaders: Headers) {
  const pending = readPending(requestHeaders);
  if (!pending) return result({ error: 'Your sign-up has expired. Go back and enter your details again.', expired: true }, { status: 400 });
  try {
    const hash = await sendCode(pending.name, pending.email);
    if (!hash) return result({ error: TOO_MANY_SENDS }, { status: 429 });
    const response = result({ ok: true, email: pending.email });
    response.cookie = pendingCookie(encrypt({ ...pending, hash, exp: Date.now() + TTL * 1000, tries: 0 }));
    return response;
  } catch (error) {
    console.error('[signup] Could not resend confirmation email:', error);
    return result({ error: 'We couldn’t send the code right now. Please try again in a moment.' }, { status: 502 });
  }
}

/**
 * Checks the code, then creates the account (email confirmed) and signs it in. The returned cookie is the
 * session cookie; the caller clears the pending sign-up cookie.
 */
export async function completeRegistration(code: unknown, requestHeaders: Headers) {
  const pending = readPending(requestHeaders);
  if (!pending) return result({ error: 'Your sign-up has expired. Go back and enter your details again.', expired: true }, { status: 400 });

  // Attempts are counted per issued code on the server (security audit M-1); the cookie can be replayed.
  const payload = await getPayload({ config: await configPromise });
  const key = attemptsKey(pending.hash);
  if (!pending.hash || (await attemptCount(payload, key)) >= MAX_ATTEMPTS) {
    const response = result({ error: TOO_MANY_TRIES, field: 'code' }, { status: 400 });
    response.cookie = pendingCookie(encrypt({ ...pending, tries: MAX_ATTEMPTS, hash: '' }));
    return response;
  }
  const entered = typeof code === 'string' ? code.replace(/\D/g, '') : '';
  const expected = Buffer.from(pending.hash);
  const given = Buffer.from(hashCode(entered, pending.email));
  if (entered.length !== 6 || expected.length !== given.length || !timingSafeEqual(expected, given)) {
    const tries = Math.max(pending.tries + 1, await countAttempt(payload, key, TTL));
    const locked = tries >= MAX_ATTEMPTS;
    const response = result(
      {
        error: locked ? TOO_MANY_TRIES : 'That code doesn’t match. Check your email and try again.',
        field: 'code',
      },
      { status: 400 },
    );
    // Locked: keep the details but make the current code unusable, so "send a new code" still works.
    response.cookie = pendingCookie(encrypt({ ...pending, tries, hash: locked ? '' : pending.hash }));
    return response;
  }

  // A code works once.
  await lockAttempts(payload, key, MAX_ATTEMPTS, TTL);
  const registered = await authenticate(
    {
      action: 'register',
      name: pending.name,
      email: pending.email,
      password: pending.password,
      accountType: 'buyer',
      plan: 'starter',
      // Re-filtered here too, for sign-ups started before the allowlist existed.
      profile: { ...signupProfile(pending.name, pending.profile), emailVerified: true, emailVerifiedAt: new Date().toISOString() },
    },
    requestHeaders,
  );
  if (registered.status >= 400) return registered;

  // The email is now confirmed, so it is safe to say which agencies invited it. The person then joins or declines.
  try {
    const payload = await getPayload({ config: await configPromise });
    const invitations = (await pendingInvitationsFor(payload, pending.email)).map(summarizeInvitation);
    if (invitations.length) registered.data = { ...registered.data, invitations };
  } catch (error) {
    console.error('[signup] Looking up agency invitations failed:', error);
  }
  return registered;
}
