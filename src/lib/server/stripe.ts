import 'server-only';
import Stripe from 'stripe';

let client: Stripe | null = null;

/** The Stripe client, or null when STRIPE_SECRET_KEY is not set. Use a `sk_test_…` key for the sandbox. */
export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  client ??= new Stripe(key);
  return client;
}

/**
 * The member's own Stripe subscription. A subscription ID read from a profile is only acted on when Stripe's
 * metadata, written at checkout, names this member (security audit L-6). Otherwise null.
 */
export async function ownSubscription(stripe: Stripe, subscriptionId: string, memberId: string | number) {
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  if (subscription.metadata?.memberId !== String(memberId)) {
    console.error('[stripe] Subscription', subscriptionId, 'does not belong to member', memberId);
    return null;
  }
  return subscription;
}
