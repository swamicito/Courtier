"use server";

import { revalidatePath } from "next/cache";
import { requireClubPermission, requireUser } from "@/lib/auth";
import type { ActionState } from "@/lib/types";
import { cancelOrder, markOrderCollected, markOrderPaid, markOrderReady, upsertProduct } from "@/lib/services/shop";
import { bool, cents, fail, int, ok, str } from "@/server/actions/helpers";

export async function saveProductAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "shop:manage");
    await upsertProduct({
      id: str(formData, "id") || undefined,
      clubId,
      name: str(formData, "name"),
      description: str(formData, "description"),
      photoAssetId: str(formData, "photoAssetId") || null,
      priceCents: cents(formData, "price"),
      currency: str(formData, "currency", "USD"),
      inventoryCount: int(formData, "inventoryCount"),
      pickupInstructions: str(formData, "pickupInstructions"),
      active: bool(formData, "active")
    });
    revalidatePath(`/dashboard/${clubId}/shop`);
    return ok("Product saved");
  } catch (error) {
    return fail(error, formData, ["name", "description", "photoAssetId", "price", "inventoryCount", "pickupInstructions", "active"]);
  }
}

async function transition(formData: FormData, action: "paid" | "ready" | "collected" | "canceled") {
  const clubId = str(formData, "clubId");
  const user = await requireUser();
  await requireClubPermission(user, clubId, "shop:manage");
  const orderId = str(formData, "orderId");
  if (action === "paid") await markOrderPaid(orderId, clubId, user.id);
  if (action === "ready") await markOrderReady(orderId, clubId, user.id);
  if (action === "collected") await markOrderCollected(orderId, clubId, user.id);
  if (action === "canceled") await cancelOrder(orderId, clubId, user.id, str(formData, "reason"));
  revalidatePath(`/dashboard/${clubId}/shop`);
}

export async function markOrderPaidAction(formData: FormData) { await transition(formData, "paid"); }
export async function markOrderReadyAction(formData: FormData) { await transition(formData, "ready"); }
export async function markOrderCollectedAction(formData: FormData) { await transition(formData, "collected"); }
export async function cancelOrderAction(formData: FormData) { await transition(formData, "canceled"); }
