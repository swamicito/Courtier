import { notFound } from "next/navigation";
import { getClubBySlug } from "@/lib/db/tenancy";
import { getPublishedSiteContent } from "@/lib/services/content";
import { loadSiteData } from "@/lib/services/public-site";
import { RatesPage } from "@/components/TenantSite";
import { BookingWidget } from "@/components/BookingWidget";
import { isoDateToday } from "@/lib/time";
import { waiverTextForClub } from "@/lib/services/waivers";

export const dynamic = "force-dynamic";

export default async function CourtRentals({
  params,
  searchParams
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const club = await getClubBySlug(slug);
  if (!club) notFound();
  const published = await getPublishedSiteContent(club.id);
  if (!published) notFound();
  const data = await loadSiteData(club, false);
  const search = await searchParams;
  if (published.content.theme === "heritage") {
    const { renderHeritagePath } = await import("@/themes/heritage/render");
    return renderHeritagePath({ club, content: published.content, data, preview: false, segments: ["court-rentals"] });
  }
  if (published.content.theme === "birch-avenue") {
    const { renderBirchPath } = await import("@/themes/birch/render");
    return renderBirchPath({ club, content: published.content, data, preview: false, segments: ["court-rentals"], searchParams: search });
  }
  if (published.content.theme === "varsity") {
    const { renderVarsityBooking } = await import("@/themes/varsity/render");
    return renderVarsityBooking({ club, content: published.content, data, preview: false });
  }
  if (published.content.theme === "clubhouse") {
    const { renderClubhouseBooking } = await import("@/themes/clubhouse/render");
    return renderClubhouseBooking({ club, content: published.content, data, preview: false });
  }
  return (
    <RatesPage club={club} content={published.content} data={data}>
      <BookingWidget slug={club.slug} initialDate={isoDateToday(club.timezone)} waiverText={waiverTextForClub(club)} />
    </RatesPage>
  );
}
