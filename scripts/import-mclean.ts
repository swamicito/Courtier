/**
 * Private, reversible McLean Racquet & Health Club pilot tenant.
 * - Unpublished draft only: preview through the authenticated dashboard.
 * - No real member data, no scraped photography, no outbound anything.
 * - Idempotent: safe to re-run. Fixtures are sourced from public documentation
 *   and must be reviewed with staff before becoming live rules.
 */
import pg from "pg";
import { createClubWithOwner, defaultSiteContent, saveDraftSiteContent, upsertProgram } from "../src/lib/services/content";
import { upsertCourt, upsertRateBand, upsertStaffMember, upsertOperatingHours } from "../src/lib/services/operations";
import { closePoolForTests } from "../src/lib/db";

const databaseUrl = process.env.DATABASE_URL || "postgres://postgres:password@localhost:55432/tennis_club_saas";
const client = new pg.Client({ connectionString: databaseUrl });
const SLUG = "mclean-racquet-health-club";

async function main() {
  await client.connect();
  const owner = await client.query("SELECT id FROM users WHERE email='owner@demotennis.example'");
  if (!owner.rows[0]) throw new Error("run npm run seed first — demo owner missing");
  const ownerId = owner.rows[0].id as string;

  const existing = await client.query("SELECT id FROM clubs WHERE slug=$1", [SLUG]);
  let club: { id: string };
  if (existing.rows[0]) {
    console.log("mclean tenant exists — topping up fixtures idempotently");
    club = { id: existing.rows[0].id };
  } else {
  club = await createClubWithOwner({
    ownerUserId: ownerId,
    name: "McLean Racquet & Health Club",
    contactEmail: "mrhcinfo@gmail.com",
    phone: "(703) 356-3300",
    addressLine1: "1472 Chain Bridge Road",
    addressLine2: "",
    city: "McLean",
    region: "VA",
    postalCode: "22101",
    country: "US",
    timezone: "America/New_York",
    description: "A private family club in McLean, Virginia — five indoor tennis courts, six international squash courts, fitness, a salt-water pool, and the Serve Bistro."
  });
  console.log("created club", club.id);
  }

  const courtCount = await client.query("SELECT count(*)::int AS n FROM courts WHERE club_id=$1", [club.id]);
  const programCount = await client.query("SELECT count(*)::int AS n FROM program_sessions WHERE club_id=$1", [club.id]);
  if (courtCount.rows[0].n === 0) {
  // tennis courts — Highland 3M surface per public documentation
  for (let i = 1; i <= 5; i += 1) {
    await upsertCourt({ clubId: club.id, name: `Tennis ${i}`, surface: "hard", indoor: true, sortOrder: i, active: true });
  }
  // squash courts as bookable inventory (fixture — pending club approval of the model)
  for (let i = 1; i <= 3; i += 1) {
    await upsertCourt({ clubId: club.id, name: `Squash ${i}`, surface: "squash", indoor: true, sortOrder: 10 + i, active: true });
  }

  // member club: no standard public court fee. A nominal guest band exists so the
  // inventory engine functions; member-rate rules arrive with the eligibility module.
  await upsertRateBand({ clubId: club.id, name: "Guest court time (fixture)", daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startMinutes: 6 * 60, endMinutes: 22 * 60, hourlyRateCents: 0, priority: 0, active: true });

  // hours are fixtures pending verification with the club
  await upsertOperatingHours({
    clubId: club.id,
    hours: [
      { weekday: 1, openMinutes: 6 * 60, closeMinutes: 22 * 60, closed: false },
      { weekday: 2, openMinutes: 6 * 60, closeMinutes: 22 * 60, closed: false },
      { weekday: 3, openMinutes: 6 * 60, closeMinutes: 22 * 60, closed: false },
      { weekday: 4, openMinutes: 6 * 60, closeMinutes: 22 * 60, closed: false },
      { weekday: 5, openMinutes: 6 * 60, closeMinutes: 21 * 60, closed: false },
      { weekday: 6, openMinutes: 7 * 60, closeMinutes: 20 * 60, closed: false },
      { weekday: 7, openMinutes: 7 * 60, closeMinutes: 20 * 60, closed: false }
    ]
  });

  // coaching staff as publicly documented
  await upsertStaffMember({ clubId: club.id, name: "Griff Lamkin", roleTitle: "Director of Tennis", email: "mrhc.griff@gmail.com", phone: "(703) 356-3300", bio: "Director of Tennis — leads the adult clinic program and player development across all levels.", sortOrder: 1, visible: true });
  await upsertStaffMember({ clubId: club.id, name: "Barb Lamkin", roleTitle: "Tennis Professional", email: "mrhcinfo@gmail.com", phone: "(703) 356-3300", bio: "Tennis professional — ladies clinics and doubles training.", sortOrder: 2, visible: true });
  await upsertStaffMember({ clubId: club.id, name: "Kristina Georgieva", roleTitle: "Tennis Professional", email: "mrhcinfo@gmail.com", phone: "(703) 356-3300", bio: "Tennis professional — junior pathway and private instruction.", sortOrder: 3, visible: true });
  await upsertStaffMember({ clubId: club.id, name: "Darius Firousgar", roleTitle: "Tennis Professional", email: "mrhcinfo@gmail.com", phone: "(703) 356-3300", bio: "Tennis professional — evening men's clinics and private instruction.", sortOrder: 4, visible: true });

  }
  if (programCount.rows[0].n > 0) {
    console.log("courts/hours/staff/programs already seeded — refreshing draft content only");
  }
  // documented fixtures — pending staff review before becoming live rules.
  // Idempotent per club+title: re-runs refresh copy in place.
  async function upsertProgramByTitle(input: Parameters<typeof upsertProgram>[0]) {
    const existing = await client.query("SELECT id FROM program_sessions WHERE club_id=$1 AND title=$2", [input.clubId, input.title]);
    return upsertProgram({ ...input, id: existing.rows[0]?.id });
  }
  await upsertProgramByTitle({
    clubId: club.id, audience: "junior", title: "Junior Winter/Spring — Tuesday 10 & Under",
    description: "A full-hour weekly class through the winter/spring season, beginning the week of February 1 — rallying, stroke foundations, and the first steps toward match play.",
    coachName: "Kristina Georgieva", ageRange: "10 & under", level: "Development", scheduleText: "Tuesdays 4:00–5:00 pm",
    startDate: null, endDate: null, tuitionCents: 59600, registrationStatus: "inquiry", registrationUrl: "", featured: true, status: "published"
  });
  await upsertProgramByTitle({
    clubId: club.id, audience: "junior", title: "Junior Winter/Spring — Thursday 7 & Under",
    description: "A half-hour weekly class for the youngest players — red-ball rallying, movement games, and the first joy of the court.",
    coachName: "Kristina Georgieva", ageRange: "7 & under", level: "Red ball", scheduleText: "Thursdays 4:00–4:30 pm",
    startDate: null, endDate: null, tuitionCents: 29800, registrationStatus: "inquiry", registrationUrl: "", featured: false, status: "published"
  });
  await upsertProgramByTitle({
    clubId: club.id, audience: "adult", title: "Adult Clinics — leveled weekly training",
    description: "NTRP-leveled weekly training with Griff, Barb, Darius and Kristina — mixed, ladies' and men's groups from 2.5 through 4.5, mornings and evenings.",
    coachName: "Griff Lamkin", ageRange: "18+", level: "2.5–4.5", scheduleText: "Daily — see club schedule",
    startDate: null, endDate: null, tuitionCents: 23200, registrationStatus: "inquiry", registrationUrl: "", featured: true, status: "published"
  });
  await upsertProgramByTitle({
    clubId: club.id, audience: "adult", title: "Cardio Tennis",
    description: "A high-energy workout on court — music, movement, and more balls hit in an hour than most hit in a week.",
    coachName: "Rob", ageRange: "18+", level: "All levels", scheduleText: "Weekly",
    startDate: null, endDate: null, tuitionCents: null, registrationStatus: "inquiry", registrationUrl: "", featured: false, status: "published"
  });

  // site content — clubhouse preset, draft only, never published in the pilot
  const fullClub = (await client.query("SELECT * FROM clubs WHERE id=$1", [club.id])).rows[0];
  const content = defaultSiteContent(fullClub) as unknown as Record<string, unknown>;
  content.theme = "clubhouse";
  const hero = content.hero as Record<string, unknown>;
  hero.headline = "Five indoor courts. One family club.";
  await saveDraftSiteContent(club.id, content, ownerId);
  console.log("draft site content saved — theme: clubhouse (UNPUBLISHED pilot)");

  console.log("\nMCLEAN PILOT READY — private preview via dashboard only:");
  console.log(`  /dashboard/${club.id}/preview`);
  console.log("nothing is public; no assets scraped; fixtures pending club approval");
  await client.end();
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => closePoolForTests());
