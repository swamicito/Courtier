import { notFound } from "next/navigation";
import { getClubBySlug } from "@/lib/db/tenancy";
import { getPublishedSiteContent } from "@/lib/services/content";
import { loadSiteData } from "@/lib/services/public-site";
import { HomePage } from "@/components/TenantSite";

export const dynamic = "force-dynamic";

export default async function ClubHome({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const club = await getClubBySlug(slug);
  if (!club) notFound();
  const published = await getPublishedSiteContent(club.id);
  if (!published) notFound();
  const data = await loadSiteData(club, false, published.content);
  return <HomePage club={club} content={published.content} data={data} />;
}
