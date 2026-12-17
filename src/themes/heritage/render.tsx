import { notFound } from "next/navigation";
import Link from "next/link";
import type { Club as ClubRow, SiteContent } from "@/lib/types";
import type { loadSiteData } from "@/lib/services/public-site";
import { many } from "@/lib/db";
import { getAvailability } from "@/lib/services/schedule";
import { isoDateToday } from "@/lib/time";
import { waiverTextForClub } from "@/lib/services/waivers";
import { getPaymentSettings } from "@/lib/services/payments";
import { formatMoney } from "@/lib/money";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { BookingWidget } from "@/components/BookingWidget";
import { ShopStorefront } from "@/components/ShopStorefront";
import { ContactForm } from "@/components/ContactForm";
import { HeritageAdapter } from "./adapter";
import { westfield, type Content, type Section, type Course, type News, type Item } from "./content";

type SiteData = Awaited<ReturnType<typeof loadSiteData>>;

const MEDIA_KEYS = [
  "The-Flight-Web.mp4", "The-Flight-Mobile.mp4", "Web.webp", "Mobile.webp",
  "coaching.webp", "strings.webp",
  "Westfield-Heritage-Clear.svg", "Westfield-Heritage-Mark.svg", "Westfield-Heritage-Icon.svg"
];

async function mediaForClub(clubId: string): Promise<Record<string, string>> {
  const rows = await many<{ id: string; filename: string }>(
    "SELECT id, filename FROM assets WHERE club_id = $1 AND filename = ANY($2)",
    [clubId, MEDIA_KEYS]
  );
  return Object.fromEntries(rows.map((r) => [r.filename, `/api/files/${r.id}`]));
}

function linksFor(base: string): Record<Section, string> {
  return {
    home: base,
    book: `${base}/court-rentals`,
    adult: `${base}/adults`,
    junior: `${base}/juniors`,
    news: `${base}/updates`,
    shop: `${base}/shop`,
    contact: `${base}/contact`,
    basket: `${base}/basket`
  };
}

const SEGMENT_PAGES: Record<string, Section> = {
  "": "home",
  "court-rentals": "book",
  adults: "adult",
  juniors: "junior",
  updates: "news",
  shop: "shop",
  contact: "contact",
  basket: "basket"
};

function chrome(preview: boolean, slug: string) {
  return preview
    ? <div className="tenant-preview-bar">Private draft preview — unpublished changes are not visible to the public.</div>
    : <AnalyticsTracker slug={slug} />;
}

type ProgramRow = {
  id: string; name: string; description?: string | null; audience?: string | null;
  schedule_text?: string | null; price_cents?: number | null; currency?: string;
};

function coursesFromPrograms(programs: ProgramRow[], fallback: Course[]): Course[] {
  if (!programs?.length) return fallback;
  const mapped = programs.map((p) => {
    const text = `${p.name} ${p.description || ""}`;
    const junior = /junior|high school|youth|kid|4\s*&\s*up/i.test(text);
    return {
      id: p.id,
      type: (junior ? "junior" : "adult") as "junior" | "adult",
      name: p.name,
      when: p.schedule_text || "",
      summary: p.description || ""
    };
  }).filter((c) => c.summary || c.when);
  return mapped.length ? mapped : fallback;
}

function newsFromPosts(data: SiteData, fallback: News[]): News[] {
  const posts = (data.posts || []) as Array<{ id: string; title?: string; body?: string; published_at?: string | null; category?: string | null }>;
  if (!posts.length) return fallback;
  return posts.slice(0, 6).map((p) => ({
    key: p.id,
    date: p.published_at ? new Date(p.published_at).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" }) : "",
    name: p.title || "Club update",
    body: p.body || "",
    link: "news" as Section,
    action: "Read more"
  })).filter((n) => n.body);
}

async function OpeningsPanel({ club, base }: { club: ClubRow; base: string }) {
  type Slot = { startsAt?: string; start?: string; priceCents?: number; price_cents?: number };
  const found: Array<{ day: string; time: string; price: string }> = [];
  const tz = club.timezone || "America/New_York";
  for (let offset = 0; offset < 3 && found.length < 4; offset++) {
    const day = new Date(Date.now() + offset * 86400000);
    const dateIso = day.toLocaleDateString("en-CA", { timeZone: tz });
    try {
      const availability = await getAvailability({ clubId: club.id, timezone: tz, dateIso, durationMinutes: 60, publicOnly: true });
      const courts = (availability as { courts?: Array<{ slots?: Slot[] }> }).courts || [];
      const starts = new Map<string, Slot>();
      for (const c of courts) {
        for (const s of c.slots || []) {
          const key = s.startsAt || s.start || "";
          if (key && !starts.has(key)) starts.set(key, s);
        }
      }
      for (const [iso, slot] of [...starts.entries()].sort()) {
        if (found.length >= 4) break;
        const d = new Date(iso);
        if (d.getTime() < Date.now() + 30 * 60000) continue;
        const cents = slot.priceCents ?? slot.price_cents;
        found.push({
          day: d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: tz }),
          time: d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz }),
          price: cents != null ? formatMoney(cents, "USD") : ""
        });
      }
    } catch { /* availability unavailable — panel degrades quietly */ }
  }
  return (
    <div className="wf-frame wf-space wf-pair">
      <div>
        <span className="wf-label">Court rentals</span>
        <h2>Next on <em>court.</em></h2>
        <p style={{ maxWidth: 420 }}>Real availability from the booking sheet. Pick a start time, choose your court, and the hour is yours.</p>
        <Link className="wf-line" href={`${base}/court-rentals`}>See the full sheet</Link>
      </div>
      <div>
        {found.length === 0 ? (
          <p>Call the front desk for today&rsquo;s openings — the sheet updates in real time.</p>
        ) : (
          <div>
            {found.map((f, i) => (
              <Link key={i} href={`${base}/court-rentals`} style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid rgba(7,16,11,0.14)", color: "inherit", textDecoration: "none" }}>
                <span>{f.day}</span>
                <b>{f.time}{f.price ? ` · ${f.price}` : ""}</b>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export async function renderHeritagePath({
  club, content, data, preview, segments, baseOverride
}: {
  club: ClubRow;
  content: SiteContent;
  data: SiteData;
  preview: boolean;
  segments: string[];
  baseOverride?: string;
}) {
  const key = segments.join("/");
  const page = SEGMENT_PAGES[key];
  if (!page) notFound();

  const base = baseOverride ?? (preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`);
  const media = await mediaForClub(club.id);

  const hoursRows = (data.hours || []) as Array<{ day_label?: string; label?: string; open_time?: string; close_time?: string; hours_label?: string }>;
  const hours: [string, string][] = hoursRows.length
    ? hoursRows.slice(0, 4).map((h) => [h.day_label || h.label || "Hours", h.hours_label || `${h.open_time || ""} – ${h.close_time || ""}`])
    : westfield.hours;

  const clubContent: Content = {
    ...westfield,
    name: club.name || westfield.name,
    phone: club.phone || westfield.phone,
    email: club.contact_email || westfield.email,
    address: [club.address_line1, club.city].filter(Boolean).join(", ") || westfield.address,
    hours,
    courses: coursesFromPrograms((data.programs || []) as ProgramRow[], westfield.courses),
    news: newsFromPosts(data, westfield.news),
    items: ((data.products || []) as Array<{ id: string; name: string; description?: string | null; price_cents: number; active?: boolean }>)
      .filter((p) => p.active !== false)
      .slice(0, 6)
      .map((p): Item => ({ id: p.id, name: p.name, detail: p.description || "", price: p.price_cents / 100, position: 50 }))
  };
  if (!clubContent.items.length) clubContent.items = westfield.items;

  const links = linksFor(base);
  const questions: Record<string, React.ReactNode> = {};
  for (const course of clubContent.courses) questions[course.id] = <ContactForm slug={club.slug} />;

  const purchases: Record<string, React.ReactNode> = {};
  let openings: React.ReactNode = null;
  let booking: React.ReactNode = null;
  let basket: React.ReactNode = null;

  if (page === "home") openings = <OpeningsPanel club={club} base={base} />;
  if (page === "book") booking = <BookingWidget slug={club.slug} initialDate={isoDateToday(club.timezone)} waiverText={waiverTextForClub(club)} />;
  if (page === "shop" || page === "basket") {
    if (content.features?.shopEnabled !== false) {
      const paymentSettings = await getPaymentSettings(club.id);
      const storefront = (
        <ShopStorefront
          slug={club.slug}
          stripeEnabled={!!paymentSettings?.stripe_enabled}
          products={(data.products || []).map((p) => ({
            id: p.id, name: p.name, description: p.description,
            photoAssetId: p.photo_asset_id, priceCents: p.price_cents, currency: p.currency,
            inventoryCount: p.inventory_count, hasVariants: p.has_variants,
            pickupInstructions: p.pickup_instructions,
            variants: (p.variants || []).map((v) => ({
              id: v.id, name: v.name, sku: v.sku, priceCents: v.price_cents,
              inventoryCount: v.inventory_count, active: v.active
            }))
          }))}
        />
      );
      if (page === "shop") {
        for (const item of clubContent.items) purchases[item.id] = storefront;
      } else {
        basket = storefront;
      }
    }
  }

  return (
    <>
      {chrome(preview, club.slug)}
      <HeritageAdapter
        club={clubContent}
        page={page}
        links={links}
        media={media}
        openings={openings}
        booking={booking}
        basket={basket}
        count={0}
        purchases={purchases}
        questions={questions}
      />
    </>
  );
}
