import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getClubBySlug } from "@/lib/db/tenancy";
import { convertHoldToReservation, getHoldForCheckout, guestTokenMatches } from "@/lib/services/bookings";
import { createCourtCheckoutSession, getPaymentSettings } from "@/lib/services/payments";
import { recordRequestAnalyticsEvent } from "@/lib/services/analytics";
import { safelySendBookingConfirmationEmails } from "@/lib/services/email";

const bodySchema = z.object({
  holdId: z.string().uuid(),
  guestToken: z.string().min(20),
  method: z.enum(["pay_at_club", "stripe"]),
  analyticsSessionId: z.string().max(80).optional().default("")
});

export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const club = await getClubBySlug(slug);
    if (!club) return NextResponse.json({ error: "Club not found" }, { status: 404 });
    const body = bodySchema.parse(await request.json());
    const hold = await getHoldForCheckout(body.holdId, club.id);
    if (!hold) return NextResponse.json({ error: "Hold not found or no longer active" }, { status: 404 });
    if (!guestTokenMatches(body.guestToken, hold.cancellation_token_hash)) {
      return NextResponse.json({ error: "Hold not found or no longer active" }, { status: 404 });
    }
    if (hold.hold_expires_at && new Date(hold.hold_expires_at).getTime() <= Date.now()) {
      return NextResponse.json({ error: "This booking hold expired. Please choose another time." }, { status: 410 });
    }
    const settings = await getPaymentSettings(club.id);
    if (body.method === "pay_at_club") {
      if (!settings?.pay_at_club_enabled) return NextResponse.json({ error: "Pay at the club is disabled" }, { status: 400 });
      await convertHoldToReservation({ holdId: body.holdId, clubId: club.id });
      await safelySendBookingConfirmationEmails(body.holdId);
      await recordRequestAnalyticsEvent(request, {
        clubId: club.id,
        eventType: "booking_confirmed",
        path: "/court-rentals",
        sessionId: body.analyticsSessionId || `hold-${body.holdId}`
      });
      return NextResponse.json({ bookingUrl: `/booking/${body.guestToken}`, status: "confirmed" });
    }
    if (!settings?.stripe_enabled) return NextResponse.json({ error: "Hosted card payment is not enabled" }, { status: 400 });
    const session = await createCourtCheckoutSession({ clubId: club.id, clubSlug: club.slug, clubName: club.name, hold, guestToken: body.guestToken, analyticsSessionId: body.analyticsSessionId, baseUrl: request.nextUrl.origin });
    return NextResponse.json({ checkoutUrl: session.url, status: "redirect" });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Checkout failed" }, { status: 400 });
  }
}
