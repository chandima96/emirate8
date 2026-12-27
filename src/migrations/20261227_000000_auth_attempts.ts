import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/*
 * Server-side counters for email confirmation codes (security audit M-1): wrong guesses per issued code and
 * codes sent per email address. Kept outside the signed cookie so replaying an older cookie cannot reset them.
 * The same statement also runs lazily from src/lib/server/authAttempts.ts, so sign-up keeps working on a
 * database where this migration has not run yet.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS auth_attempts (
      key varchar PRIMARY KEY,
      count integer NOT NULL DEFAULT 0,
      expires_at timestamptz NOT NULL
    )
  `);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS auth_attempts_expires_at_idx ON auth_attempts (expires_at)`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP TABLE IF EXISTS auth_attempts`);
}
