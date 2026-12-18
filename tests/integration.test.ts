import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { one, query } from "../src/lib/db";
import { createFixtureClub, dateDaysAhead, prepareTestDatabase, resetTestDatabase, shutdownTestDb, clubTimeUtc } from "./helpers";
import { quoteCourtPrice, expireHolds } from "../src/lib/services/schedule";
import {
  cancelCourtEvent,
  createBookingHold,
  createRecurringBlockSeries,
  createStaffReservation,
  getCourtEventForClub,
  guestTokenMatches,
  requestGuestCancellation
} from "../src/lib/services/bookings";
import { getMembership, requireClubPermission, roleCan } from "../src/lib/auth";
import { createClubWithOwner, getPublishedSiteContent, publishClubSite } from "../src/lib/services/content";
import { upsertRateBand } from "../src/lib/services/operations";
import { createCourtCheckoutSession, handleStripeWebhook, recordManualPayment, stripeWebhookTestSignature } from "../src/lib/services/payments";
import { adjustInventory, cancelOrder, createProductOrder, expireProductOrders, listInventoryEvents, listLowStockAlerts, listOrders, markOrderCollected, markOrderPaid, markOrderReady, upsertProduct } from "../src/lib/services/shop";
import { safelySendContactMessageEmails, safelySendTourLeadEmails, sendOrderConfirmationEmail } from "../src/lib/services/email";
import { createContactMessage } from "../src/lib/services/contact-messages";
import { createTourLead } from "../src/lib/services/tour-leads";
import { confirmUploadedAsset, createUploadTarget, MAX_VIDEO_UPLOAD_BYTES, putObject, saveAsset, verifyLocalUploadToken } from "../src/lib/storage";
import { getAnalyticsDashboard, recordStripeBookingConfirmed } from "../src/lib/services/analytics";
import type { User } from "../src/lib/types";

beforeAll(async () => {
  await prepareTestDatabase();
  await resetTestDatabase();
});
afterAll(shutdownTestDb);

describe("tenant isolation and role permissions", () => {
  it("prevents cross-club reads and role-inappropriate writes", async () => {
    const first = await createFixtureClub({ slug: "club-one", ownerEmail: "owner1@example.test" });
    const second = await createFixtureClub({ slug: "club-two", ownerEmail: "owner2@example.test" });
    const reservation = await createStaffReservation({
      clubId: first.club.id,
      clubTimezone: first.club.timezone,
      courtId: first.court.id,
      startsAt: clubTimeUtc(3, 10 * 60),
      endsAt: clubTimeUtc(3, 11 * 60),
      customerName: "Tenant One Player"
    });
    expect(await getCourtEventForClub(reservation.reservation.id, second.club.id)).toBeUndefined();

    const ownerUser: User = { id: first.ownerId, email: "owner1@example.test", full_name: "Owner", auth_provider: "dev", auth_subject: null };
    await expect(requireClubPermission(ownerUser, second.club.id, "club:manage")).rejects.toThrow("Forbidden");
    expect(await getMembership(first.ownerId, second.club.id)).toBeUndefined();

    const staffResult = await query<{ id: string }>("INSERT INTO users(email,full_name,auth_provider) VALUES ('fd@example.test','FD','dev') RETURNING id");
    await query("INSERT INTO club_memberships(club_id,user_id,role) VALUES ($1,$2,'front_desk')", [first.club.id, staffResult.rows[0].id]);
    expect(roleCan("front_desk", "reservations:manage")).toBe(true);
    expect(roleCan("front_desk", "content:edit")).toBe(false);
    expect(roleCan("content_editor", "content:edit")).toBe(true);
    expect(roleCan("content_editor", "payments:manage")).toBe(false);
  });

  it("lets a second club onboard and publish without code changes", async () => {
    const owner = await query<{ id: string }>("INSERT INTO users(email,full_name,auth_provider) VALUES ('newowner@example.test','New Owner','dev') RETURNING id");
    const club = await createClubWithOwner({
      ownerUserId: owner.rows[0].id,
      name: "Second Acceptance Club",
      slug: "second-acceptance",
      contactEmail: "second@example.test",
      phone: "555",
      addressLine1: "2 Court Lane",
      city: "Test",
      region: "TS",
      postalCode: "00000",
      timezone: "America/New_York"
    });
    const published = await publishClubSite(club.id, owner.rows[0].id);
    expect(published.version).toBe(1);
    expect((await getPublishedSiteContent(club.id))?.content.template).toBe("club-v1");
  });
});

describe("pricing, inventory, and recurring blocks", () => {
  it("prices a reservation spanning two rate bands pro-rata and stores the quote", async () => {
    const fixture = await createFixtureClub({ slug: "pricing-club", ownerEmail: "pricing@example.test" });
    const startsAt = clubTimeUtc(3, 15 * 60 + 30);
    const endsAt = clubTimeUtc(3, 16 * 60 + 30);
    const quote = await quoteCourtPrice({ clubId: fixture.club.id, timezone: fixture.club.timezone, startsAt, endsAt });
    expect(quote.totalCents).toBe(4000);
    expect(quote.breakdown.reduce((sum, segment) => sum + segment.amountCents, 0)).toBe(quote.totalCents);
    expect(quote.breakdown.map((segment) => segment.bandName)).toEqual(["Day", "Evening"]);

    const reservation = await createStaffReservation({
      clubId: fixture.club.id,
      clubTimezone: fixture.club.timezone,
      courtId: fixture.court.id,
      startsAt,
      endsAt,
      customerName: "Price Test"
    });
    expect(reservation.reservation.quoted_total_cents).toBe(4000);
    await upsertRateBand({ clubId: fixture.club.id, name: "Day", daysOfWeek: [1,2,3,4,5,6,7], startMinutes: 6*60, endMinutes: 16*60, hourlyRateCents: 9000, priority: 2, active: true });
    const stored = await getCourtEventForClub(reservation.reservation.id, fixture.club.id);
    expect(stored?.quoted_total_cents).toBe(4000);
  });

  it("uses one inventory for staff and online bookings and prevents overlap", async () => {
    const fixture = await createFixtureClub({ slug: "overlap-club", ownerEmail: "overlap@example.test" });
    const startsAt = clubTimeUtc(4, 10 * 60);
    const endsAt = clubTimeUtc(4, 11 * 60);
    await createStaffReservation({
      clubId: fixture.club.id, clubTimezone: fixture.club.timezone, courtId: fixture.court.id,
      startsAt, endsAt, customerName: "Phone booking"
    });
    await expect(createBookingHold({
      clubId: fixture.club.id, clubTimezone: fixture.club.timezone, courtId: fixture.court.id,
      startsAt: clubTimeUtc(4, 10 * 60 + 30), endsAt: clubTimeUtc(4, 11 * 60 + 30),
      customerName: "Online Player", customerEmail: "online@example.test"
    })).rejects.toThrow("no longer available");
  });

  it("allows exactly one concurrent hold for the same court time", async () => {
    const fixture = await createFixtureClub({ slug: "race-club", ownerEmail: "race@example.test" });
    const input = {
      clubId: fixture.club.id,
      clubTimezone: fixture.club.timezone,
      courtId: fixture.court.id,
      startsAt: clubTimeUtc(5, 12 * 60),
      endsAt: clubTimeUtc(5, 13 * 60),
      customerName: "Race Player",
      customerEmail: "race@example.test"
    };
    const results = await Promise.allSettled([createBookingHold(input), createBookingHold(input)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  });

  it("expires holds and releases inventory", async () => {
    const fixture = await createFixtureClub({ slug: "hold-club", ownerEmail: "hold@example.test" });
    const startsAt = clubTimeUtc(5, 14 * 60);
    const endsAt = clubTimeUtc(5, 15 * 60);
    const hold = await createBookingHold({
      clubId: fixture.club.id, clubTimezone: fixture.club.timezone, courtId: fixture.court.id,
      startsAt, endsAt, customerName: "Hold Player", customerEmail: "hold@example.test"
    });
    await query("UPDATE court_events SET hold_expires_at = now() - interval '1 minute' WHERE id=$1", [hold.hold.id]);
    await expireHolds(fixture.club.id);
    const second = await createBookingHold({
      clubId: fixture.club.id, clubTimezone: fixture.club.timezone, courtId: fixture.court.id,
      startsAt, endsAt, customerName: "Second Player", customerEmail: "second@example.test"
    });
    expect(second.hold.event_status).toBe("active");
    expect(guestTokenMatches(second.guestToken, second.hold.cancellation_token_hash)).toBe(true);
    expect(guestTokenMatches("wrong-token-with-enough-length", second.hold.cancellation_token_hash)).toBe(false);
  });

  it("checks every occurrence in a recurring series atomically and supports exceptions", async () => {
    const fixture = await createFixtureClub({ slug: "series-club", ownerEmail: "series@example.test" });
    const firstDate = dateDaysAhead(7);
    const series = await createRecurringBlockSeries({
      clubId: fixture.club.id, clubTimezone: fixture.club.timezone, courtId: fixture.court.id,
      firstDateIso: firstDate, startMinutes: 18 * 60, endMinutes: 19 * 60, occurrences: 2,
      title: "Weekly lesson", blockType: "lesson"
    });
    expect(series.events).toHaveLength(2);

    await expect(createRecurringBlockSeries({
      clubId: fixture.club.id, clubTimezone: fixture.club.timezone, courtId: fixture.court.id,
      firstDateIso: firstDate, startMinutes: 18 * 60 + 30, endMinutes: 19 * 60 + 30, occurrences: 2,
      title: "Conflicting contract", blockType: "contract"
    })).rejects.toThrow("no longer available");
    const failedSeries = await one("SELECT * FROM recurring_block_series WHERE title='Conflicting contract'");
    expect(failedSeries).toBeUndefined();

    await cancelCourtEvent({ eventId: series.events[0].id, clubId: fixture.club.id, reason: "one-week exception" });
    const startsAt = new Date(series.events[0].starts_at);
    const endsAt = new Date(series.events[0].ends_at);
    const fill = await createStaffReservation({
      clubId: fixture.club.id, clubTimezone: fixture.club.timezone, courtId: fixture.court.id,
      startsAt, endsAt, customerName: "Exception replacement"
    });
    expect(fill.reservation.event_status).toBe("confirmed");
  });
});

describe("payments and guest cancellation", () => {
  it("records manual payments idempotently", async () => {
    const fixture = await createFixtureClub({ slug: "manual-pay", ownerEmail: "manual@example.test" });
    const reservation = await createStaffReservation({
      clubId: fixture.club.id, clubTimezone: fixture.club.timezone, courtId: fixture.court.id,
      startsAt: clubTimeUtc(4, 9 * 60), endsAt: clubTimeUtc(4, 10 * 60), customerName: "Cash Player", customerEmail: "cash@example.test"
    });
    const input = {
      clubId: fixture.club.id,
      courtEventId: reservation.reservation.id,
      amountCents: 1000,
      currency: "USD",
      method: "cash" as const,
      recordedBy: fixture.ownerId,
      idempotencyKey: "same-request"
    };
    const first = await recordManualPayment(input);
    const second = await recordManualPayment(input);
    expect(second.id).toBe(first.id);
    const count = await one<{ count: string }>("SELECT count(*) FROM payments WHERE idempotency_key='same-request'");
    expect(Number(count?.count)).toBe(1);
    const receipt = await one<{ template: string; status: string; recipient: string }>(
      "SELECT template,status,recipient FROM transactional_emails WHERE payment_id=$1 AND template='payment_receipt'",
      [first.id]
    );
    expect(receipt).toMatchObject({ status: "sent", recipient: "cash@example.test" });

    const other = await createFixtureClub({ slug: "other-pay", ownerEmail: "otherpay@example.test" });
    await expect(recordManualPayment({
      clubId: other.club.id,
      courtEventId: reservation.reservation.id,
      amountCents: 1000,
      currency: "USD",
      method: "cash",
      recordedBy: other.ownerId,
      idempotencyKey: "cross-club-should-fail"
    })).rejects.toThrow("does not belong");
  });

  it("blocks live Stripe keys when test mode is required", async () => {
    const previousRequireTest = process.env.STRIPE_REQUIRE_TEST_MODE;
    const previousSecret = process.env.STRIPE_SECRET_KEY;
    process.env.STRIPE_REQUIRE_TEST_MODE = "true";
    process.env.STRIPE_SECRET_KEY = "sk_live_dummy";
    try {
      const fixture = await createFixtureClub({ slug: "stripe-guard", ownerEmail: "stripguard@example.test" });
      await query("UPDATE payment_settings SET stripe_enabled=true WHERE club_id=$1", [fixture.club.id]);
      const hold = await createBookingHold({
        clubId: fixture.club.id,
        clubTimezone: fixture.club.timezone,
        courtId: fixture.court.id,
        startsAt: clubTimeUtc(5, 13 * 60),
        endsAt: clubTimeUtc(5, 14 * 60),
        customerName: "Guard Player",
        customerEmail: "guard@example.test"
      });
      await expect(createCourtCheckoutSession({
        clubId: fixture.club.id,
        clubSlug: fixture.club.slug,
        clubName: fixture.club.name,
        hold: hold.hold,
        guestToken: "unused"
      })).rejects.toThrow("test mode is required");
    } finally {
      if (previousRequireTest === undefined) delete process.env.STRIPE_REQUIRE_TEST_MODE;
      else process.env.STRIPE_REQUIRE_TEST_MODE = previousRequireTest;
      if (previousSecret === undefined) delete process.env.STRIPE_SECRET_KEY;
      else process.env.STRIPE_SECRET_KEY = previousSecret;
    }
  });

  it("processes signed payment webhooks idempotently and treats duplicate events as no-ops", async () => {
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
    const fixture = await createFixtureClub({ slug: "stripe-club", ownerEmail: "stripe@example.test" });
    const hold = await createBookingHold({
      clubId: fixture.club.id, clubTimezone: fixture.club.timezone, courtId: fixture.court.id,
      startsAt: clubTimeUtc(5, 9 * 60), endsAt: clubTimeUtc(5, 10 * 60),
      customerName: "Stripe Player", customerEmail: "stripe@example.test"
    });
    const payload = JSON.stringify({
      id: "evt_test_confirm", object: "event", type: "checkout.session.completed",
      data: { object: {
        id: "cs_test_confirm", object: "checkout.session", amount_total: hold.quote.totalCents, currency: "usd", payment_intent: "pi_test_confirm",
        metadata: { type: "court_booking", club_id: fixture.club.id, hold_id: hold.hold.id }
      } }
    });
    const signature = stripeWebhookTestSignature(payload, "whsec_test");
    const first = await handleStripeWebhook(payload, signature);
    expect(first.result).toBe("confirmed");
    const duplicate = await handleStripeWebhook(payload, signature);
    expect(duplicate.duplicate).toBe(true);
    const paymentCount = await one<{ count: string }>("SELECT count(*) FROM payments WHERE provider_payment_id='pi_test_confirm'");
    expect(Number(paymentCount?.count)).toBe(1);
    const converted = await getCourtEventForClub(hold.hold.id, fixture.club.id);
    expect(converted?.event_type).toBe("reservation");
    const emailTemplates = await query<{ template: string }>("SELECT template FROM transactional_emails WHERE court_event_id=$1 OR payment_id=(SELECT id FROM payments WHERE provider_payment_id='pi_test_confirm')", [hold.hold.id]);
    expect(emailTemplates.rows.map((row) => row.template).sort()).toEqual(["booking_confirmation", "payment_receipt", "staff_booking_confirmation"]);
  });

  it("marks late payment after hold expiration for review instead of confirming inventory", async () => {
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
    const fixture = await createFixtureClub({ slug: "late-club", ownerEmail: "late@example.test" });
    const hold = await createBookingHold({
      clubId: fixture.club.id, clubTimezone: fixture.club.timezone, courtId: fixture.court.id,
      startsAt: clubTimeUtc(5, 11 * 60), endsAt: clubTimeUtc(5, 12 * 60),
      customerName: "Late Player", customerEmail: "late@example.test"
    });
    await query("UPDATE court_events SET hold_expires_at = now() - interval '2 minutes' WHERE id=$1", [hold.hold.id]);
    await expireHolds(fixture.club.id);
    const payload = JSON.stringify({
      id: "evt_test_late", object: "event", type: "checkout.session.completed",
      data: { object: {
        id: "cs_test_late", object: "checkout.session", amount_total: hold.quote.totalCents, currency: "usd", payment_intent: "pi_test_late",
        metadata: { type: "court_booking", club_id: fixture.club.id, hold_id: hold.hold.id }
      } }
    });
    const result = await handleStripeWebhook(payload, stripeWebhookTestSignature(payload, "whsec_test"));
    expect(result.result).toBe("late_payment_needs_review");
    const event = await getCourtEventForClub(hold.hold.id, fixture.club.id);
    expect(event?.event_status).toBe("expired");
    const payment = await one<{ status: string }>("SELECT status FROM payments WHERE provider_payment_id='pi_test_late'");
    expect(payment?.status).toBe("late_needs_review");
  });

  it("cancels before cutoff and creates a request after cutoff", async () => {
    const fixture = await createFixtureClub({ slug: "cancel-club", ownerEmail: "cancel@example.test" });
    const future = await createStaffReservation({
      clubId: fixture.club.id, clubTimezone: fixture.club.timezone, courtId: fixture.court.id,
      startsAt: clubTimeUtc(5, 8 * 60), endsAt: clubTimeUtc(5, 9 * 60), customerName: "Future Player", customerEmail: "future@example.test"
    });
    const direct = await requestGuestCancellation(future.guestToken);
    expect(direct.state).toBe("cancelled");

    // Widen the cutoff to 3 days so a tomorrow-morning reservation is always inside it;
    // booking at fixed club hours keeps this deterministic regardless of when tests run.
    await query("UPDATE booking_policies SET cancellation_cutoff_minutes = 4320 WHERE club_id = $1", [fixture.club.id]);
    const soon = await createStaffReservation({
      clubId: fixture.club.id, clubTimezone: fixture.club.timezone, courtId: fixture.court.id,
      startsAt: clubTimeUtc(1, 8 * 60), endsAt: clubTimeUtc(1, 9 * 60), customerName: "Soon Player", customerEmail: "soon@example.test"
    });
    const requested = await requestGuestCancellation(soon.guestToken);
    expect(requested.state).toBe("requested");
    const cancellationTemplates = await query<{ template: string; recipient: string }>(
      "SELECT template,recipient FROM transactional_emails WHERE court_event_id=$1 AND template LIKE '%cancellation%' OR court_event_id=$1 AND template='staff_booking_cancelled' ORDER BY template",
      [soon.reservation.id]
    );
    expect(cancellationTemplates.rows.map((row) => row.template).sort()).toEqual(["booking_cancellation_requested", "staff_cancellation_requested"]);
    const directTemplates = await query<{ template: string }>("SELECT template FROM transactional_emails WHERE court_event_id=$1 ORDER BY template", [future.reservation.id]);
    expect(directTemplates.rows.map((row) => row.template)).toEqual(expect.arrayContaining(["booking_cancellation_confirmed", "staff_booking_cancelled"]));
  });
});

describe("communication notifications", () => {
  it("redirects externally delivered email to controlled test recipients", async () => {
    const keys = ["TRANSACTIONAL_EMAIL_PROVIDER", "RESEND_API_KEY", "TRANSACTIONAL_EMAIL_FROM", "TRANSACTIONAL_EMAIL_REDIRECT_TO", "TRANSACTIONAL_EMAIL_ALLOWED_RECIPIENTS"];
    const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    process.env.TRANSACTIONAL_EMAIL_PROVIDER = "resend";
    process.env.RESEND_API_KEY = "re_test_dummy";
    process.env.TRANSACTIONAL_EMAIL_FROM = "Courtier Test <test@example.test>";
    process.env.TRANSACTIONAL_EMAIL_REDIRECT_TO = "controlled-inbox@example.test";
    delete process.env.TRANSACTIONAL_EMAIL_ALLOWED_RECIPIENTS;
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "email_test" }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const fixture = await createFixtureClub({ slug: "redirect-mail", ownerEmail: "redirectmail@example.test" });
      const message = await createContactMessage({
        clubId: fixture.club.id,
        name: "Redirect Player",
        email: "redirect-player@example.test",
        subject: "Lesson inquiry",
        message: "Please keep this copy inside the test inbox."
      });
      await safelySendContactMessageEmails(message.id);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const bodies = fetchMock.mock.calls.map((call) => JSON.parse(String(((call as unknown[])[1] as RequestInit).body)) as { to: string[]; subject: string; text: string; html: string });
      for (const body of bodies) {
        expect(body.to).toEqual(["controlled-inbox@example.test"]);
        expect(body.subject.startsWith("[test copy] ")).toBe(true);
        expect(body.text).toContain("Courtier test copy. Intended recipient:");
        expect(body.html).toContain("Courtier test copy. Intended recipient:");
      }
      expect(bodies.some((body) => body.text.includes("redirect-player@example.test"))).toBe(true);
      expect(bodies.some((body) => body.text.includes("club@example.test"))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
      for (const key of keys) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
      }
    }
  });

  it("sends customer confirmations and staff alerts for contact messages and tour leads", async () => {
    const fixture = await createFixtureClub({ slug: "communications-club", ownerEmail: "communications@example.test" });
    const message = await createContactMessage({
      clubId: fixture.club.id,
      name: "Curious Player",
      email: "curious@example.test",
      subject: "Membership question",
      message: "Could someone tell me about family membership?"
    });
    await safelySendContactMessageEmails(message.id);
    const lead = await createTourLead({
      clubId: fixture.club.id,
      name: "Tour Guest",
      email: "tour@example.test",
      preferredWindows: ["weekend"],
      householdInterest: ["tennis"],
      preferredReply: "email",
      notes: "Saturday morning works best"
    });
    await safelySendTourLeadEmails(lead.id);
    const rows = await query<{ template: string; audience: string; recipient: string; reply_to: string }>(
      "SELECT template,audience,recipient,reply_to::text FROM transactional_emails WHERE club_id=$1 ORDER BY template",
      [fixture.club.id]
    );
    expect(rows.rows).toHaveLength(4);
    expect(rows.rows.map((row) => row.template).sort()).toEqual([
      "contact_message_confirmation", "staff_contact_message", "staff_tour_lead", "tour_lead_confirmation"
    ]);
    expect(rows.rows.find((row) => row.template === "staff_contact_message")).toMatchObject({
      audience: "staff", recipient: "club@example.test", reply_to: "curious@example.test"
    });
  });
});


describe("pickup pro shop inventory", () => {
  it("lets only one concurrent checkout buy the last item", async () => {
    const fixture = await createFixtureClub({ slug: "shop-race", ownerEmail: "shoprace@example.test" });
    const product = await upsertProduct({ clubId: fixture.club.id, name: "Last grip", description: "test", priceCents: 900, inventoryCount: 1, pickupInstructions: "front desk", active: true });
    const input = {
      clubId: fixture.club.id,
      customerName: "Shopper",
      customerEmail: "shopper@example.test",
      paymentMethod: "pay_at_pickup" as const,
      items: [{ productId: product.id, quantity: 1 }]
    };
    const results = await Promise.allSettled([createProductOrder(input), createProductOrder(input)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    const stored = await one<{ inventory_count: number }>("SELECT inventory_count FROM products WHERE id=$1", [product.id]);
    expect(stored?.inventory_count).toBe(0);
  });

  it("restores inventory when an unpaid order expires and supports staff fulfillment", async () => {
    const fixture = await createFixtureClub({ slug: "shop-expiry", ownerEmail: "shopexpiry@example.test" });
    const product = await upsertProduct({ clubId: fixture.club.id, name: "Club shirt", description: "test", priceCents: 2800, inventoryCount: 2, pickupInstructions: "front desk", active: true });
    const order = await createProductOrder({
      clubId: fixture.club.id, customerName: "Expiry Shopper", customerEmail: "expiry@example.test", paymentMethod: "stripe",
      items: [{ productId: product.id, quantity: 1 }]
    });
    await query("UPDATE product_orders SET expires_at=now()-interval '1 minute' WHERE id=$1", [order.order.id]);
    expect(await expireProductOrders(fixture.club.id)).toBe(1);
    expect((await one<{ inventory_count: number }>("SELECT inventory_count FROM products WHERE id=$1", [product.id]))?.inventory_count).toBe(2);

    const fulfillment = await createProductOrder({
      clubId: fixture.club.id, customerName: "Pickup Shopper", customerEmail: "pickup@example.test", paymentMethod: "pay_at_pickup",
      items: [{ productId: product.id, quantity: 1 }]
    });
    await markOrderPaid(fulfillment.order.id, fixture.club.id, fixture.ownerId);
    await markOrderReady(fulfillment.order.id, fixture.club.id, fixture.ownerId);
    const collected = await markOrderCollected(fulfillment.order.id, fixture.club.id, fixture.ownerId);
    expect(collected.status).toBe("collected");
    const readyEmail = await one<{ status: string; provider: string }>(
      "SELECT status,provider FROM transactional_emails WHERE order_id=$1 AND template='ready_for_pickup'",
      [fulfillment.order.id]
    );
    expect(readyEmail).toMatchObject({ status: "sent", provider: "log" });
    expect((await listOrders(fixture.club.id, { status: "open" })).some((row) => row.id === fulfillment.order.id)).toBe(false);
    expect((await listOrders(fixture.club.id, { status: "collected", search: "Pickup Shopper" })).some((row) => row.id === fulfillment.order.id)).toBe(true);
    expect((await listOrders(fixture.club.id, { search: "nobody-matches-this" })).length).toBe(0);
  });

  it("tracks variant inventory atomically, restores cancellations, and sends confirmation email idempotently", async () => {
    const fixture = await createFixtureClub({ slug: "shop-variants", ownerEmail: "variants@example.test" });
    const product = await upsertProduct({
      clubId: fixture.club.id,
      name: "Junior racket",
      description: "variant test",
      priceCents: 4500,
      inventoryCount: 0,
      lowStockThreshold: 1,
      pickupInstructions: "front desk",
      active: true,
      variants: [
        { name: "23 inch", sku: "JR-23", priceCents: 4500, inventoryCount: 3, lowStockThreshold: 1, active: true, sortOrder: 0 },
        { name: "25 inch", sku: "JR-25", priceCents: 4700, inventoryCount: 2, lowStockThreshold: 1, active: true, sortOrder: 1 }
      ]
    });
    expect(product.has_variants).toBe(true);
    expect(product.inventory_count).toBe(5);
    const variants = await query<{ id: string; name: string; inventory_count: number }>("SELECT id,name,inventory_count FROM product_variants WHERE product_id=$1 ORDER BY sort_order", [product.id]);
    const junior23 = variants.rows.find((variant) => variant.name === "23 inch")!;
    const order = await createProductOrder({
      clubId: fixture.club.id,
      customerName: "Variant Shopper",
      customerEmail: "variant@example.test",
      paymentMethod: "pay_at_pickup",
      items: [{ productId: product.id, productVariantId: junior23.id, quantity: 2 }]
    });
    expect(order.order.total_cents).toBe(9000);
    expect((await one<{ inventory_count: number }>("SELECT inventory_count FROM product_variants WHERE id=$1", [junior23.id]))?.inventory_count).toBe(1);
    expect((await one<{ inventory_count: number }>("SELECT inventory_count FROM products WHERE id=$1", [product.id]))?.inventory_count).toBe(3);

    const confirmation = await one<{ status: string; provider: string; template: string }>(
      "SELECT status,provider,template FROM transactional_emails WHERE order_id=$1 AND template='order_confirmation'",
      [order.order.id]
    );
    expect(confirmation).toMatchObject({ status: "sent", provider: "log", template: "order_confirmation" });
    expect(await one("SELECT id FROM transactional_emails WHERE order_id=$1 AND template='staff_order_received'", [order.order.id])).toBeDefined();
    expect((await sendOrderConfirmationEmail(order.order.id)).duplicate).toBe(true);
    const emailCount = await one<{ count: string }>("SELECT count(*) FROM transactional_emails WHERE order_id=$1 AND template='order_confirmation'", [order.order.id]);
    expect(Number(emailCount?.count)).toBe(1);
    await query("UPDATE transactional_emails SET status='failed', error='simulated provider outage' WHERE order_id=$1 AND template='order_confirmation'", [order.order.id]);
    expect((await sendOrderConfirmationEmail(order.order.id)).duplicate).toBe(false);
    expect((await one<{ status: string; attempts: number }>("SELECT status,attempts FROM transactional_emails WHERE order_id=$1 AND template='order_confirmation'", [order.order.id]))).toMatchObject({ status: "sent", attempts: 2 });

    await cancelOrder(order.order.id, fixture.club.id, fixture.ownerId, "customer changed size");
    expect((await one<{ inventory_count: number }>("SELECT inventory_count FROM product_variants WHERE id=$1", [junior23.id]))?.inventory_count).toBe(3);
    expect((await one<{ inventory_count: number }>("SELECT inventory_count FROM products WHERE id=$1", [product.id]))?.inventory_count).toBe(5);
    const restoreEvent = await one<{ delta: number }>("SELECT delta FROM inventory_events WHERE order_id=$1 AND product_variant_id=$2 AND delta=2", [order.order.id, junior23.id]);
    expect(restoreEvent?.delta).toBe(2);
    expect(await one("SELECT id FROM transactional_emails WHERE order_id=$1 AND template='order_cancelled'", [order.order.id])).toBeDefined();
  });

  it("writes manual inventory adjustments to the ledger and exposes low-stock alerts", async () => {
    const fixture = await createFixtureClub({ slug: "shop-stock-alerts", ownerEmail: "stockalerts@example.test" });
    const product = await upsertProduct({
      clubId: fixture.club.id,
      name: "Overgrips",
      description: "stock test",
      sku: "GRIP-1",
      priceCents: 1200,
      inventoryCount: 5,
      lowStockThreshold: 2,
      pickupInstructions: "front desk",
      active: true
    });
    expect((await listLowStockAlerts(fixture.club.id)).some((alert) => alert.product_id === product.id)).toBe(false);
    const adjusted = await adjustInventory({
      clubId: fixture.club.id,
      productId: product.id,
      delta: -3,
      reason: "cycle count correction",
      actorUserId: fixture.ownerId
    });
    expect(adjusted.resultingInventory).toBe(2);
    await expect(adjustInventory({
      clubId: fixture.club.id,
      productId: product.id,
      delta: -3,
      reason: "cannot go negative",
      actorUserId: fixture.ownerId
    })).rejects.toThrow("negative");
    const alerts = await listLowStockAlerts(fixture.club.id);
    expect(alerts.some((alert) => alert.product_id === product.id && alert.inventory_count === 2)).toBe(true);
    let ledger = await listInventoryEvents(fixture.club.id, product.id);
    expect(ledger.some((event) => event.delta === -3 && event.reason === "cycle count correction" && event.actor_name)).toBe(true);

    await upsertProduct({
      id: product.id,
      clubId: fixture.club.id,
      name: "Overgrips",
      description: "stock test",
      sku: "GRIP-1",
      priceCents: 1200,
      inventoryCount: 4,
      lowStockThreshold: 2,
      pickupInstructions: "front desk",
      active: true,
      actorUserId: fixture.ownerId
    });
    ledger = await listInventoryEvents(fixture.club.id, product.id);
    expect(ledger.some((event) => event.delta === 2 && event.reason === "inventory edited in product form")).toBe(true);
  });
});

describe("media asset uploads", () => {
  it("confirms a direct video upload with real object size, metadata, and poster ownership", async () => {
    const fixture = await createFixtureClub({ slug: "video-club", ownerEmail: "video@example.test" });
    const videoBytes = Buffer.from("fake-mp4-test-bytes");
    const target = await createUploadTarget({
      clubId: fixture.club.id,
      filename: "facility tour.mp4",
      contentType: "video/mp4",
      byteSize: videoBytes.byteLength
    });
    expect(target.mode).toBe("local");
    const token = target.uploadUrl.split("/").pop()!;
    const payload = verifyLocalUploadToken(token);
    expect(payload?.byteSize).toBe(videoBytes.byteLength);
    expect(payload?.contentType).toBe("video/mp4");
    await putObject(payload!.storageKey, videoBytes, "video/mp4");

    const poster = await saveAsset({
      clubId: fixture.club.id,
      file: new File([new Uint8Array([137, 80, 78, 71])], "poster.png", { type: "image/png" }),
      purpose: "video-poster",
      createdBy: fixture.ownerId
    });

    const asset = await confirmUploadedAsset({
      clubId: fixture.club.id,
      storageKey: payload!.storageKey,
      filename: "facility tour.mp4",
      contentType: "video/mp4",
      byteSize: videoBytes.byteLength,
      purpose: "site",
      createdBy: fixture.ownerId,
      width: 1920,
      height: 1080,
      durationSeconds: 42.5,
      posterAssetId: poster.id
    });
    expect(asset.kind).toBe("video");
    expect(asset.visibility).toBe("private");
    expect(asset.poster_asset_id).toBe(poster.id);
    expect(Number(asset.duration_seconds)).toBeCloseTo(42.5);

    const other = await createFixtureClub({ slug: "video-other", ownerEmail: "videoother@example.test" });
    await expect(confirmUploadedAsset({
      clubId: other.club.id,
      storageKey: payload!.storageKey,
      filename: "stolen.mp4",
      contentType: "video/mp4",
      byteSize: videoBytes.byteLength,
      purpose: "site",
      createdBy: other.ownerId
    })).rejects.toThrow("belong to this club");
  });

  it("enforces the 200 MB video cap at upload intent time", async () => {
    const fixture = await createFixtureClub({ slug: "video-cap", ownerEmail: "videocap@example.test" });
    await expect(createUploadTarget({
      clubId: fixture.club.id,
      filename: "too-big.mp4",
      contentType: "video/mp4",
      byteSize: MAX_VIDEO_UPLOAD_BYTES + 1
    })).rejects.toThrow("200 MB");
    await expect(createUploadTarget({
      clubId: fixture.club.id,
      filename: "evil.exe",
      contentType: "application/x-msdownload",
      byteSize: 1000
    })).rejects.toThrow("Only");
  });
});

describe("marketing analytics", () => {
  async function insertEvent(input: {
    clubId: string;
    eventType: string;
    path?: string;
    sessionId?: string;
    visitorHash?: string;
    minutesAgo?: number;
    durationMs?: number | null;
    referrer?: string;
    utmSource?: string;
    deviceType?: string;
  }) {
    await query(
      `INSERT INTO analytics_events(club_id,event_type,path,referrer,utm_source,device_type,visitor_hash,session_id,duration_ms,created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now() - ($10::int * interval '1 minute'))`,
      [
        input.clubId,
        input.eventType,
        input.path || "/",
        input.referrer || "",
        input.utmSource || "",
        input.deviceType || "mobile",
        input.visitorHash || "visitor-1",
        input.sessionId || "session-1",
        input.durationMs ?? null,
        input.minutesAgo ?? 60
      ]
    );
  }

  it("aggregates visitors, sessions, top pages, and the booking funnel per club", async () => {
    const fixture = await createFixtureClub({ slug: "analytics-club", ownerEmail: "analytics@example.test" });
    const other = await createFixtureClub({ slug: "analytics-other", ownerEmail: "analyticsother@example.test" });
    const base = { clubId: fixture.club.id, sessionId: "session-abc-1", visitorHash: "hash-1" };
    await insertEvent({ ...base, eventType: "pageview", path: "/", minutesAgo: 30 });
    await insertEvent({ ...base, eventType: "pageview", path: "/court-rentals", minutesAgo: 28, referrer: "https://google.com/search", utmSource: "google" });
    await insertEvent({ ...base, eventType: "availability_check", path: "/court-rentals", minutesAgo: 27 });
    await insertEvent({ ...base, eventType: "hold_created", path: "/court-rentals", minutesAgo: 26 });
    await insertEvent({ ...base, eventType: "booking_confirmed", path: "/court-rentals", minutesAgo: 25 });
    await insertEvent({ ...base, eventType: "engagement", path: "/", minutesAgo: 20, durationMs: 8 * 60_000 });
    await insertEvent({ clubId: other.club.id, eventType: "pageview", path: "/", sessionId: "session-other-1", visitorHash: "hash-other" });

    const dashboard = await getAnalyticsDashboard(fixture.club.id, 30, fixture.club.timezone);
    expect(dashboard.summary.pageviews).toBe(2);
    expect(dashboard.summary.visitors).toBe(1);
    expect(dashboard.summary.sessions).toBe(1);
    expect(dashboard.summary.bounceRate).toBe(0);
    expect(dashboard.summary.averageSessionDurationMs).toBeGreaterThan(0);
    expect(dashboard.funnel).toEqual({ courtRentalsViews: 1, availabilityChecks: 1, holdsCreated: 1, bookingsConfirmed: 1 });
    expect(dashboard.topPages[0].path).toBeDefined();
    expect(dashboard.referrers.some((row) => row.referrer.includes("google.com"))).toBe(true);
    expect(dashboard.timeseries).toHaveLength(30);

    const otherDashboard = await getAnalyticsDashboard(other.club.id, 30, other.club.timezone);
    expect(otherDashboard.summary.pageviews).toBe(1);
    expect(otherDashboard.funnel.courtRentalsViews).toBe(0);
  });

  it("merges recognized shop revenue, units, top products, and storefront conversion into the dashboard", async () => {
    const fixture = await createFixtureClub({ slug: "analytics-shop", ownerEmail: "analyticsshop@example.test" });
    const product = await upsertProduct({
      clubId: fixture.club.id,
      name: "Restringing",
      description: "analytics test",
      priceCents: 3500,
      inventoryCount: 4,
      pickupInstructions: "front desk",
      active: true
    });
    const order = await createProductOrder({
      clubId: fixture.club.id,
      customerName: "Analytics Shopper",
      customerEmail: "shopanalytics@example.test",
      paymentMethod: "pay_at_pickup",
      items: [{ productId: product.id, quantity: 2 }]
    });
    await markOrderPaid(order.order.id, fixture.club.id, fixture.ownerId);
    await query("UPDATE product_orders SET created_at=now()-interval '40 days' WHERE id=$1", [order.order.id]);
    await insertEvent({ clubId: fixture.club.id, eventType: "pageview", path: "/shop", sessionId: "shop-session-1", visitorHash: "shop-hash-1", minutesAgo: 20 });
    await insertEvent({ clubId: fixture.club.id, eventType: "shop_order_placed", path: "/shop", sessionId: "shop-session-1", visitorHash: "shop-hash-1", minutesAgo: 19 });

    const dashboard = await getAnalyticsDashboard(fixture.club.id, 30, fixture.club.timezone);
    expect(dashboard.shop.summary).toMatchObject({ orders: 1, revenueCents: 7000, units: 2, currency: "USD" });
    expect(dashboard.shop.funnel).toEqual({ shopViews: 1, ordersPlaced: 1 });
    expect(dashboard.shop.topProducts[0]).toMatchObject({ productName: "Restringing", variantName: "Standard", units: 2, revenueCents: 7000 });
  });

  it("records stripe-confirmed bookings into the funnel with a stable fallback session", async () => {
    const fixture = await createFixtureClub({ slug: "analytics-stripe", ownerEmail: "analyticstripe@example.test" });
    await recordStripeBookingConfirmed({ clubId: fixture.club.id, holdId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee" });
    const row = await one<{ event_type: string; session_id: string }>(
      "SELECT event_type, session_id FROM analytics_events WHERE club_id=$1 AND event_type='booking_confirmed'",
      [fixture.club.id]
    );
    expect(row?.session_id).toBe("hold-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");
  });
});
