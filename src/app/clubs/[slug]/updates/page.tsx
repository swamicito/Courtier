import { notFound } from "next/navigation";
import { getClubBySlug } from "@/lib/db/tenancy";
import { getPublishedSiteContent } from "@/lib/services/content";
import { loadSiteData } from "@/lib/services/public-site";
import { UpdatesPage } from "@/components/TenantSite";

export const dynamic = "force-dynamic";

export default async function Updates({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const club = await getClubBySlug(slug);
  if (!club) notFound();
  const published = await getPublishedSiteContent(club.id);
  if (!published) notFound();
  const data = await loadSiteData(club, false);
  if (published.content.theme === "heritage") {
    const { renderHeritagePath } = await import("@/themes/heritage/render");
    return renderHeritagePath({ club, content: published.content, data, preview: false, segments: ["updates"] });
  }
  if (published.content.theme === "varsity") {
    const { renderVarsityPath } = await import("@/themes/varsity/render");
    return renderVarsityPath({ club, content: published.content, data, preview: false, segments: ["updates"] });
  }
  return <UpdatesPage club={club} content={published.content} data={data} />;
}
