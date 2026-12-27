import { NextResponse } from 'next/server';
import { hasBearerSecret } from '@/lib/server/secrets';
import { searchConsoleEnabled, syncSearchConsole } from '@/lib/server/searchConsole';
import { runSeoAgent } from '@/lib/server/seoAgent/run';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/*
 * Daily Search Console sync for the SEO content agent: replaces the stored query × page rows with the
 * last 28 complete days. Call it once a day from a scheduler:
 *
 *   GET /api/search-terms/sync               Authorization: Bearer $CRON_SECRET
 *   GET /api/search-terms/sync?rewrite=5     … then rewrites SEO for up to 5 pending pages, including
 *                                            pages Google shows often but few people click
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: 'CRON_SECRET is not set.' }, { status: 503 });
  if (!hasBearerSecret(request, secret)) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  if (!searchConsoleEnabled())
    return NextResponse.json({ error: 'Search Console is not configured (GSC_SITE_URL, GSC_CLIENT_EMAIL, GSC_PRIVATE_KEY).' }, { status: 503 });

  try {
    const sync = await syncSearchConsole(AbortSignal.any([request.signal, AbortSignal.timeout(120_000)]));
    const rewrite = Math.min(Math.max(Number(new URL(request.url).searchParams.get('rewrite')) || 0, 0), 20);
    const seo = rewrite && process.env.ANTHROPIC_API_KEY ? await runSeoAgent({ limit: rewrite, timeBudgetMs: 150_000 }) : undefined;
    return NextResponse.json({ sync, ...(seo ? { seo } : {}) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[search-terms] sync failed:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Sync failed.' }, { status: 502 });
  }
}
