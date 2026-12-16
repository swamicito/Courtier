import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getClubBySlug } from "@/lib/db/tenancy";
import { getPublishedSiteContent } from "@/lib/services/content";
import { publicOrMemberAccess } from "@/lib/services/access";
import { createBookingHold } from "@/lib/services/bookings";
import { getPaymentSettings } from "@/lib/services/payments";
import { recordRequestAnalyticsEvent } from "@/lib/services/analytics";
import { createWaiver, waiverTextForClub } from "@/lib/services/waivers";

const bodySchema = z.object({
  courtId: z.string().uuid(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  customerName: z.string().min(1).max(120),
  customerEmail: z.string().email(),
  customerPhone: z.string().max(40).optional().default(""),
  analyticsSessionId: z.string().max(80).optional().default(""),
  waiver: z.object({
    signatureImage: z.string().min(100).max(400000),
    agreedCheckbox: z.literal(true)
  })
});

export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const club = await getClubBySlug(slug);
    if (!club) return NextResponse.json({ error: "Club not found" }, { status: 404 });
    const allowed = await publicOrMemberAccess(club.id);
    if (!allowed) return NextResponse.json({ error: "Club site is not published" }, { status: 404 });
    const body = bodySchema.parse(await request.json());
    const result = await createBookingHold({
      clubId: club.id,
      clubTimezone: club.timezone,
      courtId: body.courtId,
      startsAt: new Date(body.startsAt),
      endsAt: new Date(body.endsAt),
      customerName: body.customerName,
      customerEmail: body.customerEmail,
      customerPhone: body.customerPhone
    });
    const waiverText = waiverTextForClub(club);
    await createWaiver({
      clubId: club.id,
      holdId: result.hold.id,
      signerName: body.customerName,
      signerEmail: body.customerEmail,
      waiverText,
      signatureImage: body.waiver.signatureImage,
      userAgent: request.headers.get("user-agent") || "",
      ipAddress: (request.headers.get("x-forwarded-for") || "").split(",")[0].trim()
    });
    await recordRequestAnalyticsEvent(request, {
      clubId: club.id,
      eventType: "hold_created",
      path: "/court-rentals",
      sessionId: body.analyticsSessionId || `hold-${result.hold.id}`
    });
    const settings = await getPaymentSettings(club.id);
    return NextResponse.json({
      holdId: result.hold.id,
      guestToken: result.guestToken,
      quote: result.quote,
      expiresAt: result.hold.hold_expires_at,
      paymentMethods: {
        payAtClub: !!settings?.pay_at_club_enabled,
        stripe: !!settings?.stripe_enabled
      }
    });
  } catch (error) {
    const status = error instanceof Error && error.name === "BookingConflictError" ? 409 : 400;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not create hold" }, { status });
  }
}
