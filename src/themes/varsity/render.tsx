import { notFound } from "next/navigation";
import type { Club as ClubRow, SiteContent } from "@/lib/types";
import type { loadSiteData } from "@/lib/services/public-site";
import { many } from "@/lib/db";
import { isoDateToday } from "@/lib/time";
import { waiverTextForClub } from "@/lib/services/waivers";
import { getPaymentSettings } from "@/lib/services/payments";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { BookingWidget } from "@/components/BookingWidget";
import { ShopStorefront } from "@/components/ShopStorefront";
import { ContactForm } from "@/components/ContactForm";
import { VarsityAdapter } from "./adapter";
import { edison, type Page, type Program } from "./content";
import { UpcomingPanel, AccountPanel, UpdatesPanel } from "./slots";

type SiteData = Awaited<ReturnType<typeof loadSiteData>>;

// The theme resolves artwork by pack filename; assets were imported under
// library names. Map pack keys to tenant-owned asset URLs.
const FILE_ALIASES: Record<string, string> = {
  "GSTC-Desktop.mp4": "gstc-hero-desktop.mp4",
  "GSTC-Mobile.mp4": "gstc-hero-mobile.mp4",
  "GSTC-Desktop.webp": "gstc-hero-desktop-poster.webp",
  "GSTC-Mobile.webp": "gstc-hero-mobile-poster.webp"
};

async function assetsForClub(clubId: string): Promise<Record<string, string>> {
  const rows = await many<{ id: string; filename: string }>(
    "SELECT id, filename FROM assets WHERE club_id = $1 AND (filename = ANY($2) OR filename = ANY($3))",
    [clubId, Object.keys(FILE_ALIASES).map((k) => FILE_ALIASES[k]), ["GSTC-Horizontal-Night.svg", "GSTC-Monogram-Night.svg", "GSTC-Edison-Seal-Split.svg", "GSTC-Favicon.svg"]]
  );
  const byStored = Object.fromEntries(rows.map((r) => [r.filename, `/api/files/${r.id}`]));
  const out: Record<string, string> = {};
  for (const [pack, stored] of Object.entries(FILE_ALIASES)) {
    if (byStored[stored]) out[pack] = byStored[stored];
    if (byStored[pack]) out[pack] = byStored[pack];
  }
  for (const svg of ["GSTC-Horizontal-Night.svg", "GSTC-Monogram-Night.svg", "GSTC-Edison-Seal-Split.svg", "GSTC-Favicon.svg"]) {
    if (byStored[svg]) out[svg] = byStored[svg];
  }
  return out;
}

function linksFor(base: string): Record<string, string> {
  return {
    home: base,
    programs: `${base}/programs`,
    juniors: `${base}/juniors`,
    adults: `${base}/adults`,
    lessons: `${base}/lessons`,
    pickleball: `${base}/pickleball`,
    summer: `${base}/summer`,
    club: `${base}/club`,
    rates: `${base}/rates`,
    schedule: `${base}/schedule`,
    shop: `${base}/shop`,
    player: `${base}/player`,
    book: `${base}/court-rentals`,
    apply: `${base}/apply`,
    visit: `${base}/visit`,
    champions: `${base}/champions`,
    contract: `${base}/contract`,
    updates: `${base}/updates`
  };
}

const SEGMENT_PAGES: Record<string, Page> = {
  "": "home",
  programs: "programs",
  juniors: "juniors",
  adults: "adults",
  lessons: "lessons",
  pickleball: "pickleball",
  summer: "summer",
  club: "club",
  rates: "rates",
  schedule: "schedule",
  shop: "shop",
  player: "player",
  apply: "apply",
  visit: "visit",
  champions: "champions",
  contract: "contract",
  updates: "updates"
};

const PROGRAM_PAGES: Program[] = ["juniors", "adults", "lessons", "pickleball", "summer"];

function chrome(preview: boolean, slug: string) {
  return preview
    ? <div className="tenant-preview-bar">Private draft preview — unpublished changes are not visible to the public.</div>
    : <AnalyticsTracker slug={slug} />;
}

export async function renderVarsityPath({
  club, content, data, preview, segments, baseOverride
}: {
  club: ClubRow;
  content: SiteContent;
  data: SiteData;
  preview: boolean;
  segments: string[];
  baseOverride?: string;
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const key = segments.join("/");
  if (key === "court-rentals") return renderVarsityBooking({ club, content, data, preview });
  const page = SEGMENT_PAGES[key];
  if (!page) notFound();

  const base = baseOverride ?? (preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`);
  const clubContent = {
    ...edison,
    name: club.name || edison.name,
    phone: club.phone || edison.phone,
    email: edison.email
  };
  const assets = await assetsForClub(club.id);

  const modules: Parameters<typeof VarsityAdapter>[0]["modules"] = {};
  const applications: Parameters<typeof VarsityAdapter>[0]["applications"] = {};
  if (page === "home") modules.upcoming = <UpcomingPanel data={data} />;
  if (page === "home" || page === "updates") modules.updates = <UpdatesPanel data={data} compact={page === "home"} />;
  if (page === "schedule") modules.calendar = <UpcomingPanel data={data} />;
  if (page === "player") modules.account = <AccountPanel />;
  if (page === "contract") modules.season = <ContactForm slug={club.slug} />;
  if (page === "shop" && content.features.shopEnabled) {
    const paymentSettings = await getPaymentSettings(club.id);
    modules.store = (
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
  for (const program of PROGRAM_PAGES) {
    applications[program] = <ContactForm slug={club.slug} />;
  }

  return (
    <>
      {chrome(preview, club.slug)}
      <VarsityAdapter page={page} content={clubContent} links={linksFor(base)} assets={assets} modules={modules} applications={applications} />
    </>
  );
}

export async function renderVarsityBooking({
  club, content, data, preview
}: {
  club: ClubRow;
  content: SiteContent;
  data: SiteData;
  preview: boolean;
}) {
  const base = preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`;
  const modules = {
    booking: <BookingWidget slug={club.slug} initialDate={isoDateToday(club.timezone)} waiverText={waiverTextForClub(club)} />
  };
  const clubContent = { ...edison, name: club.name || edison.name, phone: club.phone || edison.phone };
  return (
    <>
      {chrome(preview, club.slug)}
      <VarsityAdapter page="book" content={clubContent} links={linksFor(base)} assets={await assetsForClub(club.id)} modules={modules} applications={{}} />
    </>
  );
}
