/** Import McLean golden-hour illustrations as tenant-owned assets. Idempotent. */
import pg from "pg";
import fs from "node:fs";
import crypto from "node:crypto";
import { closePoolForTests } from "../src/lib/db";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL || "postgres://postgres:password@localhost:55432/tennis_club_saas" });
const CLUB_ID = "aa7820ef-369c-4919-8791-e5e2c28db718";
const FILES = ["01-Serve-Desktop.webp","02-Serve-Mobile.webp","03-Junior-Tennis.webp","04-Aquatics.webp","05-Squash.webp","06-Group-Fitness.webp","07-Serve-Bistro.webp","08-Pro-Shop.webp","09-Original-Court.webp"];

async function main() {
  await client.connect();
  const map: Record<string, string> = {};
  for (const filename of FILES) {
    const existing = await client.query("SELECT id FROM assets WHERE club_id=$1 AND filename=$2", [CLUB_ID, filename]);
    if (existing.rows[0]) { map[filename] = existing.rows[0].id; continue; }
    const id = crypto.randomUUID();
    const key = `${CLUB_ID}/${id}-${filename}`;
    fs.mkdirSync(`.data/objects/${CLUB_ID}`, { recursive: true });
    fs.copyFileSync(`/tmp/mclean-theme/public/clubhouse/${filename}`, `.data/objects/${key}`);
    const size = fs.statSync(`.data/objects/${key}`).size;
    await client.query(
      `INSERT INTO assets(id,club_id,filename,content_type,byte_size,storage_key,purpose,visibility,kind,created_at)
       VALUES ($1,$2,$3,'image/webp',$4,$5,'site','public','image',now())`,
      [id, CLUB_ID, filename, size, key]
    );
    map[filename] = id;
  }
  console.log(JSON.stringify(map, null, 1));
  await client.end();
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => closePoolForTests());
