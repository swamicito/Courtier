import crypto from "node:crypto";
import Stripe from "stripe";
import { many, one, query, transaction, isUniqueViolation } from "@/lib/db";
import type { CourtEvent } from "@/lib/types";
import { convertHoldToReservation, markHoldExpired } from "@/lib/services/bookings";
import { recordStripeBookingConfirmed } from "@/lib/services/analytics";
import { markOrderPaid } from "@/lib/services/shop";
import { safelySendPaymentReceiptEmail, safelySendRefundReceiptEmail, safelySendBookingConfirmationEmails } from "@/lib/services/email";

export type PaymentRow = {
  id: string;
  club_id: string;
  court_event_id: string | null;
  product_order_id: string | null;
  amount_cents: number;
  refunded_amount_cents: number;
  currency: string;
  method: "cash" | "check" | "external_terminal" | "stripe";
  status: string;
  provider: string;
  provider_payment_id: string | null;
  created_at: Date;
};

function stripeTestModeRequired() {
  return ["1", "true", "yes", "on"].includes((process.env.STRIPE_REQUIRE_TEST_MODE || "").trim().toLowerCase());
}

function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not configured");
  if (stripeTestModeRequired() && !key.startsWith("sk_test_") && !key.startsWith("rk_test_")) {
    throw new Error("Stripe test mode is required in this environment; live or unrecognized Stripe keys are blocked");
  }
  return new Stripe(key);
}

export async function getPaymentSettings(clubId: string) {
  return one<{
    club_id: string;
    pay_at_club_enabled: boolean;
    stripe_enabled: boolean;
    stripe_account_id: string | null;
    statement_descriptor: string | null;
  }>("SELECT * FROM payment_settings WHERE club_id = $1", [clubId]);
}

export async function updatePaymentSettings(input: {
  clubId: string;
  payAtClubEnabled: boolean;
  stripeEnabled: boolean;
  stripeAccountId?: string;
  statementDescriptor?: string;
}) {
  const result = await query(
    `UPDATE payment_settings SET pay_at_club_enabled=$2, stripe_enabled=$3, stripe_account_id=$4, statement_descriptor=$5, updated_at=now()
     WHERE club_id=$1 RETURNING *`,
    [input.clubId, input.payAtClubEnabled, input.stripeEnabled, input.stripeAccountId || null, input.statementDescriptor || null]
  );
  return result.rows[0];
}

export async function paymentSummaryForCourtEvent(eventId: string) {
  const row = await one<{ net_cents: string | number | null; gross_cents: string | number | null }>(
    `SELECT
       COALESCE(sum(CASE WHEN status IN ('succeeded','partially_refunded','refunded') THEN amount_cents - refunded_amount_cents ELSE 0 END),0) AS net_cents,
       COALESCE(sum(CASE WHEN status IN ('succeeded','partially_refunded','refunded') THEN amount_cents ELSE 0 END),0) AS gross_cents
     FROM payments WHERE court_event_id = $1`,
    [eventId]
  );
  const net = Number(row?.net_cents || 0);
  const gross = Number(row?.gross_cents || 0);
  return { netCents: net, grossCents: gross };
}

export async function recordManualPayment(input: {
  clubId: string;
  courtEventId?: string;
  productOrderId?: string;
  amountCents: number;
  currency?: string;
  method: "cash" | "check" | "external_terminal";
  recordedBy: string;
  notes?: string;
  idempotencyKey?: string;
}) {
  if (!input.courtEventId && !input.productOrderId) throw new Error("Payment must reference a reservation or order");
  if (input.courtEventId) {
    const event = await one<{ club_id: string }>("SELECT club_id FROM court_events WHERE id=$1", [input.courtEventId]);
    if (!event || event.club_id !== input.clubId) throw new Error("Reservation does not belong to this club");
  }
  if (input.productOrderId) {
    const order = await one<{ club_id: string }>("SELECT club_id FROM product_orders WHERE id=$1", [input.productOrderId]);
    if (!order || order.club_id !== input.clubId) throw new Error("Order does not belong to this club");
  }
  const idempotencyKey = input.idempotencyKey || crypto.randomUUID();
  try {
    const result = await query<PaymentRow>(
      `INSERT INTO payments(club_id,court_event_id,product_order_id,amount_cents,currency,method,status,provider,idempotency_key,notes,recorded_by)
       VALUES ($1,$2,$3,$4,$5,$6,'succeeded','manual',$7,$8,$9) RETURNING *`,
      [
        input.clubId,
        input.courtEventId || null,
        input.productOrderId || null,
        input.amountCents,
        input.currency || "USD",
        input.method,
        idempotencyKey,
        input.notes || "",
        input.recordedBy
      ]
    );
    await safelySendPaymentReceiptEmail(result.rows[0].id);
    return result.rows[0];
  } catch (error) {
    if (isUniqueViolation(error)) {
      const existing = await one<PaymentRow>("SELECT * FROM payments WHERE club_id = $1 AND idempotency_key = $2", [input.clubId, idempotencyKey]);
      if (existing) return existing;
    }
    throw error;
  }
}

export async function listPaymentsForClub(clubId: string) {
  return many<PaymentRow & { customer_name: string | null; starts_at: Date | null }>(
    `SELECT p.*, e.customer_name, e.starts_at
     FROM payments p LEFT JOIN court_events e ON e.id = p.court_event_id
     WHERE p.club_id = $1 ORDER BY p.created_at DESC LIMIT 200`,
    [clubId]
  );
}

export async function listUncollectedReservations(clubId: string) {
  return many<CourtEvent & { paid_cents: number; outstanding_cents: number }>(
    `SELECT e.*,
       COALESCE(sum(CASE WHEN p.status IN ('succeeded','partially_refunded','refunded') THEN p.amount_cents - p.refunded_amount_cents ELSE 0 END),0)::int AS paid_cents,
       (e.quoted_total_cents - COALESCE(sum(CASE WHEN p.status IN ('succeeded','partially_refunded','refunded') THEN p.amount_cents - p.refunded_amount_cents ELSE 0 END),0))::int AS outstanding_cents
     FROM court_events e LEFT JOIN payments p ON p.court_event_id = e.id
     WHERE e.club_id = $1 AND e.event_type = 'reservation' AND e.event_status IN ('confirmed','cancellation_requested')
     GROUP BY e.id
     HAVING e.quoted_total_cents > COALESCE(sum(CASE WHEN p.status IN ('succeeded','partially_refunded','refunded') THEN p.amount_cents - p.refunded_amount_cents ELSE 0 END),0)
     ORDER BY e.starts_at DESC`,
    [clubId]
  );
}

export async function createCourtCheckoutSession(input: {
  clubId: string;
  clubSlug: string;
  clubName: string;
  hold: CourtEvent;
  guestToken: string;
  analyticsSessionId?: string;
  baseUrl?: string;
}) {
  const settings = await getPaymentSettings(input.clubId);
  if (!settings?.stripe_enabled) throw new Error("Stripe is not enabled for this club");
  const base = input.baseUrl || process.env.APP_BASE_URL || "http://localhost:3000";
  const stripe = stripeClient();
  const amount = input.hold.quoted_total_cents;
  if (!amount || amount <= 0) throw new Error("Quoted price is missing");
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: input.hold.customer_email || undefined,
    client_reference_id: input.hold.id,
    success_url: `${base}/booking/${input.guestToken}?checkout=success`,
    cancel_url: `${base}/clubs/${input.clubSlug}/court-rentals?checkout=cancelled`,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: input.hold.currency.toLowerCase(),
          unit_amount: amount,
          product_data: {
            name: `${input.clubName} court reservation`,
            description: "Court rental hold payment"
          }
        }
      }
    ],
    payment_intent_data: {
      transfer_data: settings.stripe_account_id ? { destination: settings.stripe_account_id } : undefined,
      metadata: {
        type: "court_booking",
        club_id: input.clubId,
        hold_id: input.hold.id,
        ...(input.analyticsSessionId ? { analytics_session_id: input.analyticsSessionId } : {})
      }
    },
    metadata: {
      type: "court_booking",
      club_id: input.clubId,
      hold_id: input.hold.id,
      ...(input.analyticsSessionId ? { analytics_session_id: input.analyticsSessionId } : {})
    }
  });
  if (!session.url) throw new Error("Stripe did not return a hosted checkout URL");
  return session;
}

export async function createShopCheckoutSession(input: {
  clubId: string;
  clubSlug: string;
  clubName: string;
  order: { id: string; total_cents: number; currency: string; customer_email: string | null };
  items: { productName: string; variantName?: string; quantity: number; unitPriceCents: number }[];
  pickupToken: string;
  analyticsSessionId?: string;
  baseUrl?: string;
}) {
  const settings = await getPaymentSettings(input.clubId);
  if (!settings?.stripe_enabled) throw new Error("Stripe is not enabled for this club");
  const base = input.baseUrl || process.env.APP_BASE_URL || "http://localhost:3000";
  const stripe = stripeClient();
  if (!input.order.total_cents || input.order.total_cents <= 0) throw new Error("Order total is missing");
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: input.order.customer_email || undefined,
    client_reference_id: input.order.id,
    success_url: `${base}/order/${input.pickupToken}?checkout=success`,
    cancel_url: `${base}/clubs/${input.clubSlug}/shop?checkout=cancelled`,
    line_items: input.items.map((item) => ({
      quantity: item.quantity,
      price_data: {
        currency: input.order.currency.toLowerCase(),
        unit_amount: item.unitPriceCents,
        product_data: {
          name: item.variantName ? `${item.productName} — ${item.variantName}` : item.productName,
          description: `Pickup at ${input.clubName}`
        }
      }
    })),
    metadata: {
      type: "shop_order",
      club_id: input.clubId,
      order_id: input.order.id,
      analytics_session_id: input.analyticsSessionId || ""
    }
  });
  if (!session.url) throw new Error("Stripe did not return a hosted checkout URL");
  return session;
}

function constructStripeEvent(payload: string, signature: string) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error("Stripe webhook secret is not configured");
  return stripeClient().webhooks.constructEvent(payload, signature, secret);
}

export function stripeWebhookTestSignature(payload: string, secret: string, timestamp = Math.floor(Date.now() / 1000)) {
  const signedPayload = `${timestamp}.${payload}`;
  const signature = crypto.createHmac("sha256", secret).update(signedPayload, "utf8").digest("hex");
  return `t=${timestamp},v1=${signature}`;
}

export async function processStripeEvent(event: Stripe.Event) {
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.metadata?.type === "shop_order") {
      const clubId = session.metadata.club_id;
      const orderId = session.metadata.order_id;
      if (!clubId || !orderId) return "missing_metadata";
      const order = await one<{ id: string; status: string; total_cents: number; currency: string }>("SELECT * FROM product_orders WHERE id = $1 AND club_id = $2", [orderId, clubId]);
      if (!order) return "order_not_found";
      const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
      const amount = session.amount_total || order.total_cents || 0;
      if (!paymentIntentId || amount <= 0) return "missing_payment_intent";
      if (order.status !== "pending_payment") {
        await insertStripePaymentIdempotently({
          clubId,
          productOrderId: order.id,
          amountCents: amount,
          currency: (session.currency || order.currency || "USD").toUpperCase(),
          paymentIntentId,
          status: "late_needs_review",
          notes: "Payment completed but the order was no longer pending; review or refund."
        });
        return "late_payment_needs_review";
      }
      await markOrderPaid(order.id, clubId);
      const payment = await insertStripePaymentIdempotently({
        clubId,
        productOrderId: order.id,
        amountCents: amount,
        currency: (session.currency || order.currency || "USD").toUpperCase(),
        paymentIntentId,
        status: "succeeded",
        notes: "Stripe Checkout payment"
      });
      if (payment) await safelySendPaymentReceiptEmail(payment.id);
      return "order_paid";
    }
    if (session.metadata?.type !== "court_booking") return "ignored";
    const clubId = session.metadata.club_id;
    const holdId = session.metadata.hold_id;
    if (!clubId || !holdId) return "missing_metadata";
    const hold = await one<CourtEvent>("SELECT * FROM court_events WHERE id = $1 AND club_id = $2", [holdId, clubId]);
    if (!hold) return "hold_not_found";
    const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
    const amount = session.amount_total || hold.quoted_total_cents || 0;
    if (!paymentIntentId || amount <= 0) return "missing_payment_intent";
    const expired = hold.event_status !== "active" || (hold.hold_expires_at && new Date(hold.hold_expires_at).getTime() <= Date.now());
    if (expired) {
      if (hold.event_status === "active") await markHoldExpired(hold.id);
      await insertStripePaymentIdempotently({
        clubId,
        courtEventId: hold.id,
        amountCents: amount,
        currency: (session.currency || hold.currency || "USD").toUpperCase(),
        paymentIntentId,
        status: "late_needs_review",
        notes: "Payment completed after the booking hold expired; review or refund before confirming."
      });
      return "late_payment_needs_review";
    }
    await transaction(async (client) => {
      await client.query("SELECT id FROM court_events WHERE id = $1 FOR UPDATE", [hold.id]);
    });
    await convertHoldToReservation({ holdId: hold.id, clubId });
    await recordStripeBookingConfirmed({ clubId, holdId: hold.id, sessionId: session.metadata?.analytics_session_id || undefined });
    const payment = await insertStripePaymentIdempotently({
      clubId,
      courtEventId: hold.id,
      amountCents: amount,
      currency: (session.currency || hold.currency || "USD").toUpperCase(),
      paymentIntentId,
      status: "succeeded",
      notes: "Stripe Checkout payment"
    });
    if (payment) await safelySendPaymentReceiptEmail(payment.id);
    await safelySendBookingConfirmationEmails(hold.id);
    return "confirmed";
  }

  if (event.type === "checkout.session.expired") {
    const session = event.data.object as Stripe.Checkout.Session;
    const holdId = session.metadata?.hold_id;
    if (holdId) {
      await markHoldExpired(holdId);
      return "hold_expired";
    }
    return "ignored";
  }

  if (event.type === "charge.refunded") {
    const charge = event.data.object as Stripe.Charge;
    const paymentIntentId = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
    if (paymentIntentId) {
      await query(
        `UPDATE payments SET refunded_amount_cents = amount_cents, status = 'refunded', updated_at = now()
         WHERE provider = 'stripe' AND provider_payment_id = $1`,
        [paymentIntentId]
      );
      return "refund_recorded";
    }
  }
  return "ignored";
}

async function insertStripePaymentIdempotently(input: {
  clubId: string;
  courtEventId?: string;
  productOrderId?: string;
  amountCents: number;
  currency: string;
  paymentIntentId: string;
  status: "succeeded" | "late_needs_review";
  notes: string;
}) {
  try {
    const result = await query<PaymentRow>(
      `INSERT INTO payments(club_id,court_event_id,product_order_id,amount_cents,currency,method,status,provider,provider_payment_id,idempotency_key,notes)
       VALUES ($1,$2,$3,$4,$5,'stripe',$6,'stripe',$7,$8,$9) RETURNING *`,
      [input.clubId, input.courtEventId || null, input.productOrderId || null, input.amountCents, input.currency, input.status, input.paymentIntentId, `stripe:${input.paymentIntentId}`, input.notes]
    );
    return result.rows[0];
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    return undefined;
  }
}

export async function handleStripeWebhook(rawBody: string, signature: string) {
  const event = constructStripeEvent(rawBody, signature);
  const inserted = await query(
    `INSERT INTO payment_webhook_events(provider,provider_event_id,payload,processing_result)
     VALUES ('stripe',$1,$2,'received') ON CONFLICT DO NOTHING RETURNING provider_event_id`,
    [event.id, JSON.stringify(event)]
  );
  if (inserted.rowCount === 0) return { duplicate: true, result: "duplicate" };
  try {
    const result = await processStripeEvent(event);
    await query("UPDATE payment_webhook_events SET processing_result=$2 WHERE provider='stripe' AND provider_event_id=$1", [event.id, result]);
    return { duplicate: false, result };
  } catch (error) {
    await query("UPDATE payment_webhook_events SET processing_result=$2 WHERE provider='stripe' AND provider_event_id=$1", [
      event.id,
      `error:${error instanceof Error ? error.message : "unknown"}`
    ]);
    throw error;
  }
}

export async function refundPayment(input: { paymentId: string; clubId: string; amountCents?: number; actorUserId?: string }) {
  const payment = await one<PaymentRow>("SELECT * FROM payments WHERE id=$1 AND club_id=$2", [input.paymentId, input.clubId]);
  if (!payment) throw new Error("Payment not found");
  const amount = input.amountCents || payment.amount_cents - payment.refunded_amount_cents;
  if (amount <= 0 || amount > payment.amount_cents - payment.refunded_amount_cents) throw new Error("Invalid refund amount");
  if (payment.method === "stripe") {
    if (!payment.provider_payment_id) throw new Error("Stripe payment intent is missing");
    const stripe = stripeClient();
    await stripe.refunds.create({ payment_intent: payment.provider_payment_id, amount });
  }
  const newRefunded = payment.refunded_amount_cents + amount;
  const status = newRefunded >= payment.amount_cents ? "refunded" : "partially_refunded";
  const result = await query<PaymentRow>(
    `UPDATE payments SET refunded_amount_cents=$3,status=$4,updated_at=now() WHERE id=$1 AND club_id=$2 RETURNING *`,
    [input.paymentId, input.clubId, newRefunded, status]
  );
  await query(
    `INSERT INTO audit_log(club_id,user_id,action,entity_type,entity_id,metadata) VALUES ($1,$2,'refund','payment',$3,$4)`,
    [input.clubId, input.actorUserId || null, input.paymentId, JSON.stringify({ amountCents: amount })]
  );
  await safelySendRefundReceiptEmail(input.paymentId, amount);
  return result.rows[0];
}
