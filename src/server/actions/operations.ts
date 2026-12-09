"use server";

import { revalidatePath } from "next/cache";
import { requireClubPermission, requireUser } from "@/lib/auth";
import type { ActionState } from "@/lib/types";
import { timeToMinutes } from "@/lib/time";
import {
  updateBookingPolicy,
  upsertCourt,
  upsertHoursOverride,
  upsertOperatingHours,
  upsertRateBand,
  upsertStaffMember
} from "@/lib/services/operations";
import { bool, cents, fail, int, ok, str } from "@/server/actions/helpers";

export async function saveCourtAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "club:manage");
    await upsertCourt({
      id: str(formData, "id") || undefined,
      clubId,
      name: str(formData, "name"),
      surface: str(formData, "surface", "hard"),
      indoor: bool(formData, "indoor"),
      sortOrder: int(formData, "sortOrder"),
      active: bool(formData, "active")
    });
    revalidatePath(`/dashboard/${clubId}/settings`);
    return ok("Court saved");
  } catch (error) {
    return fail(error, formData, ["name", "surface", "sortOrder", "indoor", "active"]);
  }
}

export async function saveRateBandAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "club:manage");
    const daysOfWeek = formData.getAll("daysOfWeek").map((v) => Number(v)).filter((v) => Number.isInteger(v) && v >= 1 && v <= 7);
    await upsertRateBand({
      id: str(formData, "id") || undefined,
      clubId,
      name: str(formData, "name"),
      daysOfWeek,
      startMinutes: timeToMinutes(str(formData, "startTime")),
      endMinutes: timeToMinutes(str(formData, "endTime")),
      hourlyRateCents: cents(formData, "hourlyRate"),
      priority: int(formData, "priority"),
      active: bool(formData, "active")
    });
    revalidatePath(`/dashboard/${clubId}/settings`);
    return ok("Rate band saved");
  } catch (error) {
    return fail(error, formData, ["name", "startTime", "endTime", "hourlyRate", "priority", "active"]);
  }
}

export async function saveBookingPolicyAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "club:manage");
    await updateBookingPolicy({
      clubId,
      minDurationMinutes: int(formData, "minDurationMinutes", 60),
      maxDurationMinutes: int(formData, "maxDurationMinutes", 120),
      incrementMinutes: int(formData, "incrementMinutes", 30),
      minBookingNoticeMinutes: int(formData, "minBookingNoticeMinutes", 60),
      maxBookingDays: int(formData, "maxBookingDays", 14),
      cancellationCutoffMinutes: int(formData, "cancellationCutoffMinutes", 1440),
      holdMinutes: int(formData, "holdMinutes", 10),
      currency: str(formData, "currency", "USD")
    });
    revalidatePath(`/dashboard/${clubId}/settings`);
    return ok("Booking policy saved");
  } catch (error) {
    return fail(error, formData, ["minDurationMinutes", "maxDurationMinutes", "incrementMinutes", "minBookingNoticeMinutes", "maxBookingDays", "cancellationCutoffMinutes", "holdMinutes", "currency"]);
  }
}

export async function saveOperatingHoursAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "club:manage");
    const hours = [];
    for (let weekday = 1; weekday <= 7; weekday += 1) {
      hours.push({
        weekday,
        openMinutes: timeToMinutes(str(formData, `open_${weekday}`)),
        closeMinutes: timeToMinutes(str(formData, `close_${weekday}`)),
        closed: bool(formData, `closed_${weekday}`)
      });
    }
    await upsertOperatingHours({ clubId, hours });
    revalidatePath(`/dashboard/${clubId}/settings`);
    return ok("Operating hours saved");
  } catch (error) {
    return fail(error);
  }
}

export async function saveHoursOverrideAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "club:manage");
    await upsertHoursOverride({
      clubId,
      date: str(formData, "date"),
      openMinutes: str(formData, "openTime") ? timeToMinutes(str(formData, "openTime")) : null,
      closeMinutes: str(formData, "closeTime") ? timeToMinutes(str(formData, "closeTime")) : null,
      closed: bool(formData, "closed"),
      reason: str(formData, "reason")
    });
    revalidatePath(`/dashboard/${clubId}/settings`);
    return ok("Hours override saved");
  } catch (error) {
    return fail(error, formData, ["date", "openTime", "closeTime", "reason", "closed"]);
  }
}

export async function saveStaffMemberAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "club:manage");
    await upsertStaffMember({
      id: str(formData, "id") || undefined,
      clubId,
      name: str(formData, "name"),
      roleTitle: str(formData, "roleTitle"),
      email: str(formData, "email"),
      phone: str(formData, "phone"),
      bio: str(formData, "bio"),
      sortOrder: int(formData, "sortOrder"),
      visible: bool(formData, "visible")
    });
    revalidatePath(`/dashboard/${clubId}/settings`);
    return ok("Staff contact saved");
  } catch (error) {
    return fail(error, formData, ["name", "roleTitle", "email", "phone", "bio", "sortOrder", "visible"]);
  }
}
