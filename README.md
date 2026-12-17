# Tennis Club SaaS

A multi-tenant Next.js/TypeScript application for independent tennis clubs. Clubs onboard, publish a branded public site, operate one shared court inventory, accept guest reservations, and optionally run a pickup-only pro shop.

> The seeded clubs, people, prices, programs, announcements, photos, and contact details are fictional demo data.

## Stack

- Next.js App Router + TypeScript + PostgreSQL
- Versioned SQL migrations; reservation overlap prevention uses `btree_gist` exclusion constraints
- Managed OpenID Connect authentication in production (`AUTH_PROVIDER=oidc`), with an explicitly labeled passwordless demo adapter for local development
- Object-storage abstraction: local disk in development, S3-compatible object storage in production
- Stripe Checkout/Connect for hosted card payment when configured; card entry never occurs in this application

## Local setup

Node.js 20.9+ is required. The repository can run an embedded PostgreSQL 16 server locally; no system PostgreSQL installation is needed for the demo.

1. Copy environment variables:

   ```sh
   cp .env.example .env
   ```

2. Install dependencies:

   ```sh
   npm install
   ```

3. Start PostgreSQL in one terminal and keep it running:

   ```sh
   npm run db:start
   ```

   This uses port `55432` and persistent data in `.data/postgres` so it does not conflict with a system PostgreSQL on port `5432`.

4. In a second terminal, create the schema and seed two fictional clubs:

   ```sh
   npm run migrate
   npm run seed
   ```

5. Start the app:

   ```sh
   npm run dev
   ```

6. Open `http://localhost:3000`.

Seeded public sites:

- `http://localhost:3000/clubs/demo-tennis` — fictional five-court indoor club
- `http://localhost:3000/clubs/riverside-racquet` — second fictional club used for tenant-isolation checks

Seeded demo identities are available as one-click sign-ins at `/signin`:

- `owner@demotennis.example` — Owner
- `frontdesk@demotennis.example` — Front Desk
- `editor@demotennis.example` — Content Editor
- `owner@riverside.example` — second-club Owner

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

`npm test` uses the isolated `tennis_club_saas_test` database and does not truncate the development database. The integration suite covers cross-club isolation, role enforcement, second-club publishing, pricing across rate bands, immutable quotes, overlap exclusion, concurrent booking races, hold expiration, recurring-block conflicts and exceptions, manual payment tenancy/idempotency, signed webhook idempotency, late payments, cancellation behavior, last-item inventory contention, variant-aware stock accounting, unpaid-order restocking, pickup fulfillment, transactional-email idempotency, and shop sales analytics.

## Demo acceptance walkthrough

1. Sign in as `owner@demotennis.example` and open the dashboard.
2. Open **Preview** to inspect private draft content, then compare it with the published public site.
3. Open **Content** and post a published closure/update; it appears publicly without a code deployment.
4. Open **Settings** and change weekly hours or add a date-specific closure; public availability uses the same operating-hours source.
5. Open **Calendar** and create a phone/walk-in reservation, a lesson block, and a weekly recurring contract block.
6. On a phone-sized browser, open `/clubs/demo-tennis/court-rentals`, choose a date/duration/court, and book as a guest. Pay at the Club is enabled in the seed.
7. Use the secure `/booking/[token]` link to view the quote or request cancellation.
8. Open `/clubs/demo-tennis/shop`, place a pickup order, then fulfill it from **Pro shop** as front desk or owner.
9. Sign in as `owner@riverside.example` and confirm the demo club dashboard is inaccessible; integration tests cover the same cross-club server-side rules.

## Tenant resolution

- Local/public path: `/clubs/demo-tennis`
- Subdomain design: `demo-tennis.localhost:3000` or `demo-tennis.clubs.example.com` rewrites through `src/proxy.ts` to the same renderer.
- `club_domains` stores verified custom domains. Tenant resolution is centralized in `src/lib/db/tenancy.ts` so production ingress can later map verified custom domains without changing the shared renderer.

Draft site content is never served publicly. Publishing copies the draft into an immutable published version, and public pages read only the latest published version.

## Roles

- **Owner:** staff, publishing, payment settings, club settings, reservations, payments, shop
- **Front Desk:** calendar, reservations, payment recording, pickup fulfillment, shop operations
- **Content Editor:** posts, programs, announcements, and permitted site content

All server mutations call membership/role guards. Tenant queries include club scoping, uploaded private files require an appropriate club membership, and public tenant routes resolve only published content.

## Managed authentication

Set `AUTH_PROVIDER=oidc` in production and configure:

```sh
OIDC_ISSUER=https://your-managed-provider.example.com
OIDC_CLIENT_ID=...
OIDC_CLIENT_SECRET=...
APP_BASE_URL=https://your-platform.example.com
```

Register `$APP_BASE_URL/api/auth/oidc/callback` as the redirect URL. The implementation uses authorization-code flow with PKCE, state, nonce, issuer/audience validation, and JWKS verification. Provider subjects are stored in `users.auth_subject`; the provider must return a verified email claim. Existing staff memberships can be provisioned by email before first sign-in. The passwordless adapter is development-only and is blocked in production unless `ALLOW_DEV_AUTH_IN_PRODUCTION=true` is explicitly set.

## Payments

- Pay at the Club is the default collection method.
- Staff can record cash, check, or external terminal payments and see uncollected balances.
- Stripe Checkout is supported when `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and the club's connected account are configured.
- Club card receipts use connected-account destination charges. Platform subscription billing is intentionally separate and is not mixed into club payouts.
- Signed webhook events are persisted by provider event id before processing, making duplicates idempotent.
- Expired holds release inventory. A late successful payment is marked `late_needs_review` instead of silently confirming a reservation.

## Object storage

Development uses `.data/objects` through the same storage interface. Production should set `OBJECT_STORAGE=s3` plus the S3 bucket/region/endpoint credentials in `.env.example`. Files are served through `/api/files/[id]`; private files require an appropriate club membership, while files referenced by published content are explicitly marked public.

Uploads are direct-to-storage: the browser requests a presigned PUT URL from `/api/uploads/intent`, uploads the object straight to the bucket, then calls `/api/uploads/confirm`, which validates the object actually exists in the bucket with the declared content type and size before creating the asset row. Video uploads (`video/mp4`, `video/quicktime`, `video/webm`) are capped at 200 MB; images and PDFs remain capped at 8 MB.

**R2/S3 CORS requirement:** because browsers PUT directly to the bucket, the bucket CORS policy must allow the platform origin(s), the `PUT` method, and the `Content-Type` header. For Cloudflare R2, for example:

```json
[
  {
    "AllowedOrigins": ["https://your-platform-domain.example"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type"],
    "MaxAgeSeconds": 3600
  }
]
```

If tenant subdomains upload too, include those origins as well. Without this policy, uploads fail in the browser before reaching the bucket.

## Pro shop operations

Owners and front-desk staff manage the pickup-only pro shop from `/dashboard/[clubId]/shop`. The catalog supports photos through the direct-upload asset pipeline, SKUs, sort order, active/hidden/archived states, and variant-level pricing, stock, SKUs, and low-stock thresholds for sizes such as apparel or junior rackets. Inventory can be edited in the product form or adjusted positive/negative with a required reason; both paths write `inventory_events`, and order placement/cancellation/expiry also emits ledger rows.

The order queue defaults to the open worklist, supports status and customer search, and exposes one-click paid/ready/collected/cancel transitions. Cancellation and unpaid expiry restock variant-aware inventory transactionally. `/dashboard/[clubId]/shop/pickups` is the printable front-desk board grouped into ready, preparing, awaiting-payment, and collected-today orders. Low-stock alerts also surface on the dashboard overview for roles with shop permission.

## Transactional email

Court bookings, guest cancellation confirmations/requests, staff cancellation alerts, staff-created reservations, reschedules, payment and refund receipts, pickup-order confirmations/ready/cancelled notices, contact-form confirmations, tour-lead confirmations, and staff alerts are rendered as branded HTML plus plain-text transactional email. Customer messages reply to the club; staff alerts reply to the customer where applicable. Deliveries are persisted in `transactional_emails` with entity links, audience, reply-to, delivery status, provider response, attempts, and idempotency keys so webhook retries cannot duplicate customer mail.

Development defaults to the `log` provider, which records messages as sent without calling an external service. For real delivery, verify a sending domain in Resend and configure `RESEND_API_KEY` plus `TRANSACTIONAL_EMAIL_FROM` (for example `Courtier Clubs <notifications@yourdomain.com>`). `ORDER_TOKEN_ENCRYPTION_KEY` must be a stable production secret because it protects recoverable guest booking/order links included in email.

## Marketing analytics

Each club gets a first-party, cookieless analytics dashboard at `/dashboard/[clubId]/analytics` (Owner and Front Desk roles). In addition to audience and court-booking conversion, the dashboard reports pro-shop revenue, recognized orders, units sold, top products/variants, and shop pageview-to-order conversion. Pageview beacons are posted to `/api/public/[slug]/track` from tenant sites; the booking funnel (court-rentals view → availability check → hold created → booking confirmed) is instrumented across the public booking APIs, including Stripe webhook confirmation. Collection respects Do Not Track, stores no raw IP addresses (visitor identity is a daily-rotating salted hash of IP + user agent, salted with `ANALYTICS_SALT`), and uses no third-party trackers. Seeded demo clubs include 30 days of representative analytics so dashboards are never empty.

## Notes for staging

Use `npm run build && npm run start` with the production-like environment variables for a staging smoke test. Configure a real OIDC provider, S3 bucket, and Stripe test keys before inviting external users.
