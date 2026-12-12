import pg from "pg";
import { createClubWithOwner, defaultSiteContent, publishClubSite, saveDraftSiteContent, upsertProgram } from "../src/lib/services/content";
import { upsertCourt, upsertRateBand, upsertStaffMember, upsertOperatingHours } from "../src/lib/services/operations";
import { saveAsset } from "../src/lib/storage";
import { closePoolForTests } from "../src/lib/db";

const databaseUrl = process.env.DATABASE_URL || "postgres://postgres:password@localhost:55432/tennis_club_saas";
const client = new pg.Client({ connectionString: databaseUrl });

const PHOTOS = [
  "http://westfieldindoortennis.com/wp-content/uploads/2013/09/westfield1.jpg",
  "http://westfieldindoortennis.com/wp-content/uploads/2013/09/Westfield-indoor-tennis-clubs-NJ-IMG_0055-1-e1432736809615.jpg",
  "http://westfieldindoortennis.com/wp-content/uploads/2013/09/Westfield-Indoor-Tennis-Tournament-12u-Finals-2015-e1432737030347.jpg",
  "http://westfieldindoortennis.com/wp-content/uploads/2014/08/About-different-kinds-of-Tennis-Balls.jpg"
];

async function downloadPhoto(url: string, clubId: string, userId: string, index: number) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`photo fetch failed ${response.status}: ${url}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const file = new File([bytes], `westfield-facility-${index + 1}.jpg`, { type: "image/jpeg" });
  return saveAsset({ clubId, file, purpose: "site", createdBy: userId });
}

async function main() {
  await client.connect();
  const owner = await client.query("SELECT id FROM users WHERE email='owner@demotennis.example'");
  if (!owner.rows[0]) throw new Error("run npm run seed first — demo owner missing");
  const ownerId = owner.rows[0].id as string;

  const existing = await client.query("SELECT id FROM clubs WHERE slug='westfield-indoor-tennis-club'");
  if (existing.rows[0]) {
    console.log("club exists — finishing programs and publish");
    const clubId = existing.rows[0].id;
    const count = await client.query("SELECT count(*)::int AS n FROM program_sessions WHERE club_id=$1", [clubId]);
    if (count.rows[0].n < 4) {
      await upsertProgram({
        clubId, audience: "adult", title: "High School Intense — Fall/Winter",
        description: "Intense training block for high-school players preparing for team competition.",
        coachName: "Lexi Borr", ageRange: "14-18", level: "Advanced", scheduleText: "Fall/winter session",
        startDate: null, endDate: null, tuitionCents: null, registrationStatus: "inquiry", registrationUrl: "", featured: false, status: "published"
      });
      await upsertProgram({
        clubId, audience: "junior", title: "Junior Development — Winter Session",
        description: "Instruction beginning at age four — groups organized by age and level, from first rally through competitive junior play.",
        coachName: "Marcy Borr", ageRange: "4-17", level: "All levels", scheduleText: "After school & weekends",
        startDate: null, endDate: null, tuitionCents: null, registrationStatus: "open", registrationUrl: "", featured: true, status: "published"
      });
    }
    await publishClubSite(clubId, ownerId);
    console.log("WESTFIELD LIVE at /clubs/westfield-indoor-tennis-club");
    await client.end();
    return;
  }

  const club = await createClubWithOwner({
    ownerUserId: ownerId,
    name: "Westfield Indoor Tennis Club",
    contactEmail: "clubinfo@westfieldindoortennis.com",
    phone: "(908) 233-9480",
    addressLine1: "225 East Grove Street",
    addressLine2: "",
    city: "Westfield",
    region: "NJ",
    postalCode: "07090",
    country: "US",
    timezone: "America/New_York",
    description: "A Westfield institution since 1969 — five indoor deco-turf courts, state-of-the-art LED lighting, and programs for every level from age four through adult."
  });

  for (let i = 1; i <= 5; i += 1) {
    await upsertCourt({ clubId: club.id, name: `Court ${i}`, surface: "hard", indoor: true, sortOrder: i, active: true });
  }
  await upsertRateBand({ clubId: club.id, name: "All courts, anytime", daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startMinutes: 6 * 60, endMinutes: 23 * 60, hourlyRateCents: 4400, priority: 0, active: true });
  await upsertOperatingHours({
    clubId: club.id,
    hours: [
      { weekday: 1, openMinutes: 8 * 60, closeMinutes: 23 * 60, closed: false },
      { weekday: 2, openMinutes: 8 * 60, closeMinutes: 23 * 60, closed: false },
      { weekday: 3, openMinutes: 8 * 60, closeMinutes: 23 * 60, closed: false },
      { weekday: 4, openMinutes: 8 * 60, closeMinutes: 23 * 60, closed: false },
      { weekday: 5, openMinutes: 7 * 60, closeMinutes: 18 * 60, closed: false },
      { weekday: 6, openMinutes: 7 * 60, closeMinutes: 18 * 60, closed: false },
      { weekday: 7, openMinutes: 7 * 60, closeMinutes: 18 * 60, closed: false }
    ]
  });

  await upsertStaffMember({ clubId: club.id, name: "Marcy Borr", roleTitle: "Head Tennis Professional", email: "clubinfo@westfieldindoortennis.com", phone: "(908) 233-9480", bio: "Head Tennis Professional, leading programs for adults and juniors across all levels.", sortOrder: 1, visible: true });
  await upsertStaffMember({ clubId: club.id, name: "Lexi Borr", roleTitle: "Head Pro", email: "clubinfo@westfieldindoortennis.com", phone: "(908) 233-9480", bio: "Head Pro — private instruction and player development.", sortOrder: 2, visible: true });

  const photoAssets = [];
  for (let i = 0; i < PHOTOS.length; i += 1) {
    try {
      photoAssets.push(await downloadPhoto(PHOTOS[i], club.id, ownerId, i));
    } catch (error) {
      console.warn(`photo ${i + 1} skipped:`, error instanceof Error ? error.message : error);
    }
  }
  console.log(`imported ${photoAssets.length} photos`);

  const draft = defaultSiteContent(club);
  draft.theme = "noir-open";
  draft.hero.headline = "Five decades of tennis. One Westfield institution.";
  draft.hero.subheadline = "Five indoor deco-turf courts under state-of-the-art LED lighting. Hourly rentals, no membership required — programs for every level, age four through adult.";
  draft.hero.ctaLabel = "Book a court — $44/hr";
  draft.copy.aboutBody = "A Westfield business establishment since 1969, the club hosts five indoor deco-turf courts, men's and women's lounges, and a new state-of-the-art LED lighting system. Contract court time, racket sales and restringing, USTA adult leagues, men's ladder, and Central Jersey women's traveling teams.";
  draft.copy.rentalsIntro = "Hourly court rentals without any membership needed. All courts, anytime — $44 per hour. Call (908) 233-9480 or book online.";
  draft.copy.adultProgramsIntro = "Group lessons at every level — novice through advanced beginner, low intermediate through team 3.0 and 3.5. Form your own group of six players and pick your day and time.";
  draft.copy.juniorProgramsIntro = "Junior instruction beginning at age four, from first rally through high-school intense training. Groups organized by age and level.";
  draft.brand.primary = "#d8e94e";
  draft.brand.accent = "#d8e94e";
  if (photoAssets[0]) draft.hero.imageAssetId = photoAssets[0].id;
  draft.brand.photoAssetIds = photoAssets.map((asset) => asset.id);
  await saveDraftSiteContent(club.id, draft, ownerId);

  await upsertProgram({
    clubId: club.id,
    audience: "adult",
    title: "Cardio Tennis — Saturday Mornings",
    description: "High-energy cardio session — register weekly, Saturdays 9:30-10:30 AM.",
    coachName: "Marcy Borr",
    ageRange: "18+",
    level: "All levels",
    scheduleText: "Saturdays 9:30-10:30 AM",
    startDate: null,
    endDate: null,
    tuitionCents: 4800,
    registrationStatus: "open",
    registrationUrl: "",
    featured: true,
    status: "published"
  });
  await upsertProgram({
    clubId: club.id,
    audience: "adult",
    title: "Adult Group Lessons — Winter Session",
    description: "Novice through advanced beginner, low intermediate through team 3.0 and 3.5. Weeknight, weekday, and weekend sections — or form your own group of six and pick your day and time.",
    coachName: "Marcy Borr",
    ageRange: "18+",
    level: "Novice – Advanced",
    scheduleText: "Weeknights, weekdays & weekends",
    startDate: null,
    endDate: null,
    tuitionCents: null,
    registrationStatus: "open",
    registrationUrl: "",
    featured: false,
    status: "published"
  });
  await upsertProgram({
    clubId: club.id,
    audience: "adult",
    title: "High School Intense — Fall/Winter",
    description: "Intense training block for high-school players preparing for team competition.",
    coachName: "Lexi Borr",
    ageRange: "14-18",
    level: "Advanced",
    scheduleText: "Fall/winter session",
    startDate: null,
    endDate: null,
    tuitionCents: null,
    registrationStatus: "inquiry",
    registrationUrl: "",
    featured: false,
    status: "published"
  });
  await upsertProgram({
    clubId: club.id,
    audience: "junior",
    title: "Junior Development — Winter Session",
    description: "Instruction beginning at age four — groups organized by age and level, from first rally through competitive junior play.",
    coachName: "Marcy Borr",
    ageRange: "4-17",
    level: "All levels",
    scheduleText: "After school & weekends",
    startDate: null,
    endDate: null,
    tuitionCents: null,
    registrationStatus: "open",
    registrationUrl: "",
    featured: true,
    status: "published"
  });

  await publishClubSite(club.id, ownerId);
  console.log(`WESTFIELD LIVE at /clubs/${club.slug}`);
  await client.end();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePoolForTests().catch(() => undefined);
  });
