import crypto from "node:crypto";
import { many, one, query, transaction } from "@/lib/db";
import { assertValidTimezone } from "@/lib/time";
import { siteContentSchema, type Club, type SiteContent, visualPresets } from "@/lib/types";
import { collectUuids } from "@/lib/storage";

export function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function defaultSiteContent(club: Partial<Club>): SiteContent {
  const preset = visualPresets.classic;
  return siteContentSchema.parse({
    template: "club-v1",
    preset: "classic",
    brand: {
      primary: preset.primary,
      accent: preset.accent,
      background: preset.background,
      text: preset.text,
      logoAssetId: null,
      footerLogoAssetId: null,
      mobileLogoAssetId: null,
      iconAssetId: null,
      photoAssetIds: []
    },
    hero: {
      headline: club.hero_headline || `${club.name || "Our club"} welcomes every player`,
      subheadline:
        club.hero_subheadline ||
        "Reserve indoor courts, join expert-led programs, and stay connected with club updates.",
      imageAssetId: null,
      videoAssetId: null,
      mobileVideoAssetId: null,
      ctaLabel: "Book a court"
    },
    sections: [
      { id: "hero", visible: true },
      { id: "rates", visible: true },
      { id: "programs", visible: true },
      { id: "announcements", visible: true },
      { id: "photos", visible: true },
      { id: "updates", visible: true },
      { id: "contact", visible: true }
    ],
    copy: {
      aboutTitle: "A club built around better tennis",
      aboutBody: club.description || "",
      rentalsIntro: "Choose a court, see the full price before booking, and pay online or at the club.",
      adultProgramsIntro: "Adult clinics, cardio sessions, and competitive pathways for every level.",
      juniorProgramsIntro: "Age-appropriate junior development with clear schedules and registration details.",
      shopIntro: "Pickup-only essentials and club merchandise. Orders are collected at the front desk."
    },
    features: { shopEnabled: false }
  });
}

async function insertDefaultOperations(client: Parameters<Parameters<typeof transaction>[0]>[0], clubId: string) {
  await client.query("INSERT INTO booking_policies(club_id) VALUES ($1)", [clubId]);
  await client.query("INSERT INTO payment_settings(club_id) VALUES ($1)", [clubId]);
  await client.query("INSERT INTO platform_subscriptions(club_id) VALUES ($1)", [clubId]);
  for (let weekday = 1; weekday <= 7; weekday += 1) {
    const isWeekend = weekday >= 6;
    await client.query(
      "INSERT INTO operating_hours(club_id, weekday, open_minutes, close_minutes, closed) VALUES ($1,$2,$3,$4,false)",
      [clubId, weekday, isWeekend ? 8 * 60 : 6 * 60, 22 * 60]
    );
  }
}

export async function createClubWithOwner(input: {
  ownerUserId: string;
  name: string;
  slug?: string;
  contactEmail: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  region: string;
  postalCode: string;
  country?: string;
  timezone: string;
  description?: string;
}) {
  assertValidTimezone(input.timezone);
  const baseSlug = slugify(input.slug || input.name);
  if (!baseSlug) throw new Error("Club name must contain letters or numbers");
  return transaction(async (client) => {
    let slug = baseSlug;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const existing = await client.query("SELECT 1 FROM clubs WHERE slug = $1", [slug]);
      if (existing.rowCount === 0) break;
      slug = `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`;
    }
    const clubResult = await client.query<Club>(
      `INSERT INTO clubs(
        slug, name, timezone, contact_email, phone, address_line1, address_line2,
        city, region, postal_code, country, description, hero_headline, hero_subheadline, onboarding_step
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,2)
      RETURNING *`,
      [
        slug,
        input.name,
        input.timezone,
        input.contactEmail,
        input.phone,
        input.addressLine1,
        input.addressLine2 || null,
        input.city,
        input.region,
        input.postalCode,
        input.country || "US",
        input.description || null,
        `${input.name} welcomes every player`,
        "Reserve courts, join programs, and connect with our tennis community.",
      ]
    );
    const club = clubResult.rows[0];
    await client.query("INSERT INTO club_memberships(club_id, user_id, role) VALUES ($1,$2,'owner')", [club.id, input.ownerUserId]);
    await insertDefaultOperations(client, club.id);
    await client.query(
      "INSERT INTO site_contents(club_id, status, version, content, created_by) VALUES ($1,'draft',1,$2,$3)",
      [club.id, JSON.stringify(defaultSiteContent(club)), input.ownerUserId]
    );
    return club;
  });
}

export async function updateClubIdentity(input: {
  clubId: string;
  name: string;
  contactEmail: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  region: string;
  postalCode: string;
  country?: string;
  timezone: string;
  description?: string;
}) {
  assertValidTimezone(input.timezone);
  const result = await query<Club>(
    `UPDATE clubs SET
      name=$2, contact_email=$3, phone=$4, address_line1=$5, address_line2=$6,
      city=$7, region=$8, postal_code=$9, country=$10, timezone=$11, description=$12, updated_at=now()
     WHERE id=$1 RETURNING *`,
    [
      input.clubId,
      input.name,
      input.contactEmail,
      input.phone,
      input.addressLine1,
      input.addressLine2 || null,
      input.city,
      input.region,
      input.postalCode,
      input.country || "US",
      input.timezone,
      input.description || null
    ]
  );
  return result.rows[0];
}

export async function getDraftSiteContent(clubId: string) {
  const row = await one<{ id: string; content: unknown; created_at: Date }>(
    "SELECT * FROM site_contents WHERE club_id = $1 AND status = 'draft'",
    [clubId]
  );
  if (!row) return null;
  return { id: row.id, content: siteContentSchema.parse(row.content), createdAt: row.created_at };
}

export async function getPublishedSiteContent(clubId: string) {
  const row = await one<{ id: string; version: number; content: unknown; published_at: Date }>(
    `SELECT * FROM site_contents WHERE club_id = $1 AND status = 'published'
     ORDER BY version DESC, published_at DESC NULLS LAST LIMIT 1`,
    [clubId]
  );
  if (!row) return null;
  return { id: row.id, version: row.version, content: siteContentSchema.parse(row.content), publishedAt: row.published_at };
}

export async function saveDraftSiteContent(clubId: string, content: unknown, userId?: string) {
  const parsed = siteContentSchema.parse(content);
  return transaction(async (client) => {
    const assetIds = Array.from(collectUuids(parsed));
    if (assetIds.length > 0) {
      const owned = await client.query<{ id: string; kind: string }>(
        "SELECT id, kind FROM assets WHERE club_id=$1 AND id = ANY($2::uuid[])",
        [clubId, assetIds]
      );
      if (owned.rows.length !== assetIds.length) throw new Error("Referenced files must belong to this club");
      const kinds = new Map(owned.rows.map((asset) => [asset.id, asset.kind]));
      for (const [id, label] of [
        [parsed.brand.logoAssetId, "Logo"],
        [parsed.brand.footerLogoAssetId, "Footer logo"],
        [parsed.brand.mobileLogoAssetId, "Mobile logo"],
        [parsed.brand.iconAssetId, "Icon"],
        [parsed.hero.imageAssetId, "Hero image"]
      ] as const) {
        if (id && kinds.get(id) !== "image") throw new Error(`${label} must be an image asset`);
      }
      if (parsed.hero.videoAssetId && kinds.get(parsed.hero.videoAssetId) !== "video") throw new Error("Hero video must be a video asset");
      if (parsed.hero.mobileVideoAssetId && kinds.get(parsed.hero.mobileVideoAssetId) !== "video") throw new Error("Mobile hero video must be a video asset");
      for (const id of parsed.brand.photoAssetIds) {
        if (!["image", "video"].includes(kinds.get(id) || "")) throw new Error("Facility media entries must be image or video assets");
      }
    }
    const existing = await client.query<{ id: string }>(
      "SELECT id FROM site_contents WHERE club_id = $1 AND status = 'draft' FOR UPDATE",
      [clubId]
    );
    if (existing.rows[0]) {
      await client.query("UPDATE site_contents SET content = $2, created_by = $3 WHERE id = $1", [
        existing.rows[0].id,
        JSON.stringify(parsed),
        userId || null
      ]);
      return existing.rows[0].id;
    }
    const inserted = await client.query<{ id: string }>(
      "INSERT INTO site_contents(club_id, status, version, content, created_by) VALUES ($1,'draft',1,$2,$3) RETURNING id",
      [clubId, JSON.stringify(parsed), userId || null]
    );
    return inserted.rows[0].id;
  });
}

export async function publishClubSite(clubId: string, userId: string) {
  return transaction(async (client) => {
    const draft = await client.query<{ content: unknown }>(
      "SELECT content FROM site_contents WHERE club_id = $1 AND status = 'draft' FOR UPDATE",
      [clubId]
    );
    if (!draft.rows[0]) throw new Error("No draft site content exists");
    const parsed = siteContentSchema.parse(draft.rows[0].content);
    const latest = await client.query<{ max: number | null }>(
      "SELECT max(version) AS max FROM site_contents WHERE club_id = $1 AND status = 'published'",
      [clubId]
    );
    const version = (latest.rows[0].max || 0) + 1;
    await client.query(
      `INSERT INTO site_contents(club_id, status, version, content, created_by, published_at)
       VALUES ($1,'published',$2,$3,$4,now())`,
      [clubId, version, JSON.stringify(parsed), userId]
    );
    const assetIds = Array.from(collectUuids(parsed));
    if (assetIds.length > 0) {
      const posters = await client.query<{ poster_asset_id: string }>(
        "SELECT poster_asset_id FROM assets WHERE club_id = $1 AND id = ANY($2::uuid[]) AND poster_asset_id IS NOT NULL",
        [clubId, assetIds]
      );
      const publishIds = Array.from(new Set(assetIds.concat(posters.rows.map((row) => row.poster_asset_id))));
      await client.query("UPDATE assets SET visibility = 'public' WHERE club_id = $1 AND id = ANY($2::uuid[])", [clubId, publishIds]);
    }
    await client.query("UPDATE clubs SET onboarding_completed_at = COALESCE(onboarding_completed_at, now()), onboarding_step = 4, updated_at = now() WHERE id = $1", [clubId]);
    await client.query(
      `INSERT INTO audit_log(club_id, user_id, action, entity_type, entity_id, metadata)
       VALUES ($1,$2,'publish','site_content',NULL,$3)`,
      [clubId, userId, JSON.stringify({ version })]
    );
    return { version, content: parsed };
  });
}

export async function listPosts(clubId: string, includeDrafts = true) {
  return many(
    `SELECT * FROM posts WHERE club_id = $1 ${includeDrafts ? "" : "AND status = 'published'"}
     ORDER BY COALESCE(published_at, created_at) DESC`,
    [clubId]
  );
}

export async function upsertPost(input: {
  id?: string;
  clubId: string;
  title: string;
  body: string;
  imageAssetId?: string | null;
  linkUrl?: string;
  linkLabel?: string;
  featuredHome: boolean;
  status: "draft" | "published" | "archived";
}) {
  if (input.imageAssetId) {
    const asset = await one<{ id: string; kind: string }>("SELECT id, kind FROM assets WHERE id = $1 AND club_id = $2", [input.imageAssetId, input.clubId]);
    if (!asset) throw new Error("Image does not belong to this club");
    if (asset.kind !== "image") throw new Error("Post image must be an image asset");
  }
  const publishedAt = input.status === "published" ? new Date() : null;
  const result = input.id
    ? await query(
        `UPDATE posts SET title=$3, body=$4, image_asset_id=$5, link_url=$6, link_label=$7, featured_home=$8, status=$9,
          published_at=CASE WHEN $9='published' THEN COALESCE(published_at, now()) ELSE published_at END, updated_at=now()
         WHERE id=$1 AND club_id=$2 RETURNING *`,
        [input.id, input.clubId, input.title, input.body, input.imageAssetId || null, input.linkUrl || null, input.linkLabel || null, input.featuredHome, input.status]
      )
    : await query(
        `INSERT INTO posts(club_id,title,body,image_asset_id,link_url,link_label,featured_home,status,published_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [input.clubId, input.title, input.body, input.imageAssetId || null, input.linkUrl || null, input.linkLabel || null, input.featuredHome, input.status, publishedAt]
      );
  if (input.status === "published" && input.imageAssetId) {
    await query("UPDATE assets SET visibility = 'public' WHERE id = $1 AND club_id = $2", [input.imageAssetId, input.clubId]);
  }
  return result.rows[0];
}

export async function listPrograms(clubId: string, includeDrafts = true) {
  return many(
    `SELECT * FROM program_sessions WHERE club_id = $1 ${includeDrafts ? "" : "AND status = 'published'"}
     ORDER BY audience, start_date NULLS LAST, title`,
    [clubId]
  );
}

export async function upsertProgram(input: {
  id?: string;
  clubId: string;
  audience: "adult" | "junior";
  title: string;
  description: string;
  coachName?: string;
  ageRange?: string;
  level?: string;
  scheduleText?: string;
  startDate?: string | null;
  endDate?: string | null;
  tuitionCents?: number | null;
  currency?: string;
  registrationStatus: "open" | "waitlist" | "closed" | "inquiry";
  registrationUrl?: string;
  featured: boolean;
  status: "draft" | "published" | "archived";
}) {
  const values = [
    input.clubId,
    input.audience,
    input.title,
    input.description,
    input.coachName || "",
    input.ageRange || "",
    input.level || "",
    input.scheduleText || "",
    input.startDate || null,
    input.endDate || null,
    input.tuitionCents ?? null,
    input.currency || "USD",
    input.registrationStatus,
    input.registrationUrl || null,
    input.featured,
    input.status
  ];
  const result = input.id
    ? await query(
        `UPDATE program_sessions SET audience=$3,title=$4,description=$5,coach_name=$6,age_range=$7,level=$8,schedule_text=$9,
          start_date=$10,end_date=$11,tuition_cents=$12,currency=$13,registration_status=$14,registration_url=$15,featured=$16,status=$17,updated_at=now()
         WHERE id=$1 AND club_id=$2 RETURNING *`,
        [input.id, input.clubId, ...values.slice(1)]
      )
    : await query(
        `INSERT INTO program_sessions(club_id,audience,title,description,coach_name,age_range,level,schedule_text,start_date,end_date,tuition_cents,currency,registration_status,registration_url,featured,status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
        values
      );
  return result.rows[0];
}

export async function duplicateProgramAsDraft(programId: string, clubId: string) {
  const program = await one<Record<string, unknown>>("SELECT * FROM program_sessions WHERE id = $1 AND club_id = $2", [programId, clubId]);
  if (!program) throw new Error("Program not found");
  const result = await query(
    `INSERT INTO program_sessions(
      club_id,audience,title,description,coach_name,age_range,level,schedule_text,start_date,end_date,tuition_cents,currency,registration_status,registration_url,featured,status,source_program_id
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'draft',$16) RETURNING *`,
    [
      clubId,
      program.audience,
      `${program.title} (copy)`,
      program.description,
      program.coach_name,
      program.age_range,
      program.level,
      program.schedule_text,
      program.start_date,
      program.end_date,
      program.tuition_cents,
      program.currency,
      program.registration_status,
      program.registration_url,
      program.featured,
      program.id
    ]
  );
  return result.rows[0];
}

export async function listAnnouncements(clubId: string, includeDrafts = true) {
  return many(
    `SELECT * FROM announcements WHERE club_id = $1 ${includeDrafts ? "" : "AND status = 'published'"}
     ORDER BY starts_at DESC`,
    [clubId]
  );
}

export async function upsertAnnouncement(input: {
  id?: string;
  clubId: string;
  title: string;
  body: string;
  severity: "info" | "warning" | "urgent";
  startsAt: Date;
  endsAt: Date;
  status: "draft" | "published" | "archived";
}) {
  const result = input.id
    ? await query(
        `UPDATE announcements SET title=$3,body=$4,severity=$5,starts_at=$6,ends_at=$7,status=$8,updated_at=now()
         WHERE id=$1 AND club_id=$2 RETURNING *`,
        [input.id, input.clubId, input.title, input.body, input.severity, input.startsAt, input.endsAt, input.status]
      )
    : await query(
        `INSERT INTO announcements(club_id,title,body,severity,starts_at,ends_at,status)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [input.clubId, input.title, input.body, input.severity, input.startsAt, input.endsAt, input.status]
      );
  return result.rows[0];
}
