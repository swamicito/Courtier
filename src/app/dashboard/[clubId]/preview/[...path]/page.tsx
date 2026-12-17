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
  const data = await loadSiteData(club, true, draft.content);
    if (draft.content.theme === "heritage") {
    const { renderHeritagePath } = await import("@/themes/heritage/render");
    return renderHeritagePath({ club, content: draft.content, data, preview: true, segments: path });
  }
  if (draft.content.theme === "birch-avenue") {
    const { renderBirchPath } = await import("@/themes/birch/render");
    return renderBirchPath({ club, content: draft.content, data, preview: true, segments: path, searchParams: await searchParams });
  }
  if (draft.content.theme === "varsity") {
    const { renderVarsityPath } = await import("@/themes/varsity/render");
    return renderVarsityPath({ club, content: draft.content, data, preview: true, segments: path, searchParams: await searchParams });
  }
  if (draft.content.theme !== "clubhouse") notFound();
  return renderClubhousePath({ club, content: draft.content, data, preview: true, segments: path, searchParams: await searchParams });
}
