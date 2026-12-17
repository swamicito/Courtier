import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { DateTime } from "luxon";
import { closePoolForTests } from "../src/lib/db";
import {
  createClubWithOwner,
  defaultSiteContent,
  publishClubSite,
  saveDraftSiteContent,
  updateClubIdentity,
  upsertAnnouncement,
  upsertPost,
  upsertProgram
} from "../src/lib/services/content";
import {
  updateBookingPolicy,
  upsertCourt,
  upsertOperatingHours,
  upsertRateBand,
  upsertStaffMember
} from "../src/lib/services/operations";
import { putObject, saveAsset, statObject } from "../src/lib/storage";

function loadEnvFile(filename: string) {
  if (!fs.existsSync(filename)) return;
  for (const line of fs.readFileSync(filename, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key] !== undefined) continue;
    let value = rawValue.trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvFile(".env.demo.local");
loadEnvFile(".env.local");
if (process.env.S3_BUCKET && !process.env.OBJECT_STORAGE) process.env.OBJECT_STORAGE = "s3";

const databaseUrl = process.env.DATABASE_URL || "postgres://postgres:password@localhost:55432/tennis_club_saas";
const client = new pg.Client({ connectionString: databaseUrl });
const SLUG = "little-silver-tennis-club";
const FIXTURES = path.join(process.cwd(), "scripts/fixtures/little-silver");

const IMAGE_FILES: Array<{ file: string; width: number; height: number }> = [
  { file: "LSTC_PrimaryLogo.png", width: 1080, height: 1080 },
  { file: "lstc-hero.webp", width: 2200, height: 1467 },
  { file: "lstc-adult.webp", width: 1800, height: 1200 },
  { file: "lstc-junior.webp", width: 1800, height: 1200 },
  { file: "lstc-camp.webp", width: 1800, height: 1350 },
  { file: "lstc-peewee.webp", width: 1400, height: 1957 },
  { file: "lstc-lessons.webp", width: 1400, height: 2100 },
  { file: "lstc-shop.webp", width: 1800, height: 1004 },
  { file: "lstc-contracts.webp", width: 1800, height: 1200 },
  { file: "lstc-visit.webp", width: 1400, height: 2100 },
  { file: "lstc-outdoors.webp", width: 1800, height: 1724 }
];

function contentTypeFor(filename: string) {
  if (filename.endsWith(".png")) return "image/png";
  if (filename.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

async function importImage(clubId: string, ownerId: string, input: { file: string; width: number; height: number }) {
  const existing = await client.query<{
    id: string;
    storage_key: string;
    content_type: string;
  }>("SELECT id, storage_key, content_type FROM assets WHERE club_id=$1 AND filename=$2 ORDER BY created_at LIMIT 1", [clubId, input.file]);
  const bytes = fs.readFileSync(path.join(FIXTURES, input.file));
  if (existing.rows[0]) {
    const asset = existing.rows[0];
    const stat = await statObject(asset.storage_key, asset.content_type);
    if (!stat) await putObject(asset.storage_key, bytes, asset.content_type);
    await client.query("UPDATE assets SET width=$2,height=$3 WHERE id=$1", [asset.id, input.width, input.height]);
    return asset.id;
  }
  const file = new File([bytes], input.file, { type: contentTypeFor(input.file) });
  const asset = await saveAsset({
    clubId,
    file,
    purpose: "site",
    createdBy: ownerId,
    width: input.width,
    height: input.height
  });
  return asset.id;
}

async function upsertCourtByName(input: Parameters<typeof upsertCourt>[0]) {
  const existing = await client.query("SELECT id FROM courts WHERE club_id=$1 AND name=$2", [input.clubId, input.name]);
  return upsertCourt({ ...input, id: existing.rows[0]?.id });
}

async function upsertRateBandByName(input: Parameters<typeof upsertRateBand>[0]) {
  const existing = await client.query("SELECT id FROM rate_bands WHERE club_id=$1 AND name=$2", [input.clubId, input.name]);
  return upsertRateBand({ ...input, id: existing.rows[0]?.id });
}

async function upsertStaffByName(input: Parameters<typeof upsertStaffMember>[0]) {
  const existing = await client.query("SELECT id FROM staff_members WHERE club_id=$1 AND name=$2", [input.clubId, input.name]);
  return upsertStaffMember({ ...input, id: existing.rows[0]?.id });
}

async function upsertProgramByTitle(input: Parameters<typeof upsertProgram>[0]) {
  const existing = await client.query("SELECT id FROM program_sessions WHERE club_id=$1 AND title=$2", [input.clubId, input.title]);
  return upsertProgram({ ...input, id: existing.rows[0]?.id });
}

async function upsertPostByTitle(input: Parameters<typeof upsertPost>[0]) {
  const existing = await client.query("SELECT id FROM posts WHERE club_id=$1 AND title=$2", [input.clubId, input.title]);
  return upsertPost({ ...input, id: existing.rows[0]?.id });
}

async function upsertAnnouncementByTitle(input: Parameters<typeof upsertAnnouncement>[0]) {
  const existing = await client.query("SELECT id FROM announcements WHERE club_id=$1 AND title=$2", [input.clubId, input.title]);
  return upsertAnnouncement({ ...input, id: existing.rows[0]?.id });
}

async function main() {
  await client.connect();
  const owner = await client.query("SELECT id FROM users WHERE email='owner@demotennis.example'");
  if (!owner.rows[0]) throw new Error("demo owner missing — restore or seed the demo database first");
  const ownerId = owner.rows[0].id as string;

  const existingClub = await client.query("SELECT id FROM clubs WHERE slug=$1", [SLUG]);
  let clubId = existingClub.rows[0]?.id as string | undefined;
  if (!clubId) {
    const club = await createClubWithOwner({
      ownerUserId: ownerId,
      name: "Little Silver Tennis Club",
      slug: SLUG,
      contactEmail: "littlesilvertennisclub@gmail.com",
      phone: "(732) 741-0200",
      addressLine1: "100 Birch Avenue",
      addressLine2: "",
      city: "Little Silver",
      region: "NJ",
      postalCode: "07739",
      country: "US",
      timezone: "America/New_York",
      description: "A family club for all seasons since 1969 — nine indoor courts, two outdoor Har-Tru courts, junior development, adult programs, team tennis, private lessons and a full-service pro shop."
    });
    clubId = club.id;
    console.log("created Little Silver tenant", clubId);
  } else {
    console.log("Little Silver tenant exists — refreshing fixtures idempotently");
  }

  await updateClubIdentity({
    clubId,
    name: "Little Silver Tennis Club",
    contactEmail: "littlesilvertennisclub@gmail.com",
    phone: "(732) 741-0200",
    addressLine1: "100 Birch Avenue",
    addressLine2: "",
    city: "Little Silver",
    region: "NJ",
    postalCode: "07739",
    country: "US",
    timezone: "America/New_York",
    description: "A family club for all seasons since 1969 — nine indoor courts, two outdoor Har-Tru courts, junior development, adult programs, team tennis, private lessons and a full-service pro shop."
  });

  await updateBookingPolicy({
    clubId,
    minDurationMinutes: 60,
    maxDurationMinutes: 120,
    incrementMinutes: 30,
    minBookingNoticeMinutes: 60,
    maxBookingDays: 14,
    cancellationCutoffMinutes: 24 * 60,
    holdMinutes: 10,
    currency: "USD"
  });

  await upsertOperatingHours({
    clubId,
    hours: [
      { weekday: 1, openMinutes: 6 * 60 + 30, closeMinutes: 22 * 60, closed: false },
      { weekday: 2, openMinutes: 6 * 60 + 30, closeMinutes: 22 * 60, closed: false },
      { weekday: 3, openMinutes: 6 * 60 + 30, closeMinutes: 22 * 60, closed: false },
      { weekday: 4, openMinutes: 6 * 60 + 30, closeMinutes: 22 * 60, closed: false },
      { weekday: 5, openMinutes: 6 * 60 + 30, closeMinutes: 22 * 60, closed: false },
      { weekday: 6, openMinutes: 7 * 60, closeMinutes: 20 * 60, closed: false },
      { weekday: 7, openMinutes: 7 * 60, closeMinutes: 20 * 60, closed: false }
    ]
  });

  for (let index = 1; index <= 9; index += 1) {
    await upsertCourtByName({ clubId, name: `Court ${index}`, surface: "hard", indoor: true, sortOrder: index, active: true });
  }
  await upsertCourtByName({ clubId, name: "Outdoor Har-Tru 1", surface: "Har-Tru", indoor: false, sortOrder: 10, active: false });
  await upsertCourtByName({ clubId, name: "Outdoor Har-Tru 2", surface: "Har-Tru", indoor: false, sortOrder: 11, active: false });

  // Demo rate fixtures pending club verification. Contract math is roughly $63/hr across the published 35-week season.
  await upsertRateBandByName({
    clubId,
    name: "Open court time",
    daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
    startMinutes: 6 * 60 + 30,
    endMinutes: 22 * 60,
    hourlyRateCents: 6400,
    priority: 0,
    active: true
  });

  const coaches = [
    ["Jeff Miller", "Co-owner", "Winner of the Orange Bowl International Championships and Canadian Nationals, a US Junior Davis Cup and Maccabiah team member, Big Ten champion at Michigan, and a coach and club owner for more than 30 years."],
    ["David Braka", "Co-owner", "Played first singles and doubles at Monmouth University and has coached players for more than 25 years."],
    ["Tom Cumming", "Tennis Pro", "Played for Penn State and toured professionally before coaching students to national, collegiate and professional titles."],
    ["Isaac Quaye", "Tennis Pro", "Former Davis Cup player for Ghana who has coached top junior players from Ghana and the United States for more than 20 years."],
    ["Nicole Melch", "Tennis Pro", "Played seven years on the pro tour, represented Austria in Fed Cup, won multiple Austrian championships and has coached at LSTC for 15 years."],
    ["Tim Shay", "Tennis Pro", "USTA-certified High Performance Coach and National Head Coach who has guided sectionally and nationally ranked Eastern juniors."],
    ["Edgar Arzamasov", "Tennis Pro · IA Academy", "Former top-three Ukrainian national player and Junior Davis Cup team member who has developed more than twenty top-10 ranked juniors."],
    ["Todd Peyton", "Director of Junior Development", "Leads the club's junior development pathway and professional teaching staff."],
    ["Vaughan Hill", "Tennis Pro", "More than 30 years of teaching experience, especially with high-school and high-level juniors."],
    ["Jerry Bouton", "Tennis Pro", "Full-time coach for 30 years."],
    ["Laurie Lerner", "Office Manager", "Front desk and member operations."],
    ["Justin Barrett", "Tennis Pro", "Little Silver coaching staff."],
    ["Mo Kharbouch", "Tennis Pro", "Former junior international for Morocco and a tennis professional for more than 25 years, developing juniors and adult players alike."]
  ] as const;
  for (let index = 0; index < coaches.length; index += 1) {
    const [name, roleTitle, bio] = coaches[index];
    await upsertStaffByName({ clubId, name, roleTitle, bio, sortOrder: index + 1, visible: true });
  }

  const assetIds: Record<string, string> = {};
  for (const image of IMAGE_FILES) {
    assetIds[image.file] = await importImage(clubId, ownerId, image);
  }
  console.log(`imported ${IMAGE_FILES.length} media assets`);

  const adultPrograms = [
    {
      title: "Women's Beginner Clinics",
      description: "One-hour weekly clinics for beginning women players, covering the first serve, return and rally. Two consecutive 16-week sessions run during the indoor season.",
      level: "Beginner",
      scheduleText: "Weekly one-hour clinics during the indoor season",
      coachName: "Little Silver professional staff",
      featured: true
    },
    {
      title: "Women's Clinics & Supervised Play",
      description: "Instructional leagues for intermediate and advanced players. The first hour is drilling and instruction, followed by supervised doubles play.",
      level: "Intermediate–Advanced",
      scheduleText: "Two-hour weekly instructional league sessions",
      coachName: "Little Silver professional staff",
      featured: true
    },
    {
      title: "Men's Singles Leagues",
      description: "Ninety-minute singles league play. Tuesday evenings are for intermediate players and Wednesday evenings are for advanced players.",
      level: "Intermediate–Advanced",
      scheduleText: "Tuesday and Wednesday evenings",
      coachName: "Little Silver professional staff",
      featured: false
    },
    {
      title: "Cardio Tennis",
      description: "A fun workout that combines tennis with continuous cardio movement, led by Coach Nicole Melch.",
      level: "All levels",
      scheduleText: "Seasonal schedule — ask the desk for the current section",
      coachName: "Nicole Melch",
      featured: false
    },
    {
      title: "Mixed Doubles",
      description: "Seasonal mixed doubles play for adult members and guests. Ask the front desk for the current schedule and placement.",
      level: "Intermediate",
      scheduleText: "Schedule announced seasonally",
      coachName: "Little Silver professional staff",
      featured: false
    }
  ];
  for (const program of adultPrograms) {
    await upsertProgramByTitle({
      clubId,
      audience: "adult",
      title: program.title,
      description: program.description,
      coachName: program.coachName,
      ageRange: "18+",
      level: program.level,
      scheduleText: program.scheduleText,
      startDate: null,
      endDate: null,
      tuitionCents: null,
      registrationStatus: "inquiry",
      registrationUrl: "",
      featured: program.featured,
      status: "published"
    });
  }

  const juniorPrograms = [
    {
      title: "Pee Wee Tennis · Ages 4–6",
      description: "Soft foam balls give young players time to track the bounce. More than 100 young players participate in the club's Pee Wee program.",
      ageRange: "4–6",
      level: "First instruction",
      scheduleText: "After-school and weekend groups",
      featured: true
    },
    {
      title: "Junior Development · Ages 7–17",
      description: "Players train by age and ability in a 350+ student youth pathway, with a 4:1 student-to-professional ratio.",
      ageRange: "7–17",
      level: "All levels",
      scheduleText: "After school and weekends",
      featured: true
    },
    {
      title: "Summer Junior Development",
      description: "The 10-week summer junior development program meets Saturdays from 9–11 am, with groups organized by age and ability.",
      ageRange: "7–17",
      level: "All levels",
      scheduleText: "Saturdays 9–11 am for 10 summer weeks",
      featured: false
    },
    {
      title: "Summer Pee Wee",
      description: "The 10-week summer Pee Wee program runs Wednesday, Thursday and Saturday with age-appropriate foam-ball instruction.",
      ageRange: "4–6",
      level: "First instruction",
      scheduleText: "Wednesday, Thursday and Saturday for 10 summer weeks",
      featured: false
    },
    {
      title: "Summer Camp",
      description: "Seasonal camp dates, groups and packing details are confirmed by the front desk each spring.",
      ageRange: "Junior",
      level: "All levels",
      scheduleText: "Summer dates announced seasonally",
      featured: false
    }
  ];
  for (const program of juniorPrograms) {
    await upsertProgramByTitle({
      clubId,
      audience: "junior",
      title: program.title,
      description: program.description,
      coachName: "Todd Peyton & junior development staff",
      ageRange: program.ageRange,
      level: program.level,
      scheduleText: program.scheduleText,
      startDate: null,
      endDate: null,
      tuitionCents: null,
      registrationStatus: "inquiry",
      registrationUrl: "",
      featured: program.featured,
      status: "published"
    });
  }

  const now = DateTime.now().setZone("America/New_York");
  await upsertAnnouncementByTitle({
    clubId,
    title: "Winter junior and adult programs are forming",
    body: "Pee Wee, junior development, adult clinics and league placement are organized through the front desk. Send an inquiry or call (732) 741-0200 for current openings.",
    severity: "info",
    startsAt: now.minus({ days: 2 }).toUTC().toJSDate(),
    endsAt: now.plus({ days: 45 }).toUTC().toJSDate(),
    status: "published"
  });

  await upsertPostByTitle({
    clubId,
    title: "Junior development groups are organized by age and ability",
    body: "The club's junior pathway serves players from age 4 through 17, with foam-ball Pee Wee groups, after-school development, weekend training and summer sessions.",
    imageAssetId: assetIds["lstc-junior.webp"],
    linkUrl: "/clubs/little-silver-tennis-club/juniors",
    linkLabel: "Explore junior tennis",
    featuredHome: true,
    status: "published"
  });
  await upsertPostByTitle({
    clubId,
    title: "Contract time for the 2026–27 indoor season",
    body: "The 35-week indoor contract season runs September 3, 2026 through May 20, 2027, excluding the winter holiday break. Contact the desk about availability, deposits and allocations.",
    imageAssetId: assetIds["lstc-contracts.webp"],
    linkUrl: "/clubs/little-silver-tennis-club/contracts",
    linkLabel: "Review contracts",
    featuredHome: false,
    status: "published"
  });

  const fullClub = (await client.query("SELECT * FROM clubs WHERE id=$1", [clubId])).rows[0];
  const draft = defaultSiteContent(fullClub);
  draft.theme = "birch-avenue";
  draft.brand.primary = "#49216E";
  draft.brand.accent = "#005B4E";
  draft.brand.background = "#FAF7EF";
  draft.brand.text = "#281934";
  draft.brand.darkSurface = "#331B49";
  draft.brand.logoAssetId = assetIds["LSTC_PrimaryLogo.png"];
  draft.brand.footerLogoAssetId = assetIds["LSTC_PrimaryLogo.png"];
  draft.brand.mobileLogoAssetId = assetIds["LSTC_PrimaryLogo.png"];
  draft.brand.iconAssetId = assetIds["LSTC_PrimaryLogo.png"];
  draft.brand.photoAssetIds = IMAGE_FILES.filter(({ file }) => file !== "LSTC_PrimaryLogo.png").map(({ file }) => assetIds[file]);
  draft.hero.headline = "Little Silver|Tennis Club";
  draft.hero.subheadline = "Nine indoor courts, two outdoor Har-Tru courts and a place for every generation to play — a family club for all seasons since 1969.";
  draft.hero.imageAssetId = assetIds["lstc-hero.webp"];
  draft.hero.ctaLabel = "Book a court";
  draft.copy.aboutTitle = "A family club for all seasons";
  draft.copy.aboutBody = "Established in 1969 at 100 Birch Avenue, Little Silver Tennis Club offers nine indoor tennis courts in a newly constructed building — including three brand-new courts — plus two outdoor Har-Tru courts. Members and guests play USTA and UTR team tennis, junior and in-club tournaments, clinics, camps, open court time and private lessons.";
  draft.copy.rentalsIntro = "Choose an available indoor court, review the full price before booking, sign the waiver and confirm online.";
  draft.copy.adultProgramsIntro = "Beginner clinics, instructional leagues, singles leagues, mixed doubles and cardio tennis for every adult pathway.";
  draft.copy.juniorProgramsIntro = "Pee Wee, junior development, summer development and camp for ages 4–17, organized by age and ability.";
  draft.copy.shopIntro = "Racquets, grips, balls, accessories and next-day stringing through the Birch Avenue pro shop.";
  draft.features.shopEnabled = false;

  await saveDraftSiteContent(clubId, draft, ownerId);
  await publishClubSite(clubId, ownerId);
  await client.query("UPDATE payment_settings SET pay_at_club_enabled=true, stripe_enabled=false, updated_at=now() WHERE club_id=$1", [clubId]);

  console.log(`LITTLE SILVER LIVE at /clubs/${SLUG}`);
  console.log(`private preview at /dashboard/${clubId}/preview`);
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
