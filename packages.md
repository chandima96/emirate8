# Emirate8 Membership Packages

Three audiences (Broker, Agency, Developer), each with three tiers (Bronze, Silver, Gold).
Silver is the highlighted tier in every audience.

Every plan includes a public profile, the secure workspace, enquiry inbox, notifications and
the AI tools (listing autofill, profile autofill, brochure generation) metered by AI credits.

> Prices are **suggested** monthly AED amounts. Set the real values in
> Control Room → Membership Management. Existing members keep their agreed price.
> Annual billing: pay 10 months, get 12 (roadmap).
>
> Rows marked † are on the roadmap: they are not built yet and are not listed in the
> in-app plan features. Everything else is live (see §5).

---

## 1. Broker packages

For independent, RERA-registered brokers. One seat on every tier; the tiers scale listings,
network reach and visibility.

| | **Bronze** | **Silver** ★ | **Gold** |
|---|---|---|---|
| Suggested price (AED / month) | 149 | 349 | 699 |
| Who it's for | Getting started | Active, growing portfolio | Established, high volume |
| User seats | 1 | 1 | 1 |
| Active listings | 25 | 100 | 300 |
| Developer representation requests (claims) / month | 5 | 25 | Unlimited |
| Developers you can follow (project alerts) | 3 | 15 | Unlimited |
| Featured listing slots † | — | 3 | 10 |
| AI credits / month | 1,000 | 3,000 | 8,000 |
| Profile | Public profile | Enhanced profile | Featured profile in "Featured agents" |
| Enquiry inbox | ✓ | ✓ + WhatsApp / call buttons † | ✓ + WhatsApp / call buttons † |
| API pull: properties served by the Feed API | 50 | 250 | 1,000 |
| Support | Email | Priority email | Priority + dedicated onboarding call |

**Why this split**
- Bronze is a low-risk entry: enough listings to be visible and test the network.
- Silver is where most brokers should land: realistic portfolio size, featured slots and enough API pull for a full website.
- Gold sells visibility (featured profile, more featured slots) and unlimited developer access — what top brokers pay for.

---

## 2. Agency packages

For agencies managing a team of brokers. The tiers scale seats, a shared listing pool
and management tools. Listings and AI credits are shared across all seats.

| | **Bronze** | **Silver** ★ | **Gold** |
|---|---|---|---|
| Suggested price (AED / month) | 499 | 999 | 1,999 |
| Who it's for | Small teams | Growing agencies | Established agencies |
| Team seats | 3 | 10 | 25 (+ AED 79 / extra seat †) |
| Active listings (shared pool) | 75 | 250 | 750 |
| Developer representation requests / month | 15 | 60 | Unlimited |
| Featured listing slots † | 2 | 8 | 25 |
| AI credits / month (shared) | 3,000 | 8,000 | 25,000 |
| Agency profile with team listing | ✓ | ✓ | ✓ Featured agency |
| Team invitations and broker verification | ✓ | ✓ | ✓ |
| Shared listing management (assign / reassign listings) | — | ✓ | ✓ |
| Team performance dashboard † | Basic totals | Per-broker stats | Per-broker stats + CSV export |
| Roles and permissions | Admin + broker | + Manager | + Custom permissions † |
| API pull: properties served by the Feed API | 150 | 500 | 2,000 |
| API pull: team members served by the Team API | 3 | 10 | 25 |
| Support | Email | Priority email | Dedicated account manager |

**Why this split**
- Gold replaces "configurable / flexible" limits with clear numbers plus a paid extra seat, so it can be priced and sold without custom quotes.
- Silver adds the features that make a team platform worth paying for: shared listing management, a manager role, and enough API pull to run the agency website from the Feed and Team APIs.

---

## 3. Developer packages

For developers publishing project inventory and working with the broker network.
The tiers scale project inventory, seats and broker reach.

| | **Bronze** | **Silver** ★ | **Gold** |
|---|---|---|---|
| Suggested price (AED / month) | 999 | 2,499 | 4,999 |
| Who it's for | First projects | Growing project inventory | Large portfolios |
| Team seats | 3 | 8 | 20 |
| Active projects † (no project grouping yet) | 3 | 10 | Unlimited |
| Active units / properties | 100 | 400 | 1,500 |
| Brokers per property | Up to 5 | Up to 5 | Up to 5 |
| Owner-direct listings | ✓ | ✓ | ✓ |
| Broker representation requests (approve / reject) | ✓ | ✓ | ✓ |
| New-launch notifications to subscribed brokers | — | ✓ | ✓ + priority placement † |
| Featured project slots on the portal † | — | 2 | 6 |
| AI credits / month | 3,000 | 8,000 | 25,000 |
| Developer profile | Standard | Enhanced | Featured developer |
| Support | Email | Priority email | Dedicated account manager |

**Why this split**
- Developers pay for broker reach. Silver unlocks broker notifications, which save developers the most time.
- "Brokers per property" stays at 5 on every tier (matches `MAX_PROPERTY_BROKERS`) to keep the network fair for brokers.

---

## 4. First-month free trial (suggested)

**Goal:** let every new member feel the value of Silver within 30 days, then convert to a paid plan.

### Trial rules (all audiences)

| Rule | Suggestion |
|---|---|
| Length | 30 days from approval of the account (not from sign-up, so verification time isn't lost) |
| Plan during trial | **Silver features**, with trial limits below |
| Card | Collected at sign-up through Stripe (no charge until day 31). Higher conversion and fewer fake accounts. |
| Reminders | Email 3 days before the first charge (Stripe `trial_will_end`). Day 7 / 23 / 28 emails are roadmap † |
| Cancel | One click from Workspace → Subscription; access continues to the end of the trial |
| One trial per account | Per email, trade licence / RERA number |
| End of trial | Moves to the selected plan automatically and its limits apply. Pausing listings above the new limit is roadmap †; today new listings are blocked until the member is under the limit. |
| No card / cancelled | Read-only mode (listings paused, then archived) is roadmap †. Today the Subscription page shows "Choose a plan". |

### What's included in the trial, by audience

| | Broker trial | Agency trial | Developer trial |
|---|---|---|---|
| Features | Silver | Silver | Silver |
| Seats | 1 | 5 | 3 |
| Active listings / units | 30 | 75 | 50 units |
| API pull: properties | 100 | 200 | — |
| API pull: team members | — | 5 | — |
| Representation requests | 10 | 20 | Unlimited approvals |
| Featured slots | 1 (7 days) | 2 (7 days each) | 1 featured project (7 days) |
| AI credits (for the trial) | 1,500 | 4,000 | 4,000 |
| Onboarding | Setup checklist + AI profile autofill | Setup checklist + broker verification | Setup checklist (onboarding call †) |

### Activation checklist (shown in the workspace during the trial)

Members who finish these in the first week are far more likely to pay. Shown on each dashboard during the trial (links to each step; automatic progress tracking is roadmap †).

- **Broker:** complete profile → publish first 5 listings with AI autofill → follow 3 developers → send 1 representation request → receive first enquiry.
- **Agency:** complete agency profile → invite 2 brokers → verify them → publish 10 listings → assign an enquiry to a broker.
- **Developer:** complete developer profile → publish first project → upload units → approve first broker request → send a launch notification.

### Conversion incentives †

Not built yet. Easiest route: Stripe coupons and promotion codes.

- **Convert during the trial:** 20% off the first 3 months.
- **Choose annual at conversion:** 2 months free (pay 10, get 12).
- **Founding members** (first 100 per audience): price locked for 12 months.
- **Referral:** a broker who refers an agency or developer gets 1 extra free month.

---

## 5. What's built

**Plans** — [src/config/plans.ts](src/config/plans.ts)
- `PLAN_CATALOG` holds the limits above, including `claimsPerMonth`, `developerFollows`, `extraSeatPrice` and `suggestedPrice`. Every Gold plan has concrete numbers.
- Seats, listings and AI credits can be changed per plan in Control Room → Membership Management. Requests per month and developer follows are set in code.
- `suggestedPrice` is the Stripe test-mode demo price (when `NEXT_PUBLIC_STRIPE_DEMO_PRICES=true` and no price is set).
- To put the new limits in the database, run `npm run seed:plans`. Prices already set in Control Room are kept.

**Limits enforced on the server** ([src/lib/server/planLimits.ts](src/lib/server/planLimits.ts))
- Agency team seats (invitations), developer units, AI credits: plan or trial limits.
- Broker representation requests per month and developers followed: new checks.
- Listing counts are checked in the workspace UI, as before.

**Free trial** ([src/lib/server/trial.ts](src/lib/server/trial.ts))
- Starts when a member upgrades to a professional account (one per account). Trial limits and Silver features apply right away.
- The 30 days start when Control Room approves the credentials. With Stripe, checkout saves the card with a 30-day trial, and approval moves the first charge to 30 days after approval.
- Stripe `trialing` shows as "Free trial" in Control Room. The first paid invoice ends the trial.
- Members can cancel from Workspace → Subscription. With Stripe this sets `cancel_at_period_end`, so nothing is charged.
- Trial, billing, email-verification and review fields can no longer be changed from the browser.

**API pull limits** ([src/lib/server/propertyFeed.ts](src/lib/server/propertyFeed.ts))
- The Feed API (`/api/v1/feed/properties`) serves the newest selected properties, up to the plan's limit. The rest of the selection is kept and is served again after an upgrade. Enquiry forms only work for properties that are served.
- The Team API (`/api/v1/feed/team`) returns team members up to the plan's limit, and each member only lists served properties. Plans with no team-member allowance get a 403.
- Responses include `meta.planLimit`. The workspace Feed API page shows the limit and warns when the selection is larger.
- Developers have no Feed API access (unchanged).

**Plan changes and verification**
- Only the Control Room can verify or reject credentials. Members can only submit them for review.
- Plan changes go through the server. With a Stripe subscription, the subscription price changes too (no proration during the trial). Without one, members can change plan only during the trial or to a plan with no price; otherwise the team arranges it. Moving to a lower plan is refused if the agency's team or the developer's units are over the new limit.
- Dashboards show the setup checklist during the trial.

**Promotions** ([src/lib/server/promotions.ts](src/lib/server/promotions.ts), Control Room → Promotions)
- Create and edit offers: free months or a percentage off, for any or chosen account types and plan tiers, with start / end dates and a claim limit. Templates: "6 months free, any plan", "6 months free for agencies", "50% off Silver".
- Each offer has a landing page, `/offer/<CODE>`. Share it as a direct link, or with UTM tags for email, Google Ads and Meta Ads (copy buttons and suggested ad text in the Share panel).
- Email: send to waitlist sign-ups, buyer accounts opted in to product news, and/or a pasted list. "Send test to me" first.
- The link carries `?promo=<CODE>` through sign-up. At checkout the offer becomes a Stripe coupon. Free months include the 30-day trial; a percentage covers the stated number of paid months after the trial.
- Claimed offers keep their code and can be paused but not deleted. Run `npm run migrate` to create the `promotions` table.

**Stripe setup needed:** add `customer.subscription.trial_will_end` to the webhook's events.
