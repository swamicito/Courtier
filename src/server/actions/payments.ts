"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireClubPermission, requireUser } from "@/lib/auth";
import type { ActionState } from "@/lib/types";
import { recordManualPayment, refundPayment, updatePaymentSettings } from "@/lib/services/payments";
import { bool, cents, fail, ok, str } from "@/server/actions/helpers";

export async function recordPaymentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "payments:manage");
    await recordManualPayment({
      clubId,
      courtEventId: str(formData, "courtEventId") || undefined,
      productOrderId: str(formData, "productOrderId") || undefined,
      amountCents: cents(formData, "amount"),
      currency: str(formData, "currency", "USD"),
      method: str(formData, "method", "cash") as "cash" | "check" | "external_terminal",
      recordedBy: user.id,
      notes: str(formData, "notes"),
      idempotencyKey: str(formData, "idempotencyKey") || crypto.randomUUID()
    });
    revalidatePath(`/dashboard/${clubId}/payments`);
    return ok("Payment recorded");
  } catch (error) {
    return fail(error, formData, ["amount", "method", "notes"]);
  }
}

export async function refundPaymentAction(formData: FormData) {
  const clubId = str(formData, "clubId");
  const user = await requireUser();
  await requireClubPermission(user, clubId, "payments:manage");
  await refundPayment({ paymentId: str(formData, "paymentId"), clubId, actorUserId: user.id });
  revalidatePath(`/dashboard/${clubId}/payments`);
}

export async function savePaymentSettingsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "club:manage");
    await updatePaymentSettings({
      clubId,
      payAtClubEnabled: bool(formData, "payAtClubEnabled"),
      stripeEnabled: bool(formData, "stripeEnabled"),
      stripeAccountId: str(formData, "stripeAccountId"),
      statementDescriptor: str(formData, "statementDescriptor")
    });
    revalidatePath(`/dashboard/${clubId}/settings`);
    return ok("Payment settings saved");
  } catch (error) {
    return fail(error, formData, ["stripeAccountId", "statementDescriptor", "payAtClubEnabled", "stripeEnabled"]);
  }
}
