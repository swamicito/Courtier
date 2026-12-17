import type { Metadata } from "next";
import { getClubBySlug } from "@/lib/db/tenancy";
import { getPublishedSiteContent } from "@/lib/services/content";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const club = await getClubBySlug(slug);
  if (!club) return {};
  const published = await getPublishedSiteContent(club.id);
  const iconId = published?.content.brand.iconAssetId;
  const url = iconId ? `/api/files/${iconId}` : null;
  return {
    title: club.name,
    description: club.description || `${club.name} — courts, programs, lessons and club information.`,
    ...(url ? {
      icons: {
        icon: [{ url, type: "image/png" }],
        apple: [{ url, type: "image/png" }]
      }
    } : {})
  };
}

export default function ClubLayout({ children }: { children: React.ReactNode }) {
  return children;
}
