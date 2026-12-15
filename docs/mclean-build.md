# Courtier / McLean implementation brief

Paste the assignment below into your coding agent inside the current local Courtier checkout. Attach the HTML walkthrough as a visual reference and use the game plan for source links. The walkthrough is a simulation. Its UI switches roles for demonstration only.

## Assignment for the coding agent

Build a private, reversible McLean Racquet & Health Club pilot in Courtier. Implement the smallest complete path from a program listing to a paid roster spot. Leave production, live vendors and other tenants untouched. Deliver working code, a local preview and verification evidence.

### 1. Inspect before changing anything

- Read local AGENTS.md, the installed Next.js version and the relevant node_modules/next/dist/docs sections before coding. Inspect git status, migrations, actual asset storage, draft/publish, organization authorization, booking, checkout, waiver and store conventions. The checkout was described as Next.js 16.5.1 with global CSS, a Noir theme, Postgres, and upload-backed hero assets. Verify all of that. Preserve uncommitted shop work. Never reset the database, replace a current tenant or print secrets.
- Document current module, gap, proposed extension and test. Reuse existing tenant, household, role, asset, payment, catalog and booking primitives wherever possible. If a capability is absent, implement a clearly marked fixture adapter in private demo mode, with live operations disabled. Never report a mock as a completed integration.
- Create a feature-flagged unpublished tenant using suggested slug mclean-racquet-health-club and America/New_York. Preview it under the project's authenticated preview conventions. Keep draft data out of public routes, metadata, search indexes, shared caches and sitemaps. No outbound texts, emails, real bookings or charges in this pilot. Insert fictional households only. Seed reruns must be idempotent and scoped by club and source key.

### 2. Deliver the public-facing draft

Build a reusable preset named Clubhouse. Use warm ivory #F8F5EB, deep pine #103D32, clay #A04725 and brass #F5C46F. Use a refined serif headline and highly legible sans-serif body. Keep the club name as editable text until identity approval. The illustration is concept art. Store approved production media through the existing asset pipeline. Render a still first, respect reduced motion and avoid desktop-only navigation. Do not change Westfield's theme, defaults or published assets.

Provide mobile-first pages under the tenant. Use these as route suffixes only where the router supports them.

| Route | Must do |
|---|---|
| / | Headline “Five indoor courts. One family club.” Lead with “Find junior tennis”, “Plan a tour” and a prominent member entry. Then show today's hours by department, active programs and real club photography when approved. |
| /membership | Compare Gold, Squash / Fitness and Fitness, explain time or age restrictions separately. Request preferred tour windows with contact, household interest and preferred reply method. Route to membership staff, record owner, disposition and next action. Never confirm a time without a calendar. |
| /programs | Filter department, age band, level, location, day, enrollment status and season. Show gross price with unit, date exceptions, who can register and exactly what happens next. Keep stable URLs. No empty filters or false “available” counts. |
| /tennis/juniors | Separate Casey & Kristina, Tennis DNA, junior match play and seasonal camps. Apply locally for the approved pilot. Use a labeled partner link for Tennis DNA. Record the referral click only. |
| /schedule | Today and seven-day views with print and calendar export, filters, substitutes, exceptions, closures and per-location hours. Separate pool lap availability from class start times. No stale schedule fallback presented as live. |
| /members | Private household itinerary, application status, outstanding actions, receipts, court handoff and pro-shop status. Never expose member names to other households. |
| /shop | Start with racquet services, then equipment requests and approved merchandise. No shipping or inventory promises for special orders. |
| /visit | Location, directions, contact, tour request, playroom rules, Serve Bistro and approved external links. |

Use editable sections and feature flags for squash, pickleball, aquatics, group exercise, training, playroom, wellness, events and dining. Hide empty pages. Restrict editors to their department. Store hours centrally, store holidays as dated exceptions, and support preview, scheduled publishing, expiration, audit history and rollback. Show a review queue for conflicting times. Disable unverified offers after expiration.

### 3. Implement the enrollment state machine first

Use typed configuration and relational constraints. Do not hardcode this club's rates, coaches, eligibility or routing inside shared UI. Store cents, currency and price unit. Additive models if needed include program, season, section, occurrence, policy version, rate, placement request, preference, seat hold, waitlist entry, consent record, payment attempt, settlement, audit event and outbox.

- Determine current tenant from authenticated scope and route. Validate signed-in guardian access to each child, program scope for each coach and payment permissions for each staff user. A membership number alone never grants access. Staff view may show payment status to a coach but never card details.
- Separate returning enrollment from club membership. Verify a prior roster in the qualifying season and membership status independently. Derive price on the server from section length and verified rate class. If proof is missing, route to review. Do not give clients a rate selector.
- A new applicant submits ranked choices. Save one request with status pending_review. No card entry, charge or seat promise. Coach can assign one eligible choice, decline with reason, or waitlist. For the pilot, hold Saturday requests for review even for returners until the club confirms the exception. Verified eligible returners with availability may skip review on approved sections.
- On assignment, lock the section, expire stale holds, verify permissions, age eligibility, conflicts, claimed offers and remaining capacity. Create one short-lived offer with the club-approved expiry. Enforce confirmed seats plus active holds at or below capacity. Reject duplicate active applications for the same participant and section. One choice accepted releases alternatives. Transactionally enqueue one offer notice.
- Require the configured waiver version where applicable. Record guardian, participant, version, timestamp and acceptance. A checkbox in the demo is only a placeholder. Use the club's approved text in production.
- Online checkout uses a hosted provider in test mode. Verify signed events, amount, currency, tenant, price snapshot and offer. Dedupe provider events and the resulting business operation. Never store raw card details. Confirm and issue one receipt only after verified settlement. A late success on an expired offer goes to reconciliation with a refund or placement review, never automatic oversell.
- Account and desk requests are separate pending statuses. No automatic ledger posting without an approved connection. For the pilot, keep a time-limited hold until authorized staff record settlement. Confirm the actual club policy for unpaid reservations before launch. Handle failures, voids, refunds and cancellations without deleting history. Never assume a processing-fee pass-through.
- Waitlist offers use approved ordering, one expiring offer per opening, and staff overrides with a reason. Decline or expiry triggers the next permitted invitation. Rate and entitlement checks run again before acceptance. Make messages retryable and suppress them in demo mode.
- Staff need filtered lists for pending review, expiring offers, unpaid desk items, waivers, waitlist and refunds. Show next action and owner. Allow a staff-created phone request through the same validation, a printable roster and a restricted CSV reconciliation export.

### 4. Seed only publicly documented examples as drafts

Review sources again with staff before converting any fixture into a live rule. Use invented IDs and capacity in tests. Do not scrape registrations or infer access from past marketing copy.

| Draft fixture | Source and behavior |
|---|---|
| Junior season | https://www.mcleanrhclub.com/junior-2027-winter/ • Winter/spring 2027 begins week of Feb 1. Saturday starts Feb 27. Tuesday 4–5 pm, 10 & under. Thursday 4–4:30 pm, 7 & under. Saturday 4–5 pm, 10 & under. Full-hour season member 59600 cents, nonmember 81600. Half-hour season 29800 and 40800. Verify Saturday price, holidays and session end date separately. |
| Membership | https://www.mcleanrhclub.com/benefits/ • Gold includes court fees for tennis and squash. Squash / Fitness covers squash. Fitness by itself does not confer tennis court access. Weekday window listed 9 am–4:30 pm Monday–Friday. Leave guest rules, Tysons rights and combinations pending approval. |
| Social | https://www.mcleanrhclub.com/indoor-social/ • 30 participants, six playing areas, member 2000 cents and nonmember 2500. Test a waitlist with a simulated full event, no live event signups. |
| Shop | https://www.mcleanrhclub.com/tennis-programs/racquets-stringing/ • Bring-your-own string 1500/1800 cents, RPM Blast 17 4300/4700, Velocity MLT 16 4000/4400. Capture frame, string, gauge, mains/crosses, tension unit, stock, quote and promised pickup. |
| Children’s swim | https://www.mcleanrhclub.com/aquatics-center/childrens-swim-lessons/ • One waiver per swimmer. A 30-minute pair costs 3000/3700 cents per participant. Route this to staff coordination initially. |

### 5. Later modules, each behind its own flag

- Inventory: use a verified external handoff or a staff request until the current system is identified. For native scheduling, lock one physical space and every overlapping resource in a single transaction. Map any convertible courts before enabling pickleball. Reserve instructors, equipment and rooms as needed. Prevent recurring clinics from bypassing conflicts. Use UTC instants with Eastern recurrence and holiday exceptions. Model separate McLean and Tysons scopes. Require explicit permissions per location.
- Retail: separate stock item, service ticket, demo loan and special-order request. Track physical receipt, work in progress, ready notification and pickup. Decrement stock at the agreed moment once, restore on reversal, save a repeatable setup by consent.
- Communications: record source and timestamps, staff owner, failed-delivery queue, and preference history. Separate transactional notices and opt-in marketing. Exclude personal details, youth names and contact fields from analytics.
- Integration discovery: map existing membership, billing, reservation, camp, partner, shop and email systems. Identify one authority per object and a rollback path. No public booking launch until reconciliation, staff sign-off and a cutover rehearsal.

### 6. Ship in reviewable increments

1. Tenant and visual preset, structured catalog, tour lead and approved external links.
2. Family application, staff placement, cap and waitlist, test settlement and printable roster.
3. Member eligibility and read-only reservation handoff, then one approved write integration.
4. Shared inventory, shop work orders and department calendars after pilot review.

Run the repository's typecheck, lint, unit and integration tests, production build with isolated test configuration, and browser tests at 320, 390, 768 and 1440 px. Include keyboard and reduced-motion checks. Record commands and outcomes honestly.

Required acceptance tests:

- Tenant A cannot read or mutate a household, asset, draft, invoice or queue in B. Westfield stays visually and functionally unchanged.
- New junior cannot invoke checkout before approval even by direct request. Valid returning nonmember sees $816 for a full hour. Member 30-minute session shows $298. Saturday override routes to staff.
- Two coaches offer the last spot simultaneously. Exactly one succeeds. An expired hold releases capacity. Duplicate or late payment events never double-book or duplicate receipts.
- Account and front-desk requests remain unpaid until authorized reconciliation. Missing waiver blocks the configured action. A sibling's signed waiver cannot satisfy another child.
- A Gold court reservation charges no standard court fee. A paid clinic still has a price. Unauthorized sites and overlapping room configurations fail closed. If connections are absent, only a request can be created.
- A 31st social applicant is waitlisted. An offer is sent once in the sandbox when a place opens. An expired discount is absent from every listing.
- A parent can follow a partner link without Courtier falsely counting an enrollment. Inactive sections are absent from search and navigation.

Return a changed-files summary, local preview instructions, fixture credentials via the existing secure dev mechanism, migrations and rollback, verification log, unresolved club decisions and a three-minute live walkthrough. Stop at private review. Do not deploy, change DNS, import real members or reach out to the club.
