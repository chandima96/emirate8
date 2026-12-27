import { readFileSync } from 'node:fs';

/*
 * TLS settings for the Postgres connection (security audit L-4).
 *
 * Supabase certificates are signed by Supabase's own root CA, which is not in Node's trust store. Give that CA
 * (Supabase → Project Settings → Database → SSL Configuration → Download certificate) as either
 *   DATABASE_SSL_CA       the PEM text (newlines may be written as \n), or
 *   DATABASE_SSL_CA_FILE  a path to the .crt file,
 * and the server certificate is verified. Without it the connection stays encrypted but unverified, as before,
 * and production logs a warning. DATABASE_SSL=false disables TLS; localhost never uses it.
 * Used by payload.config.ts and the maintenance scripts, so no server-only imports.
 */
let warned = false;

export function databaseCa(env: Record<string, string | undefined> = process.env) {
  if (env.DATABASE_SSL_CA?.trim()) return env.DATABASE_SSL_CA.replace(/\\n/g, '\n');
  if (env.DATABASE_SSL_CA_FILE?.trim()) return readFileSync(env.DATABASE_SSL_CA_FILE.trim(), 'utf8');
  return null;
}

export function databaseSsl(env: Record<string, string | undefined> = process.env) {
  const uri = env.DATABASE_URI || '';
  if (env.DATABASE_SSL === 'false' || !uri || /localhost|127\.0\.0\.1/.test(uri)) return false;
  const ca = databaseCa(env);
  if (ca) return { ca, rejectUnauthorized: true };
  if (env.NODE_ENV === 'production' && !warned) {
    warned = true;
    console.warn('[db] DATABASE_SSL_CA is not set: the database certificate is not verified. See env.example.');
  }
  return { rejectUnauthorized: false };
}
