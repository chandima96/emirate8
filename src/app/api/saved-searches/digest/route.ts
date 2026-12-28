import { NextResponse } from 'next/server';
import configPromise from '@payload-config';
import { getPayload } from 'payload';
import { hasBearerSecret } from '@/lib/server/secrets';
import { runSavedSearchDigest } from '@/lib/server/savedSearches';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/*
 * Daily saved-search digest (B1). A scheduler calls this once a day with `Authorization: Bearer $CRON_SECRET`
 * (Vercel Cron sends that header itself). Safe to run more than once a day: a search is checked at most
 * once every 20 hours.
 */
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: 'CRON_SECRET is not set.' }, { status: 503 });
  if (!hasBearerSecret(request, process.env.CRON_SECRET)) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  const payload = await getPayload({ config: await configPromise });
  const report = await runSavedSearchDigest(payload);
  return NextResponse.json({ ok: true, ...report }, { headers: { 'Cache-Control': 'no-store' } });
}
