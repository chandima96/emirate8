import 'server-only';
import { agencyAccount, sharedAgencyFields, withAgencySettings } from './agencyAccount';
import { AGENCY_READ_ONLY, isAgencyViewer, isAgencySeat, canManageAgency } from '../memberType';
import { memberRole } from './roleWorkspace/member';

import { agencyBrokerReview, REVIEW_REQUIRED } from '@/lib/agencyBrokerReview';

import { result, isRecord } from './result';
import configPromise from '@payload-config';
import { getPayload, type Payload } from 'payload';
import { getMemberContext } from './memberContext';
import { syncMemberBroker } from './member-brokers';
import { invalidateCmsCache } from '@/lib/payloadCacheHooks';
import { createMemberAgency } from './auth';
import { PLAN_CATALOG, trialState } from '@/config/plans';

/** Profile fields the browser can never set: trial, billing, sign-in identity, email verification and review. */
const SERVER_OWNED_PROFILE_KEYS = [
  'trial', 'trialEnds', 'trialStartedAt', 'trialUsed', 'cancelled', 'billing', 'pendingUpgrade',
  'emailVerified', 'emailVerifiedAt', 'authProvider', 'googleSubject', 'credentialReview', 'passwordSet', 'promotion',
];

export function toAppUser(member: Record<string, any>) {
  const profile = member.profile && typeof member.profile === 'object' ? member.profile : {};
  return {
    ...profile,
    membership: member.membership || null,
    membershipStatus: member.membershipStatus || 'pending',
    trialState: trialState(profile),
    id: member.id,
    name: member.name,
    legalName: profile.legalName || member.name,
    email: member.email,
    mobile: member.mobile || '',
    type: memberRole(member),
    credentialStatus: member.credentialStatus || 'pending',
    plan: member.plan || (member.accountType === 'agency' ? 'agency-bronze' : member.accountType === 'developer' ? 'developer-bronze' : 'broker-bronze'),
    adminCreated: member.adminCreated === true,
    adminAccess: member.adminAccess === true,
    mustChangePassword: member.mustChangePassword === true,
    createdAt: member.createdAt,
  };
}

export async function getSession(requestHeaders: Headers) {
  const context = await getMemberContext(requestHeaders);
  return result({ user: context ? toAppUser(withAgencySettings(context.member, await agencyAccount(context.payload, context.member))) : null });
}

export async function updateSession(patch: unknown, requestHeaders: Headers) {
  const config = await configPromise;
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: requestHeaders });
  if (!user || user.collection !== 'members') {
    return result({ error: 'Authentication required.' }, { status: 401 });
  }

  if (!isRecord(patch)) return result({ error: 'Invalid account update.' }, { status: 400 });
  const actor = await payload.findByID({ collection: 'members', id: user.id, overrideAccess: true });
  if (actor.isSuspended) return result({ error: 'Account suspended.' }, { status: 403 });
  if (isAgencyViewer(actor)) return result({ error: AGENCY_READ_ONLY }, { status: 403 });
  const shared = isAgencySeat(actor) && (patch.scope === 'agency' || 'credentials' in patch);
  const existing = shared ? await agencyAccount(payload, actor) : actor;
  if (!existing) return result({ error: 'Agency owner not found.' }, { status: 409 });
  if (shared && (Object.keys(patch).some(key => !['scope', 'profile', 'credentials', 'credentialStatus'].includes(key)) ||
      Object.keys(isRecord(patch.profile) ? patch.profile : {}).some(key => !sharedAgencyFields.some(field => field === key)))) {
    return result({ error: 'Choose an agency profile setting.' }, { status: 400 });
  }
  // Members may only (re)submit their credentials for review. Verification and rejection are decided in
  // the Control Room; an unchanged status from an older client is ignored.
  if ('credentialStatus' in patch && patch.credentialStatus !== 'pending' && patch.credentialStatus !== existing.credentialStatus) {
    return result({ error: 'Credentials are verified by the Emirate08 team.' }, { status: 403 });
  }
  // Plan changes go through changePlan (professionalCheckout.ts), which handles billing.
  if (typeof patch.plan === 'string' && patch.plan !== existing.plan) {
    return result({ error: 'Change your plan from the Subscription page.' }, { status: 403 });
  }
  const profile = existing.profile && typeof existing.profile === 'object' ? existing.profile : {};
  const review = agencyBrokerReview(existing);
  if (review) {
    if (review !== 'submit' || patch.credentialStatus !== 'pending' ||
        Object.keys(patch).some((key) => !['credentials', 'credentialStatus', 'name', 'mobile'].includes(key)) ||
        !isRecord(patch.credentials) || !/^\d{3,8}$/.test(String(patch.credentials.brn)) ||
        !patch.credentials.expiry || !patch.credentials.cardFile) {
      return result({ error: REVIEW_REQUIRED }, { status: 403 });
    }
  }
  const allowed = ['credentials', 'privacy', 'prefs', 'notifications', 'portfolio', 'portfolioDraft'];
  const nextProfile = { ...profile } as Record<string, unknown>;
  if (patch.profile && typeof patch.profile === 'object') Object.assign(nextProfile, patch.profile);
  for (const key of allowed) {
    if (key in patch) nextProfile[key] = patch[key];
  }
  // Trial and billing state are written by the server only (trial start, approval, Stripe webhooks).
  for (const key of SERVER_OWNED_PROFILE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(profile, key)) nextProfile[key] = (profile as Record<string, unknown>)[key];
    else delete nextProfile[key];
  }
  if (Object.prototype.hasOwnProperty.call(profile, 'controlRole')) {
    nextProfile.controlRole = (profile as Record<string, unknown>).controlRole;
  }
  else delete nextProfile.controlRole;

  for (const key of ['agency', 'agencyId'] as const) {
    const original = (profile as Record<string, any>)[key];
    if (key === 'agency' && isRecord(original) && isRecord(nextProfile.agency)) {
      nextProfile.agency = { ...nextProfile.agency, agencyId: original.agencyId, agencyRole: original.agencyRole };
    } else if (original !== undefined) nextProfile[key] = original;
    else delete nextProfile[key];
  }
  // Agency credentials are submitted after sign-up (Account → Credentials): keep the agency record's
  // name and licence number in step with them.
  const ownAgency = (profile as Record<string, any>).agency;
  if (
    existing.accountType === 'agency' &&
    isRecord(patch.credentials) &&
    isRecord(ownAgency) &&
    ownAgency.agencyId &&
    canManageAgency(existing)
  ) {
    const agencyName = typeof patch.credentials.agencyName === 'string' ? patch.credentials.agencyName.trim().slice(0, 200) : '';
    const licence = typeof patch.credentials.tradeLicence === 'string' ? patch.credentials.tradeLicence.trim().slice(0, 60) : '';
    const changes: Record<string, string> = {};
    if (agencyName.length >= 2 && agencyName !== ownAgency.name) changes.name = agencyName;
    if (licence) changes.licenseNumber = licence;
    if (Object.keys(changes).length) {
      await payload
        .update({ collection: 'agencies', id: ownAgency.agencyId, overrideAccess: true, data: changes as any })
        .catch((error) => console.error('[account] Could not update the agency record:', error));
      if (changes.name) nextProfile.agency = { ...(nextProfile.agency as Record<string, unknown>), name: changes.name };
    }
  }

  // The invitation flow owns onboarding eligibility. Account edits cannot set or clear it.
  if ((profile as Record<string, unknown>).agencyBrokerOnboarding === true) nextProfile.agencyBrokerOnboarding = true;
  else delete nextProfile.agencyBrokerOnboarding;

  const updated = await payload.update({
    collection: 'members',
    id: shared ? existing.id : user.id,
    overrideAccess: true,
    data: {
      ...(typeof patch.name === 'string' ? { name: patch.name } : {}),
      ...(typeof patch.mobile === 'string' ? { mobile: patch.mobile } : {}),
      ...(patch.credentialStatus === 'pending' ? { credentialStatus: 'pending' as const } : {}),
      profile: nextProfile,
    },
  });

  await syncMemberBroker(payload, updated);
  // The public /developers pages are cached under the "cms" tag; show a saved company profile at once.
  if (isRecord(patch.profile) && 'developer' in patch.profile && JSON.stringify(patch.profile.developer) !== JSON.stringify((profile as Record<string, unknown>).developer)) {
    await invalidateCmsCache();
  }

  return result({ user: toAppUser(shared ? withAgencySettings(actor, updated) : withAgencySettings(updated, await agencyAccount(payload, updated))) });
}

export const PRO_TYPES = ['broker', 'agency', 'developer'] as const;
export type ProType = (typeof PRO_TYPES)[number];
export type ProfessionalUpgrade = { type: ProType; plan: string; credentials: Record<string, unknown> };

const CREDENTIAL_KEYS = [
  'agencyName', 'orn', 'tradeLicence', 'agents', 'licenceFile',
  'brn', 'expiry', 'cardFile',
  'developerName', 'developerLogo',
];

/** Reads the account type and plan sent from the registration wizard; keeps only known credential fields. */
export function readProfessionalUpgrade(body: unknown, memberName: string): ProfessionalUpgrade | { error: string } {
  if (!isRecord(body) || !PRO_TYPES.includes(body.accountType)) return { error: 'Choose a professional account type.' };
  const type = body.accountType as ProType;
  const raw = isRecord(body.credentials) ? body.credentials : {};
  const credentials: Record<string, unknown> = {};
  for (const key of CREDENTIAL_KEYS) {
    const value = raw[key];
    if (typeof value === 'string') credentials[key] = value.trim().slice(0, 200);
    else if (isRecord(value) && typeof value.url === 'string') {
      credentials[key] = {
        id: value.id ?? null,
        url: value.url,
        name: String(value.name || value.filename || '').slice(0, 200),
        type: String(value.mimetype || value.type || ''),
        size: Number(value.size ?? value.filesize) || 0,
      };
    }
  }
  const text = (key: string) => String(credentials[key] || '');
  // Credentials are optional here: they are added after payment under Account → Credentials and
  // reviewed there before listings can be published.
  if (type === 'developer' && !text('developerName')) credentials.developerName = memberName;
  const plan = PLAN_CATALOG[body.plan]?.roleAudience === type ? String(body.plan) : `${type}-bronze`;
  return { type, plan, credentials };
}

/**
 * Turns a buyer account into a professional account. Called only once the membership is paid for
 * (or needs no payment) — see professionalCheckout.ts.
 */
export async function applyProfessionalUpgrade(
  payload: Payload,
  member: Record<string, any>,
  upgrade: ProfessionalUpgrade,
  extra: { profile?: Record<string, unknown>; membershipStatus?: string } = {},
) {
  const { type, plan, credentials } = upgrade;
  const profile = member.profile && typeof member.profile === 'object' ? { ...member.profile } : {};
  delete profile.pendingUpgrade;
  Object.assign(profile, extra.profile || {});
  profile.credentials = credentials;
  // First-month free trial: one per account. The 30 days start when the credentials are approved
  // (see startTrialClock); until then the trial package applies without a countdown.
  if (profile.trialUsed !== true) {
    profile.trial = true;
    profile.trialUsed = true;
    delete profile.trialEnds;
  } else profile.trial = false;
  delete profile.cancelled;
  if (type === 'developer') {
    const logo = credentials.developerLogo as { url?: string } | undefined;
    profile.developer = { displayName: String(credentials.developerName || member.name), logo: logo?.url || '', public: true };
  }
  if (type === 'agency') {
    profile.agency = await createMemberAgency(payload, {
      name: String(credentials.agencyName || member.name).trim(),
      licence: String(credentials.tradeLicence || ''),
      email: member.email,
    });
  }
  const updated = await payload.update({
    collection: 'members',
    id: member.id,
    overrideAccess: true,
    data: {
      accountType: type,
      plan,
      credentialStatus: 'pending',
      profile,
      ...(extra.membershipStatus ? { membershipStatus: extra.membershipStatus } : {}),
    } as any,
  });
  await syncMemberBroker(payload, updated);
  return updated as Record<string, any>;
}

export async function deleteAccount(body: unknown, requestHeaders: Headers) {
  const config = await configPromise;
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: requestHeaders });
  if (!user || user.collection !== 'members') {
    return result({ error: 'Authentication required.' }, { status: 401 });
  }

  if (!isRecord(body)) return result({ error: 'Current password is required.' }, { status: 400 });
  if (typeof body.password !== 'string' || !body.password) {
    return result({ error: 'Current password is required.' }, { status: 400 });
  }
  const member = await payload.findByID({ collection: 'members', id: user.id, overrideAccess: true });
  if (isAgencyViewer(member)) return result({ error: AGENCY_READ_ONLY }, { status: 403 });
  try {
    await payload.login({
      collection: 'members',
      data: { email: member.email, password: body.password },
      overrideAccess: true,
    });
  } catch {
    return result({ error: 'Current password is incorrect.' }, { status: 401 });
  }

  await payload.delete({
    collection: 'member-state',
    where: { member: { equals: user.id } },
    overrideAccess: true,
  });
  await payload.delete({ collection: 'members', id: user.id, overrideAccess: true });
  return result({ ok: true });
}
