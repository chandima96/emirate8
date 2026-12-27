import type { Payload } from 'payload';

/*
 * Server-side counters for email confirmation codes (security audit M-1). The code's hash lives in a signed
 * cookie, but the attempt count must not: a client could replay the cookie it was first given and guess
 * again with a fresh count. Each counter is a row keyed by a purpose and an identifier, valid for a window.
 * Table: auth_attempts (migration 20261227_000000_auth_attempts).
 */

let ready: Promise<unknown> | null = null;

/** Creates the table if the migration has not run yet, once per server process. */
function ensureTable(payload: Payload) {
  ready ??= payload.db.pool
    .query(`CREATE TABLE IF NOT EXISTS auth_attempts (
      key varchar PRIMARY KEY, count integer NOT NULL DEFAULT 0, expires_at timestamptz NOT NULL)`)
    .catch((error: unknown) => {
      ready = null;
      throw error;
    });
  return ready;
}

/** Adds one to the counter (starting a new window if the old one expired) and returns the new count. */
export async function countAttempt(payload: Payload, key: string, windowSeconds: number): Promise<number> {
  await ensureTable(payload);
  const { rows } = await payload.db.pool.query(
    `INSERT INTO auth_attempts (key, count, expires_at) VALUES ($1, 1, now() + make_interval(secs => $2))
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN auth_attempts.expires_at < now() THEN 1 ELSE auth_attempts.count + 1 END,
       expires_at = CASE WHEN auth_attempts.expires_at < now() THEN EXCLUDED.expires_at ELSE auth_attempts.expires_at END
     RETURNING count`,
    [key, windowSeconds],
  );
  // Housekeeping: expired rows are no longer needed.
  void payload.db.pool.query(`DELETE FROM auth_attempts WHERE expires_at < now() - interval '1 day'`).catch(() => {});
  return Number(rows[0].count);
}

/** The current count in an unexpired window (0 when there is none). */
export async function attemptCount(payload: Payload, key: string): Promise<number> {
  await ensureTable(payload);
  const { rows } = await payload.db.pool.query(
    'SELECT count FROM auth_attempts WHERE key = $1 AND expires_at >= now()',
    [key],
  );
  return rows[0] ? Number(rows[0].count) : 0;
}

/** Marks a code as spent so a replayed cookie cannot use it again. */
export async function lockAttempts(payload: Payload, key: string, count: number, windowSeconds: number) {
  await ensureTable(payload);
  await payload.db.pool.query(
    `INSERT INTO auth_attempts (key, count, expires_at) VALUES ($1, $2, now() + make_interval(secs => $3))
     ON CONFLICT (key) DO UPDATE SET count = GREATEST(auth_attempts.count, EXCLUDED.count), expires_at = EXCLUDED.expires_at`,
    [key, count, windowSeconds],
  );
}
