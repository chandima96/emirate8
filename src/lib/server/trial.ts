import 'server-only';
import configPromise from '@payload-config';
import { getPayload, type Payload } from 'payload';
import type Stripe from 'stripe';
import { TRIAL_DAYS, trialEndsFrom, trialState } from '@/config/plans';
import { isAgencyViewer, AGENCY_READ_ONLY } from '../memberType';
import { agencyAccount, withAgencySettings } from './agencyAccount';
import { result } from './result';
import { getStripe, ownSubscription } from './stripe';
import { trialEndingEmail } from './emailTemplates';
import { toAppUser } from './session';

/*
 * First-month free trial lifecycle (packages.md §4, rules in src/config/plans.ts):
 *   upgrade   → applyProfessionalUpgrade sets profile.trial (no end date yet).
 *   approval  → trialProfileOnApproval starts the 30 days; syncStripeTrialEnd moves the Stripe trial
 *               end to match, so the first charge is 30 days after approval, not after checkout.
 *   reminder  → Stripe's customer.subscription.trial_will_end (3 days before) sends trialEndingEmail.
 *   converted → syncSubscriptionStatus clears profile.trial when the subscription becomes active.
 */

/** Profile with the trial clock started, when approving a member who is waiting for it; otherwise null. */
export function trialProfileOnApproval(profile: Record<string, any> | null | undefined, now = new Date()) {
  if (trialState(profile, now.getTime()) !== 'awaiting-approval') return null;
  return { ...(profile || {}), trialEnds: trialEndsFrom(now), trialStartedAt: now.toISOString() };
}

/** Moves a trialing Stripe subscription's first charge to the member's trial end. Never throws. */
export async function syncStripeTrialEnd(member: Record<string, any>) {
  const subscriptionId = member.profile?.billing?.subscriptionId;
  const ends = member.profile?.trialEnds;
  const stripe = getStripe();
  if (!stripe || !subscriptionId || !ends) return;
  try {
    const subscription = await ownSubscription(stripe, subscriptionId, member.id);
    if (!subscription || subscription.status !== 'trialing') return;
    await stripe.subscriptions.update(subscriptionId, { trial_end: Math.floor(new Date(ends).getTime() / 1000), proration_behavior: 'none' });
  } catch (error) {
    console.error('[trial] Could not move the Stripe trial end:', error);
  }
}

/** Trial days for a new Stripe Checkout subscription: only for members who have not used their trial. */
export function checkoutTrialDays(member: Record<string, any>) {
  return member.profile?.trialUsed === true ? 0 : TRIAL_DAYS;
}

/** Cancels during the trial: no charge, access continues until the trial ends. */
export async function cancelTrial(requestHeaders: Headers) {
  const payload = await getPayload({ config: await configPromise });
  const { user } = await payload.auth({ headers: requestHeaders });
  if (!user || user.collection !== 'members') return result({ error: 'Sign in to continue.' }, { status: 401 });
  const actor = await payload.findByID({ collection: 'members', id: user.id, overrideAccess: true });
  if (actor.isSuspended || isAgencyViewer(actor)) return result({ error: AGENCY_READ_ONLY }, { status: 403 });
  const member = await agencyAccount(payload, actor);
  if (!member) return result({ error: 'Agency owner not found.' }, { status: 409 });
  const profile = member.profile && typeof member.profile === 'object' ? member.profile : {};
  if (!['active', 'awaiting-approval'].includes(trialState(profile))) return result({ error: 'There is no trial to cancel.' }, { status: 400 });

  const subscriptionId = profile.billing?.subscriptionId;
  if (subscriptionId) {
    const stripe = getStripe();
    if (!stripe) return result({ error: 'Billing is not available right now. Please try again later.' }, { status: 503 });
    if (!(await ownSubscription(stripe, subscriptionId, member.id))) {
      return result({ error: 'We could not find your subscription. Please contact us to cancel.' }, { status: 409 });
    }
    await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true });
  }
  const updated = await payload.update({
    collection: 'members',
    id: member.id,
    overrideAccess: true,
    data: { profile: { ...profile, cancelled: true } } as any,
  });
  return result({ user: toAppUser(withAgencySettings(actor, updated)) });
}

/** Stripe `customer.subscription.trial_will_end`: emails the member that billing starts soon. */
export async function sendTrialEndingReminder(payload: Payload, subscription: Stripe.Subscription) {
  const memberId = subscription.metadata?.memberId;
  if (!memberId || subscription.cancel_at_period_end) return;
  const member = (await payload.findByID({ collection: 'members', id: memberId, overrideAccess: true }).catch(() => null)) as Record<string, any> | null;
  if (!member || member.profile?.notifications?.billing === false) return;
  const ends = subscription.trial_end ? new Date(subscription.trial_end * 1000) : null;
  const item = subscription.items?.data?.[0];
  const amount = item?.price?.unit_amount != null ? item.price.unit_amount / 100 : null;
  try {
    await payload.sendEmail({ to: member.email, ...trialEndingEmail({ name: member.name, endsAt: ends, amount }) });
  } catch (error) {
    console.error('[trial] Could not send the trial reminder:', error);
  }
}
