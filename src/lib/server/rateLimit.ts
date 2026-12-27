import type { Payload } from 'payload';
import { countAttempt } from './authAttempts';

/*
 * Rate limits shared by every server instance, stored in auth_attempts (security audit L-2, L-3). Unlike the
 * per-instance in-memory brakes, a limit here holds across serverless instances and restarts.
 */

/** The visitor's IP. On Vercel the first X-Forwarded-For entry is set by the platform. */
export function clientIp(headers: Headers) {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() || headers.get('x-real-ip')?.trim() || 'unknown';
}

/** Counts one request for `key` and reports whether it is over `limit` per `windowSeconds`. */
export async function overLimit(payload: Payload, key: string, limit: number, windowSeconds: number) {
  try {
    return (await countAttempt(payload, `rate:${key}`, windowSeconds)) > limit;
  } catch (error) {
    // A rate-limit store failure must not take the feature down with it.
    console.error('[rate-limit] Could not count request:', error instanceof Error ? error.message : error);
    return false;
  }
}

export const TOO_MANY_REQUESTS = 'Too many requests. Please wait a few minutes and try again.';
