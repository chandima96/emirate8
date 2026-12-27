import { createHash, timingSafeEqual } from 'node:crypto';

/*
 * Shared-secret checks for machine endpoints (security audit L-5): compared in constant time, and read only
 * from the Authorization header so secrets never appear in URLs or access logs.
 */

/** True when `given` equals `expected`, compared in constant time. False when either is empty. */
export function secretMatches(given: string | null | undefined, expected: string | null | undefined) {
  if (!given || !expected) return false;
  // Hash both so the comparison does not leak the secret's length.
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

/** The token of an `Authorization: Bearer <token>` header, or null. */
export function bearerToken(request: Request) {
  return /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') || '')?.[1] ?? null;
}

/** True when the request carries `Authorization: Bearer <secret>`. */
export function hasBearerSecret(request: Request, secret: string | undefined) {
  return secretMatches(bearerToken(request), secret);
}

/** PAYLOAD_SECRET, required: signed cookies and derived passwords must never fall back to a public value (L-7). */
export function payloadSecret() {
  const secret = process.env.PAYLOAD_SECRET;
  if (!secret) throw new Error('PAYLOAD_SECRET must be set.');
  return secret;
}
