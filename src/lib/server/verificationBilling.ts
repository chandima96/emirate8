import 'server-only';
import type { Payload } from 'payload';
import { PLAN_CATALOG, planIdForAudience } from '@/config/plans';
import { paymentSourceLabel, statuses } from '../membership';
import type { BillingReview } from '../memberVerification';
import { isAgencySeat } from '../memberType';
import { getStripe } from './stripe';

async function cardSummary(member: any) {
  const subscriptionId = member.profile?.billing?.subscriptionId;
  if (!subscriptionId) return 'No Stripe subscription on record';
  const unavailable = 'Card details unavailable from Stripe';
  const stripe = getStripe();
  if (!stripe) return unavailable;
  try {
    const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
      expand: ['default_payment_method', 'customer.invoice_settings.default_payment_method'],
    }, { timeout: 5000, maxNetworkRetries: 0 });
    if (subscription.metadata.memberId !== String(member.id)) return unavailable;
    const customer = subscription.customer;
    const method = subscription.default_payment_method ??
      (customer && typeof customer === 'object' && 'invoice_settings' in customer ? customer.invoice_settings.default_payment_method : null);
    if (typeof method === 'string') return unavailable;
    if (!method?.card) return 'No default billing card on record';
    return `${method.card.brand.toUpperCase()} ending in ${method.card.last4}${subscription.livemode ? '' : ' (Stripe test)'}`;
  } catch {
    return unavailable;
  }
}

function paymentSummary(payment: Record<string, unknown> | undefined): string {
  if (!payment) return 'No membership payment recorded';
  const { status, currency, amount, transactionDate, reference, recordedBy } = payment;
  if (
    typeof status !== 'string' || typeof currency !== 'string' || typeof amount !== 'number' ||
    typeof transactionDate !== 'string' || typeof reference !== 'string' || typeof recordedBy !== 'string'
  ) return 'Payment details unavailable';

  return [
    statuses[status] || status,
    `${currency} ${amount}`,
    transactionDate.slice(0, 10),
    paymentSourceLabel({ recordedBy, reference }),
  ].join(' · ');
}

export async function verificationBilling(payload: Payload, member: any): Promise<BillingReview> {
  if (isAgencySeat(member)) {
    return { membership: 'Agency team seat', cardDetails: 'Managed by the agency', payments: 'Billed to the agency' };
  }
  if (member.accountType === 'buyer') {
    return { membership: 'Free buyer account', cardDetails: 'No card required', payments: 'No payment required' };
  }
  const [latest, cardDetails] = await Promise.all([
    payload.find({
      collection: 'membership-payments', where: { member: { equals: member.id } }, sort: '-transactionDate',
      limit: 1, depth: 0, overrideAccess: true,
      select: { amount: true, currency: true, status: true, transactionDate: true, reference: true, recordedBy: true },
    }),
    cardSummary(member),
  ]);
  const audience = member.accountType === 'owner' ? 'developer' : member.accountType;
  const plan = PLAN_CATALOG[planIdForAudience(member.plan, audience)];
  const status = member.isSuspended ? 'suspended' : member.membershipStatus || 'pending';
  return {
    membership: `${member.membership?.name || plan.name} · ${statuses[status] || status}`,
    cardDetails,
    payments: paymentSummary(latest.docs[0]),
  };
}
