import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getClubBySlug } from "@/lib/db/tenancy";
import { getPublishedSiteContent } from "@/lib/services/content";
import { recordRequestAnalyticsEvent } from "@/lib/services/analytics";
import { createProductOrder } from "@/lib/services/shop";

const bodySchema = z.object({
  customerName: z.string().min(1),
  customerEmail: z.string().email(),
  customerPhone: z.string().optional().default(""),
  paymentMethod: z.enum(["pay_at_pickup", "stripe"]).default("pay_at_pickup"),
  items: z.array(z.object({ productId: z.string().uuid(), productVariantId: z.string().uuid().optional(), quantity: z.number().int().positive().max(10) })).min(1),
  analyticsSessionId: z.string().max(80).optional().default("")
});

export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const club = await getClubBySlug(slug);
    if (!club) return NextResponse.json({ error: "Club not found" }, { status: 404 });
    const published = await getPublishedSiteContent(club.id);
    if (!published || !published.content.features.shopEnabled) {
      return NextResponse.json({ error: "Shop is not available" }, { status: 404 });
    }
    const body = bodySchema.parse(await request.json());
    const result = await createProductOrder({
      clubId: club.id,
      customerName: body.customerName,
      customerEmail: body.customerEmail,
      customerPhone: body.customerPhone,
      paymentMethod: body.paymentMethod,
      items: body.items
    });
    await recordRequestAnalyticsEvent(request, {
      clubId: club.id,
      eventType: "shop_order_placed",
      path: "/shop",
      sessionId: body.analyticsSessionId
    });
    return NextResponse.json({
      orderId: result.order.id,
      pickupToken: result.pickupToken,
      totalCents: result.order.total_cents,
      status: result.order.status,
      expiresAt: result.order.expires_at,
      orderUrl: `/order/${result.pickupToken}`
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Order failed" }, { status: 400 });
  }
}
