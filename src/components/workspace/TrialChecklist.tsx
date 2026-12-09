'use client';

import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { TRIAL_CHECKLIST, TRIAL_DAYS, trialState, type AccountPlanAudience } from '@/config/plans';
import { trialLeft } from './shared';

/** Where each first-month step is done, in the order of TRIAL_CHECKLIST. */
const LINKS: Record<AccountPlanAudience, string[]> = {
  broker: ['/profile', '/listings/new', '/developer-network', '/developer-network', '/enquiries'],
  agency: ['/profile', '/agency-team', '/agency-verification', '/listings/new', '/enquiries'],
  developer: ['/profile', '/listings/new', '/listings', '/developer-dashboard', '/notifications'],
};

/** First-month activation steps, shown on the dashboard while the member is on the free trial. */
export function TrialChecklist({ user, audience }: { user: Record<string, any> | null | undefined; audience: AccountPlanAudience }) {
  const state = trialState(user);
  if (!user || (state !== 'active' && state !== 'awaiting-approval') || user.cancelled) return null;
  const steps = TRIAL_CHECKLIST[audience];
  const links = LINKS[audience];
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="trial-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Your free month</p>
          <h2 id="trial-title" className="h4 mt-1">
            Get set up in your first week
          </h2>
          <p className="mt-1 text-sm text-muted">
            {state === 'active'
              ? `${trialLeft(user)} days left in your free trial.`
              : `Your ${TRIAL_DAYS}-day trial starts when your credentials are approved.`}{' '}
            You have Silver features until then.
          </p>
        </div>
        <Link href="/subscription" className="btn btn-outline btn-sm">
          View plan
        </Link>
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {steps.map((step, index) => (
          <li key={step}>
            <Link
              href={links[index] || '/subscription'}
              className="flex h-full items-start gap-2.5 rounded-lg border border-line p-3 text-sm hover:border-sage"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sage-soft text-xs font-semibold text-sage-ink">
                {index + 1}
              </span>
              <span className="flex-1">{step}</span>
              <Icon name="arrow-right" className="mt-0.5 h-3.5 w-3.5 text-muted" />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
