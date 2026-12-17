import { z } from "zod";

export type Role = "owner" | "front_desk" | "content_editor";

export type Permission =
  | "club:manage"
  | "staff:manage"
  | "site:edit"
  | "site:publish"
  | "content:edit"
  | "reservations:manage"
  | "payments:manage"
  | "shop:manage"
  | "analytics:view";

export const permissionsByRole: Record<Role, Permission[]> = {
  owner: [
    "club:manage",
    "staff:manage",
    "site:edit",
    "site:publish",
    "content:edit",
    "reservations:manage",
    "payments:manage",
    "shop:manage",
    "analytics:view"
  ],
  front_desk: ["reservations:manage", "payments:manage", "shop:manage", "analytics:view"],
  content_editor: ["site:edit", "content:edit"]
};

export const uuidSchema = z.string().uuid();
export const moneySchema = z.number().int().min(0);

export const siteSectionSchema = z.object({
  id: z.enum(["hero", "rates", "programs", "announcements", "photos", "updates", "contact"]),
  visible: z.boolean()
});
export type SiteSection = z.infer<typeof siteSectionSchema>;

export const siteContentSchema = z.object({
  template: z.literal("club-v1").default("club-v1"),
  preset: z.enum(["classic", "modern", "coastal"]).default("classic"),
  theme: z.enum(["classic", "noir-open", "club-blanc", "hard-court", "grass-court", "clubhouse", "varsity", "heritage", "birch-avenue"]).default("classic"),
  brand: z.object({
    primary: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#17543A"),
    accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#D8E94E"),
    background: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#F8F6EF"),
    text: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#17211B"),
    darkSurface: z.string().nullable().default(null),
    logoAssetId: z.string().uuid().nullable().default(null),
    footerLogoAssetId: z.string().uuid().nullable().default(null),
    mobileLogoAssetId: z.string().uuid().nullable().default(null),
    iconAssetId: z.string().uuid().nullable().default(null),
    photoAssetIds: z.array(z.string().uuid()).default([])
  }),
  hero: z.object({
    headline: z.string().max(140).default("Tennis, all year round."),
    subheadline: z.string().max(280).default("Indoor courts, welcoming programs, and easy reservations."),
    imageAssetId: z.string().uuid().nullable().default(null),
    videoAssetId: z.string().uuid().nullable().default(null),
    mobileVideoAssetId: z.string().uuid().nullable().default(null),
    ctaLabel: z.string().max(50).default("Book a court"),
    motion: z.enum(["scrub", "playback"]).default("scrub"),
    objectPosition: z.string().max(40).nullable().default(null),
    portraitObjectPosition: z.string().max(40).nullable().default(null)
  }),
  sections: z.array(siteSectionSchema).min(1).default([
    { id: "hero", visible: true },
    { id: "rates", visible: true },
    { id: "programs", visible: true },
    { id: "announcements", visible: true },
    { id: "photos", visible: true },
    { id: "updates", visible: true },
    { id: "contact", visible: true }
  ]),
  copy: z.object({
    aboutTitle: z.string().max(120).default("A club built around better tennis"),
    aboutBody: z.string().max(2000).default(""),
    rentalsIntro: z.string().max(1200).default(""),
    adultProgramsIntro: z.string().max(1200).default(""),
    juniorProgramsIntro: z.string().max(1200).default(""),
    shopIntro: z.string().max(1200).default("")
  }),
  features: z.object({
    shopEnabled: z.boolean().default(false)
  })
});
export type SiteContent = z.infer<typeof siteContentSchema>;

export const visualPresets = {
  classic: {
    label: "Classic Club",
    primary: "#143C26",
    accent: "#D9F24F",
    background: "#F7F4EC",
    text: "#102016"
  },
  modern: {
    label: "Modern Performance",
    primary: "#101623",
    accent: "#C6F24E",
    background: "#F4F5F2",
    text: "#0D131F"
  },
  coastal: {
    label: "Coastal Racquet",
    primary: "#114E60",
    accent: "#EFC65C",
    background: "#FAF5EB",
    text: "#12242C"
  }
} as const;

export type Club = {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  waiver_text: string | null;
  contact_email: string | null;
  phone: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  region: string | null;
  postal_code: string | null;
  country: string | null;
  description: string | null;
  hero_headline: string | null;
  hero_subheadline: string | null;
  onboarding_step: number;
  onboarding_completed_at: string | null;
};

export type User = {
  id: string;
  email: string;
  full_name: string;
  auth_provider: string;
  auth_subject: string | null;
};

export type Court = {
  id: string;
  club_id: string;
  name: string;
  surface: string;
  indoor: boolean;
  sort_order: number;
  active: boolean;
};

export type RateBand = {
  id: string;
  club_id: string;
  name: string;
  days_of_week: number[];
  start_minutes: number;
  end_minutes: number;
  hourly_rate_cents: number;
  priority: number;
  active: boolean;
};

export type BookingPolicy = {
  club_id: string;
  min_duration_minutes: number;
  max_duration_minutes: number;
  increment_minutes: number;
  min_booking_notice_minutes: number;
  max_booking_days: number;
  cancellation_cutoff_minutes: number;
  hold_minutes: number;
  currency: string;
};

export type CourtEvent = {
  id: string;
  club_id: string;
  court_id: string;
  event_type: "hold" | "reservation" | "block";
  event_status: string;
  starts_at: Date | string;
  ends_at: Date | string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  source: "staff" | "public" | null;
  quoted_total_cents: number | null;
  price_breakdown: unknown;
  currency: string;
  hold_expires_at: Date | string | null;
  cancellation_token_hash: string | null;
  cancellation_requested_at: Date | string | null;
  canceled_at: Date | string | null;
  cancellation_reason: string | null;
  block_title: string | null;
  block_type: string | null;
  series_id: string | null;
  series_occurrence_date: string | null;
  notes: string;
  created_by: string | null;
};

export type Product = {
  id: string;
  club_id: string;
  name: string;
  description: string;
  photo_asset_id: string | null;
  sku: string;
  price_cents: number;
  currency: string;
  inventory_count: number;
  has_variants: boolean;
  low_stock_threshold: number;
  sort_order: number;
  pickup_instructions: string;
  active: boolean;
  archived_at: Date | string | null;
  created_at?: Date | string;
  updated_at?: Date | string;
};

export type ProductVariant = {
  id: string;
  club_id: string;
  product_id: string;
  name: string;
  sku: string;
  price_cents: number;
  inventory_count: number;
  low_stock_threshold: number;
  active: boolean;
  sort_order: number;
  created_at?: Date | string;
  updated_at?: Date | string;
};

export type ActionState = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string>;
  values?: Record<string, string>;
};
