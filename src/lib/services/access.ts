// Public tenant endpoints serve everyone once a club is published. Before
// publication they serve authenticated club members only — this is what makes
// the private draft preview a faithful rehearsal of the live site (booking,
// shop, holds) instead of a read-only picture.
import { getPublishedSiteContent } from "./content";
import { getCurrentUser, getMembership } from "@/lib/auth";

export async function publicOrMemberAccess(clubId: string): Promise<boolean> {
  const published = await getPublishedSiteContent(clubId);
  if (published) return true;
  const user = await getCurrentUser();
  if (!user) return false;
  return Boolean(await getMembership(user.id, clubId));
}
