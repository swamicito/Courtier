import { readFile } from "fs/promises";
import { many, query } from "../src/lib/db";
import { createStorageKey, putObject } from "../src/lib/storage";

const CLUB_SLUG = "westfield-indoor-tennis-club";
const DIR = "/tmp/wf-theme/public/noir";

async function main() {
  const clubs = await many<{ id: string }>("SELECT id FROM clubs WHERE slug = $1", [CLUB_SLUG]);
  const club = clubs[0];
  if (!club) throw new Error("club not found");
  const owners = await many<{ id: string }>("SELECT id FROM users LIMIT 1");
  const createdBy = owners[0]?.id;
  if (!createdBy) throw new Error("no user");
  console.log("club:", club.id);

  const files: Array<{ file: string; kind: string }> = [
    { file: "The-Flight-Web.mp4", kind: "video" },
    { file: "The-Flight-Mobile.mp4", kind: "video" },
    { file: "Web.webp", kind: "image" },
    { file: "Mobile.webp", kind: "image" },
    { file: "coaching.webp", kind: "image" },
    { file: "strings.webp", kind: "image" },
    { file: "Westfield-Heritage-Clear.svg", kind: "image" },
    { file: "Westfield-Heritage-Mark.svg", kind: "image" },
    { file: "Westfield-Heritage-Icon.svg", kind: "image" }
  ];
  const mime: Record<string, string> = { mp4: "video/mp4", webp: "image/webp", svg: "image/svg+xml" };
  const ids: Record<string, string> = {};

  for (const f of files) {
    const existing = await many<{ id: string }>("SELECT id FROM assets WHERE club_id = $1 AND filename = $2", [club.id, f.file]);
    if (existing.length) { ids[f.file] = existing[0].id; console.log("dedupe:", f.file); continue; }
    const bytes = await readFile(`${DIR}/${f.file}`);
    const ext = f.file.split(".").pop()!;
    const contentType = mime[ext] || "application/octet-stream";
    const storageKey = createStorageKey(club.id, f.file);
    await putObject(storageKey, bytes, contentType);
    const result = await query(
      `INSERT INTO assets(club_id, filename, content_type, byte_size, storage_key, purpose, visibility, kind, created_by)
       VALUES ($1,$2,$3,$4,$5,'brand','private',$6,$7) RETURNING id`,
      [club.id, f.file, contentType, bytes.length, storageKey, f.kind, createdBy]
    );
    ids[f.file] = result.rows[0].id;
    console.log("imported:", f.file, bytes.length);
  }
  for (const [video, poster] of [["The-Flight-Web.mp4", "Web.webp"], ["The-Flight-Mobile.mp4", "Mobile.webp"]]) {
    if (ids[video] && ids[poster]) {
      await query("UPDATE assets SET poster_asset_id = $1 WHERE id = $2 AND poster_asset_id IS NULL", [ids[poster], ids[video]]);
    }
  }
  console.log("posters paired — done");
  process.exit(0);
}
main().catch((e) => { console.error(e.message || e); process.exit(1); });
