import { revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { hasBearerSecret } from '@/lib/server/secrets';

/**
 * POST /api/revalidate?tag=cms   with   Authorization: Bearer <REVALIDATE_SECRET>
 *
 * Manual cache bust for scripts. Payload's own hooks call revalidateTag directly and do not use this route.
 * It has its own secret, sent in a header and compared in constant time, so neither PAYLOAD_SECRET nor any
 * secret appears in a URL (security audit L-5). Without REVALIDATE_SECRET the route is disabled.
 */
export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return NextResponse.json({ error: 'Revalidation is not configured.' }, { status: 503 });
  if (!hasBearerSecret(request, secret)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const tag = new URL(request.url).searchParams.get('tag') ?? 'cms';
  if (!/^[\w:-]{1,64}$/.test(tag)) return NextResponse.json({ error: 'Invalid tag.' }, { status: 400 });

  revalidateTag(tag, 'max');
  return NextResponse.json({ revalidated: true, tag, now: Date.now() });
}
