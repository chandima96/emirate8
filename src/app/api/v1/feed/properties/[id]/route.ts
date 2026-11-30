import { NextResponse, type NextRequest } from 'next/server';
import { findFeedProperty } from '@/lib/propertyFeed';
import {
  startFeedRequest,
  FEED_CORS,
  feedProperties,
  recordFeedUse,
} from '@/lib/server/propertyFeed';

/* One property from the broker's feed, by ID, reference number or slug. */

export const dynamic = 'force-dynamic';

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: FEED_CORS });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const started = await startFeedRequest(request);
  if (started.response) return started.response;
  const { auth, headers } = started;

  const { id } = await params;
  const property = findFeedProperty(await feedProperties(auth.feed), decodeURIComponent(id));
  recordFeedUse(auth.payload, auth.feed);
  if (!property) {
    return NextResponse.json({ error: 'This property is not in your feed or is no longer published.' }, { status: 404, headers });
  }
  return NextResponse.json({ data: property }, { headers });
}
