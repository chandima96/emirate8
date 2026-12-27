import 'server-only';
import { agencyAccount, withAgencySettings } from './agencyAccount';
import { canManageAgency } from '../memberType';
import configPromise from '@payload-config';
import { getPayload, type Payload } from 'payload';
import type Stripe from 'stripe';
import { PLAN_CATALOG, demoPlanPrice, effectivePlan, planIdForAudience, trialState, type AccountPlanAudience } from '@/config/plans';
import { memberRole } from './roleWorkspace/member';
import { agencyRosterWhere } from './brokerMemberships';
import { result, isRecord } from './result';
import { getStripe, ownSubscription } from './stripe';
import { isEmailVerified } from './emailVerification';
import { checkoutTrialDays } from './trial';
import { checkoutPromotion, recordPromotionRedemption } from './promotions';
import { paymentReceiptEmail, professionalWelcomeEmail } from './emailTemplates';
import {
  applyProfessionalUpgrade,
  readProfessionalUpgrade,
  toAppUser,
  type ProfessionalUpgrade,
} from './session';

/*
 * Paying for a professional membership with Stripe Checkout.
 *
 *   start    → the professional details are saved on the member as `profile.pendingUpgrade` and a
 *              Stripe Checkout subscription is opened for the plan's monthly AED price.
 *   complete → when Stripe reports the session paid (return URL or webhook, whichever is first) the
 *              pending upgrade is applied, the payment is recorded and a welcome email is sent.
 *
 * New members get the first month free: the session saves the card with a 30-day Stripe trial
 * (status `trialing`, nothing charged) and the first invoice is raised when the trial ends.
 *
 * Plans without a price set in the Plans collection need no payment and upgrade straight away; the
 * membership stays `pending` for the team to arrange billing.
 */
const LABEL = { broker: 'Licensed Broker', agency: 'Real Estate Agency', developer: 'Property Developer' };

function siteUrl(requestHeaders: Headers) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');
  const host = requestHeaders.get('x-forwarded-host') || requestHeaders.get('host') || 'localhost:3000';
  const proto = requestHeaders.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

async function signedInMember(requestHeaders: Headers) {
  const config = await configPromise;
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: requestHeaders });
  if (!user || user.collection !== 'members') return { payload, member: null };
  const member = (await payload.findByID({ collection: 'members', id: user.id, overrideAccess: true })) as Record<string, any>;
  return { payload, member };
}

async function planDetails(payload: Payload, planId: string) {
  const found = await payload.find({ collection: 'plans', where: { slug: { equals: planId } }, limit: 1, depth: 0, overrideAccess: true });
  const doc = found.docs[0] as Record<string, any> | undefined;
  const price = typeof doc?.price === 'number' && doc.price > 0 ? doc.price : demoPlanPrice(planId);
  return { name: String(doc?.name || PLAN_CATALOG[planId]?.name || 'Membership'), price };
}

async function sendWelcome(payload: Payload, member: Record<string, any>, upgrade: ProfessionalUpgrade, amount: number | null) {
  const plan = await planDetails(payload, upgrade.plan);
  try {
    await payload.sendEmail({
      to: member.email,
      ...professionalWelcomeEmail({ name: member.name, accountLabel: LABEL[upgrade.type], planName: plan.name, amount }),
    });
  } catch (error) {
    console.error('[pro-checkout] Could not send welcome email:', error);
  }
}

/** Stripe's invoice for a paid session or renewal (number and links for the receipt), if it can be read. */
async function invoiceDetails(invoice: string | Stripe.Invoice | null | undefined) {
  if (!invoice) return null;
  if (typeof invoice !== 'string') return invoice;
  const stripe = getStripe();
  return stripe ? stripe.invoices.retrieve(invoice).catch(() => null) : null;
}

/** Emails the payment receipt to the account owner's sign-in email. Never fails the payment flow. */
async function sendReceipt(
  payload: Payload,
  member: Record<string, any>,
  details: {
    plan: string;
    type: string;
    amount: number;
    currency: string;
    reference: string;
    invoice?: Stripe.Invoice | null;
    renewal?: boolean;
  },
) {
  try {
    const plan = await planDetails(payload, details.plan);
    const paidAt = details.invoice?.status_transitions?.paid_at
      ? new Date(details.invoice.status_transitions.paid_at * 1000)
      : new Date();
    await payload.sendEmail({
      to: member.email,
      ...paymentReceiptEmail({
        name: member.name,
        email: member.email,
        planName: plan.name,
        accountLabel: LABEL[details.type] || 'Professional',
        amount: details.amount,
        currency: details.currency,
        reference: details.reference,
        paidAt,
        invoiceNumber: details.invoice?.number,
        invoiceUrl: details.invoice?.hosted_invoice_url,
        invoicePdf: details.invoice?.invoice_pdf,
        renewal: details.renewal,
      }),
    });
  } catch (error) {
    console.error('[pro-checkout] Could not send payment receipt:', error);
  }
}

/** Saves the professional details and opens Stripe Checkout (or upgrades directly for unpriced plans). */
export async function startProfessionalCheckout(body: unknown, requestHeaders: Headers) {
  const { payload, member } = await signedInMember(requestHeaders);
  if (!member) return result({ error: 'Sign in to continue.' }, { status: 401 });
  if (member.accountType !== 'buyer') return result({ error: 'This account is already a professional account.' }, { status: 409 });
  if (!isEmailVerified(member)) return result({ error: 'Confirm your email address before upgrading.', field: 'email' }, { status: 403 });

  const upgrade = readProfessionalUpgrade(body, member.name);
  if ('error' in upgrade) return result({ error: upgrade.error }, { status: 400 });
  const plan = await planDetails(payload, upgrade.plan);
  const promoCode = isRecord(body) ? body.promo : undefined;
  const trialDays = checkoutTrialDays(member);
  const stripe = plan.price ? getStripe() : null;
  // Offer from Control Room → Promotions (a `?promo=` sign-up link). Applied as a Stripe coupon.
  const offer = await checkoutPromotion(payload, promoCode, upgrade.plan, trialDays, stripe);
  if ('error' in offer) return result({ error: offer.error, field: 'promo' }, { status: 400 });

  if (!plan.price) {
    // No online payment: the offer is kept on the account for the team to honour when billing is arranged.
    const updated = await applyProfessionalUpgrade(payload, member, upgrade, offer.promo ? { profile: { promotion: { code: offer.promo.code, appliedAt: new Date().toISOString() } } } : {});
    if (offer.promo) await recordPromotionRedemption(payload, offer.promo.code);
    await sendWelcome(payload, updated, upgrade, null);
    return result({ user: toAppUser(updated) });
  }

  if (!stripe) return result({ error: 'Online payments are not available right now. Please try again later.' }, { status: 503 });

  const site = siteUrl(requestHeaders);
  const promoQuery = offer.promo ? `&promo=${encodeURIComponent(offer.promo.code)}` : '';
  // With a publishable key the payment form is built in our own UI with Stripe Elements (Checkout Sessions
  // `ui_mode: 'elements'`); otherwise fall back to Stripe's hosted page.
  const embedded = !!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim();
  const metadata = { memberId: String(member.id), accountType: upgrade.type, plan: upgrade.plan, ...(offer.promo ? { promo: offer.promo.code } : {}) };
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    client_reference_id: String(member.id),
    customer_email: member.email,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'aed',
          unit_amount: Math.round(plan.price * 100),
          recurring: { interval: 'month' },
          product_data: { name: `Emirate08 ${plan.name} — ${LABEL[upgrade.type]}` },
        },
      },
    ],
    metadata,
    ...(offer.coupon ? { discounts: [{ coupon: offer.coupon }] } : {}),
    // First month free (packages.md §4): the card is saved now and first charged when the trial ends.
    // The trial end moves to 30 days after credential approval (see trial.ts).
    subscription_data: { metadata, ...(trialDays ? { trial_period_days: trialDays } : {}) },
    ...(embedded
      ? {
          ui_mode: 'elements' as const,
          // Cards finish in-page; only methods that need a bank redirect (e.g. 3-D Secure) come back here.
          return_url: `${site}/register/professional?checkout=success&session_id={CHECKOUT_SESSION_ID}${promoQuery}`,
        }
      : {
          success_url: `${site}/register/professional?checkout=success&session_id={CHECKOUT_SESSION_ID}${promoQuery}`,
          cancel_url: `${site}/register/professional?checkout=cancelled${promoQuery}`,
        }),
  });

  const profile = member.profile && typeof member.profile === 'object' ? member.profile : {};
  await payload.update({
    collection: 'members',
    id: member.id,
    overrideAccess: true,
    data: {
      profile: { ...profile, pendingUpgrade: { ...upgrade, sessionId: session.id, price: plan.price, createdAt: new Date().toISOString() } },
    },
  });
  return embedded
    ? result({ clientSecret: session.client_secret, sessionId: session.id })
    : result({ url: session.url });
}

/**
 * Applies a paid Checkout session. Safe to call more than once (return URL and webhook): the payment
 * record, keyed by the session id, is created first and acts as the lock.
 */
export async function fulfilCheckoutSession(payload: Payload, session: Stripe.Checkout.Session) {
  if (session.status !== 'complete' || !['paid', 'no_payment_required'].includes(session.payment_status)) {
    return { ok: false as const, pending: true as const };
  }
  const memberId = session.metadata?.memberId || session.client_reference_id;
  if (!memberId) return { ok: false as const, error: 'This payment is not linked to an account.' };
  const member = (await payload.findByID({ collection: 'members', id: memberId, overrideAccess: true }).catch(() => null)) as Record<string, any> | null;
  if (!member) return { ok: false as const, error: 'Account not found.' };

  const pending = member.profile?.pendingUpgrade;
  if (member.accountType !== 'buyer') return { ok: true as const, member };
  if (!isRecord(pending) || pending.sessionId !== session.id) {
    return { ok: false as const, error: 'This payment does not match your professional details. Please contact support.' };
  }

  const amount = (session.amount_total ?? 0) / 100;
  try {
    await payload.create({
      collection: 'membership-payments',
      overrideAccess: true,
      data: {
        reference: session.id,
        member: member.id,
        subscriberName: member.name,
        subscriberEmail: member.email,
        plan: pending.plan,
        planName: (await planDetails(payload, pending.plan)).name,
        amount,
        currency: (session.currency || 'aed').toUpperCase(),
        // A free-trial checkout charges nothing; the record still acts as the lock below.
        status: amount > 0 ? 'paid' : 'trial',
        transactionDate: new Date().toISOString(),
        recordedBy: session.livemode ? 'stripe-live' : 'stripe-test',
      } as any,
    });
  } catch {
    // Already recorded: another request is applying (or has applied) this payment.
    const latest = (await payload.findByID({ collection: 'members', id: member.id, overrideAccess: true })) as Record<string, any>;
    return latest.accountType === 'buyer' ? { ok: false as const, pending: true as const } : { ok: true as const, member: latest };
  }

  const upgrade = { type: pending.type, plan: pending.plan, credentials: pending.credentials || {} } as ProfessionalUpgrade;
  const updated = await applyProfessionalUpgrade(payload, member, upgrade, {
    membershipStatus: amount > 0 ? 'active' : 'trialing',
    profile: {
      ...(session.metadata?.promo ? { promotion: { code: session.metadata.promo, appliedAt: new Date().toISOString() } } : {}),
      billing: {
        provider: 'stripe',
        livemode: session.livemode,
        customerId: typeof session.customer === 'string' ? session.customer : session.customer?.id || null,
        subscriptionId: typeof session.subscription === 'string' ? session.subscription : session.subscription?.id || null,
        checkoutSessionId: session.id,
      },
    },
  });
  if (session.metadata?.promo) await recordPromotionRedemption(payload, session.metadata.promo);
  await sendWelcome(payload, updated, upgrade, amount || null);
  if (amount > 0) await sendReceipt(payload, updated, {
    plan: upgrade.plan,
    type: upgrade.type,
    amount,
    currency: session.currency || 'aed',
    reference: session.id,
    invoice: await invoiceDetails(session.invoice),
  });
  return { ok: true as const, member: updated };
}

/**
 * Monthly renewal paid (Stripe `invoice.paid`): records the payment and emails the receipt. The first
 * invoice of a subscription is handled with its Checkout session above. The payment record, keyed by the
 * invoice id, makes webhook retries send the receipt only once.
 */
export async function recordRenewalPayment(payload: Payload, invoice: Stripe.Invoice) {
  // The first charge after the free trial is also a subscription_cycle invoice.
  if (invoice.billing_reason !== 'subscription_cycle' || !invoice.amount_paid) return;
  const memberId = invoice.parent?.subscription_details?.metadata?.memberId;
  if (!memberId) return;
  const member = (await payload.findByID({ collection: 'members', id: memberId, overrideAccess: true }).catch(() => null)) as Record<
    string,
    any
  > | null;
  if (!member) return;
  const planId = invoice.parent?.subscription_details?.metadata?.plan || member.plan;
  const type = invoice.parent?.subscription_details?.metadata?.accountType || member.accountType;
  const amount = invoice.amount_paid / 100;
  try {
    await payload.create({
      collection: 'membership-payments',
      overrideAccess: true,
      data: {
        reference: invoice.id,
        member: member.id,
        subscriberName: member.name,
        subscriberEmail: member.email,
        plan: planId,
        planName: (await planDetails(payload, planId)).name,
        amount,
        currency: (invoice.currency || 'aed').toUpperCase(),
        status: 'paid',
        transactionDate: new Date().toISOString(),
        recordedBy: invoice.livemode ? 'stripe-live' : 'stripe-test',
      } as any,
    });
  } catch {
    return; // Already recorded (webhook retry): the receipt has been sent.
  }
  await sendReceipt(payload, member, {
    plan: planId,
    type,
    amount,
    currency: invoice.currency || 'aed',
    reference: invoice.id,
    invoice,
    renewal: true,
  });
}

/** Called on the Stripe return URL: confirms the session belongs to the signed-in member and applies it. */
export async function completeProfessionalCheckout(sessionId: unknown, requestHeaders: Headers) {
  const { payload, member } = await signedInMember(requestHeaders);
  if (!member) return result({ error: 'Sign in to continue.' }, { status: 401 });
  if (member.accountType !== 'buyer') return result({ user: toAppUser(member) });

  const id = typeof sessionId === 'string' && sessionId.startsWith('cs_') ? sessionId : member.profile?.pendingUpgrade?.sessionId;
  if (!id) return result({ error: 'No payment to confirm.' }, { status: 404 });
  const stripe = getStripe();
  if (!stripe) return result({ error: 'Online payments are not available right now.' }, { status: 503 });

  const session = await stripe.checkout.sessions.retrieve(id);
  if (String(session.client_reference_id) !== String(member.id)) {
    return result({ error: 'This payment belongs to a different account.' }, { status: 403 });
  }
  const outcome = await fulfilCheckoutSession(payload, session);
  if (!outcome.ok) {
    return 'pending' in outcome
      ? result({ pending: true, error: 'Your payment is still processing. This page will update once it completes.' }, { status: 202 })
      : result({ error: outcome.error }, { status: 400 });
  }
  return result({ user: toAppUser(outcome.member) });
}

/** Keeps the membership status in step with the Stripe subscription after sign-up. */
export async function syncSubscriptionStatus(payload: Payload, subscription: Stripe.Subscription) {
  const memberId = subscription.metadata?.memberId;
  if (!memberId) return;
  const status =
    subscription.status === 'trialing'
      ? 'trialing'
      : subscription.status === 'active'
      ? 'active'
      : subscription.status === 'past_due' || subscription.status === 'unpaid'
        ? 'past_due'
        : subscription.status === 'canceled' || subscription.status === 'incomplete_expired'
          ? 'cancelled'
          : null;
  if (!status) return;
  const member = (await payload.findByID({ collection: 'members', id: memberId, overrideAccess: true }).catch(() => null)) as Record<string, any> | null;
  if (!member) return;
  // The first paid month ends the free trial; a cancelled trial ends the membership.
  const profile = member.profile && typeof member.profile === 'object' ? { ...member.profile } : {};
  if (status !== 'trialing' && profile.trial === true) profile.trial = false;
  if (status === 'active') delete profile.cancelled;
  await payload
    .update({ collection: 'members', id: memberId, overrideAccess: true, data: { membershipStatus: status, profile } as any })
    .catch((error) => console.error('[stripe] Could not update membership status:', error));
}

/**
 * Plan change from Workspace → Subscription. The member's billing decides what is allowed:
 *   - Stripe subscription: the subscription price changes with the plan (no proration during the trial).
 *   - No subscription: only during the free trial or to a plan without a price; otherwise the team
 *     arranges the change, so a member cannot move to a paid plan without paying.
 * The Members hook then saves the new plan's current price as the agreed price.
 */
export async function changePlan(planId: unknown, requestHeaders: Headers) {
  const { payload, member: actor } = await signedInMember(requestHeaders);
  if (!actor) return result({ error: 'Sign in to continue.' }, { status: 401 });
  if (actor.isSuspended || (actor.accountType === 'agency' && actor.profile?.agency?.agencyRole && !canManageAgency(actor))) {
    return result({ error: 'Only agency owners and managers can change the agency plan.' }, { status: 403 });
  }
  const member = await agencyAccount(payload, actor);
  if (!member) return result({ error: 'Agency owner not found.' }, { status: 409 });
  const audience = memberRole(member) as AccountPlanAudience;
  if (!['broker', 'agency', 'developer'].includes(audience)) return result({ error: 'Only professional accounts have a plan.' }, { status: 403 });
  if (typeof planId !== 'string' || PLAN_CATALOG[planId]?.roleAudience !== audience) return result({ error: 'Choose a valid plan.' }, { status: 400 });
  if (planIdForAudience(member.plan, audience) === planId) return result({ user: toAppUser(withAgencySettings(actor, member)) });

  const profile = member.profile && typeof member.profile === 'object' ? member.profile : {};
  const target = await planDetails(payload, planId);

  // Downgrades must fit what the account already uses (the trial package applies while on trial).
  const stored = (await payload.find({ collection: 'plans', where: { slug: { equals: planId } }, limit: 1, depth: 0, overrideAccess: true })).docs[0] as Record<string, any> | undefined;
  const limits = effectivePlan({ ...PLAN_CATALOG[planId], ...(stored ? { seats: stored.seats ?? null, listings: stored.listings ?? null } : {}) }, profile);
  if (audience === 'agency' && limits.seats != null) {
    const agencyId = profile.agency?.agencyId || profile.agencyId;
    if (agencyId) {
      const seats = await payload.count({ collection: 'members', where: await agencyRosterWhere(payload, agencyId), overrideAccess: true });
      if (seats.totalDocs > limits.seats) return result({ error: `Remove team members first: ${target.name} allows ${limits.seats} seats.` }, { status: 409 });
    }
  }
  if (audience === 'developer' && limits.listings != null) {
    const units = await payload.count({ collection: 'properties', where: { ownerDeveloper: { equals: member.id } }, overrideAccess: true });
    if (units.totalDocs > limits.listings) return result({ error: `Remove some properties first: ${target.name} allows ${limits.listings}.` }, { status: 409 });
  }

  const subscriptionId = profile.billing?.subscriptionId;
  if (subscriptionId) {
    if (!target.price) return result({ error: 'This plan is not available online yet. Please contact us to change plan.' }, { status: 409 });
    const stripe = getStripe();
    if (!stripe) return result({ error: 'Billing is not available right now. Please try again later.' }, { status: 503 });
    const subscription = await ownSubscription(stripe, subscriptionId, member.id);
    if (!subscription) return result({ error: 'We could not find your subscription. Please contact us to change plan.' }, { status: 409 });
    const item = subscription.items.data[0];
    if (!item || ['canceled', 'incomplete_expired'].includes(subscription.status)) {
      return result({ error: 'Your subscription has ended. Please contact us to restart it.' }, { status: 409 });
    }
    const product = typeof item.price.product === 'string' ? item.price.product : item.price.product.id;
    await stripe.subscriptions.update(subscriptionId, {
      items: [{ id: item.id, price_data: { currency: 'aed', product, unit_amount: Math.round(target.price * 100), recurring: { interval: 'month' } } }],
      proration_behavior: subscription.status === 'trialing' ? 'none' : 'create_prorations',
      metadata: { ...subscription.metadata, plan: planId },
    });
  } else {
    const state = trialState(profile);
    if (target.price && state !== 'active' && state !== 'awaiting-approval') {
      return result({ error: 'Plan changes for your account are arranged by our team. Please contact us to change plan.' }, { status: 409 });
    }
  }

  const updated = await payload.update({ collection: 'members', id: member.id, overrideAccess: true, data: { plan: planId } as any });
  return result({ user: toAppUser(withAgencySettings(actor, updated)) });
}
