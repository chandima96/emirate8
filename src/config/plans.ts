export type AccountPlanAudience = 'broker' | 'agency' | 'developer';

export type AccountPlan = {
  id: string;
  name: 'Bronze' | 'Silver' | 'Gold';
  roleAudience: AccountPlanAudience;
  audience: string;
  /** Catalogue price is unset; real prices live in the Plans collection (Control Room → Membership Management). */
  price: null;
  /** Suggested monthly AED price from packages.md (used for Stripe test-mode demo prices only). */
  suggestedPrice: number;
  seats: number | null;
  listings: number | null;
  /** Monthly AI credits for the account (shared by every seat). */
  aiCredits: number;
  /** Developer representation requests a broker may send per month (null = unlimited, 0 = not used). */
  claimsPerMonth: number | null;
  /** Developers a broker or agency can follow for project alerts (null = unlimited, 0 = not used). */
  developerFollows: number | null;
  /** Properties the feed API serves (newest first) — GET /api/v1/feed/properties. 0 = no feed API. */
  feedProperties: number | null;
  /** Team members the agency team API returns — GET /api/v1/feed/team. 0 = no team API. */
  feedTeamMembers: number | null;
  /** AED per seat beyond `seats` (agency Gold only). */
  extraSeatPrice?: number;
  sortOrder: number;
  highlighted?: boolean;
  features: string[];
};

export const PLAN_CATALOG: Record<string, AccountPlan> = {
  'broker-bronze': {
    id: 'broker-bronze', name: 'Bronze', roleAudience: 'broker', audience: 'For independent brokers getting started.',
    price: null, suggestedPrice: 149, seats: 1, listings: 25, aiCredits: 1000, claimsPerMonth: 5, developerFollows: 3, feedProperties: 50, feedTeamMembers: 0, sortOrder: 1,
    features: ['1 user seat', '25 active listings', '5 developer representation requests / month', 'Follow 3 developers', 'Public broker profile', 'Broker network access', 'Enquiry inbox', 'Email support', 'API pull: 50 properties', '1,000 AI credits / month'],
  },
  'broker-silver': {
    id: 'broker-silver', name: 'Silver', roleAudience: 'broker', audience: 'For active brokers growing their portfolio.',
    price: null, suggestedPrice: 349, seats: 1, listings: 100, aiCredits: 3000, claimsPerMonth: 25, developerFollows: 15, feedProperties: 250, feedTeamMembers: 0, sortOrder: 2, highlighted: true,
    features: ['1 user seat', '100 active listings', '25 developer representation requests / month', 'Follow 15 developers', 'Enhanced broker profile', 'Broker network access', 'Enquiry inbox', 'Priority email support', 'API pull: 250 properties', '3,000 AI credits / month'],
  },
  'broker-gold': {
    id: 'broker-gold', name: 'Gold', roleAudience: 'broker', audience: 'For established brokers with larger portfolios.',
    price: null, suggestedPrice: 699, seats: 1, listings: 300, aiCredits: 8000, claimsPerMonth: null, developerFollows: null, feedProperties: 1000, feedTeamMembers: 0, sortOrder: 3,
    features: ['1 user seat', '300 active listings', 'Unlimited developer representation requests', 'Follow unlimited developers', 'Featured broker profile', 'Broker network access', 'Enquiry inbox', 'Priority support and onboarding call', 'API pull: 1,000 properties', '8,000 AI credits / month'],
  },
  'agency-bronze': {
    id: 'agency-bronze', name: 'Bronze', roleAudience: 'agency', audience: 'For small agency teams.',
    price: null, suggestedPrice: 499, seats: 3, listings: 75, aiCredits: 3000, claimsPerMonth: 15, developerFollows: null, feedProperties: 150, feedTeamMembers: 3, sortOrder: 1,
    features: ['Up to 3 team seats', '75 active listings (shared)', '15 developer representation requests / month', 'Agency profile', 'Team invitations', 'Broker verification', 'Email support', 'API pull: 150 properties', 'Team API: 3 team members', '3,000 AI credits / month'],
  },
  'agency-silver': {
    id: 'agency-silver', name: 'Silver', roleAudience: 'agency', audience: 'For growing real estate agencies.',
    price: null, suggestedPrice: 999, seats: 10, listings: 250, aiCredits: 8000, claimsPerMonth: 60, developerFollows: null, feedProperties: 500, feedTeamMembers: 10, sortOrder: 2, highlighted: true,
    features: ['Up to 10 team seats', '250 active listings (shared)', '60 developer representation requests / month', 'Agency profile', 'Team invitations', 'Broker verification', 'Shared listing management', 'Manager role', 'Priority email support', 'API pull: 500 properties', 'Team API: 10 team members', '8,000 AI credits / month'],
  },
  'agency-gold': {
    id: 'agency-gold', name: 'Gold', roleAudience: 'agency', audience: 'For established agencies with larger teams.',
    price: null, suggestedPrice: 1999, seats: 25, extraSeatPrice: 79, listings: 750, aiCredits: 25000, claimsPerMonth: null, developerFollows: null, feedProperties: 2000, feedTeamMembers: 25, sortOrder: 3,
    features: ['25 team seats (extra seats AED 79 / month)', '750 active listings (shared)', 'Unlimited developer representation requests', 'Featured agency profile', 'Team invitations', 'Broker verification', 'Shared listing management', 'Manager role', 'Dedicated account manager', 'API pull: 2,000 properties', 'Team API: 25 team members', '25,000 AI credits / month'],
  },
  'developer-bronze': {
    id: 'developer-bronze', name: 'Bronze', roleAudience: 'developer', audience: 'For developers publishing their first projects.',
    price: null, suggestedPrice: 999, seats: 3, listings: 100, aiCredits: 3000, claimsPerMonth: 0, developerFollows: 0, feedProperties: 0, feedTeamMembers: 0, sortOrder: 1,
    features: ['3 team seats', '100 active units', 'Up to 5 brokers per property', 'Owner-direct listings', 'Broker representation requests', 'Developer profile', 'Email support', '3,000 AI credits / month'],
  },
  'developer-silver': {
    id: 'developer-silver', name: 'Silver', roleAudience: 'developer', audience: 'For developers with growing project inventory.',
    price: null, suggestedPrice: 2499, seats: 8, listings: 400, aiCredits: 8000, claimsPerMonth: 0, developerFollows: 0, feedProperties: 0, feedTeamMembers: 0, sortOrder: 2, highlighted: true,
    features: ['8 team seats', '400 active units', 'Up to 5 brokers per property', 'Owner-direct listings', 'Broker representation requests', 'Broker notifications', 'Enhanced developer profile', 'Priority email support', '8,000 AI credits / month'],
  },
  'developer-gold': {
    id: 'developer-gold', name: 'Gold', roleAudience: 'developer', audience: 'For developers with extensive portfolios.',
    price: null, suggestedPrice: 4999, seats: 20, listings: 1500, aiCredits: 25000, claimsPerMonth: 0, developerFollows: 0, feedProperties: 0, feedTeamMembers: 0, sortOrder: 3,
    features: ['20 team seats', '1,500 active units', 'Up to 5 brokers per property', 'Owner-direct listings', 'Broker representation requests', 'Broker notifications', 'Featured developer profile', 'Dedicated account manager', '25,000 AI credits / month'],
  },
};

/* ---------------------------------------------------------------------------------------------
 * Plan comparison rows.
 *
 * Feature lists name a tier's version of a feature ("Public broker profile", "Enhanced broker
 * profile", "Featured broker profile"), so comparing raw strings makes higher tiers look like they
 * lose features. Tiered features are grouped into one row that shows each tier's level, and
 * quantities are left to the numeric limit rows.
 * ------------------------------------------------------------------------------------------- */

export type ComparisonRow = { label: string; values: (string | boolean)[] };

type ComparablePlan = {
  features?: string[];
  claimsPerMonth?: number | null;
  developerFollows?: number | null;
  feedProperties?: number | null;
  feedTeamMembers?: number | null;
};

const FEATURE_GROUPS: { label: string; test: RegExp; level: (f: string) => string }[] = [
  {
    label: 'Profile',
    test: /\bprofile$/i,
    level: (f) => f.replace(/\s*(broker|agency|developer)?\s*profile$/i, '').trim() || 'Standard',
  },
  {
    label: 'Support',
    test: /\bsupport\b|account manager/i,
    level: (f) => {
      const s = f.replace(/\s+support\b/i, '').trim();
      return s.charAt(0).toUpperCase() + s.slice(1);
    },
  },
];

/** Features already shown as a number in the limit rows. */
const isQuantityFeature = (f: string) => /\d|seat|unlimited|configurable|flexible/i.test(f);

const fmtLimit = (n: number | null | undefined) => (n == null ? 'Unlimited' : n.toLocaleString());

/** Numeric limit rows beyond seats / listings / AI credits; a row is hidden when no tier uses it. */
export function planLimitRows(plans: ComparablePlan[]): ComparisonRow[] {
  const rows: { label: string; key: keyof ComparablePlan }[] = [
    { label: 'Developer representation requests / month', key: 'claimsPerMonth' },
    { label: 'Developers you can follow', key: 'developerFollows' },
    { label: 'API pull (properties)', key: 'feedProperties' },
    { label: 'Team API (team members)', key: 'feedTeamMembers' },
  ];
  return rows
    .filter(({ key }) => plans.some((p) => p[key] === null || Number(p[key]) > 0))
    .map(({ label, key }) => ({ label, values: plans.map((p) => fmtLimit(p[key] as number | null | undefined)) }));
}

/** Feature rows: grouped tier levels first, then plain included / not-included features. */
export function planFeatureRows(plans: ComparablePlan[]): ComparisonRow[] {
  const all = [...new Set(plans.flatMap((p) => p.features || []))].filter((f) => !isQuantityFeature(f));
  const rows: ComparisonRow[] = [];
  for (const g of FEATURE_GROUPS) {
    if (!all.some((f) => g.test.test(f))) continue;
    rows.push({
      label: g.label,
      values: plans.map((p) => {
        const f = (p.features || []).find((x) => g.test.test(x));
        return f ? g.level(f) : false;
      }),
    });
  }
  for (const f of all) {
    if (FEATURE_GROUPS.some((g) => g.test.test(f))) continue;
    rows.push({ label: f, values: plans.map((p) => (p.features || []).includes(f)) });
  }
  return rows;
}

const LEGACY_PLAN_IDS: Record<string, Record<string, string>> = {
  broker: { starter: 'broker-bronze' },
  agency: { team: 'agency-silver', enterprise: 'agency-gold' },
  developer: { developer: 'developer-bronze' },
};

export function planIdForAudience(planId: string | undefined, audience: AccountPlanAudience) {
  // Accounts without a plan audience (buyers, staff) resolve to the broker default instead of throwing.
  if (!LEGACY_PLAN_IDS[audience]) return 'broker-bronze';
  if (planId && PLAN_CATALOG[planId]?.roleAudience === audience) return planId;
  return LEGACY_PLAN_IDS[audience][planId || ''] || `${audience}-bronze`;
}

/*
 * Demo prices (AED / month) for trying Stripe test-mode Checkout before real prices are set in the
 * Plans collection. Only used when NEXT_PUBLIC_STRIPE_DEMO_PRICES=true and the plan has no price.
 */
export function demoPlanPrice(planId: string): number | null {
  if (process.env.NEXT_PUBLIC_STRIPE_DEMO_PRICES !== 'true') return null;
  // Never quote placeholder prices to real customers, even if the flag is left on with live Stripe keys.
  if (process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.startsWith('pk_live_')) return null;
  return PLAN_CATALOG[planId]?.suggestedPrice ?? null;
}

/* ---------------------------------------------------------------------------------------------
 * First-month free trial (packages.md §4).
 *
 * New professional accounts get one 30-day trial with Silver features and the trial limits below.
 * The clock starts when the account's credentials are approved, not at sign-up. Trial state lives
 * on the member (`profile.trial`, `profile.trialEnds`, `profile.trialUsed`) and is only written by
 * the server.
 * ------------------------------------------------------------------------------------------- */

export const TRIAL_DAYS = 30;

export type PlanLimits = Pick<
  AccountPlan,
  'seats' | 'listings' | 'aiCredits' | 'claimsPerMonth' | 'developerFollows' | 'feedProperties' | 'feedTeamMembers'
>;

export const TRIAL_LIMITS: Record<AccountPlanAudience, PlanLimits> = {
  broker: { seats: 1, listings: 30, aiCredits: 1500, claimsPerMonth: 10, developerFollows: 15, feedProperties: 100, feedTeamMembers: 0 },
  agency: { seats: 5, listings: 75, aiCredits: 4000, claimsPerMonth: 20, developerFollows: null, feedProperties: 200, feedTeamMembers: 5 },
  developer: { seats: 3, listings: 50, aiCredits: 4000, claimsPerMonth: 0, developerFollows: 0, feedProperties: 0, feedTeamMembers: 0 },
};

/** The onboarding steps shown on the workspace overview during the trial. */
export const TRIAL_CHECKLIST: Record<AccountPlanAudience, string[]> = {
  broker: ['Complete your broker profile', 'Publish your first 5 listings with AI autofill', 'Follow 3 developers', 'Send a developer representation request', 'Receive your first enquiry'],
  agency: ['Complete your agency profile', 'Invite 2 brokers to your team', 'Verify your brokers', 'Publish 10 listings', 'Assign an enquiry to a broker'],
  developer: ['Complete your developer profile', 'Publish your first project', 'Add its units', 'Approve your first broker request', 'Notify brokers about a launch'],
};

export type TrialState = 'none' | 'awaiting-approval' | 'active' | 'ended';

/** Trial state from a member's profile fields. */
export function trialState(profile: { trial?: unknown; trialEnds?: unknown } | null | undefined, now = Date.now()): TrialState {
  if (!profile || profile.trial !== true) return 'none';
  if (!profile.trialEnds) return 'awaiting-approval';
  const ends = new Date(String(profile.trialEnds)).getTime();
  if (!Number.isFinite(ends)) return 'awaiting-approval';
  return ends > now ? 'active' : 'ended';
}

export const trialEndsFrom = (start: Date | number = Date.now()) => new Date(new Date(start).getTime() + TRIAL_DAYS * 864e5).toISOString();

/** True while trial limits apply (before approval and during the 30 days). */
export const onTrial = (state: TrialState) => state === 'active' || state === 'awaiting-approval';

/**
 * The limits and features an account works with right now: its plan, or the trial package while on
 * trial. `plan` may be the catalogue entry merged with the stored Plans document.
 */
export function effectivePlan<T extends { roleAudience?: string; features?: string[] }>(
  plan: T,
  profile: { trial?: unknown; trialEnds?: unknown } | null | undefined,
  now = Date.now(),
): T & { trial: TrialState } {
  const audience = (plan.roleAudience || 'broker') as AccountPlanAudience;
  const state = trialState(profile, now);
  if (!onTrial(state) || !TRIAL_LIMITS[audience]) return { ...plan, trial: state };
  const silver = PLAN_CATALOG[`${audience}-silver`];
  return { ...plan, ...TRIAL_LIMITS[audience], features: silver.features, trial: state };
}
