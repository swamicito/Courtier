import { notFound } from "next/navigation";
import { getClubBySlug } from "@/lib/db/tenancy";
import { getPublishedSiteContent } from "@/lib/services/content";
import { loadSiteData } from "@/lib/services/public-site";
import { renderClubhousePath } from "@/themes/clubhouse/render";

export const dynamic = "force-dynamic";

export default async function ProgramsRoute({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await params;
  const club = await getClubBySlug(slug);
  if (!club) notFound();
  const published = await getPublishedSiteContent(club.id);
  if (!published || published.content.theme !== "clubhouse") notFound();
  return renderClubhousePath({ club, content: published.content, data: await loadSiteData(club, false), preview: false, segments: ["programs"], searchParams: await searchParams });
}
