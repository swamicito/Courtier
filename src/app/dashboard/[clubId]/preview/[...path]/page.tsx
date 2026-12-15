import { notFound } from "next/navigation";
import { getMembership, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { getDraftSiteContent } from "@/lib/services/content";
import { loadSiteData } from "@/lib/services/public-site";
import { renderClubhousePath } from "@/themes/clubhouse/render";

export const dynamic = "force-dynamic";

export default async function PreviewSubroute({ params, searchParams }: { params: Promise<{ clubId: string; path: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { clubId, path } = await params;
  const user = await requireUser();
  if (!await getMembership(user.id, clubId)) notFound();
  const club = await getClubById(clubId);
  const draft = await getDraftSiteContent(clubId);
  if (!club || !draft) notFound();
  if (draft.content.theme !== "clubhouse") notFound();
  const data = await loadSiteData(club, true, draft.content);
  return renderClubhousePath({ club, content: draft.content, data, preview: true, segments: path, searchParams: await searchParams });
}
