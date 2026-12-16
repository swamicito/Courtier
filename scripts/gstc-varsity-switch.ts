/** Switch GSTC draft to the varsity theme. Content fields unchanged otherwise. */
import pg from "pg";
import { getDraftSiteContent, saveDraftSiteContent } from "../src/lib/services/content";
import { closePoolForTests } from "../src/lib/db";
const client = new pg.Client({ connectionString: "postgres://postgres:password@localhost:55432/tennis_club_saas" });
const CLUB_ID = "554949f3-69d6-4cae-a507-271ffbec8be3";
async function main() {
  await client.connect();
  const draft = await getDraftSiteContent(CLUB_ID);
  if (!draft) throw new Error("no draft");
  const content = { ...draft.content, theme: "varsity" as const };
  await saveDraftSiteContent(CLUB_ID, content);
  console.log("GSTC draft theme → varsity (still unpublished)");
  await client.end();
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => closePoolForTests());
