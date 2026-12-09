"use server";

import { revalidatePath } from "next/cache";
import { requireClubPermission, requireUser } from "@/lib/auth";
import type { ActionState } from "@/lib/types";
import { timeToMinutes, localDateMinutesToUtc } from "@/lib/time";
import { getClubById } from "@/lib/db/tenancy";
import {
  cancelCourtEvent,
  createRecurringBlockSeries,
  createSingleBlock,
  createStaffReservation,
  rescheduleCourtEvent
} from "@/lib/services/bookings";
import { fail, int, ok, str } from "@/server/actions/helpers";

async function eventTimes(clubId: string, formData: FormData) {
  const club = await getClubById(clubId);
  if (!club) throw new Error("Club not found");
  const date = str(formData, "date");
  const startMinutes = timeToMinutes(str(formData, "startTime"));
  const endMinutes = timeToMinutes(str(formData, "endTime"));
  return {
    club,
    startsAt: localDateMinutesToUtc(date, startMinutes, club.timezone),
    endsAt: localDateMinutesToUtc(date, endMinutes, club.timezone),
    date,
    startMinutes,
    endMinutes
  };
}

export async function createStaffReservationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "reservations:manage");
    const times = await eventTimes(clubId, formData);
    await createStaffReservation({
      clubId,
      clubTimezone: times.club.timezone,
      courtId: str(formData, "courtId"),
      startsAt: times.startsAt,
      endsAt: times.endsAt,
      customerName: str(formData, "customerName"),
      customerEmail: str(formData, "customerEmail") || undefined,
      customerPhone: str(formData, "customerPhone") || undefined,
      notes: str(formData, "notes"),
      createdBy: user.id
    });
    revalidatePath(`/dashboard/${clubId}/calendar`);
    return ok("Reservation created");
  } catch (error) {
    return fail(error, formData, ["date", "startTime", "endTime", "customerName", "customerEmail", "customerPhone", "notes"]);
  }
}

export async function createBlockAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "reservations:manage");
    const times = await eventTimes(clubId, formData);
    await createSingleBlock({
      clubId,
      clubTimezone: times.club.timezone,
      courtId: str(formData, "courtId"),
      startsAt: times.startsAt,
      endsAt: times.endsAt,
      title: str(formData, "title"),
      blockType: str(formData, "blockType", "lesson") as "lesson" | "contract" | "maintenance" | "closure" | "other",
      notes: str(formData, "notes"),
      createdBy: user.id
    });
    revalidatePath(`/dashboard/${clubId}/calendar`);
    return ok("Court block created");
  } catch (error) {
    return fail(error, formData, ["date", "startTime", "endTime", "title", "notes"]);
  }
}

export async function createRecurringBlockAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "reservations:manage");
    const times = await eventTimes(clubId, formData);
    await createRecurringBlockSeries({
      clubId,
      clubTimezone: times.club.timezone,
      courtId: str(formData, "courtId"),
      firstDateIso: times.date,
      startMinutes: times.startMinutes,
      endMinutes: times.endMinutes,
      occurrences: int(formData, "occurrences", 4),
      title: str(formData, "title"),
      blockType: str(formData, "blockType", "lesson") as "lesson" | "contract" | "maintenance" | "closure" | "other",
      notes: str(formData, "notes"),
      createdBy: user.id
    });
    revalidatePath(`/dashboard/${clubId}/calendar`);
    return ok("Recurring block series created; every occurrence was checked for conflicts");
  } catch (error) {
    return fail(error, formData, ["date", "startTime", "endTime", "occurrences", "title", "notes"]);
  }
}

export async function rescheduleEventAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "reservations:manage");
    const times = await eventTimes(clubId, formData);
    await rescheduleCourtEvent({
      eventId: str(formData, "eventId"),
      clubId,
      clubTimezone: times.club.timezone,
      startsAt: times.startsAt,
      endsAt: times.endsAt,
      actorUserId: user.id
    });
    revalidatePath(`/dashboard/${clubId}/calendar`);
    return ok("Event rescheduled atomically");
  } catch (error) {
    return fail(error, formData, ["date", "startTime", "endTime"]);
  }
}

export async function cancelEventAction(formData: FormData) {
  const clubId = str(formData, "clubId");
  const user = await requireUser();
  await requireClubPermission(user, clubId, "reservations:manage");
  await cancelCourtEvent({ eventId: str(formData, "eventId"), clubId, actorUserId: user.id, reason: str(formData, "reason") });
  revalidatePath(`/dashboard/${clubId}/calendar`);
}
