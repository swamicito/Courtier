import { DateTime } from "luxon";
import pg from "pg";
import { closePoolForTests } from "../src/lib/db";
import { createClubWithOwner, defaultSiteContent, publishClubSite, saveDraftSiteContent, upsertAnnouncement, upsertPost, upsertProgram } from "../src/lib/services/content";
import { upsertCourt, upsertRateBand, upsertStaffMember, updateBookingPolicy, upsertOperatingHours, upsertHoursOverride } from "../src/lib/services/operations";
import { createRecurringBlockSeries, createStaffReservation } from "../src/lib/services/bookings";
import { upsertProduct } from "../src/lib/services/shop";
import { localDateMinutesToUtc } from "../src/lib/time";

const databaseUrl = process.env.DATABASE_URL || "postgres://postgres:password@localhost:55432/tennis_club_saas";
const client = new pg.Client({ connectionString: databaseUrl });

async function userByEmail(email: string, name: string) {
  const result = await client.query<{ id: string }>(
    `INSERT INTO users(email,full_name,auth_provider) VALUES ($1,$2,'dev')
     ON CONFLICT (email) DO UPDATE SET full_name=excluded.full_name RETURNING id`,
    [email, name]
  );
  return result.rows[0].id;
}

async function clubExists(slug: string) {
  const result = await client.query("SELECT id FROM clubs WHERE slug=$1", [slug]);
  return result.rows[0]?.id as string | undefined;
}

async function seedDemoTennis(ownerId: string) {
  if (await clubExists("demo-tennis")) {
    console.log("demo-tennis already seeded");
    return;
  }
  const club = await createClubWithOwner({
    ownerUserId: ownerId,
    name: "Demo Tennis Club",
    slug: "demo-tennis",
    contactEmail: "hello@demotennis.example",
    phone: "(555) 013-8400",
    addressLine1: "100 Rally Way",
    city: "Springfield",
    region: "NJ",
    postalCode: "07081",
    timezone: "America/New_York",
    description: "DEMO DATA: a fictional five-court indoor tennis club used to evaluate the product."
  });
  await updateBookingPolicy({
    clubId: club.id,
    minDurationMinutes: 60,
    maxDurationMinutes: 120,
    incrementMinutes: 30,
    minBookingNoticeMinutes: 120,
    maxBookingDays: 10,
    cancellationCutoffMinutes: 24 * 60,
    holdMinutes: 10,
    currency: "USD"
  });
  await upsertOperatingHours({
    clubId: club.id,
    hours: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, openMinutes: 6 * 60, closeMinutes: 22 * 60, closed: false })).concat([
      { weekday: 6, openMinutes: 8 * 60, closeMinutes: 20 * 60, closed: false },
      { weekday: 7, openMinutes: 8 * 60, closeMinutes: 18 * 60, closed: false }
    ])
  });
  const courts = [];
  for (let i = 1; i <= 5; i += 1) {
    courts.push(await upsertCourt({ clubId: club.id, name: `Court ${i}`, surface: "hard", indoor: true, sortOrder: i, active: true }));
  }
  await upsertRateBand({ clubId: club.id, name: "Off-peak", daysOfWeek: [1, 2, 3, 4, 5], startMinutes: 6 * 60, endMinutes: 16 * 60, hourlyRateCents: 3200, priority: 0, active: true });
  await upsertRateBand({ clubId: club.id, name: "Prime time", daysOfWeek: [1, 2, 3, 4, 5], startMinutes: 16 * 60, endMinutes: 22 * 60, hourlyRateCents: 4600, priority: 1, active: true });
  await upsertRateBand({ clubId: club.id, name: "Weekend", daysOfWeek: [6, 7], startMinutes: 8 * 60, endMinutes: 20 * 60, hourlyRateCents: 4000, priority: 0, active: true });
  await upsertStaffMember({ clubId: club.id, name: "Maya Chen", roleTitle: "Club Manager", email: "maya@demotennis.example", phone: "(555) 013-8401", bio: "DEMO DATA: fictional manager and junior program lead.", sortOrder: 1, visible: true });
  await upsertStaffMember({ clubId: club.id, name: "Andre Silva", roleTitle: "Head Professional", email: "andre@demotennis.example", phone: "(555) 013-8402", bio: "DEMO DATA: fictional head professional.", sortOrder: 2, visible: true });

  const draft = defaultSiteContent(club);
  draft.features.shopEnabled = true;
  draft.hero.headline = "Five indoor courts. One welcoming club.";
  draft.hero.subheadline = "DEMO DATA: book courts, join seasonal programs, and play year-round at Demo Tennis Club.";
  draft.copy.aboutBody = "DEMO DATA: Demo Tennis Club is a fictional independent club with five indoor hard courts, seasonal adult and junior programming, weekly contracts, private lessons, and a small pickup-only pro shop.";
  draft.theme = "noir-open";
  await saveDraftSiteContent(club.id, draft, ownerId);

  const nextMonday = DateTime.now().setZone(club.timezone).plus({ weeks: 1 }).startOf("week").toISODate()!;
  await upsertProgram({
    clubId: club.id,
    audience: "adult",
    title: "Winter Adult Drills",
    description: "DEMO DATA: high-energy doubles patterns, footwork, and point play for intermediate adults.",
    coachName: "Andre Silva",
    ageRange: "18+",
    level: "Intermediate",
    scheduleText: "Tuesdays 7:00-8:30 PM",
    startDate: nextMonday,
    endDate: DateTime.fromISO(nextMonday).plus({ weeks: 8 }).toISODate(),
    tuitionCents: 24000,
    registrationStatus: "open",
    registrationUrl: "https://example.com/demo-adult-registration",
    featured: true,
    status: "published"
  });
  await upsertProgram({
    clubId: club.id,
    audience: "junior",
    title: "Winter Junior Orange Ball",
    description: "DEMO DATA: rally-building junior session for ages 8-10 with games-based instruction.",
    coachName: "Maya Chen",
    ageRange: "8-10",
    level: "Beginner",
    scheduleText: "Saturdays 10:00-11:00 AM",
    startDate: nextMonday,
    endDate: DateTime.fromISO(nextMonday).plus({ weeks: 8 }).toISODate(),
    tuitionCents: 18000,
    registrationStatus: "waitlist",
    registrationUrl: "https://example.com/demo-junior-registration",
    featured: true,
    status: "published"
  });
  const now = DateTime.now().setZone(club.timezone);
  await upsertAnnouncement({
    clubId: club.id,
    title: "DEMO: Holiday maintenance closure",
    body: "DEMO DATA: all courts close at 3 PM for annual floor maintenance. Please plan bookings accordingly.",
    severity: "warning",
    startsAt: now.minus({ days: 1 }).toUTC().toJSDate(),
    endsAt: now.plus({ days: 10 }).toUTC().toJSDate(),
    status: "published"
  });
  await upsertPost({
    clubId: club.id,
    title: "DEMO: Winter program registration is open",
    body: "DEMO DATA: adult drills and junior orange ball sessions are now posted for the winter season. Members can review dates, tuition, and registration status online.",
    linkUrl: "/clubs/demo-tennis/programs/adult",
    linkLabel: "View adult programs",
    featuredHome: true,
    status: "published"
  });
  await upsertProduct({
    clubId: club.id,
    name: "Demo Club Tee",
    description: "DEMO DATA: cotton shirt with fictional Demo Tennis Club mark.",
    sku: "TEE-DEMO",
    priceCents: 2800,
    inventoryCount: 0,
    lowStockThreshold: 2,
    pickupInstructions: "Pick up at the front desk during staffed hours.",
    active: true,
    variants: [
      { name: "Small", sku: "TEE-DEMO-S", priceCents: 2800, inventoryCount: 4, lowStockThreshold: 2, active: true, sortOrder: 0 },
      { name: "Medium", sku: "TEE-DEMO-M", priceCents: 2800, inventoryCount: 5, lowStockThreshold: 2, active: true, sortOrder: 1 },
      { name: "Large", sku: "TEE-DEMO-L", priceCents: 2800, inventoryCount: 3, lowStockThreshold: 2, active: true, sortOrder: 2 }
    ]
  });
  await upsertProduct({ clubId: club.id, name: "Pro Overgrip 3-pack", description: "DEMO DATA: white tacky overgrip bundle.", priceCents: 900, inventoryCount: 4, pickupInstructions: "Ask the front desk for grip installation help.", active: true });

  const blockDate = DateTime.now().setZone(club.timezone).plus({ days: 2 });
  const dateIso = blockDate.weekday === 7 ? blockDate.plus({ days: 1 }).toISODate()! : blockDate.toISODate()!;
  await createRecurringBlockSeries({
    clubId: club.id,
    clubTimezone: club.timezone,
    courtId: courts[0].id,
    firstDateIso: dateIso,
    startMinutes: 18 * 60,
    endMinutes: 19 * 60,
    occurrences: 8,
    title: "DEMO: Weekly contract - Rivera group",
    blockType: "contract",
    notes: "Seeded recurring contract block"
  });
  const reservationDate = DateTime.fromISO(dateIso).plus({ days: 1 }).toISODate()!;
  await createStaffReservation({
    clubId: club.id,
    clubTimezone: club.timezone,
    courtId: courts[1].id,
    startsAt: localDateMinutesToUtc(reservationDate, 10 * 60, club.timezone),
    endsAt: localDateMinutesToUtc(reservationDate, 11 * 60, club.timezone),
    customerName: "DEMO Walk-in Player",
    customerPhone: "(555) 010-2222",
    notes: "Seeded demo phone/walk-in reservation"
  });
  const closureDate = DateTime.now().setZone(club.timezone).plus({ days: 9 }).toISODate()!;
  await upsertHoursOverride({ clubId: club.id, date: closureDate, openMinutes: 8 * 60, closeMinutes: 15 * 60, closed: false, reason: "DEMO: early floor maintenance closure" });
  await publishClubSite(club.id, ownerId);
  console.log("seeded demo-tennis");
}

async function seedRiverside(ownerId: string) {
  if (await clubExists("riverside-racquet")) {
    console.log("riverside-racquet already seeded");
    return;
  }
  const club = await createClubWithOwner({
    ownerUserId: ownerId,
    name: "Riverside Racquet Club",
    slug: "riverside-racquet",
    contactEmail: "frontdesk@riverside.example",
    phone: "(555) 019-1200",
    addressLine1: "22 River Road",
    city: "Kingston",
    region: "NY",
    postalCode: "12401",
    timezone: "America/New_York",
    description: "DEMO DATA: fictional second club used to prove tenant isolation and repeatable onboarding."
  });
  await upsertCourt({ clubId: club.id, name: "Court A", surface: "clay", indoor: true, sortOrder: 1, active: true });
  await upsertCourt({ clubId: club.id, name: "Court B", surface: "clay", indoor: true, sortOrder: 2, active: true });
  await upsertRateBand({ clubId: club.id, name: "All day", daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startMinutes: 6 * 60, endMinutes: 22 * 60, hourlyRateCents: 3000, priority: 0, active: true });
  const draft = defaultSiteContent(club);
  draft.preset = "coastal";
  draft.brand.primary = "#155E75";
  draft.brand.accent = "#F4C95D";
  draft.hero.headline = "Clay-court tennis by the river.";
  draft.copy.aboutBody = "DEMO DATA: Riverside Racquet Club is fictional and exists to verify multi-tenant operation.";
  await saveDraftSiteContent(club.id, draft, ownerId);
  await publishClubSite(club.id, ownerId);
  console.log("seeded riverside-racquet");
}

async function insertSeededAnalyticsEvent(input: {
  clubId: string;
  eventType: string;
  path: string;
  sessionId: string;
  visitorHash: string;
  createdAt: DateTime;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  deviceType?: string;
  country?: string;
  durationMs?: number | null;
}) {
  await client.query(
    `INSERT INTO analytics_events(
      club_id,event_type,path,referrer,utm_source,utm_medium,utm_campaign,country,device_type,visitor_hash,session_id,duration_ms,created_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [
      input.clubId,
      input.eventType,
      input.path,
      input.referrer || "",
      input.utmSource || "",
      input.utmMedium || "",
      input.utmCampaign || "",
      input.country || "",
      input.deviceType || "desktop",
      input.visitorHash,
      input.sessionId,
      input.durationMs ?? null,
      input.createdAt.toUTC().toJSDate()
    ]
  );
}

async function seedDemoAnalytics(clubId: string) {
  const existing = await client.query("SELECT 1 FROM analytics_events WHERE club_id=$1 LIMIT 1", [clubId]);
  if (existing.rows[0]) return;
  const paths = ["/", "/programs/adult", "/programs/junior", "/updates", "/contact"];
  const referrers = [
    { referrer: "", utmSource: "", utmMedium: "", utmCampaign: "" },
    { referrer: "https://google.com/search", utmSource: "", utmMedium: "", utmCampaign: "" },
    { referrer: "https://instagram.com/demo tennis", utmSource: "instagram", utmMedium: "social", utmCampaign: "winter-programs" },
    { referrer: "https://localnews.example/best-indoor-tennis", utmSource: "localnews", utmMedium: "referral", utmCampaign: "club-guide" }
  ];
  const now = DateTime.now().setZone("America/New_York");
  for (let dayOffset = 29; dayOffset >= 0; dayOffset -= 1) {
    const day = now.minus({ days: dayOffset }).set({ hour: 8, minute: 0, second: 0, millisecond: 0 });
    const sessionCount = 6 + ((30 - dayOffset) % 5);
    for (let index = 0; index < sessionCount; index += 1) {
      const rank = (index + dayOffset) % 10;
      const sessionId = `seed-${dayOffset}-${index}`;
      const visitorHash = `seed-visitor-${(dayOffset + index) % 23}`;
      const source = referrers[(index + dayOffset) % referrers.length];
      const deviceType = index % 5 === 0 ? "tablet" : index % 2 === 0 ? "mobile" : "desktop";
      const country = index % 11 === 0 ? "CA" : "US";
      const base = { clubId, sessionId, visitorHash, deviceType, country, ...source };
      const start = day.plus({ minutes: (index * 43 + dayOffset * 7) % 650 });
      await insertSeededAnalyticsEvent({ ...base, eventType: "pageview", path: "/", createdAt: start });
      if (rank >= 2) {
        const secondPath = paths[(index + dayOffset) % paths.length];
        await insertSeededAnalyticsEvent({ ...base, eventType: "pageview", path: secondPath, createdAt: start.plus({ minutes: 2 }) });
      }
      if (rank >= 3) await insertSeededAnalyticsEvent({ ...base, eventType: "pageview", path: "/court-rentals", createdAt: start.plus({ minutes: 4 }) });
      if (rank >= 4) await insertSeededAnalyticsEvent({ ...base, eventType: "availability_check", path: "/court-rentals", createdAt: start.plus({ minutes: 5 }) });
      if (rank >= 7) await insertSeededAnalyticsEvent({ ...base, eventType: "hold_created", path: "/court-rentals", createdAt: start.plus({ minutes: 7 }) });
      if (rank >= 9) await insertSeededAnalyticsEvent({ ...base, eventType: "booking_confirmed", path: "/court-rentals", createdAt: start.plus({ minutes: 9 }) });
      await insertSeededAnalyticsEvent({ ...base, eventType: "engagement", path: "/", createdAt: start.plus({ minutes: rank >= 2 ? 11 : 1 }), durationMs: (rank >= 2 ? 10 : 1) * 60_000 });
    }
  }
  console.log("seeded demo analytics");
}

async function main() {
  await client.connect();
  const demoOwner = await userByEmail("owner@demotennis.example", "Demo Owner");
  const frontDesk = await userByEmail("frontdesk@demotennis.example", "Demo Front Desk");
  const editor = await userByEmail("editor@demotennis.example", "Demo Content Editor");
  const riversideOwner = await userByEmail("owner@riverside.example", "Riverside Owner");
  await seedDemoTennis(demoOwner);
  await seedRiverside(riversideOwner);
  const demoClub = await client.query("SELECT id FROM clubs WHERE slug='demo-tennis'");
  if (demoClub.rows[0]) {
    for (const [userId, role] of [[frontDesk, "front_desk"], [editor, "content_editor"]] as const) {
      await client.query(
        "INSERT INTO club_memberships(club_id,user_id,role) VALUES ($1,$2,$3) ON CONFLICT (club_id,user_id) DO UPDATE SET role=excluded.role",
        [demoClub.rows[0].id, userId, role]
      );
    }
    await seedDemoAnalytics(demoClub.rows[0].id);
  }
  console.log("Demo sign-ins: owner@demotennis.example, frontdesk@demotennis.example, editor@demotennis.example, owner@riverside.example");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => { await closePoolForTests(); await client.end(); });
