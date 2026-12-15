export const billingSources = {
  live: 'Stripe live',
  test: 'Stripe test',
  unknown: 'Stripe (mode unknown)',
  unlinked: 'No Stripe subscription',
} as const;

type SubscriptionSource = keyof typeof billingSources;
type StripeMode = Exclude<SubscriptionSource, 'unlinked'>;

function checkoutMode(reference?: string): StripeMode {
  if (reference?.startsWith('cs_live_')) return 'live';
  if (reference?.startsWith('cs_test_')) return 'test';
  return 'unknown';
}

export function subscriptionSource(
  billing?: { subscriptionId?: string; livemode?: boolean; checkoutSessionId?: string } | null,
): SubscriptionSource {
  if (!billing?.subscriptionId) return 'unlinked';
  if (typeof billing.livemode === 'boolean') return billing.livemode ? 'live' : 'test';
  return checkoutMode(billing.checkoutSessionId);
}

export type Subscriber = {
  id: number | string;
  name: string;
  email: string;
  accountType: string;
  /** accountType, or agency_manager / agency_viewer for invited agency team members. */
  memberType?: string;
  plan: string;
  planName: string;
  billingSource: SubscriptionSource;
  price: number | null;
  status: string;
  createdAt: string;
  suspended: boolean;
};
export type Payment = {
  id: number | string;
  reference: string;
  recordedBy: string;
  subscriberName: string;
  subscriberEmail: string;
  planName: string;
  amount: number;
  currency: string;
  transactionDate: string;
  status: string;
};
export function paymentSource(payment: Pick<Payment, 'recordedBy' | 'reference'>): StripeMode | 'manual' {
  if (payment.recordedBy === 'stripe-live') return 'live';
  if (payment.recordedBy === 'stripe-test') return 'test';
  if (payment.recordedBy === 'stripe') return checkoutMode(payment.reference);
  return 'manual';
}

export function paymentSourceLabel(payment: Pick<Payment, 'recordedBy' | 'reference'>) {
  const source = paymentSource(payment);
  return source === 'manual' ? 'Manually recorded' : billingSources[source];
}
export const memberTypes: Record<string, string> = {
  broker: 'Licensed Broker',
  agency: 'Real Estate Agency',
  agency_manager: 'Agency Manager',
  agency_viewer: 'Agency Viewer',
  developer: 'Property Developer',
};
export const statuses: Record<string, string> = {
  active: 'Active',
  trialing: 'Free trial',
  trial: 'Trial (no charge)',
  pending: 'Pending',
  past_due: 'Past Due',
  suspended: 'Suspended',
  cancelled: 'Cancelled',
  paid: 'Paid',
  failed: 'Failed',
};
export function monthlySummary(payments: Payment[], now = new Date()) {
  const month = (date: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit' }).format(date);
  const current = payments.filter((payment) => {
    const source = paymentSource(payment);
    return (source === 'live' || source === 'manual') && month(new Date(payment.transactionDate)) === month(now);
  });
  return {
    revenue:
      current
        .filter((payment) => payment.status === 'paid')
        .reduce((total, payment) => total + Math.round(payment.amount * 100), 0) / 100,
    successful: current.filter((payment) => payment.status === 'paid').length,
    failed: current.filter((payment) => payment.status === 'failed').length,
  };
}
export function csvText(rows: unknown[][]) {
  return (
    '\ufeff' +
    rows
      .map((row) =>
        row
          .map((value) => {
            const text = String(value ?? '');
            const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
            return `"${safe.replace(/"/g, '""')}"`;
          })
          .join(','),
      )
      .join('\r\n')
  );
}
export function money(value: number | null) {
  return value == null ? 'To be confirmed' : `AED ${value.toLocaleString('en-AE', { maximumFractionDigits: 2 })}`;
}
