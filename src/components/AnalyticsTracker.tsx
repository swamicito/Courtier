"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { analyticsSessionId, analyticsTrackingAllowed, normalizeTenantPath } from "@/lib/analytics-client";

function scrubbedReferrer() {
  if (!document.referrer) return "";
  try {
    const url = new URL(document.referrer);
    return `${url.origin}${url.pathname}`;
  } catch {
    return "";
  }
}

function utmPayload() {
  const params = new URLSearchParams(window.location.search);
  return {
    utmSource: params.get("utm_source") || "",
    utmMedium: params.get("utm_medium") || "",
    utmCampaign: params.get("utm_campaign") || "",
    utmTerm: params.get("utm_term") || "",
    utmContent: params.get("utm_content") || ""
  };
}

export function AnalyticsTracker({ slug }: { slug: string }) {
  const pathname = usePathname();

  useEffect(() => {
    if (!analyticsTrackingAllowed()) return;
    const sessionId = analyticsSessionId();
    const path = normalizeTenantPath(pathname, slug);
    const startedAt = Date.now();
    let engagementSent = false;

    function send(eventType: "pageview" | "engagement", durationMs?: number) {
      const payload = {
        eventType,
        path,
        sessionId,
        durationMs,
        referrer: scrubbedReferrer(),
        ...utmPayload()
      };
      const body = JSON.stringify(payload);
      navigator.sendBeacon(`/api/public/${slug}/track`, new Blob([body], { type: "application/json" }));
    }

    send("pageview");
    function sendEngagement() {
      if (engagementSent) return;
      engagementSent = true;
      const durationMs = Date.now() - startedAt;
      if (durationMs >= 250) send("engagement", Math.min(durationMs, 30 * 60 * 1000));
    }
    function onVisibilityChange() {
      if (document.visibilityState === "hidden") sendEngagement();
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", sendEngagement);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", sendEngagement);
      sendEngagement();
    };
  }, [pathname, slug]);

  return null;
}
