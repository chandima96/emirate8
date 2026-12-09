import { NextResponse, type NextRequest } from 'next/server';
import { FEED_PATH, queryFeed, readFeedQuery } from '@/lib/propertyFeed';
import { absoluteUrl } from '@/lib/siteUrl';
import {
  startFeedRequest,
  FEED_CORS,
  feedLimits,
  feedProperties,
  recordFeedUse,
} from '@/lib/server/propertyFeed';

/*
 * Public property feed API (v1). Authenticated with a broker's API key; returns the published
 * properties the broker kept in their feed. Documented on the workspace "Property Feed API" page.
 */

export const dynamic = 'force-dynamic';

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: FEED_CORS });
}

export async function GET(request: NextRequest) {
  const started = await startFeedRequest(request);
  if (started.response) return started.response;
  const { auth, headers } = started;

  const query = readFeedQuery(request.nextUrl.searchParams);
  if (query.errors.length) return NextResponse.json({ error: 'Invalid query.', details: query.errors }, { status: 400, headers });

  const limits = await feedLimits(auth.payload, auth.feed);
  const result = queryFeed(await feedProperties(auth.feed, limits), query);
  recordFeedUse(auth.payload, auth.feed);

  const link = (page: number) => {
    const params = new URLSearchParams(request.nextUrl.searchParams);
    params.set('page', String(page));
    return absoluteUrl(FEED_PATH + '?' + params.toString());
  };
  return NextResponse.json(
    {
      data: result.data,
      // planLimit: the most properties this key's plan serves (newest first); null = unlimited.
      meta: { ...result.meta, planLimit: limits.properties, generatedAt: new Date().toISOString() },
      links: {
        self: link(result.meta.page),
        next: result.meta.page < result.meta.pages ? link(result.meta.page + 1) : null,
        prev: result.meta.page > 1 ? link(Math.min(result.meta.page - 1, result.meta.pages)) : null,
      },
    },
    { headers },
  );
}
