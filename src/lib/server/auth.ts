import 'server-only';
import { pbkdf2, randomBytes } from 'node:crypto';
import { agencyAccount, withAgencySettings } from './agencyAccount';
import { memberRole } from './roleWorkspace/member';

import { result, isRecord } from './result';
import configPromise from '@payload-config';
import { generateExpiredPayloadCookie, generatePayloadCookie } from 'payload/shared';
import { getPayload } from 'payload';
import { PLAN_CATALOG } from '@/config/plans';
import { googlePassword, ticketFromHeaders } from './proSignup';
import { clientIp, overLimit, TOO_MANY_REQUESTS } from './rateLimit';
import { passwordResetEmail } from './emailTemplates';

const INCORRECT_CREDENTIALS = 'The email or password you entered is incorrect.';
const INACTIVE_ACCOUNT = 'This account is inactive. Contact support to reactivate it.';
const RESET_TOKEN_MINUTES = 60;

/** The work of one Payload password check (current pbkdf2 settings), so unknown accounts answer no faster. */
function simulatePasswordCheck(password: string) {
  return new Promise<void>((resolve) => {
    pbkdf2(password, randomBytes(32).toString('hex'), 600000, 32, 'sha256', () => resolve());
  });
}

export function safeMember(user: Record<string, any>) {
  const profile = user.profile && typeof user.profile === 'object' ? user.profile : {};
  return {
    ...profile,
    membership: user.membership || null,
    id: user.id,
    name: user.name,
    legalName: profile.legalName || user.name,
    email: user.email,
    mobile: user.mobile || '',
    type: memberRole(user),
    credentialStatus: user.credentialStatus || 'pending',
    plan:
      user.plan ||
      (user.accountType === 'agency'
        ? 'agency-bronze'
        : user.accountType === 'developer'
          ? 'developer-bronze'
          : 'broker-bronze'),
    adminCreated: user.adminCreated === true,
    adminAccess: user.adminAccess === true,
    mustChangePassword: user.mustChangePassword === true,
    createdAt: user.createdAt,
  };
}

function agencySlug(name: string) {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `agency-${Date.now().toString(36)}`
  );
}

/** Creates the agency record an agency account administers and returns the profile entry for it. */
export async function createMemberAgency(
  payload: Awaited<ReturnType<typeof getPayload>>,
  { name, licence, email }: { name: string; licence: string; email: string },
) {
  let slug = agencySlug(name);
  const existingAgency = await payload.find({
    collection: 'agencies',
    where: { slug: { equals: slug } },
    limit: 1,
    overrideAccess: true,
  });
  if (existingAgency.docs[0]) slug = `${slug}-${Date.now().toString(36)}`;
  const agency = await payload.create({
    collection: 'agencies',
    overrideAccess: true,
    data: { name, slug, licenseNumber: licence, email, description: '', featured: false, verified: false },
  });
  return { agencyId: agency.id, agencyRole: 'agency_admin', name, slug };
}

export function signedOutResult(config: Awaited<typeof configPromise>) {
  const response = result({ ok: true });
  response.cookie = generateExpiredPayloadCookie({
    returnCookieAsObject: true,
    collectionAuthConfig: config.collections.find((collection) => collection.slug === 'members')!.auth,
    cookiePrefix: config.cookiePrefix || 'payload',
  });
  return response;
}

export async function authenticate(body: unknown, requestHeaders: Headers) {
  const config = await configPromise;
  const payload = await getPayload({ config });
  const members = config.collections.find((collection) => collection.slug === 'members');
  if (!members?.auth) return result({ error: 'Member authentication is unavailable.' }, { status: 500 });

  if (!isRecord(body)) return result({ error: 'Invalid authentication request.' }, { status: 400 });

  if (body.action === 'logout') return signedOutResult(config);

  if (body.action === 'forgot-password') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return result({ error: 'Enter a valid email address.' }, { status: 400 });
    }
    if (
      (await overLimit(payload, `reset-ip:${clientIp(requestHeaders)}`, 10, 15 * 60)) ||
      (await overLimit(payload, `reset-email:${email}`, 3, 15 * 60))
    ) {
      return result({ error: TOO_MANY_REQUESTS }, { status: 429 });
    }
    try {
      // disableEmail: Payload's own email path holds a second pool client for its request-interval check
      // (which times out with a small DATABASE_POOL_MAX) and links to /admin/reset, which members can't use.
      // We rate-limit above and send our own email that opens the reset form on the website.
      const token = await payload.forgotPassword({
        collection: 'members',
        data: { email },
        disableEmail: true,
        expiration: RESET_TOKEN_MINUTES * 60 * 1000,
      });
      if (token) {
        const found = await payload.find({
          collection: 'members',
          where: { email: { equals: email } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        });
        const member: any = found.docs[0];
        if (member && !member.isSuspended) {
          await payload.sendEmail({
            to: email,
            ...passwordResetEmail({ name: member.name || '', token, expiresMinutes: RESET_TOKEN_MINUTES }),
          });
        }
      }
    } catch (error) {
      console.error('[auth] forgot-password failed:', error);
      return result({ error: 'We could not send a reset email right now. Please try again in a moment.' }, { status: 500 });
    }
    // Same answer whether or not the account exists.
    return result({ ok: true });
  }

  if (body.action === 'reset-password') {
    if (typeof body.token !== 'string' || !body.token.trim() || typeof body.password !== 'string') {
      return result({ error: 'Reset token and new password are required.' }, { status: 400 });
    }
    if (body.password.length < 8 || body.password.length > 200 || !/[a-z]/.test(body.password) || !/[A-Z]/.test(body.password) || !/\d/.test(body.password)) {
      return result({ error: 'Use 8+ characters with upper and lower case letters and a number.', field: 'password' }, { status: 400 });
    }
    try {
      const reset = await payload.resetPassword({
        collection: 'members',
        data: { token: body.token.trim(), password: body.password },
        overrideAccess: true,
      });
      const response = result({ user: safeMember(withAgencySettings(reset.user, await agencyAccount(payload, reset.user))) });
      if (reset.token) {
        response.cookie = generatePayloadCookie({
          returnCookieAsObject: true,
          collectionAuthConfig: members.auth,
          cookiePrefix: config.cookiePrefix || 'payload',
          token: reset.token,
        });
      }
      return response;
    } catch {
      return result({ error: 'This reset token is invalid or expired.' }, { status: 400 });
    }
  }

  if (body.action === 'first-login-password') {
    const { user: authenticatedUser } = await payload.auth({ headers: requestHeaders });
    if (!authenticatedUser || authenticatedUser.collection !== 'members')
      return result({ error: 'Authentication required.' }, { status: 401 });
    const member: any = await payload.findByID({
      collection: 'members',
      id: authenticatedUser.id,
      overrideAccess: true,
    });
    if (!member.mustChangePassword) return result({ error: 'A password change is not required.' }, { status: 400 });
    if (typeof body.password !== 'string' || body.password.length < 8)
      return result({ error: 'Use a password with at least 8 characters.' }, { status: 400 });
    await payload.update({
      collection: 'members',
      id: member.id,
      overrideAccess: true,
      data: { password: body.password, mustChangePassword: false } as any,
    });
    // Payload revokes every session when the password changes; sign in again so the member stays signed in.
    const response = result({ ok: true });
    const login = await payload.login({ collection: 'members', data: { email: member.email, password: body.password } });
    if (login.token) {
      response.cookie = generatePayloadCookie({
        returnCookieAsObject: true,
        collectionAuthConfig: members.auth,
        cookiePrefix: config.cookiePrefix || 'payload',
        token: login.token,
      });
    }
    return response;
  }

  // Google sign-ups have no password of their own until they create one here (Account → Security).
  if (body.action === 'create-password') {
    const { user: authenticatedUser } = await payload.auth({ headers: requestHeaders });
    if (!authenticatedUser || authenticatedUser.collection !== 'members') {
      return result({ error: 'Authentication required.' }, { status: 401 });
    }
    const member = (await payload.findByID({ collection: 'members', id: authenticatedUser.id, overrideAccess: true })) as Record<string, any>;
    const profile = member.profile && typeof member.profile === 'object' ? member.profile : {};
    if (profile.authProvider !== 'google' || profile.passwordSet === true) {
      return result({ error: 'Your account already has a password. Use Change password instead.' }, { status: 400 });
    }
    if (typeof body.password !== 'string' || body.password.length < 8 || !/[a-z]/.test(body.password) || !/[A-Z]/.test(body.password) || !/\d/.test(body.password)) {
      return result({ error: 'Use 8+ characters with upper and lower case letters and a number.' }, { status: 400 });
    }
    const updated = await payload.update({
      collection: 'members',
      id: member.id,
      overrideAccess: true,
      data: { password: body.password, profile: { ...profile, passwordSet: true } } as any,
    });
    return result({ user: safeMember(withAgencySettings(updated, await agencyAccount(payload, updated))) });
  }

  if (body.action === 'verify-password' || body.action === 'change-password') {
    const { user: authenticatedUser } = await payload.auth({ headers: requestHeaders });
    if (!authenticatedUser || authenticatedUser.collection !== 'members') {
      return result({ error: 'Authentication required.' }, { status: 401 });
    }
    if (typeof body.currentPassword !== 'string' || !body.currentPassword) {
      return result({ error: 'Enter your current password.' }, { status: 400 });
    }

    const member = await payload.findByID({
      collection: 'members',
      id: authenticatedUser.id,
      overrideAccess: true,
    });
    try {
      await payload.login({
        collection: 'members',
        data: { email: member.email, password: body.currentPassword },
        overrideAccess: true,
      });
    } catch {
      return result({ error: 'Current password is incorrect.' }, { status: 401 });
    }

    if (body.action === 'verify-password') return result({ ok: true });

    if (typeof body.password !== 'string' || body.password.length < 8) {
      return result({ error: 'Use a password with at least 8 characters.' }, { status: 400 });
    }
    await payload.update({
      collection: 'members',
      id: authenticatedUser.id,
      overrideAccess: true,
      data: { password: body.password },
    });
    return result({ ok: true });
  }

  try {
    if (body.action === 'register' && body.accountType !== 'buyer') {
      // A professional who confirmed an email first (Google or the email check) registers with that email,
      // whatever the browser sends. A Google sign-up gets the password the Google sign-in uses.
      const ticket = ticketFromHeaders(requestHeaders);
      if (ticket) {
        body.email = ticket.email;
        const profile = isRecord(body.profile) ? body.profile : {};
        if (ticket.provider === 'google' && ticket.sub) {
          body.password = googlePassword(ticket.sub);
          body.profile = { ...profile, authProvider: 'google', googleSubject: ticket.sub, emailVerified: true };
        }
      }
    }
    if (body.action === 'check-registration-email' || body.action === 'register') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const validEmail =
        /^(?!.*\.\.)[\w!#$%&'*+/=?^`{|}~-](?:[\w!#$%&'*+/=?^`{|}~.-]*[\w!#$%&'*+/=?^`{|}~-])?@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/i.test(
          email,
        );
      if (!validEmail) {
        return result({ error: 'Enter a valid email address.', field: 'email' }, { status: 400 });
      }
      // Sign-up has to say an address is taken; limit how fast anyone can ask (security audit L-2).
      if (body.action === 'check-registration-email' && (await overLimit(payload, `email-check:${clientIp(requestHeaders)}`, 30, 15 * 60))) {
        return result({ error: TOO_MANY_REQUESTS, field: 'email' }, { status: 429 });
      }
      const existingMember = await payload.find({
        collection: 'members',
        where: { email: { equals: email } },
        limit: 1,
        overrideAccess: true,
      });
      if (existingMember.docs.length) {
        return result(
          { error: 'An account with this email already exists. Sign in or use a different email.', field: 'email' },
          { status: 409 },
        );
      }
      if (body.action === 'check-registration-email') return result({ ok: true });
    }

    if (body.action === 'register') {
      if (
        typeof body.email !== 'string' ||
        typeof body.password !== 'string' ||
        typeof body.name !== 'string' ||
        !['broker', 'agency', 'buyer', 'developer'].includes(body.accountType)
      ) {
        return result({ error: 'Please provide a name, email, password and account type.' }, { status: 400 });
      }

      const profile = isRecord(body.profile) ? { ...body.profile } : {};
      // Only agency creation and accepted invitations can grant agency membership.
      delete profile.agency;
      delete profile.agencyId;
      if (body.accountType === 'agency') {
        const credentials = profile.credentials && typeof profile.credentials === 'object' ? profile.credentials : {};
        const agency = await createMemberAgency(payload, {
          name: String(credentials.agencyName || body.name).trim(),
          licence: credentials.tradeLicence || '',
          email: body.email.trim().toLowerCase(),
        });
        profile.agency = agency;
      }

      const defaultPlan =
        body.accountType === 'agency'
          ? 'agency-bronze'
          : body.accountType === 'developer'
            ? 'developer-bronze'
            : body.accountType === 'broker'
              ? 'broker-bronze'
              : 'starter';
      const accountPlan = PLAN_CATALOG[body.plan]?.roleAudience === body.accountType ? body.plan : defaultPlan;
      await payload.create({
        collection: 'members',
        overrideAccess: true,
        data: {
          email: body.email.trim().toLowerCase(),
          password: body.password,
          name: body.name.trim(),
          mobile: typeof body.mobile === 'string' ? body.mobile : '',
          accountType: body.accountType,
          profile,
          credentialStatus: 'pending',
          plan: accountPlan,
          adminCreated: false,
          adminAccess: false,
        } as any,
      });
    }

    if (body.action !== 'login' && body.action !== 'register') {
      return result({ error: 'Unsupported authentication action.' }, { status: 400 });
    }
    if (typeof body.login !== 'string' && typeof body.email !== 'string') {
      return result({ error: 'Email or mobile number is required.' }, { status: 400 });
    }
    if (typeof body.password !== 'string' || !body.password) {
      return result({ error: 'Password is required.' }, { status: 400 });
    }

    const identifier = String(body.login || body.email).trim();
    const byEmail = identifier.includes('@');
    const found = await payload.find({
      collection: 'members',
      where: byEmail ? { email: { equals: identifier.toLowerCase() } } : { mobile: { equals: identifier } },
      limit: 1,
      overrideAccess: true,
    });
    const member = found.docs[0];
    // Same answer, and roughly the same time, whether or not the account exists (security audit L-2).
    // Suspension is reported by the Members beforeLogin hook, which Payload runs only after the password matched.
    if (!member?.email) {
      await simulatePasswordCheck(body.password);
      return result({ error: INCORRECT_CREDENTIALS }, { status: 401 });
    }

    const loggedIn = await payload.login({
      collection: 'members',
      data: { email: member.email, password: body.password },
      overrideAccess: true,
    });
    if (!loggedIn.token) return result({ error: 'Sign in failed.' }, { status: 401 });

    const response = result({ user: safeMember(withAgencySettings(loggedIn.user, await agencyAccount(payload, loggedIn.user))) });
    response.cookie = generatePayloadCookie({
      returnCookieAsObject: true,
      collectionAuthConfig: members.auth,
      cookiePrefix: config.cookiePrefix || 'payload',
      token: loggedIn.token,
    });
    return response;
  } catch (error) {
    const failure = error as {
      name?: string;
      message?: string;
      status?: number;
      data?: { errors?: Array<{ path?: string; label?: string }> };
    };
    // Raised by the Members beforeLogin hook after the password matched.
    if (body.action === 'login' && failure.status === 403) return result({ error: INACTIVE_ACCOUNT }, { status: 403 });
    console.error('[auth] action failed:', body.action, error);
    const message = failure.message || 'Authentication failed.';
    const duplicate = body.action === 'register' && /duplicate|already exists/i.test(message);
    const invalidFields = failure.data?.errors || [];
    const invalidEmail =
      invalidFields.some((field) => String(field.path || field.label || '').toLowerCase() === 'email') ||
      /field is invalid:\s*email/i.test(message);
    const credentials = failure.name === 'AuthenticationError' || /email or password provided is incorrect/i.test(message);
    const locked = failure.name === 'LockedAuth' || /locked/i.test(message);
    const status = duplicate ? 409 : failure.name === 'ValidationError' ? 400 : credentials || locked ? 401 : 500;
    return result(
      {
        error: duplicate
          ? 'An account with this email already exists.'
          : invalidEmail
            ? 'Enter a valid email address.'
            : credentials
              ? INCORRECT_CREDENTIALS
              : locked
                ? 'This account is temporarily locked after too many attempts. Please try again later.'
                : failure.name === 'ValidationError'
                  ? message
                  : body.action === 'register'
                    ? 'We could not create your account right now. Please try again.'
                    : 'We could not sign you in right now. Please try again in a moment.',
        ...(invalidEmail ? { field: 'email' } : {}),
      },
      { status },
    );
  }
}
