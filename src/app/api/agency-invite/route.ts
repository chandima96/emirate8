import { NextResponse } from 'next/server';
import { getPayload } from 'payload';
import configPromise from '@payload-config';
import { authenticate } from '@/lib/server/auth';
import { httpResult, readBody } from '@/lib/server/http';
import { createInvitedMember, declineInvitation, invitationByToken, summarizeInvitation } from '@/lib/server/agencyInvitations';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'no-store' };

async function memberExists(payload: Awaited<ReturnType<typeof getPayload>>, email: string) {
  const found = await payload.find({ collection: 'members', where: { email: { equals: email.toLowerCase() } }, limit: 1, depth: 0, overrideAccess: true });
  return found.docs.length > 0;
}

/** What the invitation link is for. The token is the proof; nothing here needs a session. */
export async function GET(request: Request) {
  const payload = await getPayload({ config: await configPromise });
  const invite = await invitationByToken(payload, new URL(request.url).searchParams.get('token'));
  if (!invite) return NextResponse.json({ error: 'This invitation is invalid, expired or has already been used.' }, { status: 404, headers: noStore });
  return NextResponse.json(
    { invitation: { ...summarizeInvitation(invite), email: invite.email }, hasAccount: await memberExists(payload, invite.email) },
    { headers: noStore },
  );
}

/**
 * register → a new invitee chooses a name and password; the account is created in the invited role and signed in.
 * decline  → the invitation is declined and the agency is notified.
 */
export async function POST(request: Request) {
  const body = await readBody(request);
  if (!body.ok || !body.value || typeof body.value !== 'object') return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  const { action, token } = body.value as Record<string, unknown>;
  const payload = await getPayload({ config: await configPromise });
  const invite = await invitationByToken(payload, token);
  if (!invite) return NextResponse.json({ error: 'This invitation is invalid, expired or has already been used.' }, { status: 404 });

  if (action === 'decline') {
    await declineInvitation(payload, invite);
    return NextResponse.json({ ok: true });
  }

  if (action === 'register') {
    const name = typeof body.value.name === 'string' ? body.value.name.trim().slice(0, 120) : '';
    const password = typeof body.value.password === 'string' ? body.value.password : '';
    if (name.length < 2) return NextResponse.json({ error: 'Enter your name.', field: 'name' }, { status: 400 });
    if (password.length < 8 || password.length > 200) return NextResponse.json({ error: 'Use a password with at least 8 characters.', field: 'password' }, { status: 400 });
    if (await memberExists(payload, invite.email)) {
      return NextResponse.json({ error: 'An account with this email already exists. Sign in to accept the invitation.', hasAccount: true }, { status: 409 });
    }
    const joined = await createInvitedMember(payload, invite, { name, password });
    if (!joined.ok) return NextResponse.json({ error: joined.error }, { status: 409 });
    // Sign the new account in (sets the session cookie).
    return httpResult(await authenticate({ action: 'login', email: invite.email, password }, request.headers));
  }

  return NextResponse.json({ error: 'Unsupported invitation action.' }, { status: 400 });
}
