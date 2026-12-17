import { notFound } from "next/navigation";
import type { Club, SiteContent } from "@/lib/types";
import type { loadSiteData } from "@/lib/services/public-site";
import { minutesToTime12 } from "@/lib/time";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { BookingWidget } from "@/components/BookingWidget";
import { ShopStorefront } from "@/components/ShopStorefront";
import { ContactForm } from "@/components/ContactForm";
import { isoDateToday } from "@/lib/time";
import { waiverTextForClub } from "@/lib/services/waivers";
import { getPaymentSettings } from "@/lib/services/payments";
import { many } from "@/lib/db";
import { GoldenClubhouse } from "./golden/adapter";
import { mclean as baseContent, type Page, type ClubContent } from "./golden/content";
import { TodayPanel, SchedulePanel, MembersPanel } from "./golden/slots";
import { TourLeadForm } from "./TourLeadForm";

type SiteData = Awaited<ReturnType<typeof loadSiteData>>;
type HoursRow = { weekday?: number; open_minutes?: number | null; close_minutes?: number | null };

const GOLDEN_FILES = [
  "01-Serve-Desktop.webp", "02-Serve-Mobile.webp", "03-Junior-Tennis.webp",
  "04-Aquatics.webp", "05-Squash.webp", "06-Group-Fitness.webp",
  "07-Serve-Bistro.webp", "08-Pro-Shop.webp", "09-Original-Court.webp"
];

async function imagesForClub(clubId: string): Promise<Record<string, string>> {
  const rows = await many<{ id: string; filename: string }>(
    "SELECT id, filename FROM assets WHERE club_id = $1 AND filename = ANY($2)",
    [clubId, GOLDEN_FILES]
  );
  return Object.fromEntries(rows.map((r) => [r.filename, `/api/files/${r.id}`]));
}

function clubContentFor(club: Club, data: SiteData): ClubContent {
  // Pack copy is canonical for layout-critical strings; the club record owns
  // contact facts. Pool/playroom hour rows remain staff-review fixtures.
  const rows = (data.hours || []) as unknown as HoursRow[];
  const fmt = (r: HoursRow | undefined) =>
    r && r.open_minutes != null && r.close_minutes != null
      ? `${minutesToTime12(r.open_minutes).replace(":00", "").toLowerCase()} – ${minutesToTime12(r.close_minutes).replace(":00", "").toLowerCase()}`
      : null;
  const weekdayRow = rows.find((r) => r.weekday === 1);
  const weekendRow = rows.find((r) => r.weekday === 6) || rows.find((r) => r.weekday === 0);
  const hours = [...baseContent.hours] as [string, string, string][];
  const wf = fmt(weekdayRow); const we = fmt(weekendRow);
  if (wf || we) hours[0] = ["The club", wf || hours[0][1], we || hours[0][2]];
  return {
    ...baseContent,
    email: club.contact_email || baseContent.email,
    phone: club.phone || baseContent.phone,
    address: [club.address_line1, club.city, club.region, club.postal_code].filter(Boolean).join(", ") || baseContent.address,
    hours
  };
}

function linksFor(base: string): Record<string, string> {
  return {
    home: base,
    programs: `${base}/programs`,
    tennis: `${base}/tennis`,
    junior: `${base}/tennis/juniors`,
    squash: `${base}/squash`,
    swim: `${base}/swim`,
    fitness: `${base}/fitness`,
    membership: `${base}/membership`,
    visit: `${base}/visit`,
    contact: `${base}/contact`,
    schedule: `${base}/schedule`,
    shop: `${base}/shop`,
    bistro: `${base}/bistro`,
    members: `${base}/members`,
    book: `${base}/court-rentals`,
    "book-squash": `${base}/court-rentals`,
    apply: `${base}/apply`
  };
}

const SEGMENT_PAGES: Record<string, Page> = {
  "": "home",
  programs: "programs",
  tennis: "tennis",
  "tennis/juniors": "junior",
  junior: "junior",
  squash: "squash",
  swim: "swim",
  fitness: "fitness",
  membership: "membership",
  visit: "visit",
  contact: "contact",
  bistro: "bistro",
  schedule: "schedule",
  shop: "shop",
  members: "members",
  apply: "apply"
};

export async function renderClubhousePath({
  club, content, data, preview, segments, baseOverride
}: {
  club: Club;
  content: SiteContent;
  data: SiteData;
  preview: boolean;
  segments: string[];
  baseOverride?: string;
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const key = segments.join("/");
  if (key === "court-rentals") return renderClubhouseBooking({ club, content, data, preview });
  const page = SEGMENT_PAGES[key];
  if (!page) notFound();

  const base = baseOverride ?? (preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`);
  const clubContent = clubContentFor(club, data);
  const links = linksFor(base);
  const images = await imagesForClub(club.id);

  const slots: Parameters<typeof GoldenClubhouse>[0]["slots"] = {};
  if (page === "home") slots.today = <TodayPanel data={data} timezone={club.timezone} />;
  if (page === "visit") slots.tour = <TourLeadForm slug={club.slug} base={base} />;
  if (page === "contact") slots.tour = <ContactForm slug={club.slug} />;
  if (page === "apply") slots.apply = <ContactForm slug={club.slug} />;
  if (page === "schedule") slots.schedule = <SchedulePanel data={data} />;
  if (page === "members") slots.members = <MembersPanel />;
  if (page === "shop" && content.features.shopEnabled) {
    const paymentSettings = await getPaymentSettings(club.id);
    slots.shop = (
      <ShopStorefront slug={club.slug} stripeEnabled={!!paymentSettings?.stripe_enabled} products={data.products.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        photoAssetId: p.photo_asset_id,
        priceCents: p.price_cents,
        currency: p.currency,
        inventoryCount: p.inventory_count,
        hasVariants: p.has_variants,
        pickupInstructions: p.pickup_instructions,
        variants: p.variants.map((variant) => ({
          id: variant.id,
          name: variant.name,
          sku: variant.sku,
          priceCents: variant.price_cents,
          inventoryCount: variant.inventory_count,
          active: variant.active
        }))
      }))} />
    );
  }
  if (page === "tennis" || page === "squash") {
    // squash detail links book-squash to the shared court flow for the pilot
  }

  return (
    <>
      {preview ? <div className="tenant-preview-bar">Private draft preview — unpublished changes are not visible to the public.</div> : <AnalyticsTracker slug={club.slug} />}
      <GoldenClubhouse page={page} content={clubContent} links={links} images={images} slots={slots} />
    </>
  );
}

// Golden-chrome wrapper for the real booking flow — used by the court-rentals route.
export async function renderClubhouseBooking({
  club, content, data, preview
}: {
  club: Club;
  content: SiteContent;
  data: SiteData;
  preview: boolean;
}) {
  const base = preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`;
  const slots = {
    book: <BookingWidget slug={club.slug} initialDate={isoDateToday(club.timezone)} waiverText={waiverTextForClub(club)} />
  };
  return (
    <>
      {preview ? <div className="tenant-preview-bar">Private draft preview — unpublished changes are not visible to the public.</div> : <AnalyticsTracker slug={club.slug} />}
      <GoldenClubhouse page="book" content={clubContentFor(club, data)} links={linksFor(base)} images={await imagesForClub(club.id)} slots={slots} />
    </>
  );
}
