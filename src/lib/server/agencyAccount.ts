import type { Payload } from 'payload';
import { isAgencySeat } from '../memberType';

export function isAgencyAdmin(member: any) {
  const role = member?.profile?.agency?.agencyRole;
  return member?.accountType === 'agency' && !!(member.profile?.agency?.agencyId || member.profile?.agencyId)
    && (!role || role === 'agency_admin');
}

export const sharedAgencyFields = ['credentials', 'portfolio', 'portfolioDraft', 'privacy', 'prefs', 'notifications'] as const;

export function withAgencySettings(member: any, account: any) {
  if (!account) return member;
  if (account.id === member.id) return account;
  const profile = { ...member.profile };
  for (const key of [...sharedAgencyFields, 'trial', 'trialEnds', 'trialStartedAt', 'cancelled', 'credentialReview']) {
    profile[key] = account.profile?.[key];
  }
  profile.agency = { ...profile.agency, name: account.profile?.agency?.name ?? profile.agency?.name,
    slug: account.profile?.agency?.slug, ownerMemberId: account.id };
  return { ...member, profile, credentialStatus: account.credentialStatus, plan: account.plan,
    membership: account.membership, membershipStatus: account.membershipStatus };
}

/** Resolve agency-owned settings without changing the identity of the signed-in member. */
export async function agencyAccount(payload: Payload, member: any) {
  if (!isAgencySeat(member)) return member;
  const id = member.profile?.agency?.agencyId ?? member.profile?.agencyId;
  if (!id) return null;
  const result = await payload.find({
    collection: 'members',
    where: { and: [
      { accountType: { equals: 'agency' } },
      { or: [{ 'profile.agency.agencyId': { equals: id } }, { 'profile.agencyId': { equals: id } }] },
    ] },
    pagination: false, depth: 0, overrideAccess: true,
  });
  return result.docs.find((row: any) => isAgencyAdmin(row)
    && String(row.profile.agency?.agencyId ?? row.profile.agencyId) === String(id)) ?? null;
}
