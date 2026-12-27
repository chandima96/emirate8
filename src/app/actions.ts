'use server';

import { cookies, headers } from 'next/headers';
import { authenticate } from '@/lib/server/auth';
import { deactivateAccount, deleteAccount } from '@/lib/server/accountLifecycle';
import { updateSession } from '@/lib/server/session';
import { startProfessionalCheckout, completeProfessionalCheckout, changePlan } from '@/lib/server/professionalCheckout';
import { cancelTrial } from '@/lib/server/trial';
import { sendEmailCode, confirmEmailCode } from '@/lib/server/emailVerification';
import {
  startRegistration,
  resendRegistrationCode,
  completeRegistration,
  pendingCookie,
} from '@/lib/server/pendingRegistration';
import { createEnquiry, updateEnquiryStatus } from '@/lib/server/enquiries';
import { joinWaitlist } from '@/lib/server/waitlist';
import { lookupPromotion } from '@/lib/server/promotions';
import { actionResult, isRecord, result, type MutationResult } from '@/lib/server/result';
import { cookieOptions } from '@/lib/server/http';

async function run(operation: () => Promise<MutationResult>, fallback: string) {
  try {
    const response = await operation();
    if (response.cookie) (await cookies()).set(cookieOptions(response.cookie));
    return actionResult(response);
  } catch (error) {
    console.error('[action]', fallback, error);
    return actionResult(result({ error: fallback }, { status: 500 }));
  }
}

export async function authenticateAction(body: unknown) {
  // Website accounts are created only after the email code is confirmed (completeRegistrationAction).
  if (isRecord(body) && body.action === 'register') {
    return actionResult(result({ error: 'Confirm your email to create your account.' }, { status: 400 }));
  }
  const outcome = await run(async () => authenticate(body, await headers()), 'Could not complete authentication. Please try again.');
  return outcome;
}

export async function updateAccountAction(patch: unknown) {
  return run(async () => updateSession(patch, await headers()), 'Could not save your account. Please try again.');
}

export async function sendEmailCodeAction() {
  return run(async () => sendEmailCode(await headers()), 'Could not send a confirmation code. Please try again.');
}

export async function confirmEmailCodeAction(code: string) {
  return run(async () => confirmEmailCode(code, await headers()), 'Could not confirm your email. Please try again.');
}

/** Email sign-up, step 1: check the details and email a code. The account is not created yet. */
export async function startRegistrationAction(body: unknown) {
  return run(async () => startRegistration(body, await headers()), 'Could not start your sign-up. Please try again.');
}

export async function resendRegistrationCodeAction() {
  return run(async () => resendRegistrationCode(await headers()), 'Could not send a new code. Please try again.');
}

/** Email sign-up, step 2: the code matches, so create the account and sign it in. */
export async function completeRegistrationAction(code: string) {
  const outcome = await run(async () => completeRegistration(code, await headers()), 'Could not create your account. Please try again.');
  if (outcome.ok) (await cookies()).set(cookieOptions(pendingCookie('')));
  return outcome;
}

export async function startProfessionalCheckoutAction(body: unknown) {
  return run(async () => startProfessionalCheckout(body, await headers()), 'Could not start checkout. Please try again.');
}

export async function completeProfessionalCheckoutAction(sessionId: string) {
  return run(async () => completeProfessionalCheckout(sessionId, await headers()), 'Could not confirm your payment. Please refresh the page.');
}

export async function changePlanAction(planId: string) {
  return run(async () => changePlan(planId, await headers()), 'Could not change your plan. Please try again.');
}

export async function cancelTrialAction() {
  return run(async () => cancelTrial(await headers()), 'Could not cancel your trial. Please try again.');
}

export async function deactivateAccountAction(password: string) {
  return run(async () => deactivateAccount({ password }, await headers()), 'Could not deactivate your account. Please try again.');
}

export async function deleteAccountAction(password: string) {
  return run(
    async () => deleteAccount({ password }, await headers()),
    'Could not delete your account. Please try again.',
  );
}

export async function createEnquiryAction(body: unknown) {
  return run(async () => createEnquiry(body, await headers()), 'Could not send your enquiry. Please try again.');
}

export async function updateEnquiryStatusAction(id: string, status: string) {
  return run(async () => updateEnquiryStatus({ id, status }, await headers()), 'Could not update the enquiry.');
}

export async function joinWaitlistAction(body: unknown) {
  return run(async () => joinWaitlist(body, await headers()), 'Could not join the waitlist. Please try again.');
}

/** A live membership offer for the sign-up page (`?promo=`). */
export async function promotionAction(code: string) {
  return run(() => lookupPromotion(code), 'Could not check this offer code.');
}
