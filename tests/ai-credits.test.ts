import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creditsFromUsage, creditPeriod } from '../src/lib/aiCreditMath';
import { PLAN_CATALOG } from '../src/config/plans';

test('credits weight output 5x and cache reads 0.1x, rounding up', () => {
  assert.equal(creditsFromUsage({ input_tokens: 6362, output_tokens: 700 }), 10); // measured pasted-text autofill
  assert.equal(creditsFromUsage({ input_tokens: 329, output_tokens: 517 }), 3); // measured Arabic translation
  assert.equal(creditsFromUsage({ input_tokens: 500, cache_read_input_tokens: 5800, output_tokens: 600 }), 5);
  assert.equal(creditsFromUsage({ input_tokens: 1000, cache_creation_input_tokens: 4000 }), 6);
  assert.equal(creditsFromUsage({ input_tokens: 1 }), 1);
  assert.equal(creditsFromUsage(null), 0);
  assert.equal(creditsFromUsage({ input_tokens: -5, output_tokens: Number.NaN }), 0);
});

test('credits follow the price of the model that ran the call', () => {
  const haiku = { input_tokens: 6362, output_tokens: 700 };
  assert.equal(creditsFromUsage(haiku, 'claude-haiku-4-5-20251001'), 10); // same as before for the default model
  assert.equal(creditsFromUsage(haiku, ''), 10); // no model recorded: the app default
  // A measured listing SEO run on Opus 5.5 ($4 / $20 per MTok, cache reads $0.20): ~$0.045, not the old 13 credits.
  assert.equal(creditsFromUsage({ input_tokens: 910, output_tokens: 2064 }, 'claude-opus-5-5'), 45);
  assert.equal(creditsFromUsage({ cache_read_input_tokens: 10_000 }, 'claude-opus-5-5'), 2);
  assert.equal(creditsFromUsage({ input_tokens: 1000, cache_creation_input_tokens: 4000 }, 'claude-opus-5-5'), 24);
  assert.equal(creditsFromUsage({ input_tokens: 10_000 }, 'claude-haiku-5-5'), 1);
  assert.equal(creditsFromUsage({ input_tokens: 1000, output_tokens: 1000 }, 'claude-sonnet-5-5'), 12);
  assert.equal(creditsFromUsage({ input_tokens: 1000 }, 'anthropic.claude-opus-5-5'), 4); // Bedrock-style id
  assert.equal(creditsFromUsage({ input_tokens: 1000 }, 'some-future-model'), 5); // unknown: charged at Opus rates
});

test('the credit month runs on Dubai time', () => {
  // 30 Nov 21:00 UTC is already 1 Dec 01:00 in Dubai.
  const { start, resetsAt } = creditPeriod(new Date('2026-11-30T21:00:00Z'));
  assert.equal(start.toISOString(), '2026-11-30T20:00:00.000Z');
  assert.equal(resetsAt.toISOString(), '2026-12-31T20:00:00.000Z');
  const nov = creditPeriod(new Date('2026-11-18T10:00:00Z'));
  assert.equal(nov.start.toISOString(), '2026-10-31T20:00:00.000Z');
  assert.equal(nov.resetsAt.toISOString(), '2026-11-30T20:00:00.000Z');
});

test('plan allowances match AI-credits.md', () => {
  const expected: Record<string, number> = {
    'broker-bronze': 1000, 'broker-silver': 3000, 'broker-gold': 8000,
    'agency-bronze': 3000, 'agency-silver': 8000, 'agency-gold': 25000,
    'developer-bronze': 3000, 'developer-silver': 8000, 'developer-gold': 25000,
  };
  for (const [id, credits] of Object.entries(expected)) assert.equal(PLAN_CATALOG[id].aiCredits, credits, id);
});
