/**
 * Replace Garden State's placeholder hero (copied Westfield film) with the
 * club's authored brand loop: 3D ball + interlocking GS artwork, 8s silent.
 * Authored for continuous playback — hero.motion = "playback", not scrub.
 * Idempotent: safe to re-run.
 */
import pg from "pg";
import fs from "node:fs";
import crypto from "node:crypto";
import { getDraftSiteContent, saveDraftSiteContent } from "../src/lib/services/content";
import { closePoolForTests } from "../src/lib/db";

const databaseUrl = process.env.DATABASE_URL || "postgres://postgres:password@localhost:55432/tennis_club_saas";
const client = new pg.Client({ connectionString: databaseUrl });
const CLUB_ID = "554949f3-69d6-4cae-a507-271ffbec8be3";
const PACK = "/tmp/gs-hero";

async function importFile(clubId: string, sourcePath: string, filename: string, contentType: string, kind: "image" | "video", width: number, height: number, durationSeconds: number | null, posterAssetId: string | null) {
  const existing = await client.query("SELECT id, poster_asset_id FROM assets WHERE club_id=$1 AND filename=$2", [clubId, filename]);
  if (existing.rows[0]) return existing.rows[0].id as string;
  const id = crypto.randomUUID();
  const key = `${clubId}/${id}-${filename}`;
  fs.mkdirSync(`.data/objects/${clubId}`, { recursive: true });
  fs.copyFileSync(sourcePath, `.data/objects/${key}`);
  const size = fs.statSync(`.data/objects/${key}`).size;
  await client.query(
    `INSERT INTO assets(id,club_id,filename,content_type,byte_size,storage_key,purpose,visibility,kind,width,height,duration_seconds,poster_asset_id,created_at)
     VALUES ($1,$2,$3,$4,$5,$6,'site','public',$7,$8,$9,$10,$11,now())`,
    [id, clubId, filename, contentType, size, key, kind, width, height, durationSeconds, posterAssetId]
  );
  return id;
}

async function main() {
  await client.connect();
  const owner = await client.query("SELECT user_id FROM club_memberships WHERE club_id=$1 AND role='owner' LIMIT 1", [CLUB_ID]);
  const ownerId = owner.rows[0]?.user_id as string | undefined;

  const desktopPoster = await importFile(CLUB_ID, `${PACK}/GSTC-Desktop.webp`, "gstc-hero-desktop-poster.webp", "image/webp", "image", 1920, 1080, null, null);
  const mobilePoster = await importFile(CLUB_ID, `${PACK}/GSTC-Mobile.webp`, "gstc-hero-mobile-poster.webp", "image/webp", "image", 1080, 1920, null, null);
  const desktopFilm = await importFile(CLUB_ID, `${PACK}/GSTC-Desktop.mp4`, "gstc-hero-desktop.mp4", "video/mp4", "video", 1920, 1080, 8.0, desktopPoster);
  const mobileFilm = await importFile(CLUB_ID, `${PACK}/GSTC-Mobile.mp4`, "gstc-hero-mobile.mp4", "video/mp4", "video", 1080, 1920, 8.0, mobilePoster);
  console.log("films + posters imported:", { desktopFilm, mobileFilm });

  const draft = await getDraftSiteContent(CLUB_ID);
  if (!draft) throw new Error("no draft content — run import-gardenstate first");
  const content = { ...draft.content } as Record<string, unknown> & { hero: Record<string, unknown> };
  content.hero = { ...content.hero, videoAssetId: desktopFilm, mobileVideoAssetId: mobileFilm, motion: "playback" };
  await saveDraftSiteContent(CLUB_ID, content, ownerId);
  console.log("hero updated — authored GS loop live in preview, motion: playback");
  await client.end();
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => closePoolForTests());
