import 'server-only';
import type { Payload } from 'payload';
import { syncMemberBroker } from '@/lib/server/member-brokers';
import { planIdForAudience } from '@/config/plans';
import { invalidateCmsCache } from '@/lib/payloadCacheHooks';

/*
 * Agency team invitations.
 *
 * An invitation is only an email + token until the invitee acts on it. No account is created up front:
 *   - a new person opens the emailed link and chooses their own password (POST /api/agency-invite), or
 *     registers on the site, where the pending invitation is shown and they join or decline it;
 *   - an existing account signs in and accepts (role-workspace `accept-team-invite`);
 *   - anyone holding the link can decline it.
 */

export const ROLE_LABEL: Record<string, string> = {
  agency_manager: 'Manager',
  agency_broker: 'Broker',
  agency_viewer: 'Viewer',
};

export type InvitationSummary = {
  id: number | string;
  agencyName: string;
  role: string;
  roleLabel: string;
  name: string;
  expiresAt: string | null;
};

const live = (invite: any) => invite && invite.status === 'pending' && (!invite.expiresAt || Date.parse(invite.expiresAt) > Date.now());

export function summarizeInvitation(invite: any): InvitationSummary {
  const agency = invite.agency && typeof invite.agency === 'object' ? invite.agency : null;
  return {
    id: invite.id,
    agencyName: agency?.name || 'An agency',
    role: invite.role || 'agency_broker',
    roleLabel: ROLE_LABEL[invite.role] || 'Team member',
    name: invite.name || '',
    expiresAt: invite.expiresAt || null,
  };
}

/** Pending, unexpired invitations for an email address (agency populated). */
export async function pendingInvitationsFor(payload: Payload, email: string) {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return [];
  const found = await payload.find({
    collection: 'agency-invitations',
    where: { and: [{ email: { equals: normalized } }, { status: { equals: 'pending' } }] },
    sort: '-createdAt',
    depth: 1,
    limit: 20,
    overrideAccess: true,
  });
  return (found.docs as any[]).filter(live);
}

/** The pending, unexpired invitation a token belongs to, or null. */
export async function invitationByToken(payload: Payload, token: unknown) {
  if (typeof token !== 'string' || !token || token.length > 200) return null;
  const found = await payload.find({
    collection: 'agency-invitations',
    where: { token: { equals: token } },
    depth: 1,
    limit: 1,
    overrideAccess: true,
  });
  const invite: any = found.docs[0];
  return live(invite) ? invite : null;
}

/** Marks a pending invitation accepted exactly once. False when it was cancelled, declined, expired or already used. */
async function claimInvitation(payload: Payload, invitationId: number | string) {
  const claimed = await payload.db.pool.query(
    `UPDATE agency_invitations SET status = 'accepted', updated_at = now()
     WHERE id = $1 AND status = 'pending' AND (expires_at IS NULL OR expires_at > now())
     RETURNING id`,
    [invitationId],
  );
  return Boolean(claimed.rowCount);
}

async function inviterPlan(payload: Payload, invite: any) {
  const inviterId = invite.invitedBy && typeof invite.invitedBy === 'object' ? invite.invitedBy.id : invite.invitedBy;
  if (!inviterId) return undefined;
  const inviter: any = await payload.findByID({ collection: 'members', id: inviterId, depth: 0, overrideAccess: true }).catch(() => null);
  return inviter?.plan;
}

/** The member fields that make an account part of the inviting agency (same shape the old temp-password flow wrote). */
async function invitedMemberData(payload: Payload, invite: any, existingProfile: Record<string, any> = {}) {
  const agencyId = invite.agency && typeof invite.agency === 'object' ? invite.agency.id : invite.agency;
  const agencyName = invite.agency && typeof invite.agency === 'object' ? invite.agency.name || '' : '';
  const broker = invite.role === 'agency_broker';
  return {
    accountType: broker ? 'broker' : 'agency',
    plan: broker ? 'broker-bronze' : planIdForAudience(await inviterPlan(payload, invite), 'agency'),
    profile: {
      ...existingProfile,
      ...(broker ? { agencyBrokerOnboarding: true } : {}),
      agency: { agencyId, agencyRole: invite.role, name: agencyName },
    },
  };
}

/**
 * Joins a brand-new (or buyer) account to the inviting agency. The invitation is claimed first, so a cancelled
 * or already-used invitation changes nothing.
 */
export async function joinInvitationAsNewMember(payload: Payload, member: any, invite: any) {
  if (String(invite.email).toLowerCase() !== String(member.email).toLowerCase()) return { ok: false as const, error: 'This invitation belongs to another email.' };
  if (!(await claimInvitation(payload, invite.id))) return { ok: false as const, error: 'This invitation is no longer available.' };
  const profile = member.profile && typeof member.profile === 'object' ? member.profile : {};
  let updated: any;
  try {
    updated = await payload.update({
      collection: 'members',
      id: member.id,
      data: (await invitedMemberData(payload, invite, profile)) as any,
      overrideAccess: true,
    });
  } catch (error) {
    // Give the invitation back so the invitee can try again.
    await payload.db.pool.query(`UPDATE agency_invitations SET status = 'pending', updated_at = now() WHERE id = $1`, [invite.id]).catch(() => undefined);
    throw error;
  }
  await syncMemberBroker(payload, updated);
  await invalidateCmsCache();
  return { ok: true as const, member: updated };
}

/** Creates the account for a new invitee who chose their own password from the emailed link. */
export async function createInvitedMember(payload: Payload, invite: any, { name, password }: { name: string; password: string }) {
  const email = String(invite.email).toLowerCase();
  const created: any = await payload.create({
    collection: 'members',
    overrideAccess: true,
    data: {
      email,
      password,
      name,
      mobile: '',
      accountType: 'buyer',
      // Opening the emailed link proves the address.
      profile: { legalName: name, emailVerified: true, emailVerifiedAt: new Date().toISOString(), passwordSet: true },
      credentialStatus: 'pending',
      plan: 'starter',
      adminCreated: false,
      adminAccess: false,
    } as any,
  });
  const joined = await joinInvitationAsNewMember(payload, created, invite).catch((error) => {
    console.error('[agency-invite] Joining the agency failed:', error);
    return { ok: false as const, error: 'Could not join the agency. Please try again.' };
  });
  if (!joined.ok) await payload.delete({ collection: 'members', id: created.id, overrideAccess: true }).catch(() => undefined);
  return joined;
}

/** Declines one invitation and tells whoever sent it. */
export async function declineInvitation(payload: Payload, invite: any) {
  const declined = await payload.db.pool.query(
    `UPDATE agency_invitations SET status = 'declined', updated_at = now() WHERE id = $1 AND status = 'pending' RETURNING id`,
    [invite.id],
  );
  if (!declined.rowCount) return false;
  const inviterId = invite.invitedBy && typeof invite.invitedBy === 'object' ? invite.invitedBy.id : invite.invitedBy;
  if (inviterId) {
    await payload
      .create({
        collection: 'notifications',
        data: {
          recipient: inviterId,
          type: 'general',
          eventKey: `agency-invite-declined:${invite.id}`,
          title: 'Team invitation declined',
          message: `${invite.email} declined the invitation to join ${summarizeInvitation(invite).agencyName}.`,
        } as any,
        overrideAccess: true,
      })
      .catch((error) => console.error('[agency-invite] Decline notification failed:', error));
  }
  return true;
}

/** Declines every pending invitation for an email (the invitee registered their own account instead). */
export async function declineInvitationsFor(payload: Payload, email: string) {
  for (const invite of await pendingInvitationsFor(payload, email)) await declineInvitation(payload, invite);
}
