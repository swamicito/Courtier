/**
 * Seeds a living demo week for Westfield: court bookings, program blocks,
 * shop orders in every state (with real email artifacts), and analytics traffic.
 * Idempotent: wipes previously seeded Westfield rows first. Run:
 *   node_modules/.bin/tsx scripts/seed-demo-week.ts
 */
import crypto from "node:crypto";
import { query, closePoolForTests } from "../src/lib/db";
import { createStaffReservation, createSingleBlock } from "../src/lib/services/bookings";
import { createProductOrder } from "../src/lib/services/shop";
import { sendOrderConfirmationEmail, sendOrderReadyForPickupEmail } from "../src/lib/services/email";

const CLUB_SLUG = "westfield-indoor-tennis-club";
const TZ = "America/New_York";
const ET_OFFSET_HOURS = 5; // December: ET = UTC-5

function etDate(dayOffset: number, hour: number, minute = 0): Date {
  const now = new Date();
  const etNow = new Date(now.getTime() - ET_OFFSET_HOURS * 3600_000);
  return new Date(Date.UTC(
    etNow.getUTCFullYear(), etNow.getUTCMonth(), etNow.getUTCDate() + dayOffset,
    hour + ET_OFFSET_HOURS, minute
  ));
}
function todayEtDateString(): string {
  const etNow = new Date(Date.now() - ET_OFFSET_HOURS * 3600_000);
  return etNow.toISOString().slice(0, 10);
}
const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
const chance = (p: number) => Math.random() < p;

const MEMBERS = [
  "Karen Millstein", "Dave Olynyk", "Sue McCarthy", "Raj Patel", "Mindy Kaplan",
  "Joe Ferraro", "Lisa Hong", "Pete Sandoval", "Amy Grunwald", "Chris Delgado",
  "Nina Petrov", "Bill Hartsdale", "Carol Yu", "Frank Russo", "Dana Lichtman",
  "Gary Epstein", "Paula Reyes", "Wendy Kessler", "Hank Morrow", "Jill Abramson"
];
const emailFor = (name: string) =>
  name.toLowerCase().replace(/[^a-z ]/g, "").split(" ").join(".") + "@demomail.example";

async function main() {
  const club = (await query<{ id: string }>("SELECT id FROM clubs WHERE slug=$1", [CLUB_SLUG])).rows[0];
  if (!club) throw new Error("Club not found");
  const clubId = club.id;
  const courts = (await query<{ id: string; name: string }>("SELECT id, name FROM courts WHERE club_id=$1 AND active=true ORDER BY name", [clubId])).rows;
  if (courts.length === 0) throw new Error("No courts");
  console.log(`Seeding ${courts.length} courts for ${CLUB_SLUG}`);

  // ---- cleanup prior seed data ----
  await query("DELETE FROM court_events WHERE club_id=$1", [clubId]);
  const oldOrders = (await query<{ id: string }>("SELECT id FROM product_orders WHERE club_id=$1 AND customer_email LIKE '%@demomail.example'", [clubId])).rows;
  for (const o of oldOrders) {
    await query("DELETE FROM transactional_emails WHERE order_id=$1", [o.id]);
    await query("DELETE FROM inventory_events WHERE order_id=$1", [o.id]);
    await query("DELETE FROM product_order_items WHERE order_id=$1", [o.id]);
    await query("DELETE FROM product_orders WHERE id=$1", [o.id]);
  }
  await query("DELETE FROM analytics_events WHERE club_id=$1", [clubId]);
  console.log("cleanup done");

  // ---- court bookings + program blocks, today through +6 days ----
  // occupancy[courtId][dayOffset] = array of [startMin, endMin) in ET minutes
  const occ = new Map<string, Map<number, Array<[number, number]>>>();
  const markBusy = (courtId: string, day: number, s: number, e: number) => {
    if (!occ.has(courtId)) occ.set(courtId, new Map());
    const m = occ.get(courtId)!;
    if (!m.has(day)) m.set(day, []);
    m.get(day)!.push([s, e]);
  };
  const isFree = (courtId: string, day: number, s: number, e: number) => {
    const slots = occ.get(courtId)?.get(day) || [];
    return !slots.some(([bs, be]) => s < be && e > bs);
  };
  const minutesOf = (d: Date) => (d.getUTCHours() - ET_OFFSET_HOURS) * 60 + d.getUTCMinutes();

  async function addBlock(day: number, courtIdx: number, startH: number, endH: number, title: string, type: "lesson" | "contract" | "maintenance") {
    const court = courts[courtIdx];
    const starts = etDate(day, startH), ends = etDate(day, endH);
    try {
      await createSingleBlock({ clubId, clubTimezone: TZ, courtId: court.id, startsAt: starts, endsAt: ends, title, blockType: type, notes: "[seed]" });
      markBusy(court.id, day, startH * 60, endH * 60);
      return true;
    } catch { return false; }
  }

  async function addReservation(day: number, courtIdx: number, startH: number, durMin: number, name: string) {
    const court = courts[courtIdx];
    const starts = etDate(day, startH);
    const ends = new Date(starts.getTime() + durMin * 60_000);
    try {
      await createStaffReservation({
        clubId, clubTimezone: TZ, courtId: court.id, startsAt: starts, endsAt: ends,
        customerName: name, customerEmail: emailFor(name),
        customerPhone: chance(0.6) ? `(908) 555-${String(Math.floor(1000 + Math.random() * 9000))}` : undefined,
        notes: "[seed]"
      });
      markBusy(court.id, day, startH * 60, startH * 60 + durMin);
      return true;
    } catch { return false; }
  }

  let resCount = 0, blockCount = 0;
  for (let day = 0; day <= 6; day++) {
    const dow = etDate(day, 12).getUTCDay(); // 0=Sun
    const isWeekend = dow === 0 || dow === 6;

    // recurring program blocks
    if (dow === 1 || dow === 3) { // Mon/Wed junior academy
      if (await addBlock(day, 0, 16, 17, "Junior Academy — Orange Ball", "lesson")) blockCount++;
      if (await addBlock(day, 0, 17, 18, "Junior Academy — Green Ball", "lesson")) blockCount++;
    }
    if (dow === 2 || dow === 4) { // Tue/Thu
      if (await addBlock(day, 2, 18, 19, "Cardio Tennis", "lesson")) blockCount++;
      if (await addBlock(day, 4, 8, 10, "Senior Round Robin", "contract")) blockCount++;
    }
    if (dow === 6) { // Saturday clinics
      if (await addBlock(day, 0, 9, 12, "Saturday Junior Clinics", "lesson")) blockCount++;
      if (await addBlock(day, 1, 9, 11, "Saturday Junior Clinics", "lesson")) blockCount++;
    }
    if (dow === 3 && day >= 0) { // Wednesday maintenance
      if (await addBlock(day, 3, 12, 13, "Net & windscreen check", "maintenance")) blockCount++;
    }

    // reservation windows: [startHour, endHour, density]
    const windows: Array<[number, number, number]> = isWeekend
      ? [[7, 13, 0.72], [13, 17, 0.45], [17, 20, 0.3]]
      : [[6, 9, 0.35], [9, 16, 0.18], [16, 21, 0.68]];

    for (const [wStart, wEnd, density] of windows) {
      for (let h = wStart; h < wEnd; h++) {
        const order = courts.map((_, i) => i).sort(() => Math.random() - 0.5);
        for (const ci of order) {
          if (!chance(density)) continue;
          const dur = chance(0.25) ? 90 : 60;
          const court = courts[ci];
          if (isFree(court.id, day, h * 60, h * 60 + dur)) {
            if (await addReservation(day, ci, h, dur, pick(MEMBERS))) resCount++;
          }
        }
      }
    }
  }
  console.log(`court events: ${resCount} reservations, ${blockCount} blocks`);

  // one cancellation request for tomorrow evening — the front-desk demo beat
  const cancelTarget = (await query<{ id: string }>(
    `SELECT id FROM court_events WHERE club_id=$1 AND event_type='reservation' AND notes='[seed]'
       AND starts_at::date = $2::date + 1 ORDER BY starts_at DESC LIMIT 1`,
    [clubId, todayEtDateString()]
  )).rows[0];
  if (cancelTarget) {
    await query("UPDATE court_events SET cancellation_requested_at=now() WHERE id=$1", [cancelTarget.id]);
    console.log("cancellation request planted on tomorrow's late reservation");
  }

  // ---- shop orders in every state ----
  const products = (await query<{ id: string; name: string; price_cents: number }>(
    "SELECT id, name, price_cents FROM products WHERE club_id=$1 AND active=true AND archived_at IS NULL", [clubId]
  )).rows;
  const restring = products.find((p) => p.name.includes("Restringing"))!;
  const regrip = products.find((p) => p.name.includes("Regripping"))!;
  const junior = products.find((p) => p.name.includes("Junior"))!;
  const juniorVariant = (await query<{ id: string }>(
    "SELECT id FROM product_variants WHERE product_id=$1 AND active=true ORDER BY sort_order NULLS LAST, created_at LIMIT 1", [junior.id]
  )).rows[0];

  type OrderSpec = {
    name: string; items: Array<{ productId: string; productVariantId?: string; quantity: number }>;
    status: "paid" | "ready_for_pickup" | "collected" | "canceled";
    createdDaysAgo: number; cancelReason?: string;
  };
  const specs: OrderSpec[] = [
    { name: "Mike Torres", items: [{ productId: restring.id, quantity: 1 }], status: "paid", createdDaysAgo: 0.3 },
    { name: "Ellen Park", items: [{ productId: regrip.id, quantity: 2 }], status: "paid", createdDaysAgo: 0.15 },
    { name: "Dana Whitfield", items: [{ productId: junior.id, productVariantId: juniorVariant?.id, quantity: 1 }], status: "ready_for_pickup", createdDaysAgo: 1.6 },
    { name: "Priya Raman", items: [{ productId: restring.id, quantity: 1 }], status: "collected", createdDaysAgo: 4 },
    { name: "Tom Okafor", items: [{ productId: restring.id, quantity: 1 }, { productId: regrip.id, quantity: 1 }], status: "collected", createdDaysAgo: 5.5 },
    { name: "Gary Epstein", items: [{ productId: junior.id, productVariantId: juniorVariant?.id, quantity: 1 }], status: "canceled", createdDaysAgo: 2.5, cancelReason: "Duplicate order — customer reorderded by phone" }
  ];

  const pickupLinks: string[] = [];
  for (const spec of specs) {
    const created = await createProductOrder({
      clubId, customerName: spec.name, customerEmail: emailFor(spec.name),
      customerPhone: `(908) 555-${String(Math.floor(1000 + Math.random() * 9000))}`,
      paymentMethod: "pay_at_pickup", items: spec.items
    });
    const orderId = created.order.id;
    const createdAt = new Date(Date.now() - spec.createdDaysAgo * 24 * 3600_000);
    const paidAt = new Date(createdAt.getTime() + 3600_000);
    const readyAt = new Date(paidAt.getTime() + 26 * 3600_000);
    const collectedAt = new Date(readyAt.getTime() + 20 * 3600_000);
    if (spec.status === "canceled") {
      await query(
        `UPDATE product_orders SET status='canceled', created_at=$2, canceled_at=$3, cancel_reason=$4, expires_at=now()+interval '2 days' WHERE id=$1`,
        [orderId, createdAt, paidAt, spec.cancelReason || "Cancelled"]
      );
    } else if (spec.status === "paid") {
      await query(
        `UPDATE product_orders SET status='paid', created_at=$2, paid_at=$3, expires_at=now()+interval '3 days' WHERE id=$1`,
        [orderId, createdAt, paidAt]
      );
      await sendOrderConfirmationEmail(orderId);
    } else if (spec.status === "ready_for_pickup") {
      await query(
        `UPDATE product_orders SET status='ready_for_pickup', created_at=$2, paid_at=$3, ready_at=$4, expires_at=now()+interval '3 days' WHERE id=$1`,
        [orderId, createdAt, paidAt, spec.createdDaysAgo < 2 ? new Date(Date.now() - 3 * 3600_000) : readyAt]
      );
      await sendOrderConfirmationEmail(orderId);
      await sendOrderReadyForPickupEmail(orderId);
    } else { // collected
      await query(
        `UPDATE product_orders SET status='collected', created_at=$2, paid_at=$3, ready_at=$4, collected_at=$5, expires_at=now()+interval '3 days' WHERE id=$1`,
        [orderId, createdAt, paidAt, readyAt, collectedAt]
      );
      await sendOrderConfirmationEmail(orderId);
      await sendOrderReadyForPickupEmail(orderId);
    }
    pickupLinks.push(`${spec.name} [${spec.status}] pickup token: ${created.pickupToken ?? "(see ciphertext)"}`);
  }
  console.log(`shop orders: ${specs.length} created with email artifacts`);

  // ---- analytics: 30 days of organic traffic with booking-funnel chains ----
  const base = `/clubs/${CLUB_SLUG}`;
  const contentPaths = [base, base, base, `${base}/shop`, `${base}/programs`, `${base}/contact`];
  const referrers = ["", "", "", "https://www.google.com/", "https://www.google.com/", "https://www.instagram.com/", "https://www.facebook.com/", "https://www.bing.com/"];
  let evCount = 0;
  for (let dayOff = -29; dayOff <= 0; dayOff++) {
    const isToday = dayOff === 0;
    const dow = etDate(dayOff, 12).getUTCDay();
    const weekend = dow === 0 || dow === 6;
    // slow growth over the month + weekend lift
    const growth = 1 + (29 + dayOff) * 0.012;
    const visitors = Math.round((weekend ? 24 : 17) * growth * (0.85 + Math.random() * 0.3));
    for (let v = 0; v < visitors; v++) {
      const visitorHash = crypto.randomBytes(8).toString("hex");
      const sessionId = crypto.randomBytes(6).toString("hex");
      const hourWeights = [6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21].map((h) => ({
        h, w: h < 9 ? 2 : h < 12 ? 4 : h < 16 ? 5 : h < 20 ? 9 : 6
      }));
      const totalW = hourWeights.reduce((s, x) => s + x.w, 0);
      let r = Math.random() * totalW, acc = 0, hour = 12;
      for (const x of hourWeights) { acc += x.w; if (r <= acc) { hour = x.h; break; } }
      const minute = Math.floor(Math.random() * 60);
      const ref = pick(referrers);
      const device = chance(0.58) ? "mobile" : chance(0.85) ? "desktop" : "tablet";
      const utm = chance(0.12) ? { source: "instagram", medium: "social", campaign: "holiday-clinic" } : { source: "", medium: "", campaign: "" };
      const rows: unknown[][] = [];
      // landing page
      rows.push([clubId, "pageview", pick(contentPaths), ref, utm.source, utm.medium, utm.campaign, device, visitorHash, sessionId, etDate(dayOff, hour, minute)]);
      // some visitors continue browsing
      if (chance(0.55)) rows.push([clubId, "pageview", pick(contentPaths), "", "", "", "", device, visitorHash, sessionId, etDate(dayOff, hour, minute + 2)]);
      // booking funnel chain — a subset of sessions
      if (chance(0.4)) {
        rows.push([clubId, "pageview", "/court-rentals", "", "", "", "", device, visitorHash, sessionId, etDate(dayOff, hour, minute + 3)]);
        if (chance(0.7)) {
          rows.push([clubId, "availability_check", "/court-rentals", "", "", "", "", device, visitorHash, sessionId, etDate(dayOff, hour, minute + 4)]);
          if (chance(0.4)) {
            rows.push([clubId, "hold_created", "/court-rentals", "", "", "", "", device, visitorHash, sessionId, etDate(dayOff, hour, minute + 5)]);
            if (chance(0.65)) {
              rows.push([clubId, "booking_confirmed", "/court-rentals", "", "", "", "", device, visitorHash, sessionId, etDate(dayOff, hour, minute + 6)]);
            }
          }
        }
      }
      // shop funnel — a smaller subset
      if (chance(0.22)) {
        rows.push([clubId, "pageview", `${base}/shop`, "", "", "", "", device, visitorHash, sessionId, etDate(dayOff, hour, minute + 3)]);
        if (chance(0.3)) rows.push([clubId, "shop_order_placed", `${base}/shop`, "", "", "", "", device, visitorHash, sessionId, etDate(dayOff, hour, minute + 5)]);
      }
      for (const row of rows) {
        const when = row[10] as Date;
        if (isToday && when.getTime() > Date.now()) continue;
        await query(
          `INSERT INTO analytics_events(club_id,event_type,path,referrer,utm_source,utm_medium,utm_campaign,device_type,visitor_hash,session_id,created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, row as never[]
        );
        evCount++;
      }
    }
  }
  console.log(`analytics: ${evCount} events across 30 days`);

  console.log("\n--- pickup tokens (money-beat artifacts) ---");
  for (const l of pickupLinks) console.log(l);
  console.log("\nSEED COMPLETE");
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => closePoolForTests());
