"use server";

import { revalidatePath } from "next/cache";
import { requireUser, requireClubPermission } from "@/lib/auth";
import { updateTourLead } from "@/lib/services/tour-leads";

export async function saveTourLeadDisposition(formData: FormData) {
  const clubId = String(formData.get("clubId") || "");
  const leadId = String(formData.get("leadId") || "");
  const user = await requireUser();
  await requireClubPermission(user, clubId, "content:edit");
  await updateTourLead(clubId, leadId, {
    status: String(formData.get("status") || "") || undefined,
    ownerStaffId: String(formData.get("ownerStaffId") || "") || null,
    disposition: String(formData.get("disposition") ?? ""),
    nextAction: String(formData.get("nextAction") ?? "")
  });
  revalidatePath(`/dashboard/${clubId}/leads`);
}
