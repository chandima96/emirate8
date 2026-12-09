import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAN_CATALOG, TRIAL_DAYS, TRIAL_LIMITS, effectivePlan, trialEndsFrom, trialState } from '../src/config/plans';

const now = Date.parse('2026-12-09T08:00:00Z');

test('trial state follows the server-owned profile fields', () => {
  assert.equal(trialState(undefined, now), 'none');
  assert.equal(trialState({ trial: false, trialEnds: '2027-01-01' }, now), 'none');
  assert.equal(trialState({ trial: true }, now), 'awaiting-approval');
  assert.equal(trialState({ trial: true, trialEnds: '2026-12-20T00:00:00Z' }, now), 'active');
  assert.equal(trialState({ trial: true, trialEnds: '2026-12-01T00:00:00Z' }, now), 'ended');
});

test('the trial runs for 30 days from approval', () => {
  assert.equal(TRIAL_DAYS, 30);
  assert.equal(trialEndsFrom(now), '2027-01-08T08:00:00.000Z');
});

test('trial members get trial limits with Silver features; others keep their plan', () => {
  const bronze = PLAN_CATALOG['broker-bronze'];
  const trial = effectivePlan(bronze, { trial: true, trialEnds: '2026-12-20T00:00:00Z' }, now);
  assert.equal(trial.listings, TRIAL_LIMITS.broker.listings);
  assert.equal(trial.claimsPerMonth, TRIAL_LIMITS.broker.claimsPerMonth);
  assert.deepEqual(trial.features, PLAN_CATALOG['broker-silver'].features);
  assert.equal(trial.name, 'Bronze');

  const ended = effectivePlan(bronze, { trial: true, trialEnds: '2026-12-01T00:00:00Z' }, now);
  assert.equal(ended.listings, bronze.listings);
  assert.equal(effectivePlan(PLAN_CATALOG['agency-gold'], {}, now).seats, 25);
});

test('every Gold plan has concrete limits and every plan has a suggested price', () => {
  for (const plan of Object.values(PLAN_CATALOG)) {
    assert.ok(plan.suggestedPrice > 0, plan.id);
    if (plan.name === 'Gold') {
      assert.notEqual(plan.seats, null, plan.id);
      assert.notEqual(plan.listings, null, plan.id);
    }
  }
});
