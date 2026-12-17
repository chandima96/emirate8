# Emirate08 — Manual Test Cases (by User Type)

Manual functional and UI/UX test cases for the Emirate08 Dubai real estate portal, professional workspace and Control Room.

## How to use this document

- Each case has an **ID**, **Scenario**, **Steps**, **Expected result**, **Priority** (P1 = blocker / core flow, P2 = important, P3 = polish) and a **Result** column to fill in (`Pass` / `Fail` / `Blocked` + bug ID).
- Run section 0 (Global UI/UX) once per browser/device. Run sections 1–12 per user type.
- Unless stated otherwise, run each case on **Desktop (≥1280px)** and **Mobile (375px)**.
- When a case fails, record: URL, user type, browser/device, steps, screenshot, console error.

## Test environment checklist

| Item | Value / Notes |
| --- | --- |
| Base URL | `http://localhost:3000` (or staging URL) |
| Data | `npm run seed` executed (admin, plans, sample inventory) |
| Browsers | Chrome (latest), Safari (iOS), Firefox, Edge |
| Devices | Desktop 1440px, Laptop 1280px, Tablet 768px, Mobile 375px |
| Stripe | Test mode; card `4242 4242 4242 4242`, any future date, any CVC. Decline card `4000 0000 0000 0002` |
| Email | Inbox that receives OTP / invitation / reset emails (or mail log) |
| AI | Anthropic key configured (for autofill, SEO, translate tests) |

## User types covered

| # | User type | How to get one |
| --- | --- | --- |
| 0 | All users (global UI/UX) | — |
| 1 | Guest (not signed in) | Private/incognito window |
| 2 | Buyer / Tenant | Register → "Buyer or Tenant" |
| 3 | Owner (waitlist) | `/sell` waitlist form |
| 4 | Licensed Broker (independent) | Register → "Licensed Broker" |
| 5 | Agency Admin | Register → "Real Estate Agency" |
| 6 | Agency Manager | Invited by agency with role *Manager* |
| 7 | Agency Broker | Invited by agency with role *Broker* |
| 8 | Agency Viewer | Invited by agency with role *Viewer* (read-only) |
| 9 | Property Developer | Register → "Property Developer" |
| 10 | Control Room Admin | Seeded admin, `/control-room` |
| 11 | Control Room Verifier | Users collection role `verifier` |
| 12 | Payload CMS Admin | `/admin` |
| 13 | External API / Embed consumer | Feed API key, embed enquiry form |

---

## 0. Global UI/UX (all user types)

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| UX-001 | Header mega menu (desktop) | Hover / click **Buy**, **Rent**, **Sell**, **Find an Agent**, **For Professionals** | Each menu opens with its groups; links route to the correct pages (e.g. *Off-plan properties* → `/properties?purpose=sale&completion=offplan`) | P1 | |
| UX-002 | Mega menu keyboard | Tab to a menu, use Arrow keys, Enter, Esc | Menu opens/closes with keyboard; Esc closes and returns focus to trigger | P2 | |
| UX-003 | Mobile menu | At 375px open hamburger | Mega menu becomes an accordion; all links reachable; closing works | P1 | |
| UX-004 | Footer links | Click every footer link (Properties, Communities, Professionals, Company) | No broken links / 404s | P2 | |
| UX-005 | Responsive layout | Resize 1440 → 1024 → 768 → 375 on Home, Properties, Property page, Dashboard | No horizontal scroll, no overlapping text, images scale, buttons stay tappable (≥40px) | P1 | |
| UX-006 | Navigation progress | Click between pages | Top progress bar shows during navigation, page skeletons/loading states appear, no layout jump | P3 | |
| UX-007 | 404 page | Open `/does-not-exist`, `/property/invalid-slug`, `/brokers/invalid` | Friendly not-found page with way back home | P2 | |
| UX-008 | Legacy redirects | Open `/index.html`, `/agent.html`, `/property.html` | Redirect to new routes | P3 | |
| UX-009 | Toasts / feedback | Trigger any save action | Toast appears, readable, auto-dismisses, does not cover primary buttons on mobile | P2 | |
| UX-010 | Form validation style | Submit any form empty | Invalid fields highlighted in red, error text under field, focus moves to first error | P2 | |
| UX-011 | Accessibility – keyboard | Navigate Home, Login, Register, Property page only with Tab/Shift+Tab/Enter | All controls reachable, visible focus ring, logical order | P2 | |
| UX-012 | Accessibility – screen reader | Spot check with NVDA/VoiceOver | Buttons/icons have labels (e.g. "Next photo", "Close"), images have alt text | P3 | |
| UX-013 | Colour / typography consistency | Review pages vs design system | Brand colours, fonts (Instrument Sans, Inter Tight, Fraunces), max radius 6px, consistent buttons | P3 | |
| UX-014 | Page titles & meta | Check browser tab title on each page | Unique, descriptive title per page | P3 | |
| UX-015 | Images | Check Home, Properties, Property page | Images load (no broken icons), lazy-loading below fold, correct aspect ratio | P2 | |
| UX-016 | Browser back/forward | Navigate several pages and filters, press Back | Returns to previous state (filters in URL restored) | P2 | |
| UX-017 | Session persistence | Sign in, refresh, open new tab | Still signed in; role rail does not flash/jump | P1 | |
| UX-018 | Performance | Load Home and Property page on throttled 4G | First content < 3s, no long blank screens | P3 | |
| UX-019 | Embed mode | Open `/brokers/<slug>?embed=1` | Header/footer chrome hidden | P3 | |
| UX-020 | SEO files | Open `/robots.txt`, `/sitemap.xml`, `/llms.txt` | Valid content returned, no errors | P3 | |

---

## 1. Guest (not signed in)

### 1.1 Home page `/`

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| GST-001 | Home loads | Open `/` | Hero search, recently listed carousel, budget explorer, buy/rent/sell section, communities all render | P1 | |
| GST-002 | Hero search – Buy | Choose Buy, type "Dubai Marina", search | Goes to `/properties?purpose=sale&q=Dubai Marina` with matching results | P1 | |
| GST-003 | Hero search – Rent | Choose Rent, search | `purpose=rent` results only | P1 | |
| GST-004 | Recently listed carousel | Use next/prev arrows; swipe on mobile | Cards scroll smoothly; clicking a card opens property page | P2 | |
| GST-005 | Budget explorer | Pick a budget range | Shows properties/links within budget | P2 | |
| GST-006 | Communities | Click a community tile | Opens properties filtered by that community | P2 | |
| GST-007 | Left rail hidden | Check at ≥1024px | No left rail for guests (full-width layout) | P2 | |

### 1.2 Property search `/properties`

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| GST-010 | Purpose toggle | Switch Sale / Rent | Results and URL update | P1 | |
| GST-011 | Keyword search | Type community/building/keyword | Only matching listings shown | P1 | |
| GST-012 | Type filter | Choose e.g. Villa, Apartment, Office | Only that type shown | P1 | |
| GST-013 | Beds filter | Choose Studio, 1, 2, 3+ | Correct bedroom counts | P1 | |
| GST-014 | Completion filter | Choose Ready / Off-plan | Correct completion status | P1 | |
| GST-015 | Max price | Set a max price | No result above max | P1 | |
| GST-016 | Sort | Newest first, Most photos, Featured, price | Order changes correctly | P2 | |
| GST-017 | Combined filters in URL | Apply several filters, copy URL, open in new tab | Same filters and results restored | P2 | |
| GST-018 | No results | Search "zzzzzz" | Empty state "No properties match your search" with guidance | P2 | |
| GST-019 | Popular communities chips | Click a chip | Search updates | P3 | |
| GST-020 | Pagination | Move to page 2, back to 1 | Correct items, page number in URL, scroll to top | P2 | |
| GST-021 | Sample disclaimer | Check results | "Sample listings for demonstration" label visible | P3 | |
| GST-022 | Area landing pages | Open `/properties/dubai-marina` and `/properties/dubai-marina/<segment>` | SEO landing renders with intro, FAQ and filtered listings | P2 | |
| GST-023 | Mobile filters | At 375px open filters | Filters usable, do not overflow, apply/close works | P1 | |

### 1.3 Property detail `/property/[slug]`

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| GST-030 | Header & price | Open any property | Title, location, price (AED), key facts shown | P1 | |
| GST-031 | Gallery | Check 1 large + 4 small; click a photo | Featured photo first; fullscreen lightbox opens | P1 | |
| GST-032 | Lightbox navigation | Arrow keys, swipe on mobile, Esc | Photos change; Esc closes | P2 | |
| GST-033 | Media extras | Open listing with floor plan / video / tour / brochure | Each opens correctly; hidden when not available | P2 | |
| GST-034 | Description "Read more" | Click Read more / less | Text expands/collapses | P3 | |
| GST-035 | Characteristics, features, details | Review sections | Values correct and grouped; no "undefined"/empty labels | P2 | |
| GST-036 | Payment plan (off-plan) | Open off-plan listing | Payment plan milestones total 100% | P2 | |
| GST-037 | Map & community insights | Zoom/pan map, toggle nearby categories | Map interactive; insights visible | P3 | |
| GST-038 | Mortgage calculator | Change price, down payment, rate, term | Monthly payment recalculates correctly | P2 | |
| GST-039 | Purchase costs calculator | Change inputs | DLD fee, agency fee etc. update | P2 | |
| GST-040 | Rent affordability calculator | Enter income | Affordable rent updates | P3 | |
| GST-041 | Payment plan calculator | Off-plan listing, change price | Milestone amounts update | P3 | |
| GST-042 | Contact sidebar | Click Call, Email, WhatsApp | Opens tel:, mailto:, wa.me links with property reference | P1 | |
| GST-043 | Send enquiry as guest | Fill enquiry form (name, email, phone, message), submit | Success message; enquiry appears in broker's `/enquiries` | P1 | |
| GST-044 | Enquiry validation | Submit empty / invalid email / invalid phone | Field errors; not submitted | P1 | |
| GST-045 | Request a viewing | Choose date & time, submit | Saved as "Viewing request" in broker inbox | P1 | |
| GST-046 | Save (heart) as guest | Click save | Prompted to sign in OR saved locally (verify intended behaviour) | P2 | |
| GST-047 | Share | Click Share | Native share sheet (mobile) or copy link toast | P3 | |
| GST-048 | Listed by | Click broker name | Opens `/brokers/[slug]` | P2 | |
| GST-049 | Similar properties | Click a similar card | Opens that property | P3 | |
| GST-050 | Mobile CTA bar | At 375px scroll page | Sticky contact bar visible and functional | P1 | |
| GST-051 | Developer owner card | Open developer-owned listing | "Sign in to request representation" shown for guests | P3 | |
| GST-052 | Unpublished listing | Open URL of a draft/archived listing | Not visible to public (404 or notice) | P1 | |

### 1.4 Agents, agencies, developers

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| GST-060 | Agent directory | Open `/agents` | List of brokers with cards, verified badges only where verified | P1 | |
| GST-061 | Search agents | Search by name / location | Filtered results | P2 | |
| GST-062 | Agencies view | Open `/agents?view=agencies` | Agency list; sample agencies labelled "Sample agency" | P2 | |
| GST-063 | Agents by area | Open `/agents/dubai-marina` | Brokers for that area | P3 | |
| GST-064 | Broker portfolio | Open `/brokers/omar-haddad` | Profile, contact buttons, listings, about, credentials | P1 | |
| GST-065 | Contact broker | Use contact buttons on portfolio | Call/WhatsApp/email work; enquiry form submits | P1 | |
| GST-066 | Agency profile | Open `/agencies/[id]` | Agency info and team/listings | P2 | |
| GST-067 | Developers list & profile | Open `/developers`, then a developer | Developer info, projects, listings | P2 | |

### 1.5 Content & misc pages

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| GST-070 | Sell page | Open `/sell`, click "Selling guide" (`/sell#guide`) | Page scrolls to guide; owner waitlist form visible | P2 | |
| GST-071 | Help & contact | Open `/help`, submit contact form (name, email, topic, message) | Success message; invalid email rejected | P2 | |
| GST-072 | For professionals | Open `/for-professionals`, click "Create an agent account" | Goes to `/register?type=broker` (skips type step) | P2 | |
| GST-073 | Platform page | Open `/platform` | GSAP animations, map and workspace preview render smoothly, no jank | P3 | |
| GST-074 | Terms & Privacy | Open `/terms`, `/privacy` | Content renders; image credits table present on Terms | P3 | |
| GST-075 | Offer page | Open `/offer/<valid code>` | Offer details, eligible plans, "Pricing confirmed at sign-up" | P2 | |
| GST-076 | Invalid offer code | Open `/offer/INVALID` | Clear "not valid / expired" message | P2 | |
| GST-077 | Workspace route guard | Open `/dashboard`, `/listings`, `/account` | Redirect to `/unauthorized?next=…` with sign-in link | P1 | |
| GST-078 | Control room guard | Open `/control-room` | Redirect to login / denied | P1 | |
| GST-079 | Saved page as guest | Open `/saved` | Empty states or sign-in prompt shown correctly | P3 | |

### 1.6 Authentication (as guest)

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| AUTH-001 | Login success | `/login`, valid email + password | Signed in, redirected to role home (broker → `/dashboard`, agency → `/agency-dashboard`, developer → `/developer-dashboard`, buyer → portal) | P1 | |
| AUTH-002 | Login wrong password | Wrong password | Generic error, no account enumeration | P1 | |
| AUTH-003 | Login empty / invalid email | Submit empty / "abc" | Field validation errors | P2 | |
| AUTH-004 | Remember me | Tick "Remember me", sign in, close & reopen browser | Still signed in | P2 | |
| AUTH-005 | `next` redirect | Open `/listings` as guest → sign in from unauthorized page | Returned to `/listings` after login | P2 | |
| AUTH-006 | Google sign-in | Click Google button | OAuth flow completes; signed in or account created | P2 | |
| AUTH-007 | Forgot password | `/forgot-password`, enter email, receive code, set new password | "You can now sign in with your new password"; old password fails, new works | P1 | |
| AUTH-008 | Reset password rules | New password without upper/lower/number or < 8 chars | Rejected with rule hint | P2 | |
| AUTH-009 | Invalid/expired reset code | Enter wrong code | Error shown, password not changed | P2 | |
| AUTH-010 | Sign out | Account menu → Sign out | "You've been signed out" toast; workspace routes guarded again | P1 | |
| AUTH-011 | Brute force | 10+ wrong logins | Rate-limit or lockout message (verify) | P3 | |

---

## 2. Buyer / Tenant

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| BUY-001 | Register buyer | `/register` → "Buyer or Tenant" → details → terms & privacy → continue | 6-digit OTP sent to email | P1 | |
| BUY-002 | OTP verification | Enter correct code | Account created & signed in, returned to site | P1 | |
| BUY-003 | Wrong / expired OTP | Enter wrong code; resend | Error; resend sends new code; old code rejected | P1 | |
| BUY-004 | OTP UX | Paste 6 digits, backspace between boxes | Paste fills all boxes; keyboard moves focus correctly | P3 | |
| BUY-005 | Duplicate email | Register with existing email | Clear error, no duplicate account | P1 | |
| BUY-006 | Terms required | Untick terms/privacy | Cannot continue, error shown | P2 | |
| BUY-007 | Buyer left rail | At ≥1024px | Rail shows Search · Saved · Recent · Enquiries | P2 | |
| BUY-008 | Save property | Click heart on card and property page | Heart fills; property appears in `/saved` | P1 | |
| BUY-009 | Unsave | Click heart again | Removed from `/saved` | P1 | |
| BUY-010 | Recently viewed | View 3 properties, open `/saved#recent` | Viewed items listed, most recent first | P2 | |
| BUY-011 | My enquiries | Send enquiry, open `/saved#enquiries` | Enquiry listed with property and date | P2 | |
| BUY-012 | Enquiry prefilled | Open enquiry form while signed in | Name/email pre-filled | P3 | |
| BUY-013 | Empty states | New account, open saved tabs | "No saved properties yet", "Nothing viewed yet", "No enquiries yet" | P3 | |
| BUY-014 | Workspace guard | Open `/dashboard`, `/listings` | Redirect to `/saved?workspace=brokers` with explanation | P1 | |
| BUY-015 | Upgrade to professional | Open `/register?type=broker` while signed in as buyer | Continues professional sign-up (upgrade) flow | P2 | |
| BUY-016 | Account settings | Change name/phone, change password | Saved; new password works | P2 | |
| BUY-017 | Delete account | Account → Delete, type DELETE | Account removed, signed out, cannot log in | P1 | |
| BUY-018 | Persist across devices | Save on desktop, sign in on mobile | Saved list identical (server-side) | P2 | |

---

## 3. Owner (waitlist)

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| OWN-001 | Join waitlist | `/sell` → enter email → submit | "You're on the list." confirmation | P1 | |
| OWN-002 | Invalid email | Enter "abc" | Validation error | P2 | |
| OWN-003 | Duplicate signup | Submit same email again | Handled gracefully (no error page) | P3 | |
| OWN-004 | Admin visibility | Check Payload `WaitlistSignups` | Entry stored with timestamp | P2 | |

---

## 4. Licensed Broker (independent)

### 4.1 Registration, plan & payment

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| BRK-001 | Register broker | `/register` → Licensed Broker → choose plan (Bronze/Silver/Gold) → accept terms → OTP | Account created; trial or checkout per plan setup | P1 | |
| BRK-002 | Step indicator | Move through steps, use Back | "Step X of N" updates; Back keeps entered data | P2 | |
| BRK-003 | Draft persistence | Fill step 1–2, refresh | Wizard resumes on same step with type/plan | P3 | |
| BRK-004 | Plan showcase | Reach plan step | Bronze/Silver/Gold with correct limits (25/100/300 listings, AI credits 1,000/3,000/8,000); Silver "Most popular" | P2 | |
| BRK-005 | Promo/offer code | Apply valid code; then invalid code | Valid: discount shown; invalid: "This offer code is not valid." | P2 | |
| BRK-006 | Stripe checkout success | Pay with 4242 card | Payment succeeds, returns to site, plan active | P1 | |
| BRK-007 | Stripe declined | Pay with decline card | Error shown in payment form; account not upgraded | P1 | |
| BRK-008 | Checkout cancelled | Cancel at payment | Returns to plan step with selection kept | P2 | |
| BRK-009 | `?type=broker&plan=broker-silver` link | Open link | Type and plan preselected | P3 | |

### 4.2 Workspace shell & dashboard

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| BRK-010 | Sidebar nav | Check sidebar | Broker Dashboard, My Agencies, My Listings, Enquiries, Profile, Account; Network section (Broker Network, Developers Network, Feed API, Subscription) | P1 | |
| BRK-011 | Mobile sidebar | At 375px open/close nav | Drawer opens, closes on link click and X button | P1 | |
| BRK-012 | Dashboard overview | Open `/dashboard` | Credentials, membership, portfolio status, KPIs, recent listings, recent activity | P1 | |
| BRK-013 | Trial checklist | New trial account | "Your free month" checklist (complete profile, publish 5 listings, follow 3 developers, send representation request, receive enquiry); items tick when done | P2 | |
| BRK-014 | Portfolio completion banner | Incomplete profile | Banner prompts to complete profile; disappears when complete | P3 | |
| BRK-015 | Notifications bell | Trigger an enquiry | Unread count increases; clicking opens correct item; marks read | P2 | |
| BRK-016 | Notifications page | Open `/notifications` | Full list, read/unread state, links work | P3 | |
| BRK-017 | "Add listing" button | Top bar | Opens `/listings/new` | P2 | |
| BRK-018 | Role-wrong routes | Open `/agency-dashboard`, `/agency-team` | Redirect to `/dashboard` | P2 | |
| BRK-019 | Unverified credentials | Before verification approved | Status "Not verified yet"/"Awaiting verification"; restricted actions explained | P1 | |
| BRK-020 | Verification needs correction | Admin rejects with reason | Broker sees "Verification needs correction" + reason; can resubmit | P1 | |

### 4.3 Listings management `/listings`

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| BRK-030 | Listings list | Open `/listings` | Table/cards with Property, Type, Price, Status, Visibility, Updated, Actions | P1 | |
| BRK-031 | Purpose tabs | All / Sale / Rent / Off-plan | Correct filtering | P2 | |
| BRK-032 | Status filter | Draft, Awaiting verification, Published, Unpublished, Sold/Rented, Archived | Correct filtering | P2 | |
| BRK-033 | Search | Search by title, area, permit no. | Matching rows | P2 | |
| BRK-034 | Empty state | New account | "No listings yet" with create CTA | P3 | |
| BRK-035 | Actions menu | Open ⋯ menu | Edit, Preview, Details, View public page, Publish/Unpublish, Duplicate as draft, Archive, Delete | P1 | |
| BRK-036 | Publish (verified) | Publish complete listing | Status Published; visible on portal search | P1 | |
| BRK-037 | Publish (unverified) | Publish while unverified | Status "Pending review"/Awaiting verification; not public | P1 | |
| BRK-038 | Unpublish | Unpublish published listing | Removed from portal | P1 | |
| BRK-039 | Mark sold / rented | Mark status | Status updated; portal shows sold/rented or hides (verify) | P2 | |
| BRK-040 | Duplicate as draft | Duplicate | New draft copy with same data | P2 | |
| BRK-041 | Archive | Archive | Moves to Archived; not public | P2 | |
| BRK-042 | Delete | Delete → confirm | "Listing deleted." toast; gone from list and portal | P1 | |
| BRK-043 | Plan listing limit | Publish more than plan limit (e.g. Bronze 25) | Blocked with upgrade message | P1 | |
| BRK-044 | Listing detail | Open `/listings/[id]` | Search card, portfolio card previews, publishing checklist, status actions | P2 | |

### 4.4 Listing editor `/listings/new`, `/listings/[id]/edit?step=N`

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| BRK-050 | Step 1 Classification | Choose Ready/Off-plan, Sale/Rent, category, type | Off-plan forces Sale; type list depends on category | P1 | |
| BRK-051 | Step 2 Location (ready) | Community, building, unit no. | Saved; required fields validated | P1 | |
| BRK-052 | Step 2 Development (off-plan) | Project, developer, status, launch, handover, registration ref | Saved; dates validated | P1 | |
| BRK-053 | Step 3 Details | Title, summary, description (counters), beds, baths, area, parking, furnishing, etc. | Character counters update; numeric fields reject letters | P1 | |
| BRK-054 | Step 4 Price – rent | Rent amount, frequency, deposit | Saved correctly | P1 | |
| BRK-055 | Step 4 Payment plan | Add, edit, reorder, remove milestones; apply template | Total must equal 100%; error when not | P1 | |
| BRK-056 | Step 5 Marketing | Pick up to 5 highlights, add custom; search amenities | 6th highlight blocked; amenity search works | P2 | |
| BRK-057 | Step 6 Photos upload | Multi-upload images (JPG/PNG/WebP) | Thumbnails appear; progress shown | P1 | |
| BRK-058 | Photo reorder | Drag & drop and keyboard reorder | Order persists after save | P2 | |
| BRK-059 | Featured photo | "Set as Featured Photo" | Shows first on property page and cards | P2 | |
| BRK-060 | Photo caption/replace/remove | Edit caption, replace, remove | Changes saved | P2 | |
| BRK-061 | Invalid file | Upload PDF as photo / very large file | Rejected with clear message | P2 | |
| BRK-062 | Floor plans, brochure, master plan, video/tour URLs | Add each | Saved; appear on property page | P2 | |
| BRK-063 | Step 7 Permit & display | Permit no., contact preference, visibility, feature on portfolio, authorisation | Permit required for publish; authorisation checkbox enforced | P1 | |
| BRK-064 | Step 8 Review | Open review | Readiness checklist; "Fix" links jump to correct step | P1 | |
| BRK-065 | Preview modal | Click Preview Listing | Two tabs (Property card / Full page), Desktop/Mobile viewport, shows unsaved changes | P2 | |
| BRK-066 | Autosave / draft | Edit, navigate away, return | Changes kept as draft | P1 | |
| BRK-067 | Step URL | Open `/listings/[id]/edit?step=4` | Opens on step 4 | P3 | |
| BRK-068 | AI autofill from text | Paste listing text → autofill | Fields filled; "AI-Filled" markers; credits deducted | P2 | |
| BRK-069 | AI autofill from image | Upload photo of brochure → autofill | Fields extracted; can undo | P3 | |
| BRK-070 | AI photo suggestions | Run AI photo suggestions | Suggested order/captions shown, applied on accept | P3 | |
| BRK-071 | SEO assistant | Generate SEO title/description | Generated within length limits; editable | P3 | |
| BRK-072 | Translate listing | Translate (e.g. Arabic) | Translated text saved; RTL displays correctly | P3 | |
| BRK-073 | AI credits exhausted | Use AI with 0 credits | "No AI credits left this month" + Upgrade link; no charge | P2 | |
| BRK-074 | Unsaved changes warning | Edit and close tab | Browser/leave warning or autosave (verify) | P3 | |

### 4.5 Enquiries `/enquiries`

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| BRK-080 | Inbox list | Open `/enquiries` | Messages and viewing requests from buyers/tenants | P1 | |
| BRK-081 | Filter | Filter by type / status (New, In progress, Replied) | Correct items | P2 | |
| BRK-082 | Open enquiry | Click enquiry | Contact details, property, message, preferred contact | P1 | |
| BRK-083 | Reply via email | Click reply | Email client opens; marked "Replied"; toast | P2 | |
| BRK-084 | Copy reply | Copy reply text | "Reply copied" toast | P3 | |
| BRK-085 | Status change | Change status | Persists after refresh | P2 | |
| BRK-086 | Privacy | Enquiry for another broker's listing | Not visible in this broker's inbox | P1 | |

### 4.6 Public profile `/profile`

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| BRK-090 | Edit profile | Edit name, photo, bio, languages, areas, contact | "All changes saved" draft indicator | P1 | |
| BRK-091 | Preview draft | Preview desktop & mobile / `/brokers/me?preview=draft` | Shows unpublished changes | P2 | |
| BRK-092 | Publish changes | Publish | Public `/brokers/[slug]` shows changes | P1 | |
| BRK-093 | Profile photo | Upload headshot, crop | Displays on profile and cards | P2 | |
| BRK-094 | Credentials & certifications | Add credential (name, issuer, dates, document) | Saved; expired shown correctly | P2 | |
| BRK-095 | Achievements / case studies | Add/edit/remove | Shown on public profile | P3 | |
| BRK-096 | Featured listings | Mark up to 3 as primary for hero | 4th blocked; order respected | P3 | |
| BRK-097 | Contact visibility | Set "Enquiry form only" | Phone/email hidden on public page | P2 | |
| BRK-098 | Profile AI autofill | Autofill from website URL | Fields suggested, "Keep mine / Use this" works | P3 | |
| BRK-099 | Profile SEO | Generate profile SEO | SEO text saved | P3 | |
| BRK-100 | Slug | Change name | Slug unique; old URL handled | P3 | |

### 4.7 Account `/account`

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| BRK-110 | Personal info | Edit legal name, phone, mobile | Saved, shown after refresh | P1 | |
| BRK-111 | Professional credentials | Enter RERA BRN, card expiry, upload RERA card | Submitted for verification; status shown in progress tracker | P1 | |
| BRK-112 | Change email | Change email (requires password) | Verification required; login with new email | P1 | |
| BRK-113 | Change password | Current + new + confirm | Wrong current rejected; mismatch rejected; success works | P1 | |
| BRK-114 | Preferences | Currency (AED only / AED+USD), area unit (sq ft / sq m), language | Property pages show USD equivalent / chosen units | P2 | |
| BRK-115 | Listing defaults | Commission, basis, paid by, deposit %, contact hours | Applied to new listings | P3 | |
| BRK-116 | Notification preferences | Toggle | Saved | P3 | |
| BRK-117 | Privacy toggles | Toggle | Saved; public profile reflects | P3 | |
| BRK-118 | Download my data | Click | Data file downloads | P3 | |
| BRK-119 | Deactivate account | Deactivate | Account inactive, profile hidden | P2 | |
| BRK-120 | Delete account | Type DELETE to confirm | Wrong text blocks; correct deletes, signs out, listings removed | P1 | |
| BRK-121 | Billing history | View | Invoices listed or "No invoices yet" | P3 | |

### 4.8 Subscription `/subscription`

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| BRK-130 | Current plan | Open | Plan, status, usage (listings, AI credits), trial end date | P1 | |
| BRK-131 | Plan comparison | View table | Features grouped (Profile, Support), limits correct | P2 | |
| BRK-132 | Upgrade | Bronze → Silver via Stripe | Plan updated, limits increased | P1 | |
| BRK-133 | Downgrade over limit | Downgrade with more listings than new limit | "Unpublish some listings first" message | P2 | |
| BRK-134 | Cancel trial | Cancel during trial | "Trial cancelled… access continues until trial end" | P2 | |
| BRK-135 | Billing disabled | No Stripe config | "Billing is not enabled." message, no crash | P3 | |

### 4.9 Networks & Feed API

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| BRK-140 | Broker Network | Open `/network` | Other brokers' properties with filters (purpose, emirate, area, type, beds, completion, price, sort) | P2 | |
| BRK-141 | Network search | Search title/area/broker/agency | Matching results; empty state otherwise | P2 | |
| BRK-142 | Network detail | Open `/network/[id]` | Photos (next/prev), facts, permit, listing broker, similar | P2 | |
| BRK-143 | Developers Network | Open `/developer-network` | Available developers and developer properties | P2 | |
| BRK-144 | Follow developer | Follow beyond plan limit (Bronze 3) | Allowed up to limit, then blocked with upgrade message | P2 | |
| BRK-145 | Representation request | Request to represent a developer property | Request "Pending"; developer sees it; monthly limit enforced | P1 | |
| BRK-146 | Withdraw request | Withdraw pending request | Status "Withdrawn" | P3 | |
| BRK-147 | Approved representation | After developer approves | Broker can list/represent property; appears on property page | P1 | |
| BRK-148 | Feed API key | `/selected` → generate key | Key shown once/copyable; "Copied to clipboard" | P2 | |
| BRK-149 | Customize feed | Select properties, filters, auto-include new listings | Feed contents update; "In your feed" count | P2 | |
| BRK-150 | Feed tester | Test endpoint in UI | Response JSON shown; matches selection | P3 | |
| BRK-151 | Revoke key | Revoke | "API key revoked."; old key returns 401 | P2 | |
| BRK-152 | My Agencies | Open `/my-agencies` | Agencies the broker belongs to and assigned properties, or empty state | P3 | |

---

## 5. Agency Admin

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| AGA-001 | Register agency | `/register` → Real Estate Agency → plan → pay/trial → OTP | Agency account created; lands on `/agency-dashboard` | P1 | |
| AGA-002 | Sidebar | Check nav | Agency Dashboard, Portfolio, Team, Developers Network, Properties, Enquiries, Feed API, Account | P1 | |
| AGA-003 | Route redirect | Open `/dashboard` | Redirects to `/agency-dashboard` | P2 | |
| AGA-004 | Dashboard | Open `/agency-dashboard` | Agency portfolio, team, pending invitations, recent properties, notifications | P1 | |
| AGA-005 | Agency credentials | Account → ORN, trade licence, legal name, address, number of agents | Saved and submitted for verification | P1 | |
| AGA-006 | Invite broker | Team → Invite by email (name, email, role Broker) | Invitation pending; email received | P1 | |
| AGA-007 | Invite manager / viewer | Invite with role Manager / Viewer | Correct role on acceptance | P1 | |
| AGA-008 | Invite validation | Invalid email / duplicate invite | Errors shown | P2 | |
| AGA-009 | Seat limit | Invite beyond plan seats (Bronze 3) | Blocked with upgrade message | P1 | |
| AGA-010 | Cancel invitation | Cancel pending invite | Status cancelled; link no longer works | P2 | |
| AGA-011 | Add existing broker | Search broker by name → invite | Broker receives invitation; "No brokers found" for unknown names | P2 | |
| AGA-012 | Remove team member | Remove → confirm | Member removed (or account deleted for agency-created seats), toast shown | P1 | |
| AGA-013 | Broker verification | Review broker's RERA card from team | Approve / request changes; broker sees "Changes requested" | P2 | |
| AGA-014 | Shared listings | Create listing, assign to team broker (Broker picker) | Listing shown under agency and broker; counts against shared limit | P1 | |
| AGA-015 | Team listings on portfolio | Toggle "Include team members' listings" | Public agency page shows/hides team listings | P3 | |
| AGA-016 | Agency enquiries | Open `/enquiries` | Enquiries for agency listings; can assign to a broker | P2 | |
| AGA-017 | Agency portfolio | `/profile` (heading "Agency Portfolio") | Edit & publish agency public page | P2 | |
| AGA-018 | Feed API – team endpoint | Generate key, call `GET /api/v1/feed/team` | Team members returned up to plan limit | P3 | |
| AGA-019 | Trial checklist | New agency | Complete profile, invite 2 brokers, verify brokers, publish 10, assign enquiry | P3 | |
| AGA-020 | Broker-only routes | Open `/network` | Redirect to `/agency-dashboard` | P2 | |

---

## 6. Agency Manager (invited)

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| AGM-001 | Accept invitation | Open invitation link `/agency-invite?...` → set name & password → Continue | Account created as Agency Manager; signed in | P1 | |
| AGM-002 | Expired/used invitation | Open old link | "Ask the agency to send you a new invitation" message | P2 | |
| AGM-003 | Password rules | Mismatched / short password | Errors shown | P2 | |
| AGM-004 | User type label | Check header / account | Shows "Agency Manager" (not "Agency") | P3 | |
| AGM-005 | Manage team | Invite / remove brokers | Allowed | P1 | |
| AGM-006 | Manage listings | Create, edit, publish agency listings | Allowed | P1 | |
| AGM-007 | Billing restriction | Open subscription / billing | Restricted to agency admin (verify intended behaviour) | P2 | |
| AGM-008 | First sign-in password | Admin-created account with temp password | Forced to `/change-password` ("First sign-in / Set your password") before workspace | P1 | |

---

## 7. Agency Broker (invited)

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| AGB-001 | Accept invitation (new) | Open invite → "Create your broker account" | Broker account linked to agency | P1 | |
| AGB-002 | Accept invitation (existing broker) | Signed-in broker accepts invite | Agency appears in `/my-agencies` | P1 | |
| AGB-003 | Decline / create own account | Choose "Create my own account" | Independent account, no agency link | P2 | |
| AGB-004 | RERA verification | `/agency-verification` → full name on card, expiry, upload card | Submitted; status pending; agency sees it | P1 | |
| AGB-005 | Changes requested | Agency requests changes | "Changes requested" with notes; can resubmit | P2 | |
| AGB-006 | Workspace before verification | Try to open listings before review done | Redirected to verification page | P1 | |
| AGB-007 | Assigned listings | Agency assigns listing | Visible in My Agencies / My Listings | P2 | |
| AGB-008 | Join agency property | Request to join an agency property | Request sent; status shown | P3 | |
| AGB-009 | Leave / removed | Agency removes broker | Access to agency listings revoked | P2 | |

---

## 8. Agency Viewer (read-only)

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| AGV-001 | Accept invite | Accept viewer invitation | Signed in as "Agency Viewer" | P1 | |
| AGV-002 | No "Add listing" | Check top bar | "Add listing" button hidden | P1 | |
| AGV-003 | Listing editor blocked | Open `/listings/new` or edit URL directly | Blocked / read-only skeleton; no save | P1 | |
| AGV-004 | Read-only actions | Try publish, delete, invite, remove | Disabled or "Your agency viewer role has read-only access." | P1 | |
| AGV-005 | View data | Open dashboard, properties, enquiries | Can view lists | P2 | |
| AGV-006 | Developer dashboard | Open `/developer-dashboard` | Redirect to `/agency-dashboard` | P3 | |
| AGV-007 | API-level check | Call workspace API mutation as viewer (DevTools) | Server rejects (403) | P1 | |

---

## 9. Property Developer

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| DEV-001 | Register developer | `/register` → Property Developer → plan → OTP | Lands on `/developer-dashboard` | P1 | |
| DEV-002 | Sidebar | Check nav | Developer Dashboard, Company Profile, Properties, Account | P1 | |
| DEV-003 | Route redirects | Open `/dashboard`, `/network`, `/selected` | Redirect to `/developer-dashboard` | P2 | |
| DEV-004 | Dashboard | Open | Property pipeline, broker claim requests, notifications, recent properties | P1 | |
| DEV-005 | Company profile | Edit company name, tagline, about, HQ, year, registration no., website, socials, communities, project types, key projects | "Developer profile saved." | P1 | |
| DEV-006 | Profile visibility | Toggle "Show my developer profile publicly" | `/developers/[slug]` visible/hidden | P2 | |
| DEV-007 | Profile autofill | AI autofill → "Use this" / "Keep mine" → Undo | Applied/kept; "AI changes undone." | P3 | |
| DEV-008 | Add project / units | Create off-plan listing(s) | Saved; counts against unit limit (Bronze 100) | P1 | |
| DEV-009 | Approve broker request | Approve pending claim | Status Approved; broker notified; max 5 brokers per property | P1 | |
| DEV-010 | Reject broker request | Reject with reason | Status Rejected; broker notified | P1 | |
| DEV-011 | 6th broker | Approve 6th broker on same property | Blocked with message | P2 | |
| DEV-012 | Notify brokers of launch | Send launch notification | Following brokers receive notification | P3 | |
| DEV-013 | Owner-direct listing | Publish without broker | Public page shows developer owner card | P2 | |
| DEV-014 | Empty states | New account | "No properties yet", "No pending claim requests." | P3 | |

---

## 10. Control Room Admin `/control-room`

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| ADM-001 | Access | Sign in as admin, open `/control-room` | Overview loads with greeting | P1 | |
| ADM-002 | Sidebar sections | Check | Overview, Verifications, Properties, Plans & pricing, Subscribers, Payments & billing, Promotions, Accounts | P1 | |
| ADM-003 | Collapse sidebar | Toggle collapse, refresh | State remembered | P3 | |
| ADM-004 | URL sections | Click section, refresh, Back/Forward | `?section=` keeps position; history works | P2 | |
| ADM-005 | Overview stats & charts | View | Pending members count, KPIs, charts render with correct numbers | P2 | |
| ADM-006 | Verification queue | Open Verifications, filter by status tabs | Counts correct per tab | P1 | |
| ADM-007 | Verification review | Open `/control-room/verification/[id]` | Account details, uploaded evidence with zoom in/out/reset, checklist | P1 | |
| ADM-008 | Approve member | Tick checklist, add notes, approve | Member verified; trial clock starts; pending listings can publish; member notified | P1 | |
| ADM-009 | Reject member | Enter rejection reason, reject | Member sees "needs correction" with reason | P1 | |
| ADM-010 | Reject without reason | Reject with empty reason | Validation error | P2 | |
| ADM-011 | Properties section | View, search properties | List of all properties with status | P2 | |
| ADM-012 | Plans & pricing | Edit plan price & limits (blank = unlimited), per account type | Saved; register & subscription pages reflect | P1 | |
| ADM-013 | Subscribers | View | Subscriber list with plan and status | P2 | |
| ADM-014 | Payments & billing | View | Stripe payments listed correctly | P2 | |
| ADM-015 | Create promotion | Campaign name, offer code, type, plans, account types, starts/ends, claim limit, active | Offer saved; `/offer/<code>` works | P1 | |
| ADM-016 | Promotion limits | Claim limit reached / expired date | Code rejected at sign-up | P2 | |
| ADM-017 | Email studio | Write email, choose audiences / other recipients, send | Email sent to recipients; preview matches | P2 | |
| ADM-018 | Ad copy | View suggested headline / primary text | Copy generated, copyable | P3 | |
| ADM-019 | Accounts | View accounts, search | Accounts listed with type & status | P2 | |
| ADM-020 | Sign out | Sign out | Returned to login | P2 | |
| ADM-021 | Mobile | Use Control Room at 375px | Sidebar drawer works; tables scroll horizontally inside container | P2 | |

## 11. Control Room Verifier

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| VER-001 | Limited nav | Sign in as verifier | Only Verifications visible | P1 | |
| VER-002 | Blocked sections | Open `?section=membership`, `billing`, `promotions`, `accounts` | Falls back to verification; content not shown | P1 | |
| VER-003 | Approve / reject | Process a verification | Works as admin | P1 | |
| VER-004 | API protection | Call admin-only API (DevTools) | 403 | P1 | |

## 12. Payload CMS Admin `/admin`

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| CMS-001 | Login | `/admin` with seeded admin | Payload dashboard opens | P1 | |
| CMS-002 | Collections | Open Members, Properties, Agencies, Enquiries, Plans, Promotions, SeoContent, SearchTerms, WaitlistSignups | Lists load without errors | P2 | |
| CMS-003 | Edit content | Edit a property, save | Public page updates (revalidation) | P2 | |
| CMS-004 | SEO generate button | Use SEO generate on a record | SEO content generated and saved | P3 | |
| CMS-005 | Logout | Log out | Redirected correctly | P3 | |
| CMS-006 | Non-admin access | App user opens `/admin` | Access denied | P1 | |

## 13. External API / Embed consumer

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| API-001 | Properties feed | `GET /api/v1/feed/properties` with valid key | JSON of selected properties, newest first, ≤ plan limit | P1 | |
| API-002 | Single property | `GET /api/v1/feed/properties/[id]` | Property JSON; 404 if not in feed | P2 | |
| API-003 | Invalid / missing key | Call without / wrong key | 401 | P1 | |
| API-004 | Updated since | Use "updated since" parameter | Only changed properties | P3 | |
| API-005 | Rate limit | Rapid repeated calls | 429 with `Retry-After` header | P3 | |
| API-006 | Team feed | `GET /api/v1/feed/team` with agency key; with broker key | Agency: team members; broker: not allowed | P2 | |
| API-007 | Embed enquiry form | Open `/embed/enquiry/[id]` in iframe on external page | Form renders without site chrome | P2 | |
| API-008 | Embed submit | Choose broker, enquiry type, preferred date/time, submit | Enquiry lands in broker inbox | P1 | |
| API-009 | Embed validation | Submit invalid phone/email | Errors shown | P2 | |

---

## 14. Cross-role end-to-end scenarios

| ID | Scenario | Steps | Expected result | Priority | Result |
| --- | --- | --- | --- | --- | --- |
| E2E-001 | Broker onboarding to first lead | Register broker → submit credentials → admin approves → create & publish listing → guest finds it via search → guest sends enquiry → broker sees enquiry + notification | Every step succeeds; data consistent | P1 | |
| E2E-002 | Agency team flow | Agency registers → invites broker → broker accepts & verifies → agency approves → agency assigns listing → listing public with broker shown | Works end to end | P1 | |
| E2E-003 | Developer representation | Developer publishes project → broker follows developer → broker requests representation → developer approves → broker appears on property | Works end to end | P1 | |
| E2E-004 | Promotion sign-up | Admin creates offer → guest opens `/offer/<code>` → registers with code → pays discounted price | Discount applied, claim count increments | P2 | |
| E2E-005 | Account deletion clean-up | Broker with listings & enquiries deletes account | Public profile and listings removed; no broken links in search | P1 | |
| E2E-006 | Plan change effects | Broker downgrades Gold → Bronze | Limits enforced (listings, AI credits, follows, feed size) | P2 | |
| E2E-007 | Viewer cannot escalate | Agency viewer attempts any write via UI and API | All blocked | P1 | |
