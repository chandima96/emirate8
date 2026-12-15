import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvText, monthlySummary, paymentSource, subscriptionSource, type Payment } from '../src/lib/membership';
const payment = (amount: number, status: string, transactionDate: string) =>
  ({ amount, status, transactionDate, recordedBy: 'billing@example.org' }) as Payment;

test('subscription source follows the saved Stripe subscription and checkout mode', () => {
  assert.equal(subscriptionSource({ subscriptionId: 'sub_1', livemode: true }), 'live');
  assert.equal(subscriptionSource({ subscriptionId: 'sub_2', livemode: false }), 'test');
  assert.equal(subscriptionSource({ subscriptionId: 'sub_3', checkoutSessionId: 'cs_test_3' }), 'test');
  assert.equal(subscriptionSource({ subscriptionId: 'sub_4', checkoutSessionId: 'cs_live_4' }), 'live');
  assert.equal(subscriptionSource({ subscriptionId: 'sub_5' }), 'unknown');
  assert.equal(subscriptionSource({ checkoutSessionId: 'cs_live_6' }), 'unlinked');
});

test('monthly totals count live and manual payments, including older live checkouts', () => {
  const now = new Date('2026-12-02T12:00:00Z');
  const manual = payment(10, 'paid', now.toISOString());
  const rows = [
    manual,
    { ...manual, recordedBy: 'stripe-live', reference: 'in_1' },
    { ...manual, recordedBy: 'stripe-test', reference: 'in_2' },
    { ...manual, recordedBy: 'stripe', reference: 'cs_live_3' },
    { ...manual, recordedBy: 'stripe', reference: 'cs_test_4', status: 'failed' },
    { ...manual, recordedBy: 'stripe', reference: 'in_5' },
  ];
  assert.deepEqual(rows.map(paymentSource), ['manual', 'live', 'test', 'live', 'test', 'unknown']);
  assert.deepEqual(monthlySummary(rows, now), { revenue: 30, successful: 3, failed: 0 });
});
test('billing totals include only paid revenue in the local current month', () => {
  const result = monthlySummary(
    [
      payment(50.15, 'paid', '2026-11-01T00:00:00+05:30'),
      payment(100.1, 'paid', '2026-11-05T00:00:00+05:30'),
      payment(80, 'failed', '2026-11-05T00:00:00+05:30'),
      payment(90, 'pending', '2026-11-05T00:00:00+05:30'),
      payment(500, 'paid', '2026-10-20T00:00:00+05:30'),
    ],
    new Date('2026-11-11T00:00:00+05:30'),
  );
  assert.deepEqual(result, { revenue: 150.25, successful: 2, failed: 1 });
});
test('month boundaries follow Sri Lanka time', () => {
  assert.equal(
    monthlySummary([payment(50, 'paid', '2026-10-31T20:00:00Z')], new Date('2026-11-01T01:00:00+05:30')).revenue,
    50,
  );
});
test('CSV exports escape quotes and protect spreadsheet formula cells', () => {
  const output = csvText([
    ['Name', 'Email'],
    ['A, "B"', '=SUM(A1)'],
    ['\t+cmd', null],
  ]);
  assert.ok(output.includes('"A, ""B"""'));
  assert.ok(output.includes('"\'=SUM(A1)"'));
  assert.ok(output.includes('"\'\t+cmd"'));
});
