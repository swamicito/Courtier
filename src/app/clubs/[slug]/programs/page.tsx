import { notFound } from "next/navigation";
import { getClubBySlug } from "@/lib/db/tenancy";
import { getPublishedSiteContent } from "@/lib/services/content";
import { loadSiteData } from "@/lib/services/public-site";
import { renderClubhousePath } from "@/themes/clubhouse/render";
import { renderVarsityPath } from "@/themes/varsity/render";

export const dynamic = "force-dynamic";

export default async function ProgramsRoute({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await params;
  const club = await getClubBySlug(slug);
  if (!club) notFound();
  const published = await getPublishedSiteContent(club.id);
  if (!published) notFound();
  const data = await loadSiteData(club, false);
  if (published.content.theme === "birch-avenue") {
    const { renderBirchPath } = await import("@/themes/birch/render");
    return renderBirchPath({ club, content: published.content, data, preview: false, segments: ["programs"] });
  }
  if (published.content.theme === "varsity") {
    return renderVarsityPath({ club, content: published.content, data, preview: false, segments: ["programs"] });
  }
  if (published.content.theme !== "clubhouse") notFound();
  return renderClubhousePath({ club, content: published.content, data, preview: false, segments: ["programs"], searchParams: await searchParams });
}
