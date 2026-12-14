"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireClubPermission, requireUser } from "@/lib/auth";
import type { ActionState } from "@/lib/types";
import { sendOrderConfirmationEmail, sendOrderReadyForPickupEmail } from "@/lib/services/email";
import {
  adjustInventory,
  archiveProduct,
  cancelOrder,
  markOrderCollected,
  markOrderPaid,
  markOrderReady,
  restoreProduct,
  getOrderDetail,
  upsertProduct
} from "@/lib/services/shop";
import { bool, cents, fail, int, ok, str } from "@/server/actions/helpers";

const variantsSchema = z.array(z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(80),
  sku: z.string().max(80).optional().default(""),
  priceCents: z.number().int().min(0).max(100_000_000),
  inventoryCount: z.number().int().min(0).max(1_000_000),
  lowStockThreshold: z.number().int().min(0).max(100_000).optional(),
  active: z.boolean(),
  sortOrder: z.number().int().min(0).max(10_000).optional()
})).max(100);

function revalidateShop(clubId: string, productId?: string, orderId?: string) {
  revalidatePath(`/dashboard/${clubId}`);
  revalidatePath(`/dashboard/${clubId}/shop`);
  revalidatePath(`/dashboard/${clubId}/shop/pickups`);
  revalidatePath(`/dashboard/${clubId}/analytics`);
  if (productId) revalidatePath(`/dashboard/${clubId}/shop/products/${productId}`);
  if (orderId) revalidatePath(`/dashboard/${clubId}/shop/orders/${orderId}`);
}

function parseVariants(formData: FormData) {
  const raw = str(formData, "variantsJson", "[]") || "[]";
  try {
    return variantsSchema.parse(JSON.parse(raw));
  } catch (error) {
    throw new Error(error instanceof z.ZodError ? "Variant details are invalid" : "Variant details could not be read");
  }
}

export async function saveProductAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "shop:manage");
    const variants = parseVariants(formData);
    if (bool(formData, "hasVariants") && variants.length === 0) throw new Error("Add at least one named variant, or turn off variants");
    const product = await upsertProduct({
      id: str(formData, "id") || undefined,
      clubId,
      name: str(formData, "name"),
      description: str(formData, "description"),
      photoAssetId: str(formData, "photoAssetId") || null,
      sku: str(formData, "sku"),
      priceCents: cents(formData, "price"),
      currency: str(formData, "currency", "USD"),
      inventoryCount: int(formData, "inventoryCount"),
      lowStockThreshold: int(formData, "lowStockThreshold", 2),
      sortOrder: int(formData, "sortOrder", 0),
      pickupInstructions: str(formData, "pickupInstructions"),
      active: bool(formData, "active"),
      variants,
      actorUserId: user.id
    });
    revalidateShop(clubId, product.id);
    return ok("Product saved");
  } catch (error) {
    return fail(error, formData, ["name", "description", "photoAssetId", "sku", "price", "inventoryCount", "lowStockThreshold", "pickupInstructions", "active", "variantsJson", "hasVariants"]);
  }
}

export async function archiveProductAction(formData: FormData) {
  const clubId = str(formData, "clubId");
  const user = await requireUser();
  await requireClubPermission(user, clubId, "shop:manage");
  const productId = str(formData, "productId");
  await archiveProduct(productId, clubId, user.id);
  revalidateShop(clubId, productId);
}

export async function restoreProductAction(formData: FormData) {
  const clubId = str(formData, "clubId");
  const user = await requireUser();
  await requireClubPermission(user, clubId, "shop:manage");
  const productId = str(formData, "productId");
  await restoreProduct(productId, clubId, user.id);
  revalidateShop(clubId, productId);
}

export async function adjustInventoryAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const clubId = str(formData, "clubId");
  try {
    const user = await requireUser();
    await requireClubPermission(user, clubId, "shop:manage");
    const productId = str(formData, "productId");
    await adjustInventory({
      clubId,
      productId,
      productVariantId: str(formData, "productVariantId") || undefined,
      delta: int(formData, "delta"),
      reason: str(formData, "reason"),
      actorUserId: user.id
    });
    revalidateShop(clubId, productId);
    return ok("Inventory adjustment recorded");
  } catch (error) {
    return fail(error, formData, ["delta", "reason", "productVariantId"]);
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
  revalidateShop(clubId, undefined, orderId);
}

export async function markOrderPaidAction(formData: FormData) { await transition(formData, "paid"); }
export async function markOrderReadyAction(formData: FormData) { await transition(formData, "ready"); }
export async function markOrderCollectedAction(formData: FormData) { await transition(formData, "collected"); }
export async function cancelOrderAction(formData: FormData) { await transition(formData, "canceled"); }

export async function resendOrderEmailAction(formData: FormData) {
  const clubId = str(formData, "clubId");
  const user = await requireUser();
  await requireClubPermission(user, clubId, "shop:manage");
  const orderId = str(formData, "orderId");
  const template = str(formData, "template");
  const detail = await getOrderDetail(orderId, clubId);
  if (!detail) throw new Error("Order not found");
  if (template === "order_confirmation") await sendOrderConfirmationEmail(orderId);
  else if (template === "ready_for_pickup") await sendOrderReadyForPickupEmail(orderId);
  else throw new Error("Unknown email template");
  revalidateShop(clubId, undefined, orderId);
}
