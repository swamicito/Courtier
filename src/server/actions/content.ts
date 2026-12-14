"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DateTime } from "luxon";
import { requireAnyClubPermission, requireClubPermission, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import type { ActionState, SiteContent } from "@/lib/types";
import {
  createClubWithOwner,
  duplicateProgramAsDraft,
  publishClubSite,
  saveDraftSiteContent,
  updateClubIdentity,
  upsertAnnouncement,
  upsertPost,
  upsertProgram,
  getDraftSiteContent
} from "@/lib/services/content";
import { saveAsset } from "@/lib/storage";
import { fail, ok, str, bool, cents } from "@/server/actions/helpers";

export async function createClubAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let clubId: string | null = null;
  try {
    const user = await requireUser();
    const club = await createClubWithOwner({
      ownerUserId: user.id,
      name: str(formData, "name"),
      contactEmail: str(formData, "contactEmail"),
      phone: str(formData, "phone"),
      addressLine1: str(formData, "addressLine1"),
      addressLine2: str(formData, "addressLine2"),
      city: str(formData, "city"),
      region: str(formData, "region"),
      postalCode: str(formData, "postalCode"),
      country: str(formData, "country", "US"),
      timezone: str(formData, "timezone", "America/New_York"),
      description: str(formData, "description")
    });
    clubId = club.id;
  } catch (error) {
    return fail(error, formData, ["name", "contactEmail", "phone", "addressLine1", "addressLine2", "city", "region", "postalCode", "country", "timezone", "description"]);
  }
  redirect(`/onboarding/${clubId}?step=2`);
}

export async function updateClubIdentityAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "club:manage");
    await updateClubIdentity({
      clubId,
      name: str(formData, "name"),
      contactEmail: str(formData, "contactEmail"),
      phone: str(formData, "phone"),
      addressLine1: str(formData, "addressLine1"),
      addressLine2: str(formData, "addressLine2"),
      city: str(formData, "city"),
      region: str(formData, "region"),
      postalCode: str(formData, "postalCode"),
      country: str(formData, "country", "US"),
      timezone: str(formData, "timezone", "America/New_York"),
      description: str(formData, "description")
    });
    revalidatePath(`/dashboard/${clubId}`);
    return ok("Club details saved");
  } catch (error) {
    return fail(error, formData, ["name", "contactEmail", "phone", "addressLine1", "addressLine2", "city", "region", "postalCode", "country", "timezone", "description"]);
  }
}

export async function saveSiteContentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "site:edit");
    const raw = str(formData, "contentJson");
    const content = JSON.parse(raw) as SiteContent;
    await saveDraftSiteContent(clubId, content, user.id);
    revalidatePath(`/dashboard/${clubId}/site`);
    revalidatePath(`/dashboard/${clubId}/preview`);
    return ok("Draft site content saved");
  } catch (error) {
    return fail(error, formData, ["contentJson"]);
  }
}

export async function uploadAssetAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireAnyClubPermission(user, clubId, ["site:edit", "shop:manage"]);
    const file = formData.get("file");
    if (!(file instanceof File)) throw new Error("Choose a file");
    const asset = await saveAsset({ clubId, file, purpose: str(formData, "purpose", "site"), createdBy: user.id });
    return ok(`Uploaded ${asset.filename}. Asset ID: ${asset.id}`);
  } catch (error) {
    return fail(error);
  }
}

export async function applyBrandAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "site:edit");
    const draft = await getDraftSiteContent(clubId);
    if (!draft) throw new Error("Draft content missing");
    const content = structuredClone(draft.content);
    content.preset = str(formData, "preset", "classic") as SiteContent["preset"];
    content.theme = str(formData, "theme", "classic") as SiteContent["theme"];
    content.brand.primary = str(formData, "primary", content.brand.primary);
    content.brand.accent = str(formData, "accent", content.brand.accent);
    content.brand.background = str(formData, "background", content.brand.background);
    content.brand.text = str(formData, "text", content.brand.text);
    content.brand.logoAssetId = str(formData, "logoAssetId") || null;
    content.brand.footerLogoAssetId = str(formData, "footerLogoAssetId") || null;
    content.brand.mobileLogoAssetId = str(formData, "mobileLogoAssetId") || null;
    content.brand.iconAssetId = str(formData, "iconAssetId") || null;
    content.hero.imageAssetId = str(formData, "heroImageAssetId") || null;
    content.hero.videoAssetId = str(formData, "heroVideoAssetId") || null;
    content.hero.mobileVideoAssetId = str(formData, "heroMobileVideoAssetId") || null;
    content.brand.photoAssetIds = str(formData, "photoAssetIds")
      .split(/[\s,]+/)
      .map((v) => v.trim())
      .filter(Boolean);
    await saveDraftSiteContent(clubId, content, user.id);
    revalidatePath(`/dashboard/${clubId}/site`);
    return ok("Brand settings saved to draft");
  } catch (error) {
    return fail(error, formData, ["theme", "preset", "primary", "accent", "background", "text", "logoAssetId", "heroImageAssetId", "heroVideoAssetId", "photoAssetIds"]);
  }
}

export async function saveCopyAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "site:edit");
    const draft = await getDraftSiteContent(clubId);
    if (!draft) throw new Error("Draft content missing");
    const content = structuredClone(draft.content);
    content.hero.headline = str(formData, "headline");
    content.hero.subheadline = str(formData, "subheadline");
    content.hero.ctaLabel = str(formData, "ctaLabel", "Book a court");
    content.copy.aboutTitle = str(formData, "aboutTitle");
    content.copy.aboutBody = str(formData, "aboutBody");
    content.copy.rentalsIntro = str(formData, "rentalsIntro");
    content.copy.adultProgramsIntro = str(formData, "adultProgramsIntro");
    content.copy.juniorProgramsIntro = str(formData, "juniorProgramsIntro");
    content.copy.shopIntro = str(formData, "shopIntro");
    content.features.shopEnabled = bool(formData, "shopEnabled");
    await saveDraftSiteContent(clubId, content, user.id);
    revalidatePath(`/dashboard/${clubId}/site`);
    return ok("Copy saved to draft");
  } catch (error) {
    return fail(error, formData, ["headline", "subheadline", "ctaLabel", "aboutTitle", "aboutBody", "rentalsIntro", "adultProgramsIntro", "juniorProgramsIntro", "shopIntro", "shopEnabled"]);
  }
}

export async function saveSectionsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "site:edit");
    const draft = await getDraftSiteContent(clubId);
    if (!draft) throw new Error("Draft content missing");
    const content = structuredClone(draft.content);
    const order = str(formData, "sectionOrder").split(",").map((v) => v.trim()).filter(Boolean);
    content.sections = order.map((id) => ({
      id: id as SiteContent["sections"][number]["id"],
      visible: bool(formData, `visible_${id}`)
    }));
    await saveDraftSiteContent(clubId, content, user.id);
    revalidatePath(`/dashboard/${clubId}/site`);
    return ok("Section order saved to draft");
  } catch (error) {
    return fail(error, formData, ["sectionOrder", "visible_hero", "visible_rates", "visible_programs", "visible_announcements", "visible_photos", "visible_updates", "visible_contact"]);
  }
}

export async function publishSiteAction(formData: FormData) {
  const clubId = str(formData, "clubId");
  const user = await requireUser();
  await requireClubPermission(user, clubId, "site:publish");
  await publishClubSite(clubId, user.id);
  revalidatePath(`/dashboard/${clubId}`);
  redirect(`/dashboard/${clubId}?published=1`);
}

export async function savePostAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "content:edit");
    await upsertPost({
      id: str(formData, "id") || undefined,
      clubId,
      title: str(formData, "title"),
      body: str(formData, "body"),
      imageAssetId: str(formData, "imageAssetId") || null,
      linkUrl: str(formData, "linkUrl") || undefined,
      linkLabel: str(formData, "linkLabel") || undefined,
      featuredHome: bool(formData, "featuredHome"),
      status: str(formData, "status", "draft") as "draft" | "published" | "archived"
    });
    revalidatePath(`/dashboard/${clubId}/content`);
    return ok("Post saved");
  } catch (error) {
    return fail(error, formData, ["title", "body", "imageAssetId", "linkUrl", "linkLabel", "status", "featuredHome"]);
  }
}

export async function saveProgramAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "content:edit");
    await upsertProgram({
      id: str(formData, "id") || undefined,
      clubId,
      audience: str(formData, "audience", "adult") as "adult" | "junior",
      title: str(formData, "title"),
      description: str(formData, "description"),
      coachName: str(formData, "coachName"),
      ageRange: str(formData, "ageRange"),
      level: str(formData, "level"),
      scheduleText: str(formData, "scheduleText"),
      startDate: str(formData, "startDate") || null,
      endDate: str(formData, "endDate") || null,
      tuitionCents: str(formData, "tuition") ? cents(formData, "tuition") : null,
      currency: str(formData, "currency", "USD"),
      registrationStatus: str(formData, "registrationStatus", "inquiry") as "open" | "waitlist" | "closed" | "inquiry",
      registrationUrl: str(formData, "registrationUrl") || undefined,
      featured: bool(formData, "featured"),
      status: str(formData, "status", "draft") as "draft" | "published" | "archived"
    });
    revalidatePath(`/dashboard/${clubId}/content`);
    return ok("Program session saved");
  } catch (error) {
    return fail(error, formData, ["audience", "title", "description", "coachName", "ageRange", "level", "scheduleText", "startDate", "endDate", "tuition", "currency", "registrationStatus", "registrationUrl", "status", "featured"]);
  }
}

export async function duplicateProgramAction(formData: FormData) {
  const clubId = str(formData, "clubId");
  const user = await requireUser();
  await requireClubPermission(user, clubId, "content:edit");
  await duplicateProgramAsDraft(str(formData, "programId"), clubId);
  revalidatePath(`/dashboard/${clubId}/content`);
}

export async function saveAnnouncementAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "content:edit");
    const club = await getClubById(clubId);
    if (!club) throw new Error("Club not found");
    const startLocal = DateTime.fromISO(`${str(formData, "startDate")}T${str(formData, "startTime")}`, { zone: club.timezone });
    const endLocal = DateTime.fromISO(`${str(formData, "endDate")}T${str(formData, "endTime")}`, { zone: club.timezone });
    if (!startLocal.isValid || !endLocal.isValid) throw new Error("Enter valid announcement dates in club time");
    const startsAt = startLocal.toUTC().toJSDate();
    const endsAt = endLocal.toUTC().toJSDate();
    await upsertAnnouncement({
      id: str(formData, "id") || undefined,
      clubId,
      title: str(formData, "title"),
      body: str(formData, "body"),
      severity: str(formData, "severity", "info") as "info" | "warning" | "urgent",
      startsAt,
      endsAt,
      status: str(formData, "status", "draft") as "draft" | "published" | "archived"
    });
    revalidatePath(`/dashboard/${clubId}/content`);
    return ok("Announcement saved");
  } catch (error) {
    return fail(error, formData, ["title", "body", "severity", "startDate", "startTime", "endDate", "endTime", "status"]);
  }
}
