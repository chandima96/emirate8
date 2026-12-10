import Link from 'next/link';
import type { Metadata } from 'next';
import { promotionPlans, publicPromotion } from '@/lib/server/promotions';
import {
  AUDIENCE_LABEL,
  PROMO_AUDIENCES,
  offerFigure,
  offerScope,
  offerSummary,
  promotionSignupHref,
  type PublicPromotion,
} from '@/config/promotions';
import type { AccountPlanAudience } from '@/config/plans';
import { Icon } from '@/components/ui/Icon';
import ReflectiveCard from '@/components/ui/ReflectiveCard';

/*
 * Landing page for a membership offer (Control Room → Promotions). Email, Google and Meta ads link here.
 * Full-bleed Dubai photography under a navy wash, with frosted-glass panels (styles: `.offer-*` in globals.css).
 */

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ code: string }> };
type OfferPlan = Awaited<ReturnType<typeof promotionPlans>>[number];

const AUDIENCE_ICON: Record<AccountPlanAudience, string> = {
  broker: 'person-check',
  agency: 'building',
  developer: 'buildings',
};
const AUDIENCE_ART: Record<AccountPlanAudience, string> = {
  broker: '/images/dubai-marina.webp',
  agency: '/images/business-bay.webp',
  developer: '/images/downtown-aerial.webp',
};

const SINGULAR: Record<AccountPlanAudience, string> = {
  broker: 'a broker',
  agency: 'an agency',
  developer: 'a developer',
};

const aed = (value: number) => `AED ${Math.round(value).toLocaleString('en-AE')}`;

function daysLeft(endsAt: string | null) {
  if (!endsAt) return null;
  return Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 864e5));
}

function PlanPrice({ plan, promo }: { plan: OfferPlan; promo: PublicPromotion }) {
  if (plan.price == null) return <p className="text-sm text-white/70">Pricing confirmed at sign-up</p>;
  if (promo.kind === 'free_months') {
    return (
      <div>
        <p className="font-display text-[28px] leading-none font-semibold text-white">
          AED 0<span className="ml-1 text-sm font-normal text-white/70">/ month</span>
        </p>
        <p className="mt-1.5 text-xs text-white/65">
          for {promo.months} month{promo.months === 1 ? '' : 's'}, then {aed(plan.price)} / month
        </p>
      </div>
    );
  }
  const discounted = plan.price * (1 - (promo.percentOff || 0) / 100);
  return (
    <div>
      <p className="flex items-baseline gap-2">
        <span className="font-display text-[28px] leading-none font-semibold text-white">{aed(discounted)}</span>
        <span className="text-sm text-white/55 line-through">{aed(plan.price)}</span>
      </p>
      <p className="mt-1.5 text-xs text-white/65">
        per month{promo.months ? ` for ${promo.months} paid month${promo.months === 1 ? '' : 's'}` : ''}, after your
        free first month
      </p>
    </div>
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const promo = await publicPromotion(decodeURIComponent(code));
  return {
    title: promo ? `${promo.title} — ${offerSummary(promo)}` : 'Offer not available',
    description: promo?.description || (promo ? `${offerSummary(promo)} on ${offerScope(promo)}.` : undefined),
    robots: { index: false, follow: false },
    openGraph: promo
      ? {
          title: promo.title,
          description: promo.description || offerSummary(promo),
          images: ['/images/cta-dubai-dusk.webp'],
        }
      : undefined,
  };
}

export default async function OfferPage({ params }: Props) {
  const { code } = await params;
  const promo = await publicPromotion(decodeURIComponent(code));

  if (!promo) {
    return (
      <section className="offer-stage relative isolate flex min-h-[calc(100svh-var(--header-h))] items-center overflow-hidden px-4 py-20">
        <img src="/images/cta-dubai-dusk.webp" alt="" className="offer-photo" />
        <div className="offer-glass mx-auto w-full max-w-[520px] rounded-3xl p-8 text-center sm:p-10">
          <span className="offer-chip">
            <Icon name="hourglass-bottom" /> Offer closed
          </span>
          <h1 className="mt-5 font-display text-[30px] leading-tight font-semibold text-white">
            This offer is no longer available
          </h1>
          <p className="mt-3 text-white/75">
            It may have ended or been fully claimed. Every new professional account still starts with its first month
            free.
          </p>
          <Link href="/register" className="offer-cta mt-8">
            Create your account <Icon name="arrow-right" />
          </Link>
        </div>
      </section>
    );
  }

  const plans = await promotionPlans(promo);
  const audiences = (promo.audiences.length ? promo.audiences : PROMO_AUDIENCES).filter((a) =>
    plans.some((p) => p.audience === a),
  );
  const figure = offerFigure(promo);
  const remaining = daysLeft(promo.endsAt);
  const ends = promo.endsAt
    ? new Date(promo.endsAt).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Dubai',
      })
    : null;
  const primaryHref = promotionSignupHref(promo, audiences.length === 1 ? audiences[0] : undefined);
  const perks = [
    'List properties with AI listing autofill',
    'Share inventory across the UAE broker network',
    'Verified RERA profile and enquiry inbox',
    'Cancel any time from your workspace',
  ];

  return (
    <div className="offer-stage relative isolate overflow-hidden">
      <img src="/images/cta-dubai-dusk.webp" alt="" className="offer-photo" fetchPriority="high" />
      <span className="offer-orb offer-orb-a" aria-hidden="true" />
      <span className="offer-orb offer-orb-b" aria-hidden="true" />

      {/* Hero: offer pitch + glass offer card */}
      <section className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 pt-14 pb-16 sm:px-8 lg:min-h-[calc(100svh-var(--header-h))] lg:grid-cols-[1.1fr_0.9fr] lg:gap-14 lg:py-20">
        <div className="offer-rise text-white">
          <span className="offer-chip">
            <Icon name="stars" /> Exclusive member offer
            {remaining != null && remaining <= 14 && (
              <span className="text-mint">
                {' '}
                · {remaining === 0 ? 'ends today' : `${remaining} day${remaining === 1 ? '' : 's'} left`}
              </span>
            )}
          </span>
          <h1 className="mt-6 font-display text-[40px] leading-[1.05] font-semibold tracking-tight text-balance sm:text-[56px] lg:text-[64px]">
            {promo.title}
          </h1>
          {promo.description && (
            <p className="mt-5 max-w-[560px] text-[17px] leading-relaxed text-white/80 sm:text-lg">
              {promo.description}
            </p>
          )}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href={primaryHref} className="offer-cta">
              Claim {offerSummary(promo)} <Icon name="arrow-right" />
            </Link>
            {plans.length > 0 && (
              <a href="#plans" className="offer-ghost">
                See eligible plans
              </a>
            )}
          </div>
          <p className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/70">
            <span className="inline-flex items-center gap-1.5">
              <Icon name="shield-check" /> Secure checkout by Stripe
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Icon name="x-circle" /> Cancel any time
            </span>
          </p>
        </div>

        <aside className="mx-auto w-full max-w-[480px] lg:mx-0 lg:justify-self-end" aria-label="Offer details">
          {/* Brushed-metal ticket (WebGL); it sizes to its content and tilts toward the pointer. */}
          <ReflectiveCard
            width="100%"
            height="auto"
            radius={28}
            base="#080635" /* --navy (the shader needs a literal colour) */
            tint="#7fe0cc" /* --mint, lifted so highlights read on navy */
            roughness={0.35}
            glare={0.6}
            tiltStrength={8}
            style={
              {
                userSelect: 'text',
                WebkitUserSelect: 'text',
                '--rc-ink': 'var(--color-white)',
                '--rc-muted': 'color-mix(in srgb, var(--color-white) 70%, transparent)',
                '--rc-rim': 'color-mix(in srgb, var(--color-mint) 30%, transparent)',
                '--rc-rim-highlight': 'color-mix(in srgb, var(--color-mint) 55%, transparent)',
                '--rc-shadow':
                  '0 30px 80px -30px color-mix(in srgb, black 60%, transparent), 0 0 60px -20px color-mix(in srgb, var(--color-mint) 35%, transparent)',
              } as React.CSSProperties
            }
          >
            <div className="p-1.5 sm:p-3.5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-2xs font-semibold tracking-[.18em] text-white/70 uppercase">Your offer</p>
                <span className="offer-code font-mono">{promo.code}</span>
              </div>
              <p className="mt-6 flex items-end gap-3 text-white">
                <span className="offer-figure font-display leading-[.85] font-semibold">{figure.value}</span>
                <span className="pb-2 text-lg leading-tight text-white/85">{figure.unit}</span>
              </p>
              <p className="mt-3 text-sm text-white/70 first-letter:uppercase">On {offerScope(promo)}.</p>
              <div className="offer-perforation my-7" aria-hidden="true" />
              <ul className="space-y-3 text-[15px] text-white/90">
                {perks.map((perk) => (
                  <li key={perk} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-mint/90 text-[11px] text-navy">
                      <Icon name="check-lg" />
                    </span>
                    {perk}
                  </li>
                ))}
              </ul>
              <div className="mt-7 flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-sm">
                <span className="flex items-center gap-2 text-white/75">
                  <Icon name="calendar-event" /> {ends ? 'Ends' : 'Availability'}
                </span>
                <span className="font-semibold text-white">{ends || 'While places last'}</span>
              </div>
            </div>
          </ReflectiveCard>
        </aside>
      </section>

      {/* Eligible plans, grouped by account type */}
      {plans.length > 0 && (
        <section id="plans" className="mx-auto max-w-[1200px] scroll-mt-24 px-4 pb-20 sm:px-8">
          <div className="text-center text-white">
            <p className="text-2xs font-semibold tracking-[.18em] text-mint uppercase">Eligible plans</p>
            <h2 className="mt-3 font-display text-[30px] font-semibold sm:text-[38px]">
              Pick your plan. The offer is already applied.
            </h2>
          </div>
          <div className="mt-10 space-y-10">
            {audiences.map((audience) => {
              const audiencePlans = plans.filter((p) => p.audience === audience);
              return (
                <div key={audience}>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="flex items-center gap-3 font-display text-xl font-semibold text-white">
                      <span className="offer-glass flex h-10 w-10 items-center justify-center rounded-xl">
                        <Icon name={AUDIENCE_ICON[audience]} />
                      </span>
                      For {AUDIENCE_LABEL[audience].toLowerCase()}
                    </h3>
                    <Link
                      href={promotionSignupHref(promo, audience)}
                      className="text-sm font-semibold text-white/80 hover:text-white"
                    >
                      Claim as {SINGULAR[audience]} <Icon name="arrow-right" />
                    </Link>
                  </div>
                  <div
                    className={`grid gap-4 ${audiencePlans.length === 1 ? 'max-w-[420px]' : audiencePlans.length === 2 ? 'sm:grid-cols-2' : 'md:grid-cols-3'}`}
                  >
                    {audiencePlans.map((plan) => (
                      <Link
                        key={plan.id}
                        href={`/register?${new URLSearchParams({ type: audience, plan: plan.id, promo: promo.code })}`}
                        className={`offer-glass offer-plan group relative flex flex-col overflow-hidden rounded-3xl p-6 ${plan.highlighted ? 'is-featured' : ''}`}
                      >
                        <img src={AUDIENCE_ART[audience]} alt="" className="offer-plan-art" loading="lazy" />
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-display text-xl font-semibold text-white">{plan.name}</span>
                          {plan.highlighted && <span className="offer-chip !py-1 !text-[11px]">Most popular</span>}
                        </span>
                        <span className="mt-1 text-sm text-white/65">{plan.tagline}</span>
                        <span className="mt-5 block">
                          <PlanPrice plan={plan} promo={promo} />
                        </span>
                        <ul className="mt-5 space-y-2 text-sm text-white/80">
                          {plan.features.map((feature) => (
                            <li key={feature} className="flex items-start gap-2">
                              <Icon name="check2" className="mt-0.5 text-mint" /> {feature}
                            </li>
                          ))}
                        </ul>
                        <span className="mt-6 inline-flex items-center gap-1.5 pt-2 text-sm font-semibold text-white">
                          Choose {plan.name}
                          <Icon name="arrow-right" className="transition-transform group-hover:translate-x-1" />
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* How it works */}
      <section className="mx-auto max-w-[1200px] px-4 pb-20 sm:px-8">
        <ol className="grid gap-4 md:grid-cols-3">
          {[
            ['person-plus', 'Create your account', 'Sign up with your email or Google and confirm your address.'],
            [
              'grid-1x2',
              'Choose your plan',
              'Pick an eligible plan. Your offer code is carried through automatically.',
            ],
            [
              'patch-check',
              'Offer applied at checkout',
              'Add your card securely with Stripe. Nothing is charged during the offer period.',
            ],
          ].map(([icon, title, text], index) => (
            <li key={title} className="offer-glass rounded-3xl p-6 text-white">
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 font-display text-sm">
                  {index + 1}
                </span>
                <Icon name={icon} className="text-mint" />
              </span>
              <p className="mt-4 font-display text-lg font-semibold">{title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-white/70">{text}</p>
            </li>
          ))}
        </ol>
        <p className="mx-auto mt-10 max-w-[720px] text-center text-xs leading-relaxed text-white/55">
          Offer code {promo.code} applies to new professional memberships on {offerScope(promo)}
          {ends ? ` and ends ${ends}` : ''}. One offer per account. After the offer period your plan renews at its
          standard monthly price, billed through Stripe; cancel any time from your workspace. See our{' '}
          <Link href="/terms" className="underline decoration-white/30 hover:text-white">
            Terms of Service
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
