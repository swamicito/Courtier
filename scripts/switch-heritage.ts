import { many, query } from "../src/lib/db";

async function main() {
  const clubs = await many<{ id: string }>("SELECT id FROM clubs WHERE slug = 'westfield-indoor-tennis-club'");
  const club = clubs[0];
  if (!club) throw new Error("club not found");
  const drafts = await many<{ id: string; content: { theme?: string } }>(
    "SELECT id, content FROM site_contents WHERE club_id = $1 AND status = 'draft' ORDER BY created_at DESC LIMIT 1",
    [club.id]
  );
  if (!drafts.length) throw new Error("no draft revision");
  const draft = drafts[0];
  console.log("draft theme before:", draft.content.theme);
  if (draft.content.theme !== "heritage") {
    draft.content.theme = "heritage";
    await query("UPDATE site_contents SET content = $2 WHERE id = $1", [draft.id, JSON.stringify(draft.content)]);
  }
  const pubs = await many<{ content: { theme?: string } }>(
    "SELECT content FROM site_contents WHERE club_id = $1 AND status = 'published' ORDER BY created_at DESC LIMIT 1",
    [club.id]
  );
  console.log("draft theme now: heritage | published theme stays:", pubs[0]?.content.theme);
  process.exit(0);
}
main().catch((e) => { console.error(e.message || e); process.exit(1); });
