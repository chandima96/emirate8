import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  couponTerms,
  offerPrice,
  offerScope,
  offerSummary,
  promotionCovers,
  promotionLink,
  promotionSignupHref,
  type PublicPromotion,
} from '../src/config/promotions';

const offer = (patch: Partial<PublicPromotion>): PublicPromotion => ({
  code: 'SIXFREE',
  title: '6 months free',
  description: '',
  kind: 'free_months',
  percentOff: null,
  months: 6,
  audiences: [],
  tiers: [],
  endsAt: null,
  ...patch,
});

test('offers describe themselves the way the examples read', () => {
  assert.equal(`${offerSummary(offer({}))} for ${offerScope(offer({}))}`, '6 months free for any plan for any account type');
  assert.equal(offerScope(offer({ audiences: ['agency'] })), 'any plan for agencies');
  const silver = offer({ kind: 'percent_off', percentOff: 50, months: null, tiers: ['silver'] });
  assert.equal(offerSummary(silver), '50% off');
  assert.equal(offerScope(silver), 'Silver plan for any account type');
  assert.equal(offerSummary(offer({ kind: 'percent_off', percentOff: 20, months: 3 })), '20% off for 3 months');
});

test('offers only cover the chosen account types and tiers', () => {
  assert.equal(promotionCovers(offer({}), 'developer-gold'), true);
  assert.equal(promotionCovers(offer({ audiences: ['agency'] }), 'agency-bronze'), true);
  assert.equal(promotionCovers(offer({ audiences: ['agency'] }), 'broker-bronze'), false);
  assert.equal(promotionCovers(offer({ tiers: ['silver'] }), 'broker-silver'), true);
  assert.equal(promotionCovers(offer({ tiers: ['silver'] }), 'broker-gold'), false);
});

test('Stripe coupon terms account for the 30-day trial', () => {
  // Free months: the trial is the first free month, the coupon runs from the subscription start.
  assert.deepEqual(couponTerms(offer({ months: 6 }), 30), { percentOff: 100, months: 6 });
  assert.equal(couponTerms(offer({ months: 1 }), 30), null);
  assert.deepEqual(couponTerms(offer({ months: 1 }), 0), { percentOff: 100, months: 1 });
  // Percent off: N paid months, so the trial month is added to the coupon duration.
  assert.deepEqual(couponTerms(offer({ kind: 'percent_off', percentOff: 50, months: 3 }), 30), { percentOff: 50, months: 4 });
  assert.deepEqual(couponTerms(offer({ kind: 'percent_off', percentOff: 50, months: 3 }), 0), { percentOff: 50, months: 3 });
  assert.deepEqual(couponTerms(offer({ kind: 'percent_off', percentOff: 50, months: null }), 30), { percentOff: 50, months: null });
});

test('links are tagged per channel and lead to sign-up with the code', () => {
  assert.equal(promotionLink('https://www.emirate8.com/', 'SIXFREE'), 'https://www.emirate8.com/offer/SIXFREE');
  const google = new URL(promotionLink('https://www.emirate8.com', 'SIXFREE', 'google', 'spring'));
  assert.equal(google.searchParams.get('utm_source'), 'google');
  assert.equal(google.searchParams.get('utm_medium'), 'cpc');
  assert.equal(google.searchParams.get('utm_campaign'), 'spring');
  assert.equal(new URL(promotionLink('https://x.ae', 'SIXFREE', 'meta')).searchParams.get('utm_campaign'), 'sixfree');

  assert.equal(promotionSignupHref(offer({ code: 'AGENCY6', audiences: ['agency'] })), '/register?type=agency&promo=AGENCY6');
  assert.equal(promotionSignupHref(offer({ code: 'SILVER50', tiers: ['silver'] }), 'broker'), '/register?type=broker&plan=broker-silver&promo=SILVER50');
  assert.equal(promotionSignupHref(offer({})), '/register?promo=SIXFREE');
});

test('covered plans show the offer price; others keep the list price', () => {
  const silver50 = offer({ code: 'SILVER50', kind: 'percent_off', percentOff: 50, months: 3, tiers: ['silver'] });
  assert.deepEqual(offerPrice(silver50, 'broker-silver', 349), {
    price: 174.5,
    was: 349,
    label: '50% off for 3 months',
    note: 'AED 174.50 for 3 months, then AED 349 / month',
  });
  assert.equal(offerPrice(silver50, 'broker-gold', 699), null);
  assert.equal(offerPrice(silver50, 'broker-silver', null), null);
  assert.equal(offerPrice(offer({}), 'agency-gold', 1999)?.price, 0);
  assert.equal(offerPrice(offer({}), 'agency-gold', 1999)?.note, 'Free for 6 months, then AED 1,999 / month');
});

test('offer email merges tags, formats the message and honours the design', async () => {
  const { promotionEmail, readEmailDesign } = await import('../src/lib/promotionEmail');
  const email = promotionEmail({
    name: 'Sara Ahmed',
    subject: '{{first_name}}, {{offer}} with {{code}}',
    body: 'Hello **there**.\n\n- One\n- Two',
    headline: 'Join Emirate08',
    summary: '6 months free',
    scope: 'any plan for agencies',
    code: 'AGENCY6',
    link: 'https://emirate08.ae/offer/AGENCY6',
    endsAt: null,
    design: { ctaLabel: 'Start free', highlights: ['Unlimited listings'], theme: 'sand', preheader: 'Hi {{first_name}}' },
  });
  assert.equal(email.subject, 'Sara, 6 months free with AGENCY6');
  assert.equal(email.preheader, 'Hi Sara');
  assert.match(email.html, /<strong[^>]*>there<\/strong>/);
  assert.match(email.html, /<ul[^>]*><li[^>]*>One<\/li><li[^>]*>Two<\/li><\/ul>/);
  assert.match(email.html, /Start free &rarr;/);
  assert.match(email.html, /Unlimited listings/);
  assert.match(email.text, /Start free: https:\/\/emirate08\.ae\/offer\/AGENCY6/);
  assert.doesNotMatch(promotionEmail({ ...{ subject: 's', body: '<script>x</script>', headline: 'h', summary: 's', link: 'https://x.ae', endsAt: null } }).html, /<script>/);
  assert.deepEqual(readEmailDesign({ theme: 'neon', highlights: ['', 'a'] }).theme, 'ink');
  assert.deepEqual(readEmailDesign({ highlights: ['', 'a'] }).highlights, ['a']);
});
