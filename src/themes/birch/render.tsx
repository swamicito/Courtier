import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DateTime } from "luxon";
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
import { BirchAdapter } from "./adapter";
import { littleSilver, type Club, type Page } from "./content";

type SiteData = Awaited<ReturnType<typeof loadSiteData>>;

const MEDIA_KEYS = [
  "LSTC_PrimaryLogo.png",
  "lstc-hero.webp",
  "lstc-adult.webp",
  "lstc-junior.webp",
  "lstc-camp.webp",
  "lstc-peewee.webp",
  "lstc-lessons.webp",
  "lstc-shop.webp",
  "lstc-contracts.webp",
  "lstc-visit.webp",
  "lstc-outdoors.webp"
];

async function mediaForClub(clubId: string): Promise<Record<string, string>> {
  const rows = await many<{ id: string; filename: string }>(
    "SELECT id, filename FROM assets WHERE club_id = $1 AND filename = ANY($2)",
    [clubId, MEDIA_KEYS]
  );
  const media = Object.fromEntries(rows.map((row) => [row.filename, `/api/files/${row.id}`]));
  if (!media["LSTC_PrimaryLogo.png"]) media["LSTC_PrimaryLogo.png"] = "/silver/LSTC_PrimaryLogo.png";
  return media;
}

function linksFor(base: string): Record<Page, string> {
  return {
    home: base,
    book: `${base}/court-rentals`,
    programs: `${base}/programs`,
    adult: `${base}/adults`,
    junior: `${base}/juniors`,
    lessons: `${base}/lessons`,
    contracts: `${base}/contracts`,
    coaches: `${base}/coaches`,
    shop: `${base}/shop`,
    contact: `${base}/contact`
  };
}

const SEGMENT_PAGES: Record<string, Page> = {
  "": "home",
  "court-rentals": "book",
  programs: "programs",
  adults: "adult",
  juniors: "junior",
  lessons: "lessons",
  contracts: "contracts",
  coaches: "coaches",
  shop: "shop",
  contact: "contact"
};

function chrome(preview: boolean, slug: string) {
  return preview
    ? <div className="tenant-preview-bar">Private draft preview — unpublished changes are not visible to the public.</div>
    : <AnalyticsTracker slug={slug} />;
}

type ProgramRow = {
  id: string;
  title?: string | null;
  description?: string | null;
  audience?: string | null;
  coach_name?: string | null;
  age_range?: string | null;
  level?: string | null;
  schedule_text?: string | null;
  tuition_cents?: number | null;
  currency?: string | null;
  registration_status?: string | null;
};

function registrationCopy(status: string | null | undefined) {
  if (status === "open") return "Registration is open.";
  if (status === "waitlist") return "Registration is currently waitlist only.";
  if (status === "closed") return "Registration is currently closed.";
  return "Registration is by front-desk inquiry.";
}

function optionsFromPrograms(rows: ProgramRow[], audience: "adult" | "junior", fallback: Array<[string, string]>) {
  const relevant = rows.filter((program) => program.audience === audience && program.title);
  if (!relevant.length) return fallback;
  return relevant.slice(0, 6).map((program): [string, string] => {
    const parts = [
      program.description || "",
      program.schedule_text ? `Schedule: ${program.schedule_text}.` : "",
      program.age_range ? `Ages: ${program.age_range}.` : "",
      program.level ? `Level: ${program.level}.` : "",
      program.coach_name ? `Coach: ${program.coach_name}.` : "",
      program.tuition_cents != null ? `Tuition: ${formatMoney(program.tuition_cents, program.currency || "USD")}.` : "",
      registrationCopy(program.registration_status)
    ].filter(Boolean);
    return [program.title || "Program", parts.join(" ")];
  });
}

type StaffRow = {
  name?: string | null;
  role_title?: string | null;
  bio?: string | null;
  visible?: boolean | null;
};

function coachesFromStaff(rows: StaffRow[], fallback: Club["coaches"]): Club["coaches"] {
  const coaches = rows
    .filter((member) => member.visible !== false && member.name)
    .map((member) => ({
      name: member.name || "",
      role: member.role_title || "Tennis Professional",
      bio: member.bio || ""
    }));
  return coaches.length ? coaches : fallback;
}

function titleLines(headline: string | null | undefined, clubName: string): [string, string] {
  const explicit = (headline || "").split(/[|\n]/).map((part) => part.trim()).filter(Boolean);
  if (explicit.length >= 2) return [explicit[0], explicit.slice(1).join(" ")];
  const name = clubName.trim() || littleSilver.name;
  const tennisClub = /^(.*?)\s+(Tennis Club)$/i.exec(name);
  if (tennisClub) return [tennisClub[1], tennisClub[2]];
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length > 1) return [words.slice(0, -1).join(" "), words[words.length - 1]];
  return [name, ""];
}

function clubContentFor(club: ClubRow, content: SiteContent, data: SiteData): Club {
  const programs = (data.programs || []) as unknown as ProgramRow[];
  const paths = littleSilver.paths.map((path) => {
    if (path.id === "adult") return { ...path, options: optionsFromPrograms(programs, "adult", path.options) };
    if (path.id === "junior") return { ...path, options: optionsFromPrograms(programs, "junior", path.options) };
    return path;
  });
  const cityLine = [club.city, [club.region, club.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const address = [club.address_line1, club.address_line2, cityLine].filter(Boolean).join(", ");
  return {
    ...littleSilver,
    name: club.name || littleSilver.name,
    phone: club.phone || littleSilver.phone,
    email: club.contact_email || littleSilver.email,
    address: address || littleSilver.address,
    title: titleLines(content.hero.headline, club.name || littleSilver.name),
    intro: content.hero.subheadline || littleSilver.intro,
    paths,
    coaches: coachesFromStaff((data.staff || []) as unknown as StaffRow[], littleSilver.coaches)
  };
}

async function OpeningsStrip({ club, base }: { club: ClubRow; base: string }) {
  const timezone = club.timezone || "America/New_York";
  const now = DateTime.now().setZone(timezone);
  let label = "";
  let firstStarts: Array<{ startsAt: string; courtId: string }> = [];
  let dateIso = "";

  for (let offset = 0; offset < 6; offset += 1) {
    const day = now.plus({ days: offset });
    const candidateDateIso = day.toISODate()!;
    try {
      const availability = await getAvailability({
        clubId: club.id,
        timezone,
        dateIso: candidateDateIso,
        durationMinutes: 60,
        publicOnly: true
      });
      const starts = new Map<string, { startsAt: string; courtId: string }>();
      for (const court of availability.courts) {
        for (const slot of court.slots) {
          if (!starts.has(slot.startsAt)) starts.set(slot.startsAt, { startsAt: slot.startsAt, courtId: court.court.id });
        }
      }
      const candidates = [...starts.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 3);
      if (!candidates.length) continue;
      label = day.toFormat("cccc, LLLL d");
      firstStarts = candidates;
      dateIso = candidateDateIso;
      break;
    } catch {
      // Availability is deliberately allowed to degrade quietly on the public home page.
    }
  }

  if (!firstStarts.length) return null;

  return (
    <section className="ls-strip" aria-label="Upcoming court openings">
      <div className="ls-openings-copy">
        <small>{label}</small>
        <h3>Next on <em>court.</em></h3>
      </div>
      <div className="ls-times">
        {firstStarts.map((start) => {
          const params = new URLSearchParams({
            date: dateIso,
            duration: "60",
            startsAt: start.startsAt,
            courtId: start.courtId
          });
          return (
            <a key={`${start.courtId}-${start.startsAt}`} href={`${base}/court-rentals?${params.toString()}`}>
              {DateTime.fromISO(start.startsAt, { zone: "utc" }).setZone(timezone).toFormat("h:mm a")}
            </a>
          );
        })}
      </div>
      <a className="ls-line" href={`${base}/court-rentals`}>Full sheet</a>
    </section>
  );
}

function NoticesStrip({ data }: { data: SiteData }) {
  const notice = ((data.announcements || []) as Array<{ title?: string | null; body?: string | null }>)[0];
  if (!notice?.title) return null;
  return (
    <section className="ls-notices" aria-label="Club notice">
      <div className="ls-notice">
        <small>Club notice</small>
        <div>
          <strong>{notice.title}</strong>
          {notice.body ? <p>{notice.body}</p> : null}
        </div>
      </div>
    </section>
  );
}

function firstParam(searchParams: Record<string, string | string[] | undefined> | undefined, key: string) {
  const value = searchParams?.[key];
  return Array.isArray(value) ? value[0] : value;
}

function bookingInitializers(club: ClubRow, searchParams?: Record<string, string | string[] | undefined>) {
  const rawDate = firstParam(searchParams, "date") || "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : isoDateToday(club.timezone || "America/New_York");
  const parsedDuration = Number(firstParam(searchParams, "duration") || 60);
  const duration = [60, 90, 120].includes(parsedDuration) ? parsedDuration : 60;
  const rawStartsAt = firstParam(searchParams, "startsAt") || "";
  const startsAt = rawStartsAt && !Number.isNaN(Date.parse(rawStartsAt)) ? rawStartsAt : undefined;
  const courtId = firstParam(searchParams, "courtId") || undefined;
  return { date, duration, startsAt, courtId };
}

function inquiryForm(slug: string, defaultSubject: string, subjectOptions?: string[]) {
  return <ContactForm slug={slug} className="ls-contact-form" defaultSubject={defaultSubject} subjectOptions={subjectOptions} />;
}

export async function renderBirchPath({
  club,
  content,
  data,
  preview,
  segments,
  baseOverride,
  searchParams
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
  const page = SEGMENT_PAGES[key];
  if (!page) notFound();

  const base = baseOverride ?? (preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`);
  const links = linksFor(base);
  const media = await mediaForClub(club.id);
  const clubContent = clubContentFor(club, content, data);

  const programSubjects = ["Programs & lessons", "Private or semi-private lessons", "Court booking question", "Something else"];
  const inquiries: Partial<Record<Page, ReactNode>> = {
    adult: inquiryForm(club.slug, "Programs & lessons", programSubjects),
    junior: inquiryForm(club.slug, "Programs & lessons", programSubjects),
    lessons: inquiryForm(club.slug, "Private or semi-private lessons", programSubjects),
    coaches: inquiryForm(club.slug, "Private or semi-private lessons", programSubjects),
    contracts: inquiryForm(club.slug, "Contracts & seasonal court time", ["Contracts & seasonal court time", "Membership & billing", "Court booking question", "Something else"]),
    shop: inquiryForm(club.slug, "Pro shop & stringing", ["Pro shop & stringing", "Racquet stringing", "Court booking question", "Something else"]),
    contact: inquiryForm(club.slug, "Something else")
  };

  let openings: ReactNode = null;
  let notices: ReactNode = null;
  let booking: ReactNode = null;
  let shop: ReactNode = null;

  if (page === "home") {
    openings = <OpeningsStrip club={club} base={base} />;
    notices = <NoticesStrip data={data} />;
  }

  if (page === "book") {
    const initial = bookingInitializers(club, searchParams);
    booking = (
      <BookingWidget
        slug={club.slug}
        initialDate={initial.date}
        initialDuration={initial.duration}
        initialCourtId={initial.courtId}
        initialStartsAt={initial.startsAt}
        waiverText={waiverTextForClub(club)}
      />
    );
  }

  if (page === "shop" && content.features.shopEnabled && data.products.length) {
    const paymentSettings = await getPaymentSettings(club.id);
    shop = (
      <ShopStorefront
        slug={club.slug}
        stripeEnabled={!!paymentSettings?.stripe_enabled}
        products={data.products.map((product) => ({
          id: product.id,
          name: product.name,
          description: product.description,
          photoAssetId: product.photo_asset_id,
          priceCents: product.price_cents,
          currency: product.currency,
          inventoryCount: product.inventory_count,
          hasVariants: product.has_variants,
          pickupInstructions: product.pickup_instructions,
          variants: product.variants.map((variant) => ({
            id: variant.id,
            name: variant.name,
            sku: variant.sku,
            priceCents: variant.price_cents,
            inventoryCount: variant.inventory_count,
            active: variant.active
          }))
        }))}
      />
    );
  }

  return (
    <>
      {chrome(preview, club.slug)}
      <BirchAdapter
        page={page}
        club={clubContent}
        links={links}
        images={media}
        openings={openings}
        notices={notices}
        booking={booking}
        shop={shop}
        inquiries={inquiries}
      />
    </>
  );
}
