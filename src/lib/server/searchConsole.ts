import 'server-only';
import { createSign } from 'node:crypto';
import configPromise from '@payload-config';
import { getPayload } from 'payload';
import { sql } from '@payloadcms/db-postgres';

/*
 * Google Search Console: the queries each page of the site is found for. A service account with
 * Restricted (read-only) access to the property signs a JWT and reads Search Analytics once a day;
 * pages never call Google. No Google SDK: the token exchange and one REST call are all this needs.
 *
 * Env: GSC_SITE_URL ("sc-domain:example.com" or "https://example.com/"), GSC_CLIENT_EMAIL,
 * GSC_PRIVATE_KEY (the JSON key's private_key; "\n" escapes are accepted), optional GSC_COUNTRY
 * (ISO 3166-1 alpha-3, e.g. "are" to keep only searches from the UAE).
 */

export const searchConsoleEnabled = () =>
  Boolean(process.env.GSC_SITE_URL && process.env.GSC_CLIENT_EMAIL && process.env.GSC_PRIVATE_KEY);

const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ROW_LIMIT = 25_000;
/** Search Console data is complete about two days after the fact. */
const LAG_DAYS = 2;
const WINDOW_DAYS = 28;

const base64url = (value: string | Buffer) => Buffer.from(value).toString('base64url');

async function accessToken(signal?: AbortSignal) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(
    JSON.stringify({ iss: process.env.GSC_CLIENT_EMAIL, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }),
  );
  const key = String(process.env.GSC_PRIVATE_KEY).replace(/\\n/g, '\n');
  const signature = createSign('RSA-SHA256').update(`${header}.${claims}`).sign(key).toString('base64url');
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claims}.${signature}` }),
    signal,
  });
  const json: any = await response.json().catch(() => ({}));
  if (!response.ok || !json.access_token) throw new Error(`Google sign-in failed (${response.status}): ${json.error_description || json.error || 'no token'}`);
  return String(json.access_token);
}

const day = (offset: number) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);

export type GscRow = { query: string; path: string; impressions: number; clicks: number; ctr: number; position: number };

/** Query × page rows for the last 28 complete days, every page of results. */
export async function fetchSearchAnalytics(signal?: AbortSignal): Promise<{ rows: GscRow[]; startDate: string; endDate: string }> {
  const token = await accessToken(signal);
  const site = String(process.env.GSC_SITE_URL);
  const startDate = day(LAG_DAYS + WINDOW_DAYS - 1);
  const endDate = day(LAG_DAYS);
  const country = (process.env.GSC_COUNTRY || '').trim().toLowerCase();
  const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`;
  const rows: GscRow[] = [];
  for (let startRow = 0; ; startRow += ROW_LIMIT) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        startDate,
        endDate,
        type: 'web',
        dimensions: ['query', 'page'],
        rowLimit: ROW_LIMIT,
        startRow,
        ...(country ? { dimensionFilterGroups: [{ filters: [{ dimension: 'country', operator: 'equals', expression: country }] }] } : {}),
      }),
      signal,
    });
    const json: any = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`Search Console query failed (${response.status}): ${json.error?.message || 'unknown error'}`);
    const page: any[] = Array.isArray(json.rows) ? json.rows : [];
    for (const r of page) {
      const [query, pageUrl] = r.keys || [];
      let path = '';
      try {
        path = new URL(pageUrl).pathname;
      } catch {
        continue;
      }
      rows.push({ query: String(query).slice(0, 300), path, impressions: Number(r.impressions) || 0, clicks: Number(r.clicks) || 0, ctr: Number(r.ctr) || 0, position: Number(r.position) || 0 });
    }
    if (page.length < ROW_LIMIT) break;
  }
  return { rows, startDate, endDate };
}

/** Replaces the stored Search Console rows with a fresh 28-day snapshot. */
export async function syncSearchConsole(signal?: AbortSignal) {
  const { rows, startDate, endDate } = await fetchSearchAnalytics(signal);
  const payload = await getPayload({ config: await configPromise });
  const db = payload.db.drizzle;
  const checkedAt = new Date().toISOString();
  await db.transaction(async (tx: any) => {
    await tx.execute(sql`DELETE FROM search_terms WHERE source = 'gsc'`);
    for (let i = 0; i < rows.length; i += 500) {
      const values = rows
        .slice(i, i + 500)
        .map((r) => sql`('gsc', ${r.query}, ${r.path}, ${r.impressions}, ${r.clicks}, ${r.ctr}, ${r.position}, ${checkedAt})`);
      await tx.execute(sql`
        INSERT INTO search_terms (source, query, path, impressions, clicks, ctr, position, checked_at)
        VALUES ${sql.join(values, sql`, `)}
      `);
    }
  });
  return { rows: rows.length, pages: new Set(rows.map((r) => r.path)).size, startDate, endDate };
}
