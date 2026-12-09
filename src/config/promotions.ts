import type { AccountPlanAudience } from './plans';

/*
 * Membership promotions (Control Room → Promotions).
 *
 * An offer has a code and is shared as a link (email, Google Ads, Meta Ads). The link opens
 * /offer/<CODE>, which sends the visitor to sign-up with `?promo=<CODE>`; the code is then applied
 * when the professional membership is paid for with Stripe Checkout (see lib/server/promotions.ts).
 *
 *   free_months  → no charge for the first `months` months (a 100% Stripe coupon). The standard
 *                  30-day trial counts towards these months.
 *   percent_off  → `percentOff`% off the monthly price for `months` paid months (null = for as long
 *                  as the subscription lasts).
 *
 * Empty `audiences` / `tiers` mean every account type / every plan tier.
 */

export type PromotionKind = 'free_months' | 'percent_off';
export type PlanTier = 'bronze' | 'silver' | 'gold';

export const PROMO_AUDIENCES: AccountPlanAudience[] = ['broker', 'agency', 'developer'];
export const PROMO_TIERS: PlanTier[] = ['bronze', 'silver', 'gold'];

export const AUDIENCE_LABEL: Record<AccountPlanAudience, string> = { broker: 'Brokers', agency: 'Agencies', developer: 'Developers' };
export const TIER_LABEL: Record<PlanTier, string> = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };

/** What the public (landing page, sign-up) may see of an offer. */
export type PublicPromotion = {
  code: string;
  title: string;
  description: string;
  kind: PromotionKind;
  percentOff: number | null;
  months: number | null;
  audiences: AccountPlanAudience[];
  tiers: PlanTier[];
  endsAt: string | null;
};

export const PROMO_CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,31}$/;

export function normalizePromoCode(value: unknown) {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

/** "6 months free", "50% off for 3 months", "20% off". */
export function offerSummary(promo: Pick<PublicPromotion, 'kind' | 'percentOff' | 'months'>) {
  if (promo.kind === 'free_months') {
    const months = promo.months || 1;
    return `${months} month${months === 1 ? '' : 's'} free`;
  }
  const off = `${promo.percentOff || 0}% off`;
  return promo.months ? `${off} for ${promo.months} month${promo.months === 1 ? '' : 's'}` : off;
}

/** "any plan for any account type", "Silver plans for agencies". */
export function offerScope(promo: Pick<PublicPromotion, 'audiences' | 'tiers'>) {
  const tiers = promo.tiers.length && promo.tiers.length < PROMO_TIERS.length ? promo.tiers.map((t) => TIER_LABEL[t]) : [];
  const audiences =
    promo.audiences.length && promo.audiences.length < PROMO_AUDIENCES.length
      ? promo.audiences.map((a) => AUDIENCE_LABEL[a].toLowerCase())
      : [];
  const list = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items[0]);
  const plans = tiers.length ? `${list(tiers)} plan${tiers.length === 1 ? '' : 's'}` : 'any plan';
  return `${plans} for ${audiences.length ? list(audiences) : 'any account type'}`;
}

/** The tier of a plan id such as `agency-silver`. */
export function planTier(planId: string): PlanTier | null {
  const tier = planId.split('-').at(-1);
  return PROMO_TIERS.includes(tier as PlanTier) ? (tier as PlanTier) : null;
}

/** True when the offer can be used for this plan (account type and tier). Dates and limits are checked on the server. */
export function promotionCovers(promo: Pick<PublicPromotion, 'audiences' | 'tiers'>, planId: string) {
  const audience = planId.split('-')[0] as AccountPlanAudience;
  const tier = planTier(planId);
  if (promo.audiences.length && !promo.audiences.includes(audience)) return false;
  if (promo.tiers.length && (!tier || !promo.tiers.includes(tier))) return false;
  return true;
}

export type PromoChannel = 'link' | 'email' | 'google' | 'meta';

const CHANNEL_UTM: Record<Exclude<PromoChannel, 'link'>, { source: string; medium: string }> = {
  email: { source: 'newsletter', medium: 'email' },
  google: { source: 'google', medium: 'cpc' },
  meta: { source: 'facebook', medium: 'paid_social' },
};

/** The shareable landing-page link for an offer, tagged for the channel it is posted in. */
export function promotionLink(site: string, code: string, channel: PromoChannel = 'link', campaign?: string) {
  const url = new URL(`/offer/${encodeURIComponent(code)}`, site.replace(/\/$/, '') + '/');
  if (channel !== 'link') {
    url.searchParams.set('utm_source', CHANNEL_UTM[channel].source);
    url.searchParams.set('utm_medium', CHANNEL_UTM[channel].medium);
    url.searchParams.set('utm_campaign', campaign || code.toLowerCase());
  }
  return url.toString();
}

/** The sign-up link the landing page sends visitors to. One account type (and plan) skips those choices. */
export function promotionSignupHref(promo: Pick<PublicPromotion, 'code' | 'audiences' | 'tiers'>, audience?: AccountPlanAudience) {
  const params = new URLSearchParams();
  const type = audience || (promo.audiences.length === 1 ? promo.audiences[0] : undefined);
  if (type) {
    params.set('type', type);
    if (promo.tiers.length === 1) params.set('plan', `${type}-${promo.tiers[0]}`);
  }
  params.set('promo', promo.code);
  return `/register?${params}`;
}

/** Stripe coupon duration for an offer. `trialDays` > 0 when the member also gets the 30-day trial. */
export function couponTerms(promo: Pick<PublicPromotion, 'kind' | 'percentOff' | 'months'>, trialDays: number) {
  if (promo.kind === 'free_months') {
    // The coupon starts with the subscription, so the trial month is part of the free months.
    const months = Math.max(1, promo.months || 1);
    if (trialDays > 0 && months <= 1) return null; // the trial alone already covers it
    return { percentOff: 100, months };
  }
  const percentOff = Math.min(100, Math.max(1, promo.percentOff || 0));
  if (!promo.months) return { percentOff, months: null };
  // The coupon clock includes the free trial month, so add it to keep `months` paid months discounted.
  return { percentOff, months: promo.months + (trialDays > 0 ? 1 : 0) };
}

/** "1,999" or "174.50": whole dirhams without decimals, anything else with two. */
export const formatAed = (value: number) =>
  value.toLocaleString('en-AE', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 });
const aedText = (value: number) => `AED ${formatAed(value)}`;

/**
 * The monthly price a plan shows while an offer applies to it: AED 0 for free months, or the discounted
 * price. Null when the offer doesn't cover the plan or the plan has no price yet.
 */
export function offerPrice(promo: PublicPromotion | null | undefined, planId: string, price: number | null | undefined) {
  if (!promo || typeof price !== 'number' || price <= 0 || !promotionCovers(promo, planId)) return null;
  const months = promo.months || 0;
  const span = months ? `${months} month${months === 1 ? '' : 's'}` : '';
  if (promo.kind === 'free_months') {
    return { price: 0, was: price, label: offerSummary(promo), note: `Free for ${span}, then ${aedText(price)} / month` };
  }
  const discounted = Math.round(price * (100 - (promo.percentOff || 0))) / 100;
  return {
    price: discounted,
    was: price,
    label: offerSummary(promo),
    note: months ? `${aedText(discounted)} for ${span}, then ${aedText(price)} / month` : `${promo.percentOff}% off every month`,
  };
}

/** The headline figure for an offer: "6" + "months free", or "50%" + "off for 3 months". */
export function offerFigure(promo: Pick<PublicPromotion, 'kind' | 'percentOff' | 'months'>) {
  if (promo.kind === 'free_months') {
    const months = promo.months || 1;
    return { value: String(months), unit: months === 1 ? 'month free' : 'months free' };
  }
  return {
    value: `${promo.percentOff || 0}%`,
    unit: promo.months ? `off for ${promo.months} month${promo.months === 1 ? '' : 's'}` : 'off every month',
  };
}
