import 'server-only';
import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { sendNewMemberCredentials, smtpFailureHint } from '@/lib/server/mailer';

// Members see a plain message; the SMTP diagnosis goes to the server log (and to Control Room operators).
const INVITE_EMAIL_FAILED = 'We couldn’t send the invitation email just now. Please try again in a few minutes.';
import { syncMemberBroker } from '@/lib/server/member-brokers';
import { declineInvitation, invitationByToken, joinInvitationAsNewMember, pendingInvitationsFor } from '@/lib/server/agencyInvitations';
import { agencyRosterWhere, belongsToAgency, brokerAgencies } from '../brokerMemberships';
import { findInvitationAccounts } from '../invitationAccounts';
import { invalidateCmsCache } from '@/lib/payloadCacheHooks';
import { removeTeamMember } from '@/lib/server/agencyTeam';
import { agencyAccount } from '../agencyAccount';
import { canManageAgency } from '../../memberType';
import { memberPlan, limitLabel } from '@/lib/server/planLimits';
import type { MemberContext } from '../memberContext';
import { agencyId, memberRole } from './member';

export async function inviteTeam({ payload, member }: MemberContext, body: Record<string, any>) {
  if (!canManageAgency(member)) return NextResponse.json({ error: 'Only agency accounts can invite team members.' }, { status: 403 });
  const currentAgencyId = agencyId(member);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!currentAgencyId || !email) return NextResponse.json({ error: 'Agency and invitee email are required.' }, { status: 400 });
  const agencyMembers = await payload.find({ collection: 'members', where: await agencyRosterWhere(payload, currentAgencyId), limit: 100, overrideAccess: true });
  const pendingInvites = await payload.find({ collection: 'agency-invitations', where: { and: [{ agency: { equals: currentAgencyId } }, { status: { equals: 'pending' } }] }, limit: 100, overrideAccess: true });
  const account = await agencyAccount(payload, member);
  if (!account) return NextResponse.json({ error: 'Agency owner not found.' }, { status: 409 });
  const agencyPlan = await memberPlan(payload, account, 'agency');
  const seatLimit = agencyPlan.seats;
  if (seatLimit != null && agencyMembers.totalDocs + pendingInvites.totalDocs >= seatLimit) return NextResponse.json({ error: `Your ${limitLabel(agencyPlan)} has reached its ${seatLimit}-seat limit.` }, { status: 403 });
  const existing = await payload.find({
    collection: 'agency-invitations',
    where: { and: [{ agency: { equals: currentAgencyId } }, { email: { equals: email } }, { status: { equals: 'pending' } }] },
    limit: 1,
    overrideAccess: true,
  });
  if (existing.docs[0]) return NextResponse.json({ error: 'This email already has a pending invitation.' }, { status: 409 });
  const { hasStaffAccount, member: existingMember } = await findInvitationAccounts(payload, email);
  if (hasStaffAccount) return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
  if (body.existingBrokerId != null) {
    if (!existingMember || String(existingMember.id) !== String(body.existingBrokerId) || memberRole(existingMember) !== 'broker' || body.role !== 'agency_broker') {
      return NextResponse.json({ error: 'Select a registered broker from Find a broker.' }, { status: 409 });
    }
    if (await belongsToAgency(payload, existingMember, currentAgencyId)) {
      return NextResponse.json({ error: 'This broker is already on your team.' }, { status: 409 });
    }
  } else if (existingMember) {
    const error = memberRole(existingMember) === 'broker'
      ? 'This email belongs to a registered broker. Use Find a broker in Team management to invite them.'
      : 'An account with this email already exists.';
    return NextResponse.json({ error }, { status: 409 });
  }
  const invitation = await payload.create({
    collection: 'agency-invitations',
    data: {
      agency: currentAgencyId,
      invitedBy: member.id,
      email,
      name: typeof body.name === 'string' ? body.name.trim() : '',
      role: ['agency_manager', 'agency_broker', 'agency_viewer'].includes(body.role) ? body.role : 'agency_broker',
      status: 'pending',
      token: randomUUID(),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    },
    overrideAccess: true,
  });
  const agencyDoc: any = await payload.findByID({ collection: 'agencies', id: currentAgencyId, overrideAccess: true });
  if (existingMember) {
    const agencyName = agencyDoc?.name || 'the agency';
    const name = typeof existingMember.name === 'string' ? existingMember.name : email.split('@')[0];
    const [notification, emailDelivery] = await Promise.allSettled([
      payload.create({
        collection: 'notifications',
        data: {
          recipient: existingMember.id, type: 'general', eventKey: `agency-invite:${invitation.id}`,
          title: 'Agency team invitation', message: `${agencyName} invited you to join its team.`,
        },
        overrideAccess: true,
      }),
      sendNewMemberCredentials({ to: email, name, agencyName, invitationToken: invitation.token }),
    ]);
    if (notification.status === 'rejected') console.error('[agency-team] Invitation notification failed:', notification.reason);
    if (emailDelivery.status === 'rejected') {
      console.error('[agency-team] Invitation email failed:', emailDelivery.reason);
      if (notification.status === 'rejected') {
        await payload.delete({ collection: 'agency-invitations', id: invitation.id, overrideAccess: true });
        console.error('[agency-team] SMTP hint:', smtpFailureHint(emailDelivery.reason));
        return NextResponse.json({ error: INVITE_EMAIL_FAILED }, { status: 502 });
      }
    }
    const message = emailDelivery.status === 'rejected'
      ? 'Invitation sent to their notifications. Email delivery failed.'
      : notification.status === 'rejected'
        ? 'Invitation emailed. In-app delivery failed.'
        : 'Invitation sent by email and in-app notification.';
    return NextResponse.json({ ok: true, invitation, linkedExistingBroker: true, message }, { status: 201 });
  }
  // New person: no account is created now. The emailed link lets them choose their own password and join,
  // and registering on the site with this email shows the invitation too.
  try {
    await sendNewMemberCredentials({
      to: email,
      name: invitation.name || email.split('@')[0],
      agencyName: agencyDoc?.name || 'the agency',
      invitationToken: invitation.token,
      newAccount: true,
    });
    return NextResponse.json({ ok: true, invitation, message: 'Invitation sent. They will choose their own password when they accept.' }, { status: 201 });
  } catch (error) {
    console.error('[agency-team] Invitation email failed:', error instanceof Error ? error.stack || error.message : error);
    await payload.delete({ collection: 'agency-invitations', id: invitation.id, overrideAccess: true }).catch(() => undefined);
    console.error('[agency-team] SMTP hint:', smtpFailureHint(error));
    return NextResponse.json({ error: INVITE_EMAIL_FAILED }, { status: 502 });
  }
}

export async function cancelTeamInvite({ payload, member }: MemberContext, body: Record<string, any>) {
  if (!canManageAgency(member)) return NextResponse.json({ error: 'Only agency accounts can cancel invitations.' }, { status: 403 });
  const invitation: any = await payload.findByID({ collection: 'agency-invitations', id: body.id, overrideAccess: true });
  if (!invitation || String(invitation.agency?.id || invitation.agency) !== String(agencyId(member))) return NextResponse.json({ error: 'Invitation not found.' }, { status: 404 });
  await payload.update({ collection: 'agency-invitations', id: invitation.id, data: { status: 'cancelled' }, overrideAccess: true });
  return NextResponse.json({ ok: true });
}

export async function removeMember({ payload, member }: MemberContext, body: Record<string, any>) {
  const removed = await removeTeamMember(payload, member, body.id);
  if ('error' in removed) return NextResponse.json({ error: removed.error }, { status: removed.status });
  return NextResponse.json(removed);
}

/**
 * The invitation a signed-in member is acting on: by `token` (the emailed link proves the address) or by
 * `invitationId` (only for an account whose email is confirmed). It must be pending, unexpired and for this email.
 */
async function memberInvitation({ payload, member }: MemberContext, body: Record<string, any>) {
  let invitation: any = null;
  if (typeof body.token === 'string' && body.token) {
    invitation = await invitationByToken(payload, body.token);
  } else if (body.invitationId != null && member.profile?.emailVerified === true) {
    invitation = (await pendingInvitationsFor(payload, member.email)).find((item) => String(item.id) === String(body.invitationId)) || null;
  }
  if (!invitation || String(invitation.email).toLowerCase() !== String(member.email).toLowerCase()) return null;
  return invitation;
}

export async function declineTeamInvite(context: MemberContext, body: Record<string, any>) {
  const invitation = await memberInvitation(context, body);
  if (!invitation) return NextResponse.json({ error: 'This invitation is invalid, expired or belongs to another email.' }, { status: 400 });
  await declineInvitation(context.payload, invitation);
  return NextResponse.json({ ok: true });
}

export async function acceptTeamInvite(context: MemberContext, body: Record<string, any>) {
  const { payload, member } = context;
  const invitation: any = await memberInvitation(context, body);
  if (!invitation) {
    return NextResponse.json({ error: 'This invitation is invalid, expired or belongs to another email.' }, { status: 400 });
  }
  // A buyer account (e.g. someone who signed up with Google before opening the link) becomes the invited role.
  if (member.accountType === 'buyer') {
    const joined = await joinInvitationAsNewMember(payload, member, invitation);
    if (!joined.ok) return NextResponse.json({ error: joined.error }, { status: 409 });
    return NextResponse.json({ ok: true });
  }
  if (memberRole(member) !== 'broker') return NextResponse.json({ error: 'A broker account is required.' }, { status: 403 });
  if (invitation.role === 'agency_broker') {
    await syncMemberBroker(payload, member);
    // Claim the invitation and add exactly this affiliation in one database statement.
    const accepted = await payload.db.pool.query(
      `WITH accepted AS (
         UPDATE agency_invitations SET status = 'accepted', updated_at = now()
         WHERE id = $1 AND status = 'pending' AND (expires_at IS NULL OR expires_at > now())
         RETURNING agency_id
       ) INSERT INTO broker_agency_memberships (agency_id, member_id)
         SELECT agency_id, $2 FROM accepted ON CONFLICT DO NOTHING RETURNING agency_id`,
      [invitation.id, member.id],
    );
    if (!accepted.rowCount) return NextResponse.json({ error: 'This invitation is no longer available.' }, { status: 409 });
    await invalidateCmsCache();
    return NextResponse.json({ ok: true });
  }
  if ((await brokerAgencies(payload, member)).length) {
    return NextResponse.json({ error: 'This role requires a dedicated agency account.' }, { status: 409 });
  }
  const agencyIdFromInvite = invitation.agency?.id || invitation.agency;
  const agencyDoc: any = await payload.findByID({ collection: 'agencies', id: agencyIdFromInvite, overrideAccess: true });
  const updatedMember: any = await payload.update({
    collection: 'members',
    id: member.id,
    data: { accountType: 'agency', profile: { ...(member.profile || {}), agency: { agencyId: agencyIdFromInvite, agencyRole: invitation.role, name: agencyDoc?.name || '' } } },
    overrideAccess: true,
  });
  await syncMemberBroker(payload, updatedMember);
  await payload.update({ collection: 'agency-invitations', id: invitation.id, data: { status: 'accepted' }, overrideAccess: true });
  return NextResponse.json({ ok: true });
}
