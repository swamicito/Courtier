# Courtier — Approved Roadmap (next build session executes top-down)

## 0. Prerequisite: persistent object storage (do first, small)
Wire Cloudflare R2 (preferred: 10GB free, zero egress) or S3. Storage abstraction
already exists in src/lib/storage*. Set OBJECT_STORAGE=s3 + S3_BUCKET/REGION/
ENDPOINT/ACCESS_KEY_ID/SECRET_ACCESS_KEY/S3_PUBLIC_BASE_URL in Vercel env
(production+preview), redeploy. Without this ALL uploads are ephemeral on serverless.
User action needed: create R2 bucket + API token (like the Neon flow).

## 1. Video uploads (user priority: above photos — lead generation)
Requirements: clubs upload short facility/program clips; rendered in tenant site
hero + gallery; per-club scoped like all assets; draft-private until publish.
Design:
- Direct-to-storage uploads via presigned URLs (serverless functions cannot proxy
  large bodies). API route signs, browser PUTs straight to R2/S3, then client
  confirms to create the asset row.
- Accept video/mp4, video/quicktime, video/webm; cap ~200MB; validate content-type
  server-side at confirm time.
- Playback v1: plain HTML5 <video> with poster frame, lazy loaded. Fine for short
  clips. v2 (later): Cloudflare Stream/Mux for adaptive bitrate if clubs post long video.
- Schema: assets table already exists — extend kind/mime handling; check
  migrations for assets columns and add width/height/duration if absent.
- UI: same upload surface as photos in dashboard Site page; hero supports video
  OR image; gallery grid mixes both. Tenant renderer: muted autoplay loop for
  hero video (standard pattern), controls in gallery.
- Verify: upload on live deployment persists across deploys; mobile playback.

## 2. Per-club marketing analytics dashboard ("like a marketing platform")
First-party, cookieless, privacy-friendly (Plausible-style). NO third-party trackers.
Design:
- New tables: analytics_events (id, club_id, path, referrer, utm_*, country/ua-parsed
  device type, visitor_hash (daily-rotating salted hash of ip+ua — no raw ip stored),
  session_id, created_at) + analytics_sessions or derive sessionization.
- Collection: lightweight beacon endpoint /api/public/[slug]/track (sendBeacon from
  tenant pages, server-side bot filtering). Respect DNT. No cookies needed.
- Metrics per club in dashboard /dashboard/[clubId]/analytics: visitors, pageviews,
  bounce rate, avg session duration, top pages, referrers/UTM, device split,
  timeseries chart; PLUS conversion funnel: court-rentals view → availability check
  → hold created → booking confirmed (instrument existing funnel events!). That
  funnel is the killer feature — no off-the-shelf tool does it.
- Date-range selector (7/30/90d). Server-side aggregation SQL, cached lightly.
- RBAC: Owner + Front Desk can view. Tenant-scoped like everything else.
- Seeded demo data so the dashboard isn't empty in demo clubs.
Defer: realtime visitors, exports, per-club custom domains analytics isolation.

## Also queued (previously agreed Phase 2)
- Transactional email (booking confirmations — biggest real-world gap; Resend/Postmark)
- Real OIDC provider (Clerk/Auth0), then remove ALLOW_DEV_AUTH_IN_PRODUCTION
- Stripe test-mode end-to-end verification
- Vercel Blob is NOT s3-compatible — do not use it for this app's storage layer.
