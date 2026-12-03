import { NextResponse, type NextRequest } from 'next/server';
import { httpResult, readBody } from '@/lib/server/http';
import { sendContactMessage } from '@/lib/server/contactMessage';

/* Help-centre contact form (src/components/portal/HelpContact.tsx): emails the message to the team inbox. */

export const dynamic = 'force-dynamic';

const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 5;
const hits = new Map<string, number[]>();

/** In-memory, per server instance: a spam brake, not an accounting limit. */
function allow(key: string, now = Date.now()) {
  const recent = (hits.get(key) || []).filter((at) => now - at < WINDOW_MS);
  const allowed = recent.length < MAX_PER_WINDOW;
  if (allowed) recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((at) => now - at < WINDOW_MS)) hits.delete(k);
  return allowed;
}

function clientIp(request: NextRequest) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
}

export async function POST(request: NextRequest) {
  const body = await readBody(request);
  const data = body.ok && body.value && typeof body.value === 'object' ? (body.value as Record<string, unknown>) : null;
  if (!data) return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });

  // Honeypot: a hidden field people never fill in. Pretend success so bots learn nothing.
  if (typeof data.website === 'string' && data.website.trim()) return NextResponse.json({ ok: true }, { status: 201 });

  if (!allow(clientIp(request))) {
    return NextResponse.json({ error: 'Too many messages. Please try again in a few minutes.' }, { status: 429 });
  }
  return httpResult(await sendContactMessage(data));
}
