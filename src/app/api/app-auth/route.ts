import { NextResponse } from 'next/server';
import { authenticate } from '@/lib/server/auth';
import { httpResult, readBody } from '@/lib/server/http';

export async function POST(request: Request) {
  const body = await readBody(request);
  if (!body.ok) return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  // Accounts are created only after the email code is confirmed (or from an agency invitation link), never here:
  // otherwise anyone could create an account for someone else's email, with any profile fields.
  if (body.value && typeof body.value === 'object' && body.value.action === 'register') {
    return NextResponse.json({ error: 'Confirm your email to create your account.' }, { status: 400 });
  }
  return httpResult(await authenticate(body.value, request.headers));
}
