import { notFound } from "next/navigation";
import { getClubBySlug } from "@/lib/db/tenancy";
import { getPublishedSiteContent } from "@/lib/services/content";
import { loadSiteData } from "@/lib/services/public-site";

export const dynamic = "force-dynamic";

export default async function Basket({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const club = await getClubBySlug(slug);
  if (!club) notFound();
  const published = await getPublishedSiteContent(club.id);
  if (!published || published.content.theme !== "heritage") notFound();
  const { renderHeritagePath } = await import("@/themes/heritage/render");
  return renderHeritagePath({ club, content: published.content, data: await loadSiteData(club, false), preview: false, segments: ["basket"] });
}
