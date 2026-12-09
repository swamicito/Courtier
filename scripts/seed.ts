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
  await upsertProduct({ clubId: club.id, name: "Demo Club Tee", description: "DEMO DATA: cotton shirt with fictional Demo Tennis Club mark.", priceCents: 2800, inventoryCount: 12, pickupInstructions: "Pick up at the front desk during staffed hours.", active: true });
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
  }
  console.log("Demo sign-ins: owner@demotennis.example, frontdesk@demotennis.example, editor@demotennis.example, owner@riverside.example");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => { await closePoolForTests(); await client.end(); });
