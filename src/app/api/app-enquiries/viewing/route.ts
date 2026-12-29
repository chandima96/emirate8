import { NextResponse } from 'next/server';
import { updateViewing } from '@/lib/server/enquiries';
import { httpResult, readBody } from '@/lib/server/http';

/*
 * POST { id, action, as?, slots?, duration?, start?, note? } — move a viewing along (B5).
 * Broker (recipient or agency manager): propose · set_confirmed · cancel.
 * Buyer (as: "buyer", the member who sent the enquiry): confirm · reschedule · cancel.
 */
export async function POST(request: Request) {
  const body = await readBody(request);
  if (!body.ok) return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  return httpResult(await updateViewing(body.value, request.headers));
}
