import pg from "pg";
import { getDraftSiteContent, saveDraftSiteContent } from "../src/lib/services/content";
import { closePoolForTests } from "../src/lib/db";
const client = new pg.Client({ connectionString: "postgres://postgres:password@localhost:55432/tennis_club_saas" });
const CLUB_ID = "554949f3-69d6-4cae-a507-271ffbec8be3";
async function main() {
  await client.connect();
  const draft = await getDraftSiteContent(CLUB_ID);
  if (!draft) throw new Error("no draft");
  const content = { ...draft.content } as Record<string, unknown> & { hero: Record<string, unknown> };
  content.hero = { ...content.hero, objectPosition: "69% 47%", portraitObjectPosition: "50% 39%" };
  await saveDraftSiteContent(CLUB_ID, content);
  console.log("composition offsets set — desktop 69%/47%, portrait 50%/39%");
  await client.end();
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => closePoolForTests());
