"use server";

import { revalidatePath } from "next/cache";
import { requireUser, requireClubPermission } from "@/lib/auth";
import { markContactMessage } from "@/lib/services/contact-messages";

export async function updateContactMessageStatus(formData: FormData) {
  const clubId = String(formData.get("clubId") || "");
  const id = String(formData.get("messageId") || "");
  const status = String(formData.get("status") || "");
  const user = await requireUser();
  await requireClubPermission(user, clubId, "reservations:manage");
  await markContactMessage(clubId, id, status);
  revalidatePath(`/dashboard/${clubId}/messages`);
}
