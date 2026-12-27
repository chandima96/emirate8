# Emirate08 — Security Audit Report

**Date:** 2026-12-27 · **Commit audited:** `e4994fd` (main)
**Stack:** Next.js 16.4.3 (App Router, no middleware) · React 19.3 · Payload CMS 3.92 · PostgreSQL (Supabase) · Supabase S3 · Stripe · Anthropic · Google OAuth

**Method:** static review of all 21 Payload collections, all 35 API route handlers, the 18 Server Actions in `src/app/actions.ts`, the server libraries behind auth, session, billing, enquiries, feeds, AI autofill and the Control Room, plus configuration. Requests were traced from entry point to database. Git history (170 commits) was scanned for secrets, and `npm audit` was run.

**Limits:** no dynamic testing was performed. No authorized test environment was available, and `.env` points at a live database. Findings are confirmed by code trace, not by exploitation against a running server.

---

## 1. Executive summary

The custom application code is above average. It re-checks ownership in code, handles Stripe correctly, stores API keys as hashes, signs embed links, guards against SSRF and escapes output. The serious problems share one root cause: **Payload's auto-generated REST API (`/api/[...slug]`) is publicly reachable and bypasses the filtering the application does elsewhere.** The collection access rules were written as though only the app's own routes would query them.

**Critical concerns**
- Anyone, without signing in, can read every member's full private profile.
- Anyone can list uploaded registration and credential documents.
- Any staff account, including the lowest role (Verifier), can promote itself to Admin.
- Any signed-in member, including a buyer, can publish listings that were never verified.

**Maturity:** good at the application layer, weak at the framework-configuration layer.
**Production readiness (at audit time):** not ready.

## 2. Security inventory

| Area | Implementation |
|---|---|
| Authentication | Payload JWT and sessions in two auth collections: `users` (staff) and `members` (customers). Google OAuth with a state cookie. Email sign-up with a 6-digit code in an encrypted cookie |
| Authorization | Payload access functions per collection, plus role checks in route code (`canManageAgency`, `isAgencyViewer`, `controlRole`) |
| Staff roles | `admin` / `subadmin` / `verifier` (`users.role`), plus admin-created members with `adminAccess` |
| APIs | Payload REST (all collections), 35 custom routes, 18 Server Actions, public feed API `/api/v1/feed/*` (API keys) |
| Integrations | Stripe Checkout and webhooks, Anthropic (credit-gated), Google OAuth, Google Search Console, DataForSEO, IndexNow, SMTP |
| Uploads | `/api/app-media` (signed in), `/api/register-media` (no sign-in at audit time), public S3 bucket |

## 3. Vulnerability summary

| ID | Vulnerability | Severity | Affected file | Status |
|---|---|---|---|---|
| C-1 | Full member profiles readable by anyone via `/api/brokers` | **Critical** | `src/lib/server/member-brokers.ts:24`, `src/collections/Brokers.ts:29` | ✅ **Fixed** (run `scripts/sync-member-brokers.ts` after deploy) |
| C-2 | Staff privilege escalation (Verifier → Admin); suspended staff can still sign in | **Critical** | `src/collections/Users.ts:6-11` | ✅ **Fixed** |
| H-1 | Registration and credential documents can be listed by anyone; unauthenticated uploads | **High** | `src/collections/Media.ts:39`, `src/app/api/register-media/route.ts` | ✅ **Fixed** (residual: public bucket; see §8) |
| H-2 | Publishing gate exists only in the browser; any member can publish and fake the developer owner | **High** | `src/lib/server/member-properties.ts:203,244`, `src/app/api/app-state/route.ts:177` | ✅ **Fixed** |
| H-3 | Draft and unpublished properties readable via `/api/properties` | **High** | `src/collections/Properties.ts:17` | ✅ **Fixed** |
| M-1 | Email-code attempt limit can be bypassed by replaying the cookie | Medium | `src/lib/server/pendingRegistration.ts:143`, `src/lib/server/emailVerification.ts:117` | ✅ **Fixed** (new migration `20261227_000000_auth_attempts`) |
| M-2 | Sign-up stores a client-supplied `profile` without filtering (mass assignment) | Medium | `src/lib/server/pendingRegistration.ts:110` | ✅ **Fixed** |
| M-3 | Waitlist personal data readable by any signed-in member | Medium | `src/collections/WaitlistSignups.ts:10-11` | ✅ **Fixed** |
| M-4 | Payload CSRF allowlist empty; auth cookies not marked `Secure` | Medium | `payload.config.ts`, Payload defaults | ✅ **Fixed** (set `PAYLOAD_CSRF_ORIGINS` for any extra domain) |
| M-5 | No CSP, frame-ancestors, HSTS or nosniff on admin and workspace pages | Medium | `next.config.mjs:85` | ✅ **Fixed** (partial: CSP has no `script-src` yet; see §8) |
| L-1 | SSRF guard can be beaten by DNS rebinding; CGNAT range not blocked | Low | `src/lib/server/profileAutofill/website.ts:72` | ✅ **Fixed** |
| L-2 | Account enumeration (login and sign-up messages) | Low | `src/lib/server/auth.ts:316` | ✅ **Fixed** (residual: sign-up must say an address is taken; rate limited) |
| L-3 | No rate limit on enquiries and waitlist; workspace state size unbounded | Low | `enquiries.ts`, `waitlist.ts`, `app-state/route.ts` | ✅ **Fixed** |
| L-4 | Database TLS does not verify the certificate (`rejectUnauthorized: false`) | Low | `payload.config.ts:105` | ✅ **Fixed** (takes effect once `DATABASE_SSL_CA` is set) |
| L-5 | `/api/revalidate` takes `PAYLOAD_SECRET` in the query string; non-constant-time comparison | Low | `src/app/api/revalidate/route.ts:13` | ✅ **Fixed** |
| L-6 | `changePlan` does not check that the Stripe subscription belongs to the member | Low | `src/lib/server/professionalCheckout.ts:413` | ✅ **Fixed** |
| L-7 | Hard-coded fallback secrets if `PAYLOAD_SECRET` is unset | Low | `proSignup.ts`, `emailVerification.ts`, `pendingRegistration.ts` | ✅ **Fixed** |
| I-1 | Dependency advisories (19 in total; most in dev tooling) | Info | `package.json` | Open |
| I-2 | Staff and member IDs can overlap in `MemberState` / `Notifications` access | Info | `src/collections/MemberState.ts`, `Notifications.ts` | Open |

---

## 4. Detailed analysis

### C-1 — Every member's private profile is readable by anyone (Critical)
**Mapping:** OWASP A01 Broken Access Control · API3 Broken Object Property Level Authorization · CWE-200 / CWE-359

**Vulnerable code**
```ts
// member-brokers.ts:24 — mirrors the WHOLE profile into a public collection
appData: { ...profile, ownerMemberId: Number(member.id), accountType: memberRole(member) },
// Brokers.ts:29 — hidden in the admin UI only; no field-level read access
{ name: 'appData', type: 'json', admin: { hidden: true } },
// Brokers.ts — collection read = everyone except suspended owners
read: activeInventoryAccess('brokers'),
```

**Root cause:** `syncMemberBroker` runs for every member, buyers included, from `updateSession` and `applyProfessionalUpgrade`, and copies the whole `profile` JSON. The app's own pages drop member rows (`!broker.ownerMemberId`), but Payload REST does not.

**Attack:** `curl 'https://<site>/api/brokers?limit=1000&depth=0'` with no cookie returns, for every member:
- `credentials` (BRN, trade licence, and URLs of uploaded RERA card and licence files)
- `billing` (Stripe customer and subscription IDs)
- `credentialReview` (rejection reasons)
- `googleSubject` and `pendingUpgrade`
- phone and email even when privacy settings hide them
- `legalName`, `trial`, `promotion`

**Impact:** a bulk leak of personal data and regulated licence data (UAE PDPL / GDPR exposure); makes phishing members easy.

**Fix:** add field-level read access to `brokers.appData` (staff only) and stop copying server-owned and private keys into the mirror.

**Verification:** an anonymous Payload read (`overrideAccess: false`, no user) of `brokers` returns no `appData`. `curl /api/brokers` contains no `credentials` or `billing` keys.

### C-2 — Staff privilege escalation; suspension not enforced (Critical)
**Mapping:** A01 · API5 Broken Function Level Authorization · CWE-269

**Vulnerable code**
```ts
// Users.ts — ANY staff role may create/update/delete ANY staff record, including `role`
update: ({ req: { user } }) => user?.collection === 'users',
```

**Root cause:** the Control Room (`admin.ts`) limits Verifiers correctly, but Payload's `/api/users/*` and `/admin` let any `users` account edit any `users` record, and the `role` field has no field-level access. There is also no `beforeLogin` hook for `isSuspended` on `users`, so a suspended staff member can still sign in through `/api/users/login` or `/admin`.

**Attack:** a Verifier signs in at `/admin` and sends `PATCH /api/users/<own id> {"role":"admin"}`. They now have full admin rights: members, payments, deletions. A suspended subadmin can do the same.

**Fix:**
- Only admins may create, delete or list staff; other staff can read and update only their own record.
- Field-level access on `role`, `isSuspended` and `mustChangePassword` (admin only).
- `beforeLogin` rejects suspended staff, and `afterRead` drops their sessions so existing tokens stop working.
- Suspending staff in the Control Room clears their sessions.

**Verification:** as a verifier, `PATCH /api/users/:id {role:'admin'}` is refused. A suspended user calling `/api/users/login` gets 403.

### H-1 — Identity and credential documents can be listed; uploads need no sign-in (High)
**Mapping:** A01 · CWE-284 / CWE-434 / CWE-770

**Root cause:** `Media.read: () => true`, and Payload REST supports `where` queries. `/api/register-media` stores any PDF/JPG/PNG up to 10 MB under `registration-evidence/…`. It requires no session, has no rate limit, trusts the client-declared MIME type, and keeps the original filename as the S3 object key, so the URL can be guessed.

**Attack:** `GET /api/media?where[sourcePath][like]=registration-evidence&limit=500` returns the public URL of every registration document. A script can also fill the bucket without limit, which costs money.

**Fix:**
- Media `read` hides `registration-evidence/*` from anyone who isn't staff.
- `register-media` requires a member session, a professional sign-up ticket, or a pending sign-up cookie.
- Per-IP rate limit.
- Magic-byte check (PDF / JPEG / PNG).
- Random object names so URLs cannot be guessed.

**Longer term:** move these files to a private bucket and serve them through signed URLs.

### H-2 — Publishing is only checked in the browser; developer ownership can be faked (High)
**Mapping:** A01 / A04 Insecure Design · API6 · CWE-602

**Root cause:** the `credentialStatus === 'verified'` publish check exists only in the browser (`useListingActions.tsx:84`, `designer-model.js:401`). The server writes whatever `status` it receives (`member-properties.ts:203`). `PUT /api/app-state` does not check account type or verification. The client-supplied `ownerDeveloper`, `ownerDirect` and `claimable` are also saved as given (line 244).

**Attack:** a new **buyer** sends `PUT /api/app-state` with a listing `{status:"published", ownerType:"developer", ownerDeveloper:<real developer id>, ownerDirect:true}`.
- It goes live at `/property/<slug>` and in the directory, attributed to the real developer.
- Because `hiddenInventory` prefers `owner_developer_id`, suspending the attacker does not hide it.

**Fix:** in `syncMemberProperties`, a listing can only move into `published` if the actor is a verified broker, agency or developer. Otherwise it is saved as `pending`, which matches what the editor already does. Only developer accounts may set developer ownership, and only to themselves; everyone else keeps the stored values.

### H-3 — Draft and unpublished properties are publicly readable (High)
**Mapping:** A01 · CWE-639

**Root cause:** `Properties.read` only hides suspended owners and does not filter by `status` or `display.visible`. `title`, `address`, `coordinates`, `price`, `description`, `permit.document`, `ownerDeveloper` and the populated `brokers` (carrying the C-1 data) are all exposed.

**Attack:** `GET /api/properties?where[status][not_equals]=published&depth=2` reveals off-market inventory and permit documents.

**Fix:** non-staff REST reads only see published, visible properties, plus their own. `permit.document` is readable only by staff and the owner. Server code uses the Local API (`overrideAccess` defaults to true), so it is unaffected.

### M-1 — Email-code attempt limit can be reset (Medium)
**Mapping:** A07 · CWE-307

`tries` is kept in the cookie the client holds. Replaying the original cookie resets the counter, which allows up to 10⁶ guesses during the code's 15-minute life, with no server-side rate limit. The result is an account for an email the attacker doesn't own, or a "verified" email that unlocks the professional upgrade.

**Fix:** count attempts on the server (DB row or used-once nonce) and rate-limit per IP and per email.

### M-2 — Mass assignment at sign-up (Medium)
**Mapping:** API3 · CWE-915

`startRegistration` keeps `body.profile` exactly as sent, and `register` writes it after deleting only `agency` and `agencyId`. The `SERVER_OWNED_PROFILE_KEYS` deny-list in `session.ts` is never applied on this path. A new account can therefore start with `billing.subscriptionId`, `pendingUpgrade`, `promotion`, `credentialReview`, `controlRole`, trial flags, `authProvider`, `googleSubject` or `passwordSet` already set.

**Fix:** accept an allowlist of profile keys at sign-up.

### M-3 — Waitlist personal data exposed to any member (Medium)
`read: Boolean(user)` lets any buyer account call `GET /api/waitlist-signups` and get names, emails and phone numbers. `create: () => true` allows unlimited direct REST inserts.

**Fix:** staff-only `read`; `create: () => false` (the route already uses `overrideAccess`).

### M-4 — CSRF and cookie hardening (Medium)
**Mapping:** CWE-352 / CWE-614

No `csrf` list is configured, so Payload's `extractJWT` accepts the auth cookie from **any Origin**. Only `SameSite=Lax` protects against CSRF, and it doesn't cover same-site subdomains. Payload's default `cookies.secure: false` applies to both auth collections.

**Fix:** set `csrf: [SITE_URL]` and `serverURL`, and `auth.cookies.secure: true` in production.

### M-5 — Missing security headers (Medium)
Only `/embed/*` sets headers. `/admin`, `/control-room` and the workspace pages can be framed by any site (clickjacking), and there is no CSP, nosniff or HSTS.

**Fix:** add `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, HSTS and `Permissions-Policy`, plus a CSP (start in report-only mode) for everything except `/embed`.

### Low and Informational
- **L-1 SSRF:** `checkedUrl` resolves DNS, then `fetch` resolves again (DNS rebinding). `100.64/10`, `198.18/15` and `64:ff9b::/96` are not blocked. Reuse `assertPublicUrl` from `listingImagesServer.ts` and pin the resolved address.
- **L-2 Account enumeration:** "We could not find an account…" and the 409 from `check-registration-email` / `pro-signup` reveal which emails are registered.
- **L-3 Resource abuse:** public enquiries (route and Server Action) and the waitlist have no rate limit and no field-length limits. `app-state` JSON size is unbounded.
- **L-4 Database TLS:** `rejectUnauthorized: false` allows a man-in-the-middle; use Supabase's CA certificate.
- **L-5 Revalidate secret:** the secret is sent in the query string and ends up in logs. Use a dedicated header secret and `timingSafeEqual`; also apply constant-time comparison to `CRON_SECRET`.
- **L-6 Subscription ownership:** `changePlan` should verify `subscription.metadata.memberId`, as `accountLifecycle.cancelMembership` already does.
- **L-7 Fallback secrets:** hard-coded fallbacks are used if `PAYLOAD_SECRET` is empty. Fail at startup instead.
- **I-1 Dependencies:** `npm audit` reports 1 critical, 3 high, 14 moderate and 1 low.
  - The critical `cross-spawn` affects Windows build tooling only.
  - Runtime-relevant: `next` (moderate `unstable_cache` cache-leak advisories), `ws` (DoS), `dompurify` (Payload admin).
  - Update `next` and the Payload packages.
- **I-2 Staff/member ID overlap:** `MemberState` and `Notifications` scope by `user.id` without checking `user.collection === 'members'`.
- **No secrets in git history.** All 170 commits were scanned and nothing was found; `.env` is gitignored.

### Controls verified as well implemented
- Stripe webhook signature is verified.
- Checkout is bound to the member and fulfilment is idempotent.
- Feed API keys are 192-bit and stored as SHA-256 hashes, with a DB-locked rate limit and HMAC-signed embed links.
- OAuth `state` is checked.
- `syncMemberProperties` re-checks ownership in code.
- The `updateSession` deny-list works.
- Agency invite tokens are single-use.
- AI routes are credit-gated.
- JSON-LD output escapes `<`; URLs go through `safeUrl`; React 19 blocks `javascript:` hrefs.
- The image fetcher sniffs magic bytes and re-checks every redirect.

---

## 5. Recommendations

**Immediate:** C-1, C-2, H-1, H-2, H-3. Then audit every collection with the question: "What does an anonymous `GET /api/<slug>?depth=2` return?"

**Short term:**
- M-1 to M-5 and L-3.
- Patch `next` and Payload.
- Add integration tests that call Payload with `overrideAccess: false` as anonymous, buyer, broker, verifier and admin.

**Long term:**
- Restrict Payload REST to the collections the browser needs.
- Move private documents to a private bucket with signed URLs.
- Add a central Postgres-backed rate limiter.
- Review the RLS policies.
- Add Semgrep and secret scanning to CI.

## 6. Production checklist
- [x] No member PII in anonymous `/api/brokers`, `/api/properties`, `/api/media` (C-1, H-1, H-3)
- [x] No member PII in `/api/waitlist-signups` (M-3)
- [ ] Existing broker mirror rows rewritten: run `npx tsx --tsconfig tsconfig.json scripts/sync-member-brokers.ts` once after deploying
- [ ] Database migrations applied: `npm run migrate` (adds `auth_attempts`; the table is also created on first use)
- [ ] Every production origin listed: `NEXT_PUBLIC_SITE_URL` (www/apex twin added automatically) plus `PAYLOAD_CSRF_ORIGINS` for any other domain
- [x] Staff role changes are admin-only; suspended staff blocked at sign-in and sessions revoked (C-2)
- [x] Publishing and developer ownership enforced on the server (H-2)
- [x] Email-code attempts counted on the server; codes single-use; sends limited per address (M-1)
- [x] Sign-up `profile` uses an allowlist (M-2)
- [x] `csrf` set; auth cookies marked `Secure` over HTTPS (M-4)
- [x] Security headers: frame-ancestors / X-Frame-Options, nosniff, HSTS, Referrer-Policy, Permissions-Policy (M-5)
- [ ] Full CSP with `script-src` (nonces), rolled out in report-only mode first
- [x] Rate limits on public forms and uploads (H-1, M-1, L-3)
- [ ] Database TLS verifies the certificate: set `DATABASE_SSL_CA` (or `DATABASE_SSL_CA_FILE`) in production (L-4)
- [x] No fallback for `PAYLOAD_SECRET` (L-7)
- [ ] `REVALIDATE_SECRET` set only if `/api/revalidate` is used (it is disabled otherwise)
- [ ] `next` and Payload patched; no high or critical runtime advisories
- [ ] Stripe in live mode with webhook secret set; `NEXT_PUBLIC_STRIPE_DEMO_PRICES` unset

## 7. Verdict

**At audit time: NOT SAFE FOR PRODUCTION.** C-1 and H-1 leaked member and credential data to anyone without signing in, and C-2 allowed staff privilege escalation.

**After the remediation in §8–§10: ACCEPTABLE WITH MINOR SECURITY IMPROVEMENTS, subject to staging verification.** All Critical, High, Medium and Low findings are fixed in code and covered by unit tests. The fixes have not yet been exercised against a running server. Before launch:
1. Apply the migration and run the broker mirror re-sync.
2. Set `PAYLOAD_CSRF_ORIGINS` if the site is served from any domain other than `NEXT_PUBLIC_SITE_URL` and its www/apex twin.
3. Set `DATABASE_SSL_CA` so the database certificate is verified.
4. Run the staging checks in §8–§10.
5. Remaining: the Info items (above all, patching `next` and Payload, I-1) and the full script CSP.

---

## 8. Remediation log (2026-12-27)

All changes were verified with `tsc --noEmit` (clean), ESLint on the changed files (clean) and the full test suite: **170/170 passing**, including 9 new tests in `tests/access-control.test.ts` and `tests/member-properties.test.ts`.

| ID | Change | Files |
|---|---|---|
| C-1 | `brokers.appData` is readable only by active staff (field-level access). The mirror no longer copies `credentials`, `billing`, `pendingUpgrade`, `credentialReview`, `googleSubject`, `authProvider`, `passwordSet`, `emailVerified*`, `promotion`, `controlRole`, trial fields, `agencyBrokerOnboarding`, `notifications` or `prefs` (`publicProfileMirror`). The re-sync script now covers every member, so existing rows can be rewritten. | `src/collections/Brokers.ts`, `src/lib/server/member-brokers.ts`, `scripts/sync-member-brokers.ts` |
| C-2 | `users`: only an active admin may list, create or delete staff, or change `role`, `isSuspended` or `mustChangePassword` (field access). Other staff read and update only themselves. `beforeLogin` rejects suspended staff, and `afterRead` empties their sessions so existing tokens stop working. Admin-panel access requires an active staff account. Control Room suspension now clears staff sessions too. REST writes on Agencies, Brokers, Properties, Media, Enquiries and AmenityDefinitions are limited to active admins and subadmins (verifiers and suspended staff refused); Enquiries read is limited to active staff. | `src/collections/Users.ts`, `src/lib/staffAccess.ts` (new), the six collections, `src/lib/server/activeInventory.ts`, `src/lib/server/admin.ts` |
| H-1 | Media read hides `registration-evidence/*` from non-staff. `/api/register-media` requires a signed-in, active member and has a per-member rate limit (10 per 10 minutes). It checks magic bytes (PDF, JPEG, PNG), stores the object under a random UUID name so the URL cannot be guessed, and returns the original name for display only. | `src/collections/Media.ts`, `src/app/api/register-media/route.ts`, `src/lib/mediaPrefixes.ts` (new) |
| H-2 | `syncMemberProperties` takes a `publisher` built from the member's agency-merged view, the same view the workspace UI uses. A listing moving into `published` is saved as `pending` unless the account is a verified broker, agency or developer. Newly published listings must fit the plan's `listings` limit (403 with a message otherwise). Only developers can set `ownerDeveloper` (forced to their own account) and `ownerDirect` / `claimable` / `claimPolicy`; for anyone else those fields keep their stored values. Already-published listings stay published when re-saved. | `src/lib/server/member-properties.ts`, `src/app/api/app-state/route.ts` |
| H-3 | Properties REST read: staff see all; members see published, visible listings plus their own; anonymous users see published, visible listings only. Suspended owners stay hidden. `permit.document` and `appData` are readable only by staff and the listing owner, and the owner check now also requires `collection === 'members'`. | `src/collections/Properties.ts` |

**Verification to repeat on staging**
- `curl '<site>/api/brokers?limit=5'` → no `appData` key.
- `curl '<site>/api/media?where[sourcePath][like]=registration-evidence'` → `totalDocs: 0`.
- `curl '<site>/api/properties?where[status][not_equals]=published'` → `totalDocs: 0`.
- `POST /api/register-media` without a session → 401.
- As a verifier: `PATCH /api/users/<own id> {"role":"admin"}` → error and role unchanged.
- As a suspended staff account: `POST /api/users/login` → 403.
- As a buyer: `PUT /api/app-state` with a `published` listing → stored as `pending`.

**Residual risk and follow-ups**
- **Public bucket:** registration documents remain in the public S3 bucket. Their URLs are now unguessable and no longer listable, but anyone who has a URL can open it. Files uploaded before this fix keep their original (guessable) object names. Move private documents to a private bucket served through signed URLs.
- **Rate limit:** the upload rate limit is in-memory per server instance, a brake rather than a hard quota.
- **Remaining findings:** the Medium findings are now fixed (see §9). Low and Info findings remain open.

---

## 9. Remediation log, Medium findings (2026-12-27)

All changes were verified with `tsc --noEmit` (clean), ESLint on the changed files (clean) and the full test suite: **174/174 passing**, including 4 new tests in `tests/medium-findings.test.ts`. The M-1 test runs the counter SQL against an in-memory Postgres (PGlite).

| ID | Change | Files |
|---|---|---|
| M-1 | Wrong guesses are counted per issued code in a new `auth_attempts` table, not in the cookie. A replayed cookie no longer resets the count: 5 wrong guesses lock the code, and the lock is enforced before the code is even compared. A correct code is marked spent, so each code works once. Codes sent per email address are limited to 5 per 15 minutes; sign-up and confirmation share the limit and return 429 when it is exceeded. The table is created by migration `20261227_000000_auth_attempts` and also lazily on first use, so sign-up keeps working before the migration runs. New tables get RLS from the existing event trigger. | `src/lib/server/authAttempts.ts` (new), `src/lib/server/pendingRegistration.ts`, `src/lib/server/emailVerification.ts`, `src/migrations/20261227_000000_auth_attempts.ts` (new), `src/migrations/index.ts` |
| M-2 | `signupProfile` builds a new account's profile on the server. It takes `legalName` from the validated name, sets `credentials: {}` and `trial: false`, and keeps only the `notifications`, `privacy` and `prefs` groups with plain boolean or short string values. All other keys are dropped, including trial, billing, `pendingUpgrade`, promotion, review, `controlRole`, sign-in identity, `emailVerified`, agency and onboarding. The allowlist is applied when sign-up starts and again when it completes, which covers sign-ups started before the fix. | `src/lib/server/signupProfile.ts` (new), `src/lib/server/pendingRegistration.ts` |
| M-3 | `waitlist-signups`: read is limited to active staff, update and delete to admins and subadmins, and REST `create` is closed (`/api/waitlist` and the Server Action keep working through `overrideAccess`). | `src/collections/WaitlistSignups.ts` |
| M-4 | Payload `csrf` lists the site's own origins (`trustedOrigins()`): `NEXT_PUBLIC_SITE_URL` and its www/apex twin, the Vercel deployment, branch and production URLs, `PAYLOAD_CSRF_ORIGINS`, and localhost in development only. The auth cookie is ignored on requests from any other Origin. The `members` and `users` auth cookies are `Secure` whenever the site runs on HTTPS or Vercel, with `SameSite=Lax`; the custom login and Google callback cookies inherit this. | `src/lib/trustedOrigins.ts` (new), `payload.config.ts`, `src/collections/Members.ts`, `src/collections/Users.ts`, `env.example` |
| M-5 | Every response carries `Content-Security-Policy: frame-ancestors 'self'; base-uri 'self'; object-src 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security: max-age=63072000`, `Permissions-Policy` (camera for the site only, because the reflective card uses it; payment for the site and Stripe; microphone and geolocation off) and `Cross-Origin-Opener-Policy: same-origin-allow-popups`. Every page except `/embed/*` also gets `X-Frame-Options: SAMEORIGIN`. `/embed/*` keeps `frame-ancestors *` so partner sites can still frame the enquiry form. Which header reaches which path was checked with Next's own route matcher. | `next.config.mjs` |

**Behaviour changes to know about**
- **M-4:** a page that reads the session while the server renders it treats the visitor as signed out on the first load after arriving from another site, for example from an email link. This affects Payload `/admin` and `/my-agencies`. It's how Payload's CSRF check works for requests without an Origin header. The rest of the workspace loads the session with same-origin requests and is unaffected.
- **M-4:** requests from an origin missing from the list lose their session. Add every production domain to `PAYLOAD_CSRF_ORIGINS`.
- **M-1:** a confirmation code can no longer be re-entered after it has been used successfully. If account creation fails after a correct code (rare server error), the person requests a new code.

**Verification to repeat on staging**
- Replay one pending sign-up cookie with 6 wrong codes → the 6th answer is "Too many attempts", and even the right code is refused afterwards.
- Request a 6th code for one address within 15 minutes → 429.
- Start sign-up with `profile: { billing: {...}, trial: true }` → the new member's profile contains neither.
- As a buyer: `GET /api/waitlist-signups` → no documents.
- `fetch('<site>/api/app-session', { credentials: 'include' })` from another origin → `user: null`.
- Session cookies show the `Secure` flag.
- `curl -I '<site>/'` → the headers above. `curl -I '<site>/embed/enquiry/…'` → `frame-ancestors *` and no `X-Frame-Options`.

**Residual risk and follow-ups**
- **M-5:** the CSP does not yet restrict scripts. A `script-src` with nonces, set in middleware, should be rolled out in report-only mode first because Next, Payload admin and Stripe all need allowances.
- **M-1:** the per-IP sign-up rate limit is not added; the per-address limit covers email bombing. Email-availability checks are rate limited per IP since L-2 (§10).

---

## 10. Remediation log, Low findings (2026-12-27)

All changes were verified with `tsc --noEmit` (clean), ESLint on the changed files (clean) and the full test suite: **180/180 passing**, including 6 new tests in `tests/low-findings.test.ts`. Two existing test fakes in `tests/server-mutations.test.mjs` gained a `text()` method because the workspace save route now reads the raw body. `pinnedFetch` was also smoke-tested against public sites (plain, gzip-compressed and redirecting responses).

| ID | Change | Files |
|---|---|---|
| L-1 | New `pinnedFetch`: user-supplied URLs are fetched over Node `http`/`https` with a `lookup` hook, so the public-address check runs on the exact address each socket connects to. This closes the DNS-rebinding window between checking a name and connecting. Literal IPs, credentials in URLs and `localhost` / `.local` / `.internal` names are refused up front. Compressed responses are decoded as `fetch` does, and redirects are still checked hop by hop by the callers. One shared `isPrivateAddress` now covers CGNAT `100.64/10`, `198.18/15`, `192.0.0/24`, IPv4-mapped and -compatible IPv6 (dotted and hex), NAT64 (embedded address checked; local-use /48 refused), 6to4, Teredo, documentation, ULA, link-local, site-local, multicast and zone IDs. Both the profile-website reader and the listing-photo fetcher use it. | `src/lib/server/safeFetch.ts` (new), `src/lib/server/profileAutofill/website.ts`, `src/lib/listingImagesServer.ts` |
| L-2 | Member login gives the same answer ("The email or password you entered is incorrect.") whether or not the account exists. For unknown accounts it runs a password-hash computation with Payload's current settings, so the response takes roughly the same time. "Inactive" is reported only after the password matched (Payload runs `beforeLogin` after the password check). The Control Room login no longer reveals suspended addresses before the password check. Email-availability checks (sign-up, professional sign-up) are limited to 30 per IP per 15 minutes. | `src/lib/server/auth.ts`, `src/lib/server/admin.ts`, `src/lib/server/rateLimit.ts` (new) |
| L-3 | A shared, Postgres-backed rate limiter (`auth_attempts` table, holds across serverless instances) applies to public enquiries (10 per IP per 10 minutes; route and Server Action) and waitlist sign-ups (10 per IP per 10 minutes; route and Server Action). If the store fails, requests are allowed rather than the feature going down. Enquiry fields are bounded (name 120, email 200 and format-checked, message 5000, phone 40, property title 300, date 80, referer 500), as are waitlist name and phone. Workspace saves (`PUT /api/app-state`) over 6 MB are refused with 413. | `src/lib/server/rateLimit.ts` (new), `src/lib/server/enquiries.ts`, `src/lib/server/waitlist.ts`, `src/app/actions.ts`, `src/app/api/waitlist/route.ts`, `src/app/api/app-state/route.ts` |
| L-4 | `databaseSsl()`: with `DATABASE_SSL_CA` (PEM) or `DATABASE_SSL_CA_FILE` set, the Postgres server certificate is verified (`rejectUnauthorized: true`). Without it the connection stays encrypted but unverified, as before, and production logs one warning. The maintenance scripts honour the same variable. | `src/lib/databaseSsl.ts` (new), `payload.config.ts`, `scripts/sync-property-media.ts`, `scripts/drop-all.mjs`, `scripts/mark-migration.mjs`, `env.example` |
| L-5 | `/api/revalidate` takes its own `REVALIDATE_SECRET`, sent as `Authorization: Bearer`, never in the URL. The route is disabled when the variable is unset; nothing in the app calls it. Tags are validated. The `CRON_SECRET` checks in `/api/seo-agent/run` and `/api/search-terms/sync` are now constant-time (`secretMatches` hashes both sides, so length is not leaked either). | `src/lib/server/secrets.ts` (new), `src/app/api/revalidate/route.ts`, `src/app/api/seo-agent/run/route.ts`, `src/app/api/search-terms/sync/route.ts`, `env.example` |
| L-6 | `ownSubscription()` acts on a Stripe subscription only when its metadata `memberId` matches the member. It is used by plan changes, trial cancellation and moving the trial end at approval (the Control Room card summary already checked this). | `src/lib/server/stripe.ts`, `src/lib/server/professionalCheckout.ts`, `src/lib/server/trial.ts` |
| L-7 | The hard-coded fallbacks (`'emirate08-pro-signup'`, `'emirate08-google-oauth'`, `'emirate08-email-code'`, `'emirate08-pending-signup'`) are removed; `payloadSecret()` throws if `PAYLOAD_SECRET` is missing. When the secret is set, every derived value is unchanged, so existing cookies and Google-derived passwords keep working. | `src/lib/server/secrets.ts` (new), `src/lib/server/proSignup.ts`, `src/lib/server/emailVerification.ts`, `src/lib/server/pendingRegistration.ts` |

**Behaviour changes to know about**
- **L-2:** a login with an unknown mobile number or email now shows the generic "incorrect" message instead of "We could not find an account".
- **L-5:** scripts that called `/api/revalidate?secret=…` must switch to the `Authorization: Bearer <REVALIDATE_SECRET>` header (none were found in the repository).
- **L-6:** a subscription created by hand in the Stripe dashboard without `memberId` metadata can no longer be changed or cancelled from the workspace. Add the metadata in Stripe, or handle it from the dashboard.

**Verification to repeat on staging**
- Log in with an unknown email and with a known email plus a wrong password → identical message, similar response time.
- Send an 11th enquiry from one IP within 10 minutes → 429.
- Profile autofill with a URL whose host resolves to `127.0.0.1` or `169.254.169.254` → "not publicly reachable".
- With `DATABASE_SSL_CA` set, the app connects; with a wrong CA it refuses to connect.
- `POST /api/revalidate?secret=<PAYLOAD_SECRET>` → 401 or 503.

**Residual risk**
- **L-2:** sign-up has to tell people an address is already registered. That check is now rate limited but cannot be removed without changing the sign-up flow.
- **L-3:** the 6 MB workspace cap sits above Vercel's own 4.5 MB request limit, so on Vercel the platform limit is the effective one.
- **L-4:** verification stays off until the CA is configured.

