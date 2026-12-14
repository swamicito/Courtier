import fs from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { closePoolForTests, query } from "../src/lib/db";
import { createClubWithOwner } from "../src/lib/services/content";
import { upsertCourt, upsertRateBand, updateBookingPolicy } from "../src/lib/services/operations";
import { localDateMinutesToUtc } from "../src/lib/time";
import { DateTime } from "luxon";

export const TEST_DATABASE_URL = process.env.DATABASE_URL_TEST || "postgres://postgres:password@localhost:55432/tennis_club_saas_test";

function adminUrl() {
  const url = new URL(TEST_DATABASE_URL);
  url.pathname = "/postgres";
  return url.toString();
}

export async function prepareTestDatabase() {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  const dbName = new URL(TEST_DATABASE_URL).pathname.slice(1);
  const admin = new pg.Client({ connectionString: adminUrl() });
  await admin.connect();
  const exists = await admin.query("SELECT 1 FROM pg_database WHERE datname=$1", [dbName]);
  if (exists.rowCount === 0) await admin.query(`CREATE DATABASE "${dbName}"`);
  await admin.end();

  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations(filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const files = (await fs.readdir(path.join(process.cwd(), "migrations"))).filter((file) => file.endsWith(".sql")).sort();
  const appliedRows = await client.query<{ filename: string }>("SELECT filename FROM schema_migrations");
  const applied = new Set(appliedRows.rows.map((row) => row.filename));
  for (const file of files) {
    if (applied.has(file)) continue;
    await client.query("BEGIN");
    try {
      await client.query(await fs.readFile(path.join(process.cwd(), "migrations", file), "utf8"));
      await client.query("INSERT INTO schema_migrations(filename) VALUES ($1)", [file]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }
  await client.end();
}

export async function resetTestDatabase() {
  await query(`TRUNCATE TABLE
    transactional_emails, inventory_events, product_order_items, payments, payment_webhook_events, product_orders, product_variants, products,
    audit_log, platform_subscriptions, payment_settings, court_events, recurring_block_series,
    announcements, posts, program_sessions, staff_members, hours_overrides, operating_hours,
    booking_policies, rate_bands, courts, assets, site_contents, club_domains, club_memberships,
    clubs, user_sessions, users
    RESTART IDENTITY CASCADE`);
}

export async function shutdownTestDb() {
  await closePoolForTests();
}

export async function createFixtureClub(input: { name?: string; slug: string; ownerEmail: string }) {
  const userResult = await query<{ id: string }>(
    "INSERT INTO users(email,full_name,auth_provider) VALUES ($1,$2,'dev') RETURNING id",
    [input.ownerEmail, input.ownerEmail.split("@")[0]]
  );
  const ownerId = userResult.rows[0].id;
  const club = await createClubWithOwner({
    ownerUserId: ownerId,
    name: input.name || `Test Club ${input.slug}`,
    slug: input.slug,
    contactEmail: "club@example.test",
    phone: "555-0100",
    addressLine1: "1 Test Way",
    city: "Testville",
    region: "TS",
    postalCode: "00000",
    timezone: "America/New_York"
  });
  await updateBookingPolicy({
    clubId: club.id,
    minDurationMinutes: 60,
    maxDurationMinutes: 120,
    incrementMinutes: 30,
    minBookingNoticeMinutes: 60,
    maxBookingDays: 20,
    cancellationCutoffMinutes: 24 * 60,
    holdMinutes: 10,
    currency: "USD"
  });
  const court = await upsertCourt({ clubId: club.id, name: "Court 1", surface: "hard", indoor: true, sortOrder: 1, active: true });
  await upsertRateBand({ clubId: club.id, name: "Day", daysOfWeek: [1,2,3,4,5,6,7], startMinutes: 6 * 60, endMinutes: 16 * 60, hourlyRateCents: 3000, priority: 0, active: true });
  await upsertRateBand({ clubId: club.id, name: "Evening", daysOfWeek: [1,2,3,4,5,6,7], startMinutes: 16 * 60, endMinutes: 22 * 60, hourlyRateCents: 5000, priority: 1, active: true });
  return { ownerId, club, court };
}

export function clubTimeUtc(daysAhead: number, minutes: number, timezone = "America/New_York") {
  const date = DateTime.now().setZone(timezone).plus({ days: daysAhead }).toISODate()!;
  return localDateMinutesToUtc(date, minutes, timezone);
}

export function dateDaysAhead(daysAhead: number, timezone = "America/New_York") {
  return DateTime.now().setZone(timezone).plus({ days: daysAhead }).toISODate()!;
}
