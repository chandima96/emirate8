import 'server-only';
import configPromise from '@payload-config';
import { getPayload, type Payload } from 'payload';
import type Stripe from 'stripe';
import {
  PROMO_AUDIENCES,
  PROMO_CODE_PATTERN,
  PROMO_TIERS,
  couponTerms,
  normalizePromoCode,
  offerScope,
  offerSummary,
  promotionCovers,
  promotionLink,
  type PublicPromotion,
} from '@/config/promotions';
import { SITE_URL } from '@/lib/siteUrl';
import { PLAN_CATALOG, demoPlanPrice } from '@/config/plans';
import { promotionEmail } from './emailTemplates';
import { readEmailDesign } from '@/lib/promotionEmail';
import { result } from './result';
import { getStripe } from './stripe';

/*
 * Membership promotions: Control Room management, the public offer lookup, and applying an offer
 * at Stripe Checkout (rules and wording in src/config/promotions.ts).
 */

const DUBAI = '+04:00';
const MAX_RECIPIENTS = 2000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type PromotionDoc = Record<string, any>;

const list = <T extends string>(value: unknown, allowed: readonly T[]) =>
  Array.isArray(value) ? allowed.filter((item) => value.includes(item)) : [];

export function toPublicPromotion(doc: PromotionDoc): PublicPromotion {
  return {
    code: String(doc.code),
    title: String(doc.title || ''),
    description: String(doc.description || ''),
    kind: doc.kind === 'percent_off' ? 'percent_off' : 'free_months',
    percentOff: typeof doc.percentOff === 'number' ? doc.percentOff : null,
    months: typeof doc.months === 'number' ? doc.months : null,
    audiences: list(doc.audiences, PROMO_AUDIENCES),
    tiers: list(doc.tiers, PROMO_TIERS),
    endsAt: doc.endsAt || null,
  };
}

/** Why an offer cannot be used right now, or null when it is live. */
export function promotionIssue(doc: PromotionDoc | null | undefined, now = Date.now()) {
  if (!doc) return 'This offer code is not valid.';
  if (doc.active === false) return 'This offer is no longer available.';
  if (doc.startsAt && new Date(doc.startsAt).getTime() > now) return 'This offer has not started yet.';
  if (doc.endsAt && new Date(doc.endsAt).getTime() < now) return 'This offer has ended.';
  if (typeof doc.maxRedemptions === 'number' && (doc.redemptions || 0) >= doc.maxRedemptions) return 'This offer has been fully claimed.';
  return null;
}

export function promotionStatus(doc: PromotionDoc, now = Date.now()) {
  if (doc.active === false) return 'paused';
  if (doc.startsAt && new Date(doc.startsAt).getTime() > now) return 'scheduled';
  if (doc.endsAt && new Date(doc.endsAt).getTime() < now) return 'ended';
  if (typeof doc.maxRedemptions === 'number' && (doc.redemptions || 0) >= doc.maxRedemptions) return 'claimed';
  return 'live';
}

async function findPromotion(payload: Payload, code: unknown) {
  const normalized = normalizePromoCode(code);
  if (!PROMO_CODE_PATTERN.test(normalized)) return null;
  const found = await payload.find({ collection: 'promotions' as any, where: { code: { equals: normalized } }, limit: 1, depth: 0, overrideAccess: true });
  return (found.docs[0] as PromotionDoc) || null;
}

/** A live offer for the landing page and sign-up, or null. */
export async function publicPromotion(code: unknown) {
  const payload = await getPayload({ config: await configPromise });
  const doc = await findPromotion(payload, code);
  return doc && !promotionIssue(doc) ? toPublicPromotion(doc) : null;
}

/** The plans an offer covers, with their monthly price (null when not set yet), for the offer page. */
export async function promotionPlans(promo: PublicPromotion) {
  const payload = await getPayload({ config: await configPromise });
  const saved = await payload.find({ collection: 'plans', limit: 100, depth: 0, overrideAccess: true });
  return Object.values(PLAN_CATALOG)
    .filter((plan) => promotionCovers(promo, plan.id))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((plan) => {
      const doc = saved.docs.find((item: any) => item.slug === plan.id) as Record<string, any> | undefined;
      const price = typeof doc?.price === 'number' && doc.price > 0 ? doc.price : demoPlanPrice(plan.id);
      return { id: plan.id, name: plan.name, audience: plan.roleAudience, tagline: plan.audience, price, highlighted: !!plan.highlighted, features: plan.features.slice(0, 4) };
    });
}

/** Server Action helper: the offer, or an error the sign-up can show. */
export async function lookupPromotion(code: unknown) {
  const payload = await getPayload({ config: await configPromise });
  const doc = await findPromotion(payload, code);
  const issue = promotionIssue(doc);
  return issue ? result({ error: issue }, { status: 404 }) : result({ promotion: toPublicPromotion(doc!) });
}

/** The Stripe coupon for an offer's terms. Coupon ids are derived from the terms, so an edited offer gets a new coupon. */
async function stripeCoupon(stripe: Stripe, promo: PublicPromotion, terms: { percentOff: number; months: number | null }) {
  const id = `E08-${promo.code}-P${terms.percentOff}-${terms.months ? `M${terms.months}` : 'F'}`;
  try {
    return (await stripe.coupons.retrieve(id)).id;
  } catch (error) {
    if ((error as any)?.code !== 'resource_missing') throw error;
  }
  try {
    const coupon = await stripe.coupons.create({
      id,
      name: `${offerSummary(promo)} (${promo.code})`.slice(0, 40),
      percent_off: terms.percentOff,
      ...(terms.months ? { duration: 'repeating' as const, duration_in_months: terms.months } : { duration: 'forever' as const }),
      metadata: { promotion: promo.code },
    });
    return coupon.id;
  } catch (error) {
    if ((error as any)?.code === 'resource_already_exists') return id;
    throw error;
  }
}

/**
 * Resolves an offer code for a checkout. Returns `{}` when no code was given, `{ error }` when it cannot be
 * used for this plan, otherwise the offer plus the Stripe coupon to attach (none when the trial covers it).
 */
export async function checkoutPromotion(payload: Payload, code: unknown, planId: string, trialDays: number, stripe: Stripe | null) {
  if (!normalizePromoCode(code)) return {};
  const doc = await findPromotion(payload, code);
  const issue = promotionIssue(doc);
  if (issue) return { error: issue };
  const promo = toPublicPromotion(doc!);
  if (!promotionCovers(promo, planId)) return { error: `Offer ${promo.code} applies to ${offerScope(promo)}. Choose an eligible plan or remove the code.` };
  const terms = couponTerms(promo, trialDays);
  const coupon = stripe && terms ? await stripeCoupon(stripe, promo, terms) : null;
  return { promo, coupon };
}

/** Counts a claimed offer once the membership has started. Never throws. */
export async function recordPromotionRedemption(payload: Payload, code: unknown) {
  try {
    const doc = await findPromotion(payload, code);
    if (!doc) return;
    await payload.update({ collection: 'promotions' as any, id: doc.id, overrideAccess: true, data: { redemptions: (doc.redemptions || 0) + 1 } as any });
  } catch (error) {
    console.error('[promotions] Could not record the redemption:', error);
  }
}

/* ------------------------------------------------------------------------------------------- */
/* Control Room                                                                                 */
/* ------------------------------------------------------------------------------------------- */

const dayStart = (date: string) => new Date(`${date}T00:00:00${DUBAI}`);
const dayEnd = (date: string) => new Date(`${date}T23:59:59.999${DUBAI}`);
const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(dayStart(value).getTime());

function controlRoomPromotion(doc: PromotionDoc) {
  return {
    ...toPublicPromotion(doc),
    id: doc.id,
    startsAt: doc.startsAt || null,
    maxRedemptions: typeof doc.maxRedemptions === 'number' ? doc.maxRedemptions : null,
    redemptions: doc.redemptions || 0,
    active: doc.active !== false,
    status: promotionStatus(doc),
    campaign: doc.campaign || '',
    emailSubject: doc.emailSubject || '',
    emailBody: doc.emailBody || '',
    emailDesign: readEmailDesign(doc.emailDesign),
    emailsSent: doc.emailsSent || 0,
    lastEmailedAt: doc.lastEmailedAt || null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function readPromotion(body: Record<string, any>) {
  const code = normalizePromoCode(body.code);
  if (!PROMO_CODE_PATTERN.test(code)) return { error: 'Codes are 3–32 characters: letters, numbers and dashes, starting with a letter or number.' };
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (title.length < 3 || title.length > 80) return { error: 'Give the offer a headline of 3–80 characters.' };
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (description.length > 500) return { error: 'Keep the description under 500 characters.' };
  if (!['free_months', 'percent_off'].includes(body.kind)) return { error: 'Choose free months or a percentage discount.' };
  const months = body.months == null || body.months === '' ? null : Number(body.months);
  if (months !== null && (!Number.isInteger(months) || months < 1 || months > 36)) return { error: 'Months must be a whole number from 1 to 36.' };
  if (body.kind === 'free_months' && months === null) return { error: 'Enter how many months are free.' };
  const percentOff = body.kind === 'percent_off' ? Number(body.percentOff) : null;
  if (percentOff !== null && (!Number.isInteger(percentOff) || percentOff < 1 || percentOff > 100)) return { error: 'The discount must be a whole percentage from 1 to 100.' };
  const audiences = list(body.audiences, PROMO_AUDIENCES);
  const tiers = list(body.tiers, PROMO_TIERS);
  if (body.startsAt != null && body.startsAt !== '' && !isDay(body.startsAt)) return { error: 'Choose a valid start date.' };
  if (body.endsAt != null && body.endsAt !== '' && !isDay(body.endsAt)) return { error: 'Choose a valid end date.' };
  const startsAt = isDay(body.startsAt) ? dayStart(body.startsAt).toISOString() : null;
  const endsAt = isDay(body.endsAt) ? dayEnd(body.endsAt).toISOString() : null;
  if (startsAt && endsAt && endsAt < startsAt) return { error: 'The end date must be after the start date.' };
  const maxRedemptions = body.maxRedemptions == null || body.maxRedemptions === '' ? null : Number(body.maxRedemptions);
  if (maxRedemptions !== null && (!Number.isInteger(maxRedemptions) || maxRedemptions < 1)) return { error: 'The claim limit must be a positive whole number, or blank for no limit.' };
  const campaign = typeof body.campaign === 'string' ? body.campaign.trim().toLowerCase() : '';
  if (campaign && !/^[a-z0-9_-]{1,60}$/.test(campaign)) return { error: 'Campaign names use lowercase letters, numbers, dashes and underscores.' };
  const emailSubject = typeof body.emailSubject === 'string' ? body.emailSubject.trim() : '';
  const emailBody = typeof body.emailBody === 'string' ? body.emailBody.trim() : '';
  if (emailSubject.length > 150 || emailBody.length > 5000) return { error: 'The email subject or message is too long.' };
  return {
    data: {
      code, title, description, kind: body.kind, percentOff, months,
      audiences, tiers, startsAt, endsAt, maxRedemptions, active: body.active !== false, campaign, emailSubject, emailBody,
      emailDesign: readEmailDesign(body.emailDesign),
    },
  };
}

async function recipientsFor(payload: Payload, body: Record<string, any>) {
  const emails = new Map<string, string>();
  const add = (email: unknown, name = '') => {
    const value = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (EMAIL_RE.test(value) && !emails.has(value)) emails.set(value, name);
  };
  const segments = Array.isArray(body.segments) ? body.segments : [];
  if (segments.includes('waitlist')) {
    const waitlist = await payload.find({ collection: 'waitlist-signups', pagination: false, depth: 0, overrideAccess: true });
    for (const doc of waitlist.docs as any[]) add(doc.email, doc.name || '');
  }
  if (segments.includes('opted-in')) {
    // Buyer accounts (prospective professionals) that chose to receive product news.
    const members = await payload.find({
      collection: 'members',
      where: { and: [{ accountType: { equals: 'buyer' } }, { isSuspended: { not_equals: true } }] },
      pagination: false,
      depth: 0,
      overrideAccess: true,
    });
    for (const doc of members.docs as any[]) if (doc.profile?.notifications?.product === true) add(doc.email, doc.name || '');
  }
  if (typeof body.recipients === 'string') for (const email of body.recipients.split(/[\s,;]+/)) add(email);
  return emails;
}

/** Control Room → Promotions actions. The caller has already checked for admin or subadmin access. */
export async function promotionsControlRequest(payload: Payload, body: Record<string, any>, current: Record<string, any>) {
  if (body.action === 'save-promotion') {
    const read = readPromotion(body);
    if ('error' in read) return result({ error: read.error }, { status: 400 });
    const duplicate = await findPromotion(payload, read.data.code);
    if (body.id != null) {
      const existing = (await payload.findByID({ collection: 'promotions' as any, id: body.id, overrideAccess: true }).catch(() => null)) as PromotionDoc | null;
      if (!existing) return result({ error: 'Offer not found.' }, { status: 404 });
      if (duplicate && String(duplicate.id) !== String(existing.id)) return result({ error: 'Another offer already uses this code.' }, { status: 409 });
      if (existing.code !== read.data.code && (existing.redemptions || 0) > 0) {
        return result({ error: 'This offer has been claimed, so its code cannot change. Create a new offer instead.' }, { status: 409 });
      }
      const saved = await payload.update({ collection: 'promotions' as any, id: existing.id, data: read.data as any, overrideAccess: true });
      return result({ promotion: controlRoomPromotion(saved as PromotionDoc) });
    }
    if (duplicate) return result({ error: 'Another offer already uses this code.' }, { status: 409 });
    const saved = await payload.create({
      collection: 'promotions' as any,
      data: { ...read.data, redemptions: 0, emailsSent: 0, createdBy: String(current.email || '') } as any,
      overrideAccess: true,
    });
    return result({ promotion: controlRoomPromotion(saved as PromotionDoc) }, { status: 201 });
  }

  if (body.action === 'delete-promotion') {
    const existing = (await payload.findByID({ collection: 'promotions' as any, id: body.id, overrideAccess: true }).catch(() => null)) as PromotionDoc | null;
    if (!existing) return result({ error: 'Offer not found.' }, { status: 404 });
    if ((existing.redemptions || 0) > 0) return result({ error: 'This offer has been claimed. Pause it instead of deleting it.' }, { status: 409 });
    await payload.delete({ collection: 'promotions' as any, id: existing.id, overrideAccess: true });
    return result({ ok: true });
  }

  if (body.action === 'promotion-recipients') {
    const counts: Record<string, number> = {};
    for (const segment of ['waitlist', 'opted-in']) counts[segment] = (await recipientsFor(payload, { segments: [segment] })).size;
    return result({ counts });
  }

  if (body.action === 'send-promotion-email') {
    const doc = (await payload.findByID({ collection: 'promotions' as any, id: body.id, overrideAccess: true }).catch(() => null)) as PromotionDoc | null;
    if (!doc) return result({ error: 'Offer not found.' }, { status: 404 });
    const test = body.test === true;
    const issue = promotionIssue(doc);
    if (issue && !test) return result({ error: `${issue} Make the offer live before emailing it.` }, { status: 409 });
    const subject = String(doc.emailSubject || '').trim();
    const message = String(doc.emailBody || '').trim();
    if (!subject || !message) return result({ error: 'Write and save the email subject and message first.' }, { status: 400 });

    const recipients = test ? new Map([[String(current.email), String(current.name || '')]]) : await recipientsFor(payload, body);
    if (!recipients.size) return result({ error: 'Add at least one recipient.' }, { status: 400 });
    if (recipients.size > MAX_RECIPIENTS) return result({ error: `Send to at most ${MAX_RECIPIENTS.toLocaleString()} recipients at a time.` }, { status: 400 });

    const promo = toPublicPromotion(doc);
    const link = promotionLink(SITE_URL, promo.code, 'email', doc.campaign || undefined);
    let sent = 0;
    const failed: string[] = [];
    for (const [to, name] of recipients) {
      try {
        await payload.sendEmail({
          to,
          ...promotionEmail({
            name,
            subject: test ? `[Test] ${subject}` : subject,
            body: message,
            headline: promo.title,
            summary: offerSummary(promo),
            scope: offerScope(promo),
            code: promo.code,
            link,
            design: readEmailDesign(doc.emailDesign),
            endsAt: promo.endsAt ? new Date(promo.endsAt) : null,
          }),
        });
        sent += 1;
      } catch (error) {
        console.error('[promotions] Email failed:', to, error instanceof Error ? error.message : error);
        failed.push(to);
      }
    }
    if (!test && sent) {
      await payload.update({
        collection: 'promotions' as any,
        id: doc.id,
        overrideAccess: true,
        data: { emailsSent: (doc.emailsSent || 0) + sent, lastEmailedAt: new Date().toISOString() } as any,
      });
    }
    return result({ sent, failed });
  }

  const docs = await payload.find({ collection: 'promotions' as any, pagination: false, sort: '-createdAt', depth: 0, overrideAccess: true });
  return result({ promotions: docs.docs.map((doc) => controlRoomPromotion(doc as PromotionDoc)), siteUrl: SITE_URL });
}

export const PROMOTION_ACTIONS = ['promotions', 'save-promotion', 'delete-promotion', 'send-promotion-email', 'promotion-recipients'];
