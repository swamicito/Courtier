/**
 * Private, reversible Garden State Tennis Center pilot tenant.
 * - Unpublished draft only: preview through the authenticated dashboard.
 * - No real member data, no scraped photography, no outbound anything.
 * - Idempotent: safe to re-run. Fixtures sourced from public documentation
 *   (gardenstatetennis.com) and must be reviewed with staff before going live.
 */
import pg from "pg";
import fs from "node:fs";
import crypto from "node:crypto";
import { createClubWithOwner, defaultSiteContent, saveDraftSiteContent, upsertProgram } from "../src/lib/services/content";
import { upsertCourt, upsertRateBand, upsertStaffMember, upsertOperatingHours } from "../src/lib/services/operations";
import { closePoolForTests } from "../src/lib/db";

const databaseUrl = process.env.DATABASE_URL || "postgres://postgres:password@localhost:55432/tennis_club_saas";
const client = new pg.Client({ connectionString: databaseUrl });
const SLUG = "garden-state-tennis-center";
const LOGO_DIR = "/tmp/gs-logos/Garden-State/02-PNG";

async function importImageAsset(clubId: string, sourcePath: string, filename: string, width: number, height: number, purpose = "site") {
  const existing = await client.query("SELECT id FROM assets WHERE club_id=$1 AND filename=$2", [clubId, filename]);
  if (existing.rows[0]) return existing.rows[0].id as string;
  const id = crypto.randomUUID();
  const key = `${clubId}/${id}-${filename}`;
  fs.mkdirSync(`.data/objects/${clubId}`, { recursive: true });
  fs.copyFileSync(sourcePath, `.data/objects/${key}`);
  const size = fs.statSync(`.data/objects/${key}`).size;
  await client.query(
    `INSERT INTO assets(id,club_id,filename,content_type,byte_size,storage_key,purpose,visibility,kind,width,height,created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'public','image',$8,$9,now())`,
    [id, clubId, filename, "image/png", size, key, purpose, width, height]
  );
  return id;
}

async function main() {
  await client.connect();
  const owner = await client.query("SELECT id FROM users WHERE email='owner@demotennis.example'");
  if (!owner.rows[0]) throw new Error("run npm run seed first — demo owner missing");
  const ownerId = owner.rows[0].id as string;

  const existing = await client.query("SELECT id FROM clubs WHERE slug=$1", [SLUG]);
  let club: { id: string };
  if (existing.rows[0]) {
    console.log("garden state tenant exists — topping up fixtures idempotently");
    club = { id: existing.rows[0].id };
  } else {
    club = await createClubWithOwner({
      ownerUserId: ownerId,
      name: "Garden State Tennis Center",
      contactEmail: "info@gardenstatetennis.com",
      phone: "(908) 226-9300",
      addressLine1: "1 Villa Drive",
      addressLine2: "",
      city: "Edison",
      region: "NJ",
      postalCode: "08820",
      country: "US",
      timezone: "America/New_York",
      description: "New Jersey's premier teaching facility — eight indoor hard courts in Edison, home to the most comprehensive junior development pathway in the state."
    });
    console.log("created club", club.id);
  }

  // brand assets from the club's provided identity kit
  const logoId = await importImageAsset(club.id, `${LOGO_DIR}/GSTC-Horizontal-Night.png`, "gstc-horizontal-night.png", 3200, 781);
  const sealId = await importImageAsset(club.id, `${LOGO_DIR}/GSTC-Edison-Seal-Night.png`, "gstc-edison-seal-night.png", 2200, 2200);
  const monogramId = await importImageAsset(club.id, `${LOGO_DIR}/GSTC-Monogram-Night.png`, "gstc-monogram-night.png", 2200, 2541);
  console.log("brand assets imported");

  const courtCount = await client.query("SELECT count(*)::int AS n FROM courts WHERE club_id=$1", [club.id]);
  if (courtCount.rows[0].n === 0) {
    // eight indoor hard courts per public facility documentation
    for (let i = 1; i <= 8; i += 1) {
      await upsertCourt({ clubId: club.id, name: `Court ${i}`, surface: "hard", indoor: true, sortOrder: i, active: true });
    }

    // documented public rates — fixtures pending staff review
    await upsertRateBand({ clubId: club.id, name: "Weekday mornings & middays", daysOfWeek: [1, 2, 3, 4, 5], startMinutes: 8 * 60, endMinutes: 15 * 60, hourlyRateCents: 5600, priority: 0, active: true });
    await upsertRateBand({ clubId: club.id, name: "Weekday prime time", daysOfWeek: [1, 2, 3, 4, 5], startMinutes: 15 * 60, endMinutes: 22 * 60, hourlyRateCents: 6400, priority: 0, active: true });
    await upsertRateBand({ clubId: club.id, name: "Weekends", daysOfWeek: [6, 7], startMinutes: 8 * 60, endMinutes: 22 * 60, hourlyRateCents: 6400, priority: 0, active: true });

    // documented indoor-season hours — fixtures pending verification
    await upsertOperatingHours({
      clubId: club.id,
      hours: [
        { weekday: 1, openMinutes: 8 * 60, closeMinutes: 22 * 60, closed: false },
        { weekday: 2, openMinutes: 8 * 60, closeMinutes: 22 * 60, closed: false },
        { weekday: 3, openMinutes: 8 * 60, closeMinutes: 22 * 60, closed: false },
        { weekday: 4, openMinutes: 8 * 60, closeMinutes: 22 * 60, closed: false },
        { weekday: 5, openMinutes: 8 * 60, closeMinutes: 22 * 60, closed: false },
        { weekday: 6, openMinutes: 8 * 60, closeMinutes: 18 * 60, closed: false },
        { weekday: 7, openMinutes: 8 * 60, closeMinutes: 17 * 60, closed: false }
      ]
    });

    // coaching staff as publicly documented
    await upsertStaffMember({ clubId: club.id, name: "John Costanzo", roleTitle: "Director of Junior Development", email: "info@gardenstatetennis.com", phone: "(908) 226-9300", bio: "Architect of the six-level junior pathway — has developed more USTA-ranked juniors and state, sectional, and national champions than almost any coach in America over the past 20 years.", sortOrder: 1, visible: true });
    await upsertStaffMember({ clubId: club.id, name: "Andrew Sharnov", roleTitle: "Director of Adult Programs", email: "info@gardenstatetennis.com", phone: "(732) 829-5050", bio: "Directs the adult intermediate and advanced clinic program — drilling, instructional point situations, and doubles play.", sortOrder: 2, visible: true });
    await upsertStaffMember({ clubId: club.id, name: "Gordiy Milchutsky", roleTitle: "Adult Beginner Program Director", email: "info@gardenstatetennis.com", phone: "(732) 895-1941", bio: "Leads the adult beginner program — grips, footwork, balance, stroke technique, and first match play.", sortOrder: 3, visible: true });
    await upsertStaffMember({ clubId: club.id, name: "Gill Acosta", roleTitle: "Tennis Professional", email: "info@gardenstatetennis.com", phone: "(908) 226-9300", bio: "Junior development staff professional.", sortOrder: 4, visible: true });
    await upsertStaffMember({ clubId: club.id, name: "Tom Wolski", roleTitle: "Tennis Professional", email: "info@gardenstatetennis.com", phone: "(908) 226-9300", bio: "Junior development staff professional.", sortOrder: 5, visible: true });
    console.log("courts, rates, hours, staff seeded");
  } else {
    console.log("courts/hours/staff already seeded — refreshing programs/content only");
  }

  async function upsertProgramByTitle(input: Parameters<typeof upsertProgram>[0]) {
    const existing = await client.query("SELECT id FROM program_sessions WHERE club_id=$1 AND title=$2", [input.clubId, input.title]);
    return upsertProgram({ ...input, id: existing.rows[0]?.id });
  }

  await upsertProgramByTitle({
    clubId: club.id, audience: "junior", title: "Net Generation — 9 & Under",
    description: "The entry point of the pathway for the youngest players — red and orange ball rallying, movement, and the foundations of a lifetime game.",
    coachName: "Junior development staff", ageRange: "9 & under", level: "Levels 1–2", scheduleText: "Winter clinic season — November 30 to March 14",
    startDate: null, endDate: null, tuitionCents: null, registrationStatus: "inquiry", registrationUrl: "", featured: true, status: "published"
  });
  await upsertProgramByTitle({
    clubId: club.id, audience: "junior", title: "Junior Development — Level 1",
    description: "For beginners age 8 and older with no prior instruction — basic footwork, grips, and strokes, taught the Garden State way.",
    coachName: "Gill Acosta, Juan Suarez, Lopburi Sasini & Tom Wolski", ageRange: "8+", level: "Beginner", scheduleText: "Winter clinic season — November 30 to March 14",
    startDate: null, endDate: null, tuitionCents: null, registrationStatus: "inquiry", registrationUrl: "", featured: false, status: "published"
  });
  await upsertProgramByTitle({
    clubId: club.id, audience: "junior", title: "Junior Development — Level 2",
    description: "For intermediate and advanced players ready to go further — proper technique and the first competitive points.",
    coachName: "Gill Acosta, Andrew Sharnov & Tom Wolski", ageRange: "8+", level: "Intermediate–Advanced", scheduleText: "Winter clinic season — November 30 to March 14",
    startDate: null, endDate: null, tuitionCents: null, registrationStatus: "inquiry", registrationUrl: "", featured: false, status: "published"
  });
  await upsertProgramByTitle({
    clubId: club.id, audience: "junior", title: "Tournament Training — Levels 3–5",
    description: "The top of the pathway — designed by John Costanzo to prepare juniors for real competition, the system behind decades of state, sectional, and national champions.",
    coachName: "John Costanzo & senior staff", ageRange: "10–18", level: "Tournament", scheduleText: "Winter clinic season — November 30 to March 14",
    startDate: null, endDate: null, tuitionCents: null, registrationStatus: "inquiry", registrationUrl: "", featured: true, status: "published"
  });
  await upsertProgramByTitle({
    clubId: club.id, audience: "adult", title: "Adult Advanced Clinic",
    description: "Drilling, instructional point situations, and doubles play for intermediate and advanced players, directed by Andrew Sharnov.",
    coachName: "Andrew Sharnov", ageRange: "18+", level: "Intermediate–Advanced", scheduleText: "Tuesdays & Thursdays 10:00 am–12:00 pm",
    startDate: null, endDate: null, tuitionCents: 6000, registrationStatus: "inquiry", registrationUrl: "", featured: true, status: "published"
  });
  await upsertProgramByTitle({
    clubId: club.id, audience: "adult", title: "Adult Beginner Program",
    description: "Proper grips, footwork, balance, stroke technique, and first match play — the complete beginner foundation, directed by Gordiy Milchutsky.",
    coachName: "Gordiy Milchutsky", ageRange: "18+", level: "Beginner", scheduleText: "Wednesdays & Fridays 8:00–9:30 am",
    startDate: null, endDate: null, tuitionCents: 5500, registrationStatus: "inquiry", registrationUrl: "", featured: false, status: "published"
  });

  // site content — noir-open with midnight/volt varsity overrides, draft only
  const fullClub = (await client.query("SELECT * FROM clubs WHERE id=$1", [club.id])).rows[0];
  const content = defaultSiteContent(fullClub) as unknown as Record<string, unknown>;
  content.theme = "noir-open";
  const brand = content.brand as Record<string, unknown>;
  brand.primary = "#E7FF00";
  brand.accent = "#E7FF00";
  brand.darkSurface = "#020D30";
  brand.background = "#FFFFFF";
  brand.text = "#020D30";
  brand.logoAssetId = logoId;
  brand.footerLogoAssetId = sealId;
  brand.mobileLogoAssetId = null;
  brand.iconAssetId = monogramId;
  const hero = content.hero as Record<string, unknown>;
  hero.headline = "Where New Jersey builds its champions.";
  hero.subheadline = "Eight indoor courts in Edison and the most comprehensive junior pathway in the state — plus adult training, court time, and a full-service pro shop.";
  // cinematic film copied into this tenant's own asset space (tenant isolation
  // forbids cross-club references) — fixture placeholder until club footage is approved
  async function copyVideoAsset(sourceAssetId: string, filename: string) {
    const existing = await client.query("SELECT id FROM assets WHERE club_id=$1 AND filename=$2", [club.id, filename]);
    if (existing.rows[0]) return existing.rows[0].id as string;
    const src = (await client.query("SELECT * FROM assets WHERE id=$1", [sourceAssetId])).rows[0];
    if (!src) return null;
    let posterId: string | null = null;
    if (src.poster_asset_id) {
      const poster = (await client.query("SELECT * FROM assets WHERE id=$1", [src.poster_asset_id])).rows[0];
      if (poster) {
        posterId = await copyVideoAssetPoster(poster, `gstc-${poster.filename}`);
      }
    }
    const id = crypto.randomUUID();
    const key = `${club.id}/${id}-${filename}`;
    fs.mkdirSync(`.data/objects/${club.id}`, { recursive: true });
    fs.copyFileSync(`.data/objects/${src.storage_key}`, `.data/objects/${key}`);
    const size = fs.statSync(`.data/objects/${key}`).size;
    await client.query(
      `INSERT INTO assets(id,club_id,filename,content_type,byte_size,storage_key,purpose,visibility,kind,width,height,duration_seconds,poster_asset_id,created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'public','video',$8,$9,$10,$11,now())`,
      [id, club.id, filename, src.content_type, size, key, "site", src.width, src.height, src.duration_seconds, posterId]
    );
    return id;
  }
  async function copyVideoAssetPoster(poster: { storage_key: string; filename: string; content_type: string; width: number | null; height: number | null }, filename: string) {
    const existing = await client.query("SELECT id FROM assets WHERE club_id=$1 AND filename=$2", [club.id, filename]);
    if (existing.rows[0]) return existing.rows[0].id as string;
    const id = crypto.randomUUID();
    const key = `${club.id}/${id}-${filename}`;
    fs.mkdirSync(`.data/objects/${club.id}`, { recursive: true });
    fs.copyFileSync(`.data/objects/${poster.storage_key}`, `.data/objects/${key}`);
    const size = fs.statSync(`.data/objects/${key}`).size;
    await client.query(
      `INSERT INTO assets(id,club_id,filename,content_type,byte_size,storage_key,purpose,visibility,kind,width,height,created_at)
       VALUES ($1,$2,$3,$4,$5,$6,'site','public','image',$7,$8,now())`,
      [id, club.id, filename, poster.content_type, size, key, poster.width, poster.height]
    );
    return id;
  }
  const westfieldHero = await client.query("SELECT content->'hero'->>'videoAssetId' AS v, content->'hero'->>'mobileVideoAssetId' AS mv FROM site_contents WHERE club_id='a7b7cdb6-5564-4d2f-878f-22a2e2a8efb6' LIMIT 1");
  if (westfieldHero.rows[0]?.v) {
    const vid = await copyVideoAsset(westfieldHero.rows[0].v, "gstc-hero-film.mp4");
    if (vid) hero.videoAssetId = vid;
  }
  if (westfieldHero.rows[0]?.mv) {
    const mvid = await copyVideoAsset(westfieldHero.rows[0].mv, "gstc-mobile-hero.mp4");
    if (mvid) hero.mobileVideoAssetId = mvid;
  }
  await saveDraftSiteContent(club.id, content, ownerId);
  console.log("draft site content saved — theme: noir-open midnight/volt (UNPUBLISHED pilot)");

  console.log("\nGARDEN STATE PILOT READY — private preview via dashboard only:");
  console.log(`  /dashboard/${club.id}/preview`);
  await client.end();
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => closePoolForTests());
