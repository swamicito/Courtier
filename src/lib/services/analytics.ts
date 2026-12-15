import crypto from "node:crypto";
import { many, one, query } from "@/lib/db";

export type AnalyticsEventType = "pageview" | "engagement" | "availability_check" | "hold_created" | "booking_confirmed" | "shop_order_placed" | "partner_click";
export type AnalyticsRangeDays = 7 | 30 | 90;

type RequestLike = {
  headers: Headers;
};

export type AnalyticsDashboard = {
  summary: {
    visitors: number;
    pageviews: number;
    sessions: number;
    bounceRate: number;
    averageSessionDurationMs: number;
  };
  timeseries: Array<{ day: string; pageviews: number; visitors: number }>;
  topPages: Array<{ path: string; views: number; visitors: number }>;
  referrers: Array<{ referrer: string; views: number; visitors: number }>;
  campaigns: Array<{ campaign: string; views: number; visitors: number }>;
  devices: Array<{ deviceType: string; views: number }>;
  countries: Array<{ country: string; views: number; visitors: number }>;
  funnel: {
    courtRentalsViews: number;
    availabilityChecks: number;
    holdsCreated: number;
    bookingsConfirmed: number;
  };
  shop: {
    summary: {
      orders: number;
      revenueCents: number;
      units: number;
      currency: string;
    };
    funnel: {
      shopViews: number;
      ordersPlaced: number;
    };
    topProducts: Array<{ productName: string; variantName: string; units: number; revenueCents: number }>;
  };
};

const botPattern = /bot|crawler|spider|crawling|headless|lighthouse|pagespeed|pingdom|uptime|monitor|preview|facebookexternalhit|slurp|duckduckbot|baiduspider|yandex/i;
const dashboardCache = new Map<string, { expiresAt: number; value: Promise<AnalyticsDashboard> }>();

function sha256(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function analyticsSalt() {
  return process.env.ANALYTICS_SALT || process.env.AUTH_SECRET || process.env.DATABASE_URL || "development-analytics-salt";
}

function truncateClean(value: string | null | undefined, maxLength: number) {
  return (value || "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, maxLength);
}

function normalizePath(value: string | null | undefined) {
  const cleaned = truncateClean(value, 500);
  if (!cleaned.startsWith("/") || cleaned.startsWith("//")) return "/";
  return cleaned.split(/[?#]/, 1)[0] || "/";
}

function normalizeSessionId(value: string | null | undefined) {
  const cleaned = truncateClean(value, 80);
  return /^[a-zA-Z0-9_-]{8,80}$/.test(cleaned) ? cleaned : "";
}

function scrubReferrer(value: string | null, host: string | null) {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (host && url.host.toLowerCase() === host.toLowerCase()) return "";
    return `${url.origin}${url.pathname}`.slice(0, 500);
  } catch {
    return "";
  }
}

function headerCountry(headers: Headers) {
  const value = headers.get("x-vercel-ip-country") || headers.get("cf-ipcountry") || headers.get("x-country-code") || "";
  return /^[a-zA-Z]{2}$/.test(value) ? value.toUpperCase() : "";
}

function clientIp(headers: Headers) {
  const forwarded = headers.get("x-forwarded-for") || headers.get("x-vercel-forwarded-for") || "";
  return (forwarded.split(",")[0] || headers.get("x-real-ip") || "").trim();
}

function deviceTypeFromUserAgent(userAgent: string) {
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet|kindle|playbook/.test(ua)) return "tablet" as const;
  if (/mobile|iphone|ipod|android.*mobile|windows phone/.test(ua)) return "mobile" as const;
  if (ua) return "desktop" as const;
  return "unknown" as const;
}

export function analyticsRequestAllowed(headers: Headers) {
  if ((headers.get("dnt") || "").toLowerCase() === "1" || (headers.get("sec-gpc") || "").toLowerCase() === "1") return false;
  const userAgent = headers.get("user-agent") || "";
  return !!userAgent && !botPattern.test(userAgent);
}

function visitorHashForRequest(headers: Headers) {
  const day = new Date().toISOString().slice(0, 10);
  const userAgent = headers.get("user-agent") || "";
  return sha256(`${analyticsSalt()}:${day}:${clientIp(headers)}:${userAgent}`);
}

export async function recordAnalyticsEvent(input: {
  clubId: string;
  eventType: AnalyticsEventType;
  path?: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
  country?: string;
  deviceType?: "desktop" | "mobile" | "tablet" | "unknown";
  visitorHash?: string | null;
  sessionId?: string;
  durationMs?: number | null;
}) {
  await query(
    `INSERT INTO analytics_events(
       club_id, event_type, path, referrer, utm_source, utm_medium, utm_campaign, utm_term, utm_content,
       country, device_type, visitor_hash, session_id, duration_ms
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      input.clubId,
      input.eventType,
      normalizePath(input.path),
      truncateClean(input.referrer, 500),
      truncateClean(input.utmSource, 120),
      truncateClean(input.utmMedium, 120),
      truncateClean(input.utmCampaign, 160),
      truncateClean(input.utmTerm, 160),
      truncateClean(input.utmContent, 160),
      /^[a-zA-Z]{2}$/.test(input.country || "") ? input.country!.toUpperCase() : "",
      input.deviceType || "unknown",
      input.visitorHash || null,
      normalizeSessionId(input.sessionId),
      input.durationMs == null ? null : Math.max(0, Math.min(7_200_000, Math.round(input.durationMs)))
    ]
  );
}

export async function recordRequestAnalyticsEvent(request: RequestLike, input: {
  clubId: string;
  eventType: AnalyticsEventType;
  path?: string;
  sessionId?: string;
  durationMs?: number | null;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
}) {
  if (!analyticsRequestAllowed(request.headers)) return false;
  const userAgent = request.headers.get("user-agent") || "";
  await recordAnalyticsEvent({
    clubId: input.clubId,
    eventType: input.eventType,
    path: input.path,
    sessionId: input.sessionId,
    durationMs: input.durationMs,
    referrer: input.referrer !== undefined ? scrubReferrer(input.referrer, request.headers.get("host")) : scrubReferrer(request.headers.get("referer"), request.headers.get("host")),
    utmSource: input.utmSource,
    utmMedium: input.utmMedium,
    utmCampaign: input.utmCampaign,
    utmTerm: input.utmTerm,
    utmContent: input.utmContent,
    country: headerCountry(request.headers),
    deviceType: deviceTypeFromUserAgent(userAgent),
    visitorHash: visitorHashForRequest(request.headers)
  });
  return true;
}

export async function recordStripeBookingConfirmed(input: { clubId: string; holdId: string; sessionId?: string }) {
  await recordAnalyticsEvent({
    clubId: input.clubId,
    eventType: "booking_confirmed",
    path: "/court-rentals",
    sessionId: input.sessionId || `hold-${input.holdId}`,
    deviceType: "unknown",
    visitorHash: null
  });
}

export function parseAnalyticsRange(value: string | string[] | undefined): AnalyticsRangeDays {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "7d") return 7;
  if (raw === "90d") return 90;
  return 30;
}

async function computeAnalyticsDashboard(clubId: string, days: AnalyticsRangeDays, timezone: string): Promise<AnalyticsDashboard> {
  const [summaryRow, timeseries, topPages, referrers, campaigns, devices, countries, funnelRow, shopSummaryRow, topShopProducts] = await Promise.all([
    one<{
      pageviews: number | string;
      visitors: number | string;
      sessions: number | string;
      bounce_rate: number | string | null;
      avg_duration_ms: number | string | null;
    }>(
      `WITH scoped AS (
         SELECT * FROM analytics_events
         WHERE club_id = $1 AND created_at >= now() - ($2::int * interval '1 day')
       ), session_stats AS (
         SELECT session_id, min(created_at) AS first_at, max(created_at) AS last_at,
                count(*) FILTER (WHERE event_type = 'pageview') AS pageviews
         FROM scoped
         WHERE session_id <> ''
         GROUP BY session_id
       )
       SELECT
         (SELECT count(*) FROM scoped WHERE event_type = 'pageview')::int AS pageviews,
         (SELECT count(DISTINCT visitor_hash) FROM scoped WHERE event_type = 'pageview' AND visitor_hash IS NOT NULL)::int AS visitors,
         (SELECT count(*) FROM session_stats)::int AS sessions,
         COALESCE((SELECT count(*) FILTER (WHERE pageviews <= 1) FROM session_stats)::float8 / NULLIF((SELECT count(*) FROM session_stats), 0) * 100, 0) AS bounce_rate,
         COALESCE((SELECT avg(EXTRACT(EPOCH FROM (last_at - first_at)) * 1000) FROM session_stats), 0)::float8 AS avg_duration_ms`,
      [clubId, days]
    ),
    many<{ day: string; pageviews: number | string; visitors: number | string }>(
      `WITH days AS (
         SELECT generate_series(
           (date_trunc('day', now() AT TIME ZONE $3) - (($2::int - 1) * interval '1 day'))::date,
           (date_trunc('day', now() AT TIME ZONE $3))::date,
           interval '1 day'
         )::date AS day
       )
       SELECT days.day::text,
              count(e.id) FILTER (WHERE e.event_type = 'pageview')::int AS pageviews,
              count(DISTINCT e.visitor_hash) FILTER (WHERE e.event_type = 'pageview')::int AS visitors
       FROM days
       LEFT JOIN analytics_events e
         ON e.club_id = $1
        AND (e.created_at AT TIME ZONE $3)::date = days.day
        AND e.created_at >= now() - ($2::int * interval '1 day')
       GROUP BY days.day
       ORDER BY days.day`,
      [clubId, days, timezone]
    ),
    many<{ path: string; views: number | string; visitors: number | string }>(
      `SELECT path, count(*)::int AS views, count(DISTINCT visitor_hash)::int AS visitors
       FROM analytics_events
       WHERE club_id = $1 AND created_at >= now() - ($2::int * interval '1 day') AND event_type = 'pageview'
       GROUP BY path ORDER BY views DESC, path ASC LIMIT 8`,
      [clubId, days]
    ),
    many<{ referrer: string; views: number | string; visitors: number | string }>(
      `SELECT referrer, count(*)::int AS views, count(DISTINCT visitor_hash)::int AS visitors
       FROM analytics_events
       WHERE club_id = $1 AND created_at >= now() - ($2::int * interval '1 day') AND event_type = 'pageview' AND referrer <> ''
       GROUP BY referrer ORDER BY views DESC, referrer ASC LIMIT 8`,
      [clubId, days]
    ),
    many<{ campaign: string; views: number | string; visitors: number | string }>(
      `SELECT nullif(concat_ws(' / ', nullif(utm_source, ''), nullif(utm_medium, ''), nullif(utm_campaign, '')), '') AS campaign,
              count(*)::int AS views, count(DISTINCT visitor_hash)::int AS visitors
       FROM analytics_events
       WHERE club_id = $1 AND created_at >= now() - ($2::int * interval '1 day') AND event_type = 'pageview'
         AND (utm_source <> '' OR utm_medium <> '' OR utm_campaign <> '')
       GROUP BY campaign ORDER BY views DESC, campaign ASC LIMIT 8`,
      [clubId, days]
    ),
    many<{ device_type: string; views: number | string }>(
      `SELECT device_type, count(*)::int AS views
       FROM analytics_events
       WHERE club_id = $1 AND created_at >= now() - ($2::int * interval '1 day') AND event_type = 'pageview'
       GROUP BY device_type ORDER BY views DESC`,
      [clubId, days]
    ),
    many<{ country: string; views: number | string; visitors: number | string }>(
      `SELECT country, count(*)::int AS views, count(DISTINCT visitor_hash)::int AS visitors
       FROM analytics_events
       WHERE club_id = $1 AND created_at >= now() - ($2::int * interval '1 day') AND event_type = 'pageview' AND country <> ''
       GROUP BY country ORDER BY views DESC, country ASC LIMIT 8`,
      [clubId, days]
    ),
    one<{
      rentals_views: number | string;
      availability_checks: number | string;
      holds_created: number | string;
      bookings_confirmed: number | string;
      shop_views: number | string;
      shop_orders: number | string;
    }>(
      `SELECT
         count(DISTINCT session_id) FILTER (WHERE event_type = 'pageview' AND path IN ('/court-rentals', '/court-rentals/'))::int AS rentals_views,
         count(DISTINCT session_id) FILTER (WHERE event_type = 'availability_check')::int AS availability_checks,
         count(DISTINCT session_id) FILTER (WHERE event_type = 'hold_created')::int AS holds_created,
         count(DISTINCT session_id) FILTER (WHERE event_type = 'booking_confirmed')::int AS bookings_confirmed,
         count(DISTINCT session_id) FILTER (WHERE event_type = 'pageview' AND path IN ('/shop', '/shop/'))::int AS shop_views,
         count(DISTINCT session_id) FILTER (WHERE event_type = 'shop_order_placed')::int AS shop_orders
       FROM analytics_events
       WHERE club_id = $1 AND created_at >= now() - ($2::int * interval '1 day') AND session_id <> ''`,
      [clubId, days]
    ),
    one<{
      orders: number | string;
      revenue_cents: number | string | null;
      units: number | string | null;
      currency: string | null;
    }>(
      `WITH recognized_orders AS (
         SELECT * FROM product_orders
         WHERE club_id=$1 AND COALESCE(paid_at, created_at) >= now() - ($2::int * interval '1 day')
           AND status IN ('paid','ready_for_pickup','collected')
       )
       SELECT count(*)::int AS orders,
              COALESCE(sum(total_cents),0)::int AS revenue_cents,
              COALESCE((SELECT sum(i.quantity)::int FROM product_order_items i JOIN recognized_orders ro ON ro.id=i.order_id),0) AS units,
              COALESCE(mode() WITHIN GROUP (ORDER BY currency), 'USD') AS currency
       FROM recognized_orders`,
      [clubId, days]
    ),
    many<{
      product_name: string;
      variant_name: string;
      units: number | string;
      revenue_cents: number | string;
    }>(
      `SELECT i.product_name_snapshot AS product_name,
              COALESCE(NULLIF(i.variant_name_snapshot,''), 'Standard') AS variant_name,
              sum(i.quantity)::int AS units,
              sum(i.quantity * i.unit_price_cents)::int AS revenue_cents
       FROM product_order_items i
       JOIN product_orders o ON o.id=i.order_id
       WHERE o.club_id=$1 AND COALESCE(o.paid_at, o.created_at) >= now() - ($2::int * interval '1 day')
         AND o.status IN ('paid','ready_for_pickup','collected')
       GROUP BY i.product_name_snapshot, variant_name
       ORDER BY revenue_cents DESC, units DESC, product_name ASC
       LIMIT 8`,
      [clubId, days]
    )
  ]);

  return {
    summary: {
      visitors: Number(summaryRow?.visitors || 0),
      pageviews: Number(summaryRow?.pageviews || 0),
      sessions: Number(summaryRow?.sessions || 0),
      bounceRate: Number(summaryRow?.bounce_rate || 0),
      averageSessionDurationMs: Number(summaryRow?.avg_duration_ms || 0)
    },
    timeseries: timeseries.map((row) => ({ day: String(row.day).slice(0, 10), pageviews: Number(row.pageviews), visitors: Number(row.visitors) })),
    topPages: topPages.map((row) => ({ path: row.path, views: Number(row.views), visitors: Number(row.visitors) })),
    referrers: referrers.map((row) => ({ referrer: row.referrer, views: Number(row.views), visitors: Number(row.visitors) })),
    campaigns: campaigns.filter((row) => row.campaign).map((row) => ({ campaign: row.campaign, views: Number(row.views), visitors: Number(row.visitors) })),
    devices: devices.map((row) => ({ deviceType: row.device_type, views: Number(row.views) })),
    countries: countries.map((row) => ({ country: row.country, views: Number(row.views), visitors: Number(row.visitors) })),
    funnel: {
      courtRentalsViews: Number(funnelRow?.rentals_views || 0),
      availabilityChecks: Number(funnelRow?.availability_checks || 0),
      holdsCreated: Number(funnelRow?.holds_created || 0),
      bookingsConfirmed: Number(funnelRow?.bookings_confirmed || 0)
    },
    shop: {
      summary: {
        orders: Number(shopSummaryRow?.orders || 0),
        revenueCents: Number(shopSummaryRow?.revenue_cents || 0),
        units: Number(shopSummaryRow?.units || 0),
        currency: shopSummaryRow?.currency || "USD"
      },
      funnel: {
        shopViews: Number(funnelRow?.shop_views || 0),
        ordersPlaced: Number(funnelRow?.shop_orders || 0)
      },
      topProducts: topShopProducts.map((row) => ({
        productName: row.product_name,
        variantName: row.variant_name,
        units: Number(row.units),
        revenueCents: Number(row.revenue_cents)
      }))
    }
  };
}

export function invalidateAnalyticsDashboard(clubId: string) {
  for (const key of dashboardCache.keys()) {
    if (key.startsWith(`${clubId}:`)) dashboardCache.delete(key);
  }
}

export async function getAnalyticsDashboard(clubId: string, days: AnalyticsRangeDays, timezone: string) {
  const key = `${clubId}:${days}`;
  const cached = dashboardCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const value = computeAnalyticsDashboard(clubId, days, timezone);
  dashboardCache.set(key, { expiresAt: Date.now() + 30_000, value });
  if (dashboardCache.size > 500) {
    const oldest = dashboardCache.keys().next().value;
    if (oldest) dashboardCache.delete(oldest);
  }
  try {
    return await value;
  } catch (error) {
    dashboardCache.delete(key);
    throw error;
  }
}
