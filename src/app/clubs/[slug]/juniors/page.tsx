import { notFound } from "next/navigation";
import { getClubBySlug } from "@/lib/db/tenancy";
import { getPublishedSiteContent } from "@/lib/services/content";
import { loadSiteData } from "@/lib/services/public-site";
import { renderVarsityPath } from "@/themes/varsity/render";

export const dynamic = "force-dynamic";

export default async function JuniorsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const club = await getClubBySlug(slug);
  if (!club) notFound();
  const published = await getPublishedSiteContent(club.id);
  if (!published) notFound();
  const data = await loadSiteData(club, false);
  if (published.content.theme === "heritage") {
    const { renderHeritagePath } = await import("@/themes/heritage/render");
    return renderHeritagePath({ club, content: published.content, data, preview: false, segments: ["juniors"] });
  }
  if (published.content.theme === "birch-avenue") {
    const { renderBirchPath } = await import("@/themes/birch/render");
    return renderBirchPath({ club, content: published.content, data, preview: false, segments: ["juniors"] });
  }
  if (published.content.theme !== "varsity") notFound();
  return renderVarsityPath({ club, content: published.content, data, preview: false, segments: ["juniors"] });
}
