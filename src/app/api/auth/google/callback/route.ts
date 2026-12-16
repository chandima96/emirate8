import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getPayload } from 'payload';
import { generatePayloadCookie } from 'payload/shared';
import configPromise from '@payload-config';
import { cookieOptions } from '@/lib/server/http';
import { encodeTicket, googlePassword, proSignupCookie } from '@/lib/server/proSignup';
import { signInWithoutPassword } from '@/lib/server/googleSignIn';
import { pendingInvitationsFor } from '@/lib/server/agencyInvitations';

const STATE_COOKIE = 'e08-google-oauth-state';

function siteUrl(request: Request) {
  return (process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
}

function redirectWithError(origin: string, code: string, professional = false) {
  // Professional sign-ups return to registration; everyone else returns to the login page with the message.
  return NextResponse.redirect(
    professional
      ? `${origin}/register?authError=${encodeURIComponent(code)}`
      : `${origin}/login?authError=${encodeURIComponent(code)}`,
  );
}

export async function GET(request: Request) {
  const origin = siteUrl(request);
  const url = new URL(request.url);
  const store = await cookies();
  const stateCookie = store.get(STATE_COOKIE)?.value;
  store.delete(STATE_COOKIE);

  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET || !stateCookie) {
    return redirectWithError(origin, 'google-not-configured');
  }

  let stateData: { state: string; next: string; intent?: string };
  try {
    stateData = JSON.parse(stateCookie);
  } catch {
    return redirectWithError(origin, 'google-invalid-state');
  }
  const professional = stateData.intent === 'professional';
  if (!stateData.state || stateData.state !== url.searchParams.get('state')) {
    return redirectWithError(origin, 'google-invalid-state', professional);
  }
  if (url.searchParams.get('error')) return redirectWithError(origin, 'google-cancelled', professional);

  const code = url.searchParams.get('code');
  if (!code) return redirectWithError(origin, 'google-missing-code', professional);

  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        code,
        grant_type: 'authorization_code',
        redirect_uri: `${origin}/api/auth/google/callback`,
      }),
    });
    if (!tokenResponse.ok) return redirectWithError(origin, 'google-token-failed', professional);
    const token = await tokenResponse.json();

    const profileResponse = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    if (!profileResponse.ok) return redirectWithError(origin, 'google-profile-failed', professional);
    const profile = await profileResponse.json();
    if (!profile.sub || !profile.email || profile.email_verified === false) {
      return redirectWithError(origin, 'google-email-unverified', professional);
    }

    const config = await configPromise;
    const payload = await getPayload({ config });
    const members = config.collections.find((collection) => collection.slug === 'members');
    if (!members?.auth) return redirectWithError(origin, 'google-auth-unavailable', professional);

    const email = String(profile.email).trim().toLowerCase();
    const existing = await payload.find({
      collection: 'members',
      limit: 1,
      overrideAccess: true,
      where: { email: { equals: email } },
    });
    const member = existing.docs[0] as Record<string, any> | undefined;
    const password = googlePassword(String(profile.sub));

    if (professional) {
      // An existing account signs in instead; otherwise the wizard continues with this verified email.
      if (member) return redirectWithError(origin, 'google-email-exists', true);
      const response = NextResponse.redirect(`${origin}/register`);
      response.cookies.set(
        proSignupCookie(
          encodeTicket({
            email,
            name: String(profile.name || '').trim(),
            provider: 'google',
            sub: String(profile.sub),
          }),
          origin.startsWith('https://'),
        ),
      );
      return response;
    }

    let createdAccount = false;
    if (member) {
      const existingProfile = member.profile && typeof member.profile === 'object' ? member.profile : {};
      if (existingProfile.googleSubject !== profile.sub) {
        return redirectWithError(origin, 'google-email-exists', professional);
      }
      if (member.isSuspended) return redirectWithError(origin, 'google-inactive');
    } else {
      createdAccount = true;
      await payload.create({
        collection: 'members',
        overrideAccess: true,
        data: {
          email,
          password,
          name: String(profile.name || profile.email.split('@')[0]).trim(),
          mobile: '',
          accountType: 'buyer',
          profile: {
            legalName: String(profile.name || profile.email.split('@')[0]).trim(),
            authProvider: 'google',
            googleSubject: String(profile.sub),
            emailVerified: true,
            trial: false,
            notifications: { enquiries: true, network: true, billing: true, product: false },
            privacy: { showPhone: true, showEmail: true, showWhatsapp: true, showBrn: true, showLanguages: true, showExperience: true, showTransactions: true },
            prefs: { language: 'English', currency: 'AED', contact: 'email' },
          },
          credentialStatus: 'pending',
          plan: 'starter',
          adminCreated: false,
          adminAccess: false,
        } as any,
      });
    }

    // Accounts that created their own password (Account → Security) no longer match the Google-derived one;
    // the Google identity was checked above, so they are signed in without it.
    const ownPassword = member?.profile?.passwordSet === true;
    const sessionToken = ownPassword
      ? await signInWithoutPassword(payload, members as any, member!.id)
      : (await payload.login({ collection: 'members', data: { email, password }, overrideAccess: true })).token;
    if (!sessionToken) return redirectWithError(origin, 'google-login-failed', professional);

    // A brand-new account picks its account type first (buyer → home, professionals → set-up).
    // If an agency invited this email, it first chooses to join that agency or decline.
    const invitation = createdAccount ? (await pendingInvitationsFor(payload, email))[0] : null;
    const next = stateData.next || '/';
    const destination = invitation
      ? `/agency-invite?token=${encodeURIComponent(invitation.token)}`
      : createdAccount && !next.startsWith('/register/professional')
        ? `/register/professional${next !== '/' ? `?${new URLSearchParams({ next })}` : ''}`
        : next;
    const response = NextResponse.redirect(`${origin}${destination}`);
    response.cookies.set(
      cookieOptions(
        generatePayloadCookie({
          returnCookieAsObject: true,
          collectionAuthConfig: members.auth,
          cookiePrefix: config.cookiePrefix || 'payload',
          token: sessionToken,
        }),
      ),
    );
    return response;
  } catch (error) {
    console.error('[google-auth]', error);
    return redirectWithError(origin, 'google-login-failed', professional);
  }
}
