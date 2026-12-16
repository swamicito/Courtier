import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getClubBySlug } from "@/lib/db/tenancy";
import { getPublishedSiteContent } from "@/lib/services/content";
import { publicOrMemberAccess } from "@/lib/services/access";
import { recordRequestAnalyticsEvent } from "@/lib/services/analytics";

const bodySchema = z.object({
  eventType: z.enum(["pageview", "engagement"]),
  path: z.string().min(1).max(500),
  sessionId: z.string().max(80).optional().default(""),
  durationMs: z.number().int().min(0).max(7_200_000).optional(),
  referrer: z.string().max(1000).optional().default(""),
  utmSource: z.string().max(120).optional().default(""),
  utmMedium: z.string().max(120).optional().default(""),
  utmCampaign: z.string().max(160).optional().default(""),
  utmTerm: z.string().max(160).optional().default(""),
  utmContent: z.string().max(160).optional().default("")
});

export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const club = await getClubBySlug(slug);
    if (!club) return NextResponse.json({ error: "Club not found" }, { status: 404 });
    const allowed = await publicOrMemberAccess(club.id);
    if (!allowed) return NextResponse.json({ error: "Club site is not published" }, { status: 404 });
    const body = bodySchema.parse(await request.json());
    await recordRequestAnalyticsEvent(request, {
      clubId: club.id,
      eventType: body.eventType,
      path: body.path,
      sessionId: body.sessionId,
      durationMs: body.durationMs,
      referrer: body.referrer,
      utmSource: body.utmSource,
      utmMedium: body.utmMedium,
      utmCampaign: body.utmCampaign,
      utmTerm: body.utmTerm,
      utmContent: body.utmContent
    });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Track failed" }, { status: 400 });
  }
}
