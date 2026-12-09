import { NextRequest, NextResponse } from "next/server";
import { handleStripeWebhook } from "@/lib/services/payments";

export async function POST(request: NextRequest) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing stripe signature" }, { status: 400 });
  const payload = await request.text();
  try {
    const result = await handleStripeWebhook(payload, signature);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Webhook failed" }, { status: 400 });
  }
}
