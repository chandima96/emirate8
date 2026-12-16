import { expireAccountPages } from '@/lib/payloadCacheHooks';
import { memberType } from '@/lib/memberType';
import { verificationKeys, verificationLabels } from '../memberVerification';
import { verificationBilling } from './verificationBilling';
import { subscriptionSource } from '@/lib/membership';
import { agencyBrokerReview } from '@/lib/agencyBrokerReview';
import 'server-only';
import { PLAN_CATALOG, planIdForAudience } from '@/config/plans';
import { syncStripeTrialEnd, trialProfileOnApproval } from './trial';
import configPromise from '@payload-config';
import { getPayload } from 'payload';
import { generateExpiredPayloadCookie, generatePayloadCookie } from 'payload/shared';
import { result, isRecord } from './result';
import { findInvitationAccounts } from './invitationAccounts';
import { generateTemporaryPassword, sendCredentialApproval, sendCredentialRejection,sendNewMemberCredentials, smtpFailureHint } from './mailer';
import { PROMOTION_ACTIONS, promotionsControlRequest } from './promotions';

const controlUsers = (user: any) =>
  Boolean(user && user.collection === 'users' && ['admin', 'subadmin', 'verifier'].includes(user.role));

function controlRole(user: any) {
  if (user?.collection === 'users' && ['admin', 'subadmin', 'verifier'].includes(user.role)) return user.role;
  const profile = user?.profile && typeof user.profile === 'object' ? user.profile : {};
  return profile.controlRole === 'verifier' ? 'verifier' : 'subadmin';
}

function verifierUser(user: any) {
  return controlRole(user) === 'verifier';
}

function controlUser(user: any) {
  return {
    id: user.id,
    name: user.name || user.email,
    email: user.email,
    kind: user.collection === 'users' ? 'admin' : 'staff',
    role: controlRole(user),
    mustChangePassword: user.mustChangePassword === true,
  };
}

/** Tells a member their credentials were rejected: an in-app notification plus an email. Never fails the review. */
async function notifyCredentialRejection(payload: any, member: Record<string, any>, review: { checks?: Record<string, boolean>; reason?: string; reviewedAt?: string }) {
  const reason = review.reason || 'Your credentials could not be verified.';
  const fields = Object.entries(review.checks || {})
    .filter(([, passed]) => passed !== true)
    .map(([key]) => verificationLabels[key] || key);
  const [notification, email] = await Promise.allSettled([
    payload.create({
      collection: 'notifications',
      data: {
        recipient: member.id,
        type: 'general',
        title: 'Verification needs a correction',
        message: fields.length ? `${reason} — Fields to review: ${fields.join(', ')}` : reason,
        read: false,
        delivery: 'in_app',
        eventKey: `credential-review:${member.id}:${review.reviewedAt || Date.now()}`,
      },
      overrideAccess: true,
    }),
    member.email
      ? sendCredentialRejection({ to: member.email, name: member.name || member.email, reason, fields })
      : Promise.reject(new Error('Member has no email address.')),
  ]);
  if (notification.status === 'rejected') console.error('[control-room] Rejection notification failed:', notification.reason);
  if (email.status === 'rejected') console.error('[control-room] Rejection email failed:', email.reason);
}

/** Tells a member their credentials were approved: an in-app notification plus an email. Never fails the review. */
async function notifyCredentialApproval(payload: any, member: Record<string, any>) {
  const trialEnds = typeof member.profile?.trialEnds === 'string' ? member.profile.trialEnds : undefined;
  const [notification, email] = await Promise.allSettled([
    payload.create({
      collection: 'notifications',
      data: {
        recipient: member.id,
        type: 'general',
        title: 'Your account has been approved',
        message: 'Our verification team approved your credentials. Your account is now active.',
        read: false,
        delivery: 'in_app',
        eventKey: `credential-approval:${member.id}:${member.profile?.credentialReview?.reviewedAt || Date.now()}`,
      },
      overrideAccess: true,
    }),
    member.email
      ? sendCredentialApproval({ to: member.email, name: member.name || member.email, trialEnds })
      : Promise.reject(new Error('Member has no email address.')),
  ]);
  if (notification.status === 'rejected') console.error('[control-room] Approval notification failed:', notification.reason);
  if (email.status === 'rejected') console.error('[control-room] Approval email failed:', email.reason);
}

function serializeControlMember(member: any) {
  return {
    profile: member.profile || {},
    id: member.id,
    name: member.name,
    email: member.email,
    mobile: member.mobile || '',
    accountType: member.accountType,
    memberType: memberType(member),
    credentialStatus: member.credentialStatus || 'pending',
    adminCreated: member.adminCreated === true,
    adminAccess: member.adminAccess === true,
    isSuspended: member.isSuspended === true,
    controlRole:
      member.profile && typeof member.profile === 'object' && member.profile.controlRole === 'verifier'
        ? 'verifier'
        : member.adminCreated === true
          ? 'subadmin'
          : '',
    createdAt: member.createdAt,
  };
}

const ANALYTICS_DAYS = 90;
const dayKey = (value: string | Date) => new Date(value).toISOString().slice(0, 10);

async function countBy(payload: any, collection: string, field: string, values: string[], base?: Record<string, unknown>) {
  const counts = await Promise.all(
    values.map((value) =>
      payload.count({
        collection,
        where: base ? { and: [base, { [field]: { equals: value } }] } : { [field]: { equals: value } },
        overrideAccess: true,
      }),
    ),
  );
  return values.map((key, index) => ({ key, value: counts[index].totalDocs as number }));
}

/** Members by user type; invited agency managers and viewers are counted as their own types, not as agencies. */
async function accountTypeBreakdown(payload: any, base: Record<string, unknown>) {
  const [types, roles] = await Promise.all([
    countBy(payload, 'members', 'accountType', ['broker', 'agency', 'developer', 'buyer'], base),
    countBy(payload, 'members', 'profile.agency.agencyRole', ['agency_manager', 'agency_viewer'], { and: [base, { accountType: { equals: 'agency' } }] }),
  ]);
  const team = roles.reduce((sum, item) => sum + item.value, 0);
  return [
    ...types.map((item) => (item.key === 'agency' ? { ...item, value: Math.max(0, item.value - team) } : item)),
    ...roles,
  ];
}

/** Daily activity for the last 90 days plus status/type breakdowns for the Control Room overview charts. */
async function buildDashboardAnalytics(payload: any) {
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (ANALYTICS_DAYS - 1));
  const recent = (collection: string) =>
    payload.find({
      collection,
      where: { createdAt: { greater_than_equal: since.toISOString() } },
      select: { createdAt: true },
      pagination: false,
      depth: 0,
      overrideAccess: true,
    });
  const nonStaff = { adminCreated: { not_equals: true } };
  const [recentMembers, recentProperties, recentEnquiries, accountTypes, credentialStatuses, propertyStatuses, enquiryStatuses] =
    await Promise.all([
      recent('members'),
      recent('properties'),
      recent('enquiries'),
      accountTypeBreakdown(payload, nonStaff),
      countBy(payload, 'members', 'credentialStatus', ['verified', 'pending', 'rejected'], nonStaff),
      countBy(payload, 'properties', 'status', ['published', 'pending', 'draft', 'unpublished', 'sold', 'rented', 'archived']),
      countBy(payload, 'enquiries', 'status', ['new', 'in_progress', 'replied', 'closed']),
    ]);

  const daily = new Map<string, { date: string; members: number; properties: number; enquiries: number }>();
  for (let i = 0; i < ANALYTICS_DAYS; i++) {
    const day = new Date(since);
    day.setUTCDate(since.getUTCDate() + i);
    const date = dayKey(day);
    daily.set(date, { date, members: 0, properties: 0, enquiries: 0 });
  }
  const tally = (docs: any[], key: 'members' | 'properties' | 'enquiries') => {
    for (const doc of docs) {
      const bucket = doc?.createdAt && daily.get(dayKey(doc.createdAt));
      if (bucket) bucket[key] += 1;
    }
  };
  tally(recentMembers.docs, 'members');
  tally(recentProperties.docs, 'properties');
  tally(recentEnquiries.docs, 'enquiries');

  return {
    activity: [...daily.values()],
    accountTypes,
    credentialStatuses,
    propertyStatuses,
    enquiryStatuses,
  };
}

async function authControlUser(payload: any, headers: Headers) {
  const { user } = await payload.auth({ headers });
  if (controlUsers(user)) {
    const fresh: any = await payload.findByID({ collection: 'users', id: user.id, overrideAccess: true });
    return fresh.isSuspended === true ? null : fresh;
  }
  if (user?.collection === 'members') {
    const member = await payload.findByID({ collection: 'members', id: user.id, overrideAccess: true });
    if (member.adminAccess === true && member.adminCreated === true && member.isSuspended !== true) return member;
  }
  return null;
}

export async function adminRequest(body: unknown, headers: Headers) {
  const config = await configPromise;
  const payload = await getPayload({ config });

  if (!isRecord(body)) return result({ error: 'Invalid control room request.' }, { status: 400 });

  if (body.action === 'logout') {
    const response = result({ ok: true });
    response.cookie = generateExpiredPayloadCookie({
      returnCookieAsObject: true,
      collectionAuthConfig: config.collections.find((c) => c.slug === 'users')?.auth,
      cookiePrefix: config.cookiePrefix || 'payload',
    });
    return response;
  }

  if (body.action === 'login') {
    if (typeof body.email !== 'string' || typeof body.password !== 'string') {
      return result({ error: 'Email and password are required.' }, { status: 400 });
    }
    const email = body.email.trim().toLowerCase();
    const targetStaff: any = (await payload.find({ collection: 'users', where: { email: { equals: email } }, limit: 1, overrideAccess: true })).docs[0];
    if (targetStaff?.isSuspended === true) return result({ error: 'This account has been suspended. Contact an administrator.' }, { status: 403 });
    const targetMember: any = (await payload.find({ collection: 'members', where: { email: { equals: email } }, limit: 1, overrideAccess: true })).docs[0];
    if (targetMember?.isSuspended === true) return result({ error: 'This account has been suspended. Contact an administrator.' }, { status: 403 });
    try {
      const adminLogin = await payload.login({ collection: 'users', data: { email, password: body.password } });
      if (adminLogin.token && controlUsers(adminLogin.user)) {
        const response = result({ user: controlUser(adminLogin.user) });
        response.cookie = generatePayloadCookie({
          returnCookieAsObject: true,
          collectionAuthConfig: config.collections.find((c) => c.slug === 'users')?.auth,
          cookiePrefix: config.cookiePrefix || 'payload',
          token: adminLogin.token,
        });
        return response;
      }
    } catch {}

    // Only try the members auth collection for accounts that are actually
    // eligible for Control Room access. The regular login form calls this
    // endpoint after a failed member login; trying every member here would
    // count one bad password submission twice and lock accounts twice as fast.
    if (targetMember?.adminAccess === true && targetMember?.adminCreated === true) {
      try {
        const memberLogin = await payload.login({ collection: 'members', data: { email, password: body.password } });
        if (memberLogin.token && memberLogin.user?.adminAccess === true && memberLogin.user?.adminCreated === true) {
          const response = result({ user: controlUser(memberLogin.user) });
          response.cookie = generatePayloadCookie({
            returnCookieAsObject: true,
            collectionAuthConfig: config.collections.find((c) => c.slug === 'members')?.auth,
            cookiePrefix: config.cookiePrefix || 'payload',
            token: memberLogin.token,
          });
          return response;
        }
      } catch {}
    }
    return result({ error: 'Control Room access is limited to approved admin accounts.' }, { status: 401 });
  }

  const current = await authControlUser(payload, headers);
  if (!current) return result({ error: 'Control Room authentication required.' }, { status: 401 });
  if (body.action === 'session') return result({ user: controlUser(current) });
  if (current.collection === 'users' && current.mustChangePassword === true && body.action !== 'change-password') {
    return result({ error: 'Change your temporary password before accessing the Control Room.' }, { status: 403 });
  }

  if (['membership-subscribers', 'membership-payments', 'update-subscriber', 'record-membership-payment'].includes(String(body.action))) {
    if (verifierUser(current)) return result({ error: 'Membership management requires admin access.' }, { status: 403 });
    if (body.action === 'update-subscriber' || body.action === 'record-membership-payment') {
      if (!Number.isSafeInteger(Number(body.id)) || Number(body.id) <= 0) return result({ error: 'Choose a valid subscriber.' }, { status: 400 });
      const matches = await payload.find({ collection: 'members', where: { id: { equals: body.id } }, limit: 1, overrideAccess: true });
      const member: any = matches.docs[0];
      if (!member || !['broker', 'agency', 'developer'].includes(member.accountType)) return result({ error: 'Subscriber not found.' }, { status: 404 });
      if (body.action === 'update-subscriber') {
        if (!['active', 'trialing', 'pending', 'past_due', 'suspended', 'cancelled'].includes(String(body.status))) return result({ error: 'Invalid membership status.' }, { status: 400 });
        await payload.update({ collection: 'members', id: member.id, data: { membershipStatus: body.status } as any, overrideAccess: true });
        return result({ ok: true });
      }
      if (!['paid', 'failed', 'pending'].includes(String(body.status)) || typeof body.reference !== 'string' || !body.reference.trim() || body.reference.length > 120 || typeof body.transactionDate !== 'string') return result({ error: 'Provide a reference, date and payment outcome.' }, { status: 400 });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(body.transactionDate)) return result({ error: 'Choose a valid transaction date.' }, { status: 400 });
      const date = new Date(`${body.transactionDate}T00:00:00+05:30`);
      if (!Number.isFinite(date.getTime()) || date.getTime() > Date.now()) return result({ error: 'Choose a valid transaction date that is not in the future.' }, { status: 400 });
      const price = member.membership?.price;
      if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) return result({ error: 'This member does not have an agreed price. Confirm their membership rate before recording payments.' }, { status: 400 });
      try {
        await payload.create({ collection: 'membership-payments', overrideAccess: true, data: {
          reference: body.reference.trim(), member: member.id, subscriberName: member.name, subscriberEmail: member.email,
          plan: member.membership.plan, planName: member.membership.name, amount: price, currency: 'AED', status: body.status,
          transactionDate: date.toISOString(), recordedBy: String(current.email),
        } as any });
      } catch (error) {
        if ((error as any)?.status === 400 || (error as any)?.code === '23505' || (error as any)?.cause?.code === '23505') return result({ error: 'That payment reference already exists or is invalid.' }, { status: 400 });
        throw error;
      }
      return result({ ok: true });
    }
    if (body.action === 'membership-payments') {
      const payments = await payload.find({ collection: 'membership-payments', pagination: false, sort: '-transactionDate', depth: 0, overrideAccess: true });
      return result({ payments: payments.docs });
    }
    const members = await payload.find({ collection: 'members', where: { accountType: { in: ['broker', 'agency', 'developer'] } }, pagination: false, sort: '-createdAt', overrideAccess: true });
    return result({ subscribers: members.docs.map((member: any) => {
      const plan = planIdForAudience(member.plan, member.accountType);
      return { id: member.id, name: member.name, email: member.email, accountType: member.accountType, memberType: memberType(member), plan,
        planName: member.membership?.name || PLAN_CATALOG[plan]?.name || 'Unassigned', price: member.membership?.price ?? null,
        billingSource: subscriptionSource(member.profile?.billing),
        status: member.isSuspended ? 'suspended' : member.membershipStatus || 'pending', suspended: Boolean(member.isSuspended), createdAt: member.createdAt };
    }) });
  }

  if (PROMOTION_ACTIONS.includes(String(body.action))) {
    if (verifierUser(current)) return result({ error: 'Promotions require admin access.' }, { status: 403 });
    return promotionsControlRequest(payload, body, current);
  }

  if (body.action === 'membership-plans' || body.action === 'save-membership-plan') {
    if (verifierUser(current)) return result({ error: 'Membership management requires admin access.' }, { status: 403 });
    if (body.action === 'save-membership-plan') {
      const base = PLAN_CATALOG[String(body.slug)];
      if (!base) return result({ error: 'Choose a valid membership package.' }, { status: 400 });
      if (body.price !== null && (typeof body.price !== 'number' || !Number.isFinite(body.price) || body.price < 0 || Math.abs(Math.round(body.price * 100) - body.price * 100) > 0.000001)) {
        return result({ error: 'Enter a valid price with at most two decimal places.' }, { status: 400 });
      }
      for (const field of ['seats', 'listings']) {
        if (body[field] !== null && (!Number.isSafeInteger(body[field]) || body[field] < 0)) return result({ error: 'Limits must be non-negative whole numbers or blank for unlimited.' }, { status: 400 });
      }
      if (!Number.isSafeInteger(body.aiCredits) || body.aiCredits < 0) return result({ error: 'AI credits must be a non-negative whole number.' }, { status: 400 });
      if (typeof body.audience !== 'string' || typeof body.features !== 'string' || body.features.length > 20000) return result({ error: 'Invalid package details.' }, { status: 400 });
      const data = { name: base.name, slug: base.id, roleAudience: base.roleAudience, sortOrder: base.sortOrder, price: body.price,
        seats: body.seats, listings: body.listings, aiCredits: body.aiCredits, audience: body.audience.trim(),
        features: body.features.split('\n').map((feature: string) => ({ feature: feature.trim() })).filter((item: any) => item.feature), highlighted: base.highlighted || false };
      const existing = await payload.find({ collection: 'plans', where: { slug: { equals: base.id } }, limit: 1, overrideAccess: true });
      if (existing.docs[0]) await payload.update({ collection: 'plans', id: existing.docs[0].id, data, overrideAccess: true });
      else await payload.create({ collection: 'plans', data, overrideAccess: true });
    }
    const saved = await payload.find({ collection: 'plans', limit: 100, overrideAccess: true });
    return result({ plans: Object.values(PLAN_CATALOG).map((base) => {
      const doc = saved.docs.find((item: any) => item.slug === base.id);
      return { ...base, ...doc, id: base.id, features: doc ? (doc.features || []).map((item: any) => item.feature).filter(Boolean) : base.features };
    }) });
  }

  if (body.action === 'change-password') {
    if (current.collection !== 'users' || !['subadmin', 'verifier'].includes(current.role)) {
      return result({ error: 'Only Control Room staff can use this password change.' }, { status: 403 });
    }
    if (typeof body.password !== 'string' || body.password.length < 12) {
      return result({ error: 'Your new password must be at least 12 characters.' }, { status: 400 });
    }
    await payload.update({
      collection: 'users',
      id: current.id,
      overrideAccess: true,
      data: { password: body.password, mustChangePassword: false } as any,
    });
    return result({ ok: true });
  }

  if (body.action === 'member') {
    if (body.id == null || !/^\d+$/.test(String(body.id))) return result({ error: 'Member id is required.' }, { status: 400 });
    const [matches, pending] = await Promise.all([
      payload.find({ collection: 'members', where: { id: { equals: body.id } }, limit: 1, depth: 0, overrideAccess: true }),
      // Same count as the dashboard, for the Verifications badge in the sidebar.
      payload.count({
        collection: 'members',
        where: { and: [{ credentialStatus: { equals: 'pending' } }, { adminCreated: { not_equals: true } }] },
        overrideAccess: true,
      }),
    ]);
    const member = matches.docs[0];
    if (!member) return result({ error: 'This member could not be found.', pendingMembers: pending.totalDocs }, { status: 404 });
    if (verifierUser(current) && member.adminCreated === true) return result({ error: 'Verifiers can only review public member accounts.' }, { status: 403 });
    const billingReview = await verificationBilling(payload, member);
    return result({ member: { ...serializeControlMember(member), billingReview }, pendingMembers: pending.totalDocs });
  }

  if (body.action === 'dashboard') {
    const [members, pendingMembers, properties, publishedProperties, enquiries, newEnquiries, brokers, media] =
      await Promise.all([
        payload.count({ collection: 'members', overrideAccess: true }),
        payload.count({
          collection: 'members',
          where: { and: [{ credentialStatus: { equals: 'pending' } }, { adminCreated: { not_equals: true } }] },
          overrideAccess: true,
        }),
        payload.count({ collection: 'properties', overrideAccess: true }),
        payload.count({ collection: 'properties', where: { status: { equals: 'published' } }, overrideAccess: true }),
        payload.count({ collection: 'enquiries', overrideAccess: true }),
        payload.count({ collection: 'enquiries', where: { status: { equals: 'new' } }, overrideAccess: true }),
        payload.count({ collection: 'brokers', overrideAccess: true }),
        payload.count({ collection: 'media', overrideAccess: true }),
      ]);
    const analytics = await buildDashboardAnalytics(payload);
    const [memberList, propertyList, staffList] = await Promise.all([
      payload.find({ collection: 'members', overrideAccess: true, limit: 50, sort: '-createdAt', depth: 0 }),
      payload.find({ collection: 'properties', overrideAccess: true, limit: 50, sort: '-updatedAt', depth: 2 }),
      payload.find({
        collection: 'users',
        where: { role: { in: ['subadmin', 'verifier'] } },
        overrideAccess: true,
        limit: 50,
        sort: '-createdAt',
        depth: 0,
      }),
    ]);
    return result({
      analytics,
      stats: {
        members: members.totalDocs,
        pendingMembers: pendingMembers.totalDocs,
        properties: properties.totalDocs,
        publishedProperties: publishedProperties.totalDocs,
        enquiries: enquiries.totalDocs,
        newEnquiries: newEnquiries.totalDocs,
        brokers: brokers.totalDocs,
        media: media.totalDocs,
      },
      members: memberList.docs.map(serializeControlMember),
      staff: staffList.docs.map((staff: any) => ({
        id: staff.id,
        name: staff.name || staff.email,
        email: staff.email,
        controlRole: staff.role,
        adminCreated: true,
        adminAccess: true,
        isSuspended: staff.isSuspended === true,
      })),
      properties: propertyList.docs.map((property: any) => ({
        id: property.id,
        title: property.title,
        ref: property.ref,
        status: property.status,
        purpose: property.purpose,
        area: property.area,
        price: property.price,
        visible: property.display?.visible !== false,
        updatedAt: property.updatedAt,
      })),
    });
  }

  if (body.action === 'update-member') {
    if (verifierUser(current)) {
      const hasAccessChange = Object.prototype.hasOwnProperty.call(body, 'adminAccess');
      if (hasAccessChange || body.credentialStatus == null || body.credentialReview == null) {
        return result({ error: 'Verifiers can only submit member verification decisions.' }, { status: 403 });
      }
    }
    if (body.id == null) return result({ error: 'Member id is required.' }, { status: 400 });
    const existingMember: any = await payload.findByID({ collection: 'members', id: body.id, overrideAccess: true });
    if (body.credentialStatus === 'verified' && agencyBrokerReview(existingMember) === 'submit') {
      return result({ error: 'The broker must submit their RERA credentials before approval.' }, { status: 400 });
    }
    if (verifierUser(current) && existingMember.adminCreated === true) {
      return result({ error: 'Verifiers can only review public member accounts.' }, { status: 403 });
    }
    const requiredChecks = verificationKeys(existingMember);
    if (body.credentialStatus === 'verified' && !requiredChecks.every((key) => body.credentialReview?.checks?.[key] === true)) {
      return result({ error: 'Tick each verification item before approving this member.' }, { status: 400 });
    }
    const data: Record<string, any> = {};
    if (
      typeof body.credentialStatus === 'string' &&
      ['pending', 'verified', 'rejected'].includes(body.credentialStatus)
    )
      data.credentialStatus = body.credentialStatus;
    if (typeof body.adminAccess === 'boolean') {
      if (body.adminAccess === true && existingMember.adminCreated !== true) {
        return result(
          { error: 'Only accounts created by an administrator can receive Control Room access.' },
          { status: 403 },
        );
      }
      data.adminAccess = body.adminAccess;
    }
    if (body.credentialReview && typeof body.credentialReview === 'object') {
      const review = body.credentialReview as Record<string, any>;
      const checks = review.checks && typeof review.checks === 'object' ? review.checks : {};
      const reason = typeof review.reason === 'string' ? review.reason.trim() : '';
      if (data.credentialStatus === 'rejected' && !reason) {
        return result({ error: 'A rejection reason is required.' }, { status: 400 });
      }
      const previousProfile =
        existingMember.profile && typeof existingMember.profile === 'object' ? existingMember.profile : {};
      data.profile = {
        ...previousProfile,
        credentialReview: {
          checks: Object.fromEntries(requiredChecks.map((key) => [key, checks[key] === true])),
          reason,
          status: data.credentialStatus || existingMember.credentialStatus || 'pending',
          reviewedAt: new Date().toISOString(),
        },
      };
    }
    // Approval starts the 30-day free trial for members who are waiting for it.
    const trialProfile =
      data.credentialStatus === 'verified' && existingMember.credentialStatus !== 'verified'
        ? trialProfileOnApproval(data.profile || existingMember.profile)
        : null;
    if (trialProfile) data.profile = trialProfile;
    if (!Object.keys(data).length) return result({ error: 'No valid member changes were supplied.' }, { status: 400 });
    const member = await payload.update({ collection: 'members', id: body.id, overrideAccess: true, data });
    if (trialProfile) await syncStripeTrialEnd(member as Record<string, any>);
    if (data.credentialStatus === 'rejected' && data.profile?.credentialReview) {
      await notifyCredentialRejection(payload, member as Record<string, any>, data.profile.credentialReview);
    }
    if (data.credentialStatus === 'verified' && existingMember.credentialStatus !== 'verified') {
      await notifyCredentialApproval(payload, member as Record<string, any>);
    }
    return result({
      member: { id: member.id, credentialStatus: member.credentialStatus, adminAccess: member.adminAccess },
    });
  }

  if (body.action === 'account-action') {
    if (!['admin', 'subadmin'].includes(controlRole(current))) return result({ error: 'Only admins and subadmins can suspend or delete accounts.' }, { status: 403 });
    if (!['staff', 'member'].includes(String(body.kind)) || body.id == null) return result({ error: 'Select a valid account.' }, { status: 400 });
    const collection = body.kind === 'staff' ? 'users' : 'members';
    if (collection === 'users' && String(body.id) === String(current.id) && current.collection === 'users') return result({ error: 'You cannot suspend or delete your own admin account.' }, { status: 400 });
    const account: any = await payload.findByID({ collection, id: body.id, overrideAccess: true });
    if (collection === 'users' && !['subadmin', 'verifier'].includes(account.role)) return result({ error: 'Only subadmin and verifier accounts can be managed here.' }, { status: 400 });
    if (body.actionType === 'suspend' || body.actionType === 'unsuspend') {
      const updated = await payload.update({ collection, id: account.id, data: { isSuspended: body.actionType === 'suspend', ...(collection === 'members' ? { sessions: [] } : {}) }, overrideAccess: true });
      if (collection === 'members') expireAccountPages();
      return result({ ok: true, isSuspended: updated.isSuspended === true });
    }
    if (body.actionType === 'delete') {
      try {
        if (collection === 'members') {
          const memberId = account.id;
          await payload.delete({ collection: 'member-state', where: { member: { equals: memberId } }, overrideAccess: true });
          await payload.delete({ collection: 'property-broker-claims', where: { or: [{ developer: { equals: memberId } }, { brokerMember: { equals: memberId } }] }, overrideAccess: true });
          await payload.delete({ collection: 'developer-subscriptions', where: { or: [{ developer: { equals: memberId } }, { broker: { equals: memberId } }] }, overrideAccess: true });
          await payload.delete({ collection: 'notifications', where: { recipient: { equals: memberId } }, overrideAccess: true });
          await payload.delete({ collection: 'agency-invitations', where: { invitedBy: { equals: memberId } }, overrideAccess: true });
        }
        await payload.delete({ collection, id: account.id, overrideAccess: true });
        return result({ ok: true });
      } catch (error) {
        console.error('[control-room] Account deletion failed:', error);
        return result({ error: 'Could not delete this account because related records still depend on it.' }, { status: 409 });
      }
    }
    return result({ error: 'Select suspend, unsuspend or delete.' }, { status: 400 });
  }

  if (body.action === 'create-member') {
    if (verifierUser(current)) return result({ error: 'Verifiers cannot create Control Room accounts.' }, { status: 403 });
    if (
      typeof body.name !== 'string' ||
      !body.name.trim() ||
      typeof body.email !== 'string' ||
      !body.email.includes('@')
    ) {
      return result(
        { error: 'Name and a valid email are required.' },
        { status: 400 },
      );
    }
    if (!['subadmin', 'verifier'].includes(String(body.controlRole)))
      return result({ error: 'Select either Subadmin or Verifier.' }, { status: 400 });
    const email = body.email.trim().toLowerCase();
    const existing = await findInvitationAccounts(payload, email);
    if (existing.hasStaffAccount || existing.member) {
      return result({ error: 'An account with this email already exists.' }, { status: 409 });
    }
    const temporaryPassword = generateTemporaryPassword();
    let member: any;
    try {
      member = await payload.create({
        collection: 'users',
        overrideAccess: true,
        data: {
          name: body.name.trim(),
          email,
          password: temporaryPassword,
          role: body.controlRole,
          mustChangePassword: true,
        } as any,
      });
      await sendNewMemberCredentials({
        to: member.email,
        name: member.name,
        temporaryPassword,
      });
      return result({ member: { id: member.id, name: member.name, email: member.email } }, { status: 201 });
    } catch (error) {
      console.error('[control-room] New member welcome email failed:', error instanceof Error ? error.message : error);
      if (member?.id != null) {
        try {
          await payload.delete({ collection: 'users', id: member.id, overrideAccess: true });
        } catch {
          // Preserve the original creation or delivery error.
        }
      }
      const message = error instanceof Error ? error.message : 'Could not create the member.';
      return result(
        {
          error: member?.id != null
            ? `The account could not be created because ${smtpFailureHint(error).toLowerCase()}`
            : /duplicate|already exists/i.test(message)
            ? 'An account with this email already exists.'
            : /SMTP|email configuration|server rejected/i.test(message)
              ? 'The account could not be created because the welcome email could not be sent. Check the email configuration.'
              : message,
        },
        { status: 400 },
      );
    }
  }

  if (body.action === 'update-property') {
    if (verifierUser(current)) {
      return result({ error: 'Verifiers can only submit member verification decisions.' }, { status: 403 });
    }
    if (body.id == null) return result({ error: 'Property id is required.' }, { status: 400 });
    const existing: any = await payload.findByID({ collection: 'properties', id: body.id, overrideAccess: true });
    const data: Record<string, any> = {};
    if (
      typeof body.status === 'string' &&
      ['draft', 'pending', 'published', 'unpublished', 'sold', 'rented', 'archived'].includes(body.status)
    )
      data.status = body.status;
    if (typeof body.visible === 'boolean') data.display = { ...(existing.display || {}), visible: body.visible };
    if (!Object.keys(data).length)
      return result({ error: 'No valid property changes were supplied.' }, { status: 400 });
    const property: any = await payload.update({ collection: 'properties', id: body.id, overrideAccess: true, data });
    return result({
      property: { id: property.id, status: property.status, visible: property.display?.visible !== false },
    });
  }

  return result({ error: 'Unsupported control room action.' }, { status: 400 });
}
