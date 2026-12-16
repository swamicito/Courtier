import { NextRequest, NextResponse } from "next/server";
import { getClubBySlug } from "@/lib/db/tenancy";
import { getPublishedSiteContent } from "@/lib/services/content";
import { publicOrMemberAccess } from "@/lib/services/access";
import { getAvailability } from "@/lib/services/schedule";
import { recordRequestAnalyticsEvent } from "@/lib/services/analytics";

export async function GET(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const club = await getClubBySlug(slug);
    if (!club) return NextResponse.json({ error: "Club not found" }, { status: 404 });
    const allowed = await publicOrMemberAccess(club.id);
    if (!allowed) return NextResponse.json({ error: "Club site is not published" }, { status: 404 });
    const date = request.nextUrl.searchParams.get("date") || new Date().toISOString().slice(0, 10);
    const duration = Number(request.nextUrl.searchParams.get("duration") || 60);
    const availability = await getAvailability({ clubId: club.id, timezone: club.timezone, dateIso: date, durationMinutes: duration, publicOnly: true });
    await recordRequestAnalyticsEvent(request, {
      clubId: club.id,
      eventType: "availability_check",
      path: "/court-rentals",
      sessionId: request.nextUrl.searchParams.get("analyticsSession") || ""
    });
    return NextResponse.json(availability);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Availability failed" }, { status: 400 });
  }
}
