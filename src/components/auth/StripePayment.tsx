'use client';

import { userMessage } from '@/lib/userError';
import { useState } from 'react';
import type { Appearance, Stripe as StripeJs } from '@stripe/stripe-js';
import { CheckoutElementsProvider, PaymentElement, useCheckout } from '@stripe/react-stripe-js/checkout';
import { cx } from '@/lib/utils';

/*
 * Payment step built from Stripe Elements on a Checkout Session (`ui_mode: 'elements'`), so the form uses the
 * site's own layout, type and controls instead of Stripe's iframe page. Stripe still owns the session, the
 * subscription and the webhook; card data stays inside Stripe's secure fields.
 */

/** Mirrors the design tokens in globals.css (ink, line, muted, danger, 4px radius, Instrument Sans). */
const APPEARANCE: Appearance = {
  theme: 'stripe',
  labels: 'above',
  variables: {
    colorPrimary: '#04022e',
    colorBackground: '#ffffff',
    colorText: '#04022e',
    colorTextSecondary: '#5c607b',
    colorTextPlaceholder: '#5c607b',
    colorDanger: '#b42318',
    colorSuccess: '#176b50',
    fontFamily: '"Instrument Sans", ui-sans-serif, system-ui, sans-serif',
    fontSizeBase: '14px',
    fontWeightNormal: '400',
    fontWeightMedium: '600',
    borderRadius: '4px',
    spacingUnit: '4px',
    gridRowSpacing: '16px',
    gridColumnSpacing: '12px',
    focusBoxShadow: '0 0 0 3px rgba(65, 201, 174, 0.35)',
    focusOutline: 'none',
  },
  rules: {
    '.Label': { fontSize: '12px', fontWeight: '600', color: '#04022e', marginBottom: '6px' },
    '.Input': {
      border: '1px solid #dfe2eb',
      boxShadow: 'none',
      padding: '11px 12px',
      transition: 'border-color .2s, box-shadow .2s',
    },
    '.Input:hover': { borderColor: '#a4a8bb' },
    '.Input:focus': { borderColor: '#04022e', boxShadow: '0 0 0 3px rgba(65, 201, 174, 0.35)' },
    '.Input--invalid': { borderColor: '#b42318', boxShadow: 'none' },
    '.Error': { fontSize: '12px', marginTop: '6px' },
    '.Tab': { border: '1px solid #dfe2eb', boxShadow: 'none', padding: '12px' },
    '.Tab:hover': { borderColor: '#a4a8bb' },
    '.Tab--selected, .Tab--selected:hover, .Tab--selected:focus': {
      borderColor: '#04022e',
      boxShadow: 'inset 0 0 0 1px #04022e',
    },
    '.TabLabel': { fontWeight: '600' },
    '.Block': { border: '1px solid #dfe2eb', boxShadow: 'none' },
  },
};

const FONTS = [{ cssSrc: 'https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600&display=swap' }];

type Props = {
  stripe: Promise<StripeJs | null> | null;
  clientSecret: string;
  onComplete: () => void;
  onBack: () => void;
};

export function StripePayment({ stripe, clientSecret, onComplete, onBack }: Props) {
  return (
    <CheckoutElementsProvider
      key={clientSecret}
      stripe={stripe}
      options={{ clientSecret, elementsOptions: { appearance: APPEARANCE, fonts: FONTS, loader: 'never' } }}
    >
      <PaymentForm onComplete={onComplete} onBack={onBack} />
    </CheckoutElementsProvider>
  );
}

function PaymentForm({ onComplete, onBack }: { onComplete: () => void; onBack: () => void }) {
  const state = useCheckout();
  const [ready, setReady] = useState(false);
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (state.type === 'error') {
    return (
      <div className="mt-6 space-y-5">
        <p className="rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-[13px] leading-5 text-danger" role="alert">
          {userMessage(state.error, 'We could not load the payment form. Please try again.')}
        </p>
        <BackButton onBack={onBack} />
      </div>
    );
  }

  const checkout = state.type === 'success' ? state.checkout : null;
  const item = checkout?.lineItems[0];
  const total = checkout?.total.total.amount;
  const interval = checkout?.recurring?.interval || 'month';
  // What the plan costs, separate from what is due today (AED 0 during the free trial or a free-months offer).
  const price = item?.unitAmount.amount;
  const freeToday = !!checkout && checkout.total.total.minorUnitsAmount === 0;
  const trial = checkout?.recurring?.trial || null;
  const discounts = checkout?.discountAmounts || item?.discountAmounts || [];
  const dueNext = checkout?.recurring?.dueNext;
  const firstCharge = trial ? chargeDate(trial.trialEnd) : null;

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkout || busy) return;
    setBusy(true);
    setError('');
    const res = await checkout.confirm({ redirect: 'if_required' });
    if (res.type === 'error') {
      setError(userMessage(res.error, 'Your payment could not be completed. Please check your details and try again.'));
      setBusy(false);
      return;
    }
    onComplete();
  };

  return (
    <form className="mt-6" onSubmit={pay} noValidate aria-busy={busy}>
      {/* Order summary */}
      <div className="auth-rise rounded-lg border border-line bg-white" style={{ '--d': 1 } as React.CSSProperties}>
        <div className="flex items-start justify-between gap-4 p-4 sm:p-5">
          <div className="min-w-0">
            <p className="text-2xs font-semibold tracking-[.12em] text-muted uppercase">Membership</p>
            {item ? (
              <p className="mt-1 font-display text-[16px] font-semibold text-ink">{item.name}</p>
            ) : (
              <span className="mt-1.5 block h-5 w-44 animate-pulse rounded bg-mist" />
            )}
            <p className="mt-1 text-[13px] text-muted">Billed every {interval} · cancel any time</p>
          </div>
          <div className="shrink-0 text-right">
            {price ? (
              <p className="font-display text-[22px] leading-none font-semibold text-ink tabular-nums">{price}</p>
            ) : (
              <span className="block h-6 w-24 animate-pulse rounded bg-mist" />
            )}
            <p className="mt-1 text-xs text-muted">per {interval}</p>
          </div>
        </div>
        {(trial || discounts.length > 0) && (
          <ul className="space-y-2 border-t border-line px-4 py-3 text-[13px] sm:px-5">
            {trial && (
              <li className="flex items-start justify-between gap-3">
                <span className="flex items-center gap-2 text-ink">
                  <i className="bi bi-gift text-sage-ink" aria-hidden="true" />
                  First month free
                </span>
                <span className="text-right text-muted">{trial.trialPeriodDays} days from approval</span>
              </li>
            )}
            {discounts.map((d) => (
              <li key={d.displayName} className="flex items-start justify-between gap-3">
                <span className="flex items-center gap-2 text-ink">
                  <i className="bi bi-tag text-sage-ink" aria-hidden="true" />
                  {d.displayName}
                </span>
                <span className="text-right text-muted">
                  {d.percentOff ? `${d.percentOff}% off` : `−${d.amount}`}
                  {d.recurring?.type === 'repeating' ? ` · ${d.recurring.durationInMonths} months` : d.recurring?.type === 'forever' ? ' · every month' : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-1.5 border-t border-line bg-paper/60 px-4 py-2.5 text-[13px] sm:px-5">
          <p className="flex items-center justify-between">
            <span className="text-muted">Due today</span>
            <span className="font-semibold text-ink tabular-nums">{total || '—'}</span>
          </p>
          {freeToday && dueNext && (
            <p className="flex items-center justify-between gap-3">
              <span className="text-muted">Next payment{firstCharge ? ` (about ${firstCharge})` : ''}</span>
              <span className="text-right font-semibold text-ink tabular-nums">
                {dueNext.total.minorUnitsAmount === 0 ? `${dueNext.total.amount} · offer continues` : dueNext.total.amount}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Payment details */}
      <fieldset className="auth-rise mt-6" style={{ '--d': 2 } as React.CSSProperties}>
        <legend className="label">Payment details</legend>
        <div className="relative min-h-[220px]">
          {!ready && <FieldsSkeleton />}
          <div className={cx('transition-opacity duration-300', ready ? 'opacity-100' : 'pointer-events-none absolute inset-x-0 top-0 opacity-0')}>
            {checkout && (
              <PaymentElement
                options={{ layout: { type: 'tabs' } }}
                onReady={() => setReady(true)}
                onChange={(ev) => {
                  setComplete(ev.complete);
                  if (error) setError('');
                }}
              />
            )}
          </div>
        </div>
      </fieldset>

      {error && (
        <p className="auth-reveal mt-5 rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-[13px] leading-5 text-danger" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        className="auth-press btn btn-dark btn-lg mt-6 w-full"
        disabled={!checkout || !ready || !complete || busy}
        aria-busy={busy}
      >
        {busy ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            Processing payment
          </>
        ) : (
          <>
            <i className="bi bi-lock" aria-hidden="true" />
            {freeToday ? 'Start membership — nothing to pay today' : total ? `Pay ${total} and subscribe` : 'Pay and subscribe'}
          </>
        )}
      </button>

      <p className="mt-3 text-center text-xs leading-[1.6] text-muted">
        {freeToday
          ? `Your card is saved and nothing is charged today. When the free period ends you'll be charged ${price ? `${price} ` : ''}every ${interval} (less any offer) until you cancel. We'll email you before the first charge.`
          : `By subscribing you authorise Emirate08 to charge this payment method ${total ? `${total} ` : ''}every ${interval} until you cancel.`}
      </p>

      <div className="mt-6 border-t border-line pt-5">
        <BackButton onBack={onBack} disabled={busy} />
      </div>
    </form>
  );
}

/** A Stripe timestamp (seconds) as "9 January 2027". The trial end moves to 30 days after approval. */
function chargeDate(timestamp: number) {
  const ms = timestamp > 1e12 ? timestamp : timestamp * 1000;
  const date = new Date(ms);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
}

function BackButton({ onBack, disabled = false }: { onBack: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="auth-press btn btn-ghost" onClick={onBack} disabled={disabled}>
      <i className="bi bi-arrow-left" aria-hidden="true" />
      Change plan
    </button>
  );
}

/** Placeholder in the shape of the card fields while Stripe's iframe loads. */
function FieldsSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-[58px] animate-pulse rounded border border-line bg-white" />
        ))}
      </div>
      <span className="block h-3 w-24 animate-pulse rounded bg-mist" />
      <span className="block h-11 animate-pulse rounded border border-line bg-white" />
      <div className="grid grid-cols-2 gap-3">
        <span className="h-11 animate-pulse rounded border border-line bg-white" />
        <span className="h-11 animate-pulse rounded border border-line bg-white" />
      </div>
    </div>
  );
}
