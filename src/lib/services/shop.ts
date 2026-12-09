import { many, one, query, transaction } from "@/lib/db";
import { hashGuestToken, createGuestToken } from "@/lib/services/bookings";
import type { Product } from "@/lib/types";

export async function listProducts(clubId: string, includeInactive = false) {
  return many<Product>(`SELECT * FROM products WHERE club_id=$1 ${includeInactive ? "" : "AND active"} ORDER BY name`, [clubId]);
}

export async function upsertProduct(input: {
  id?: string;
  clubId: string;
  name: string;
  description: string;
  photoAssetId?: string | null;
  priceCents: number;
  currency?: string;
  inventoryCount: number;
  pickupInstructions: string;
  active: boolean;
}) {
  if (input.photoAssetId) {
    const asset = await one("SELECT id FROM assets WHERE id=$1 AND club_id=$2", [input.photoAssetId, input.clubId]);
    if (!asset) throw new Error("Product photo does not belong to this club");
  }
  const result = input.id
    ? await query<Product>(
        `UPDATE products SET name=$3,description=$4,photo_asset_id=$5,price_cents=$6,currency=$7,inventory_count=$8,pickup_instructions=$9,active=$10,updated_at=now()
         WHERE id=$1 AND club_id=$2 RETURNING *`,
        [input.id, input.clubId, input.name, input.description, input.photoAssetId || null, input.priceCents, input.currency || "USD", input.inventoryCount, input.pickupInstructions, input.active]
      )
    : await query<Product>(
        `INSERT INTO products(club_id,name,description,photo_asset_id,price_cents,currency,inventory_count,pickup_instructions,active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [input.clubId, input.name, input.description, input.photoAssetId || null, input.priceCents, input.currency || "USD", input.inventoryCount, input.pickupInstructions, input.active]
      );
  if (input.photoAssetId) {
    await query("UPDATE assets SET visibility='public' WHERE id=$1 AND club_id=$2", [input.photoAssetId, input.clubId]);
  }
  return result.rows[0];
}

export async function expireProductOrders(clubId?: string) {
  return transaction(async (client) => {
    const expired = await client.query<{ id: string; club_id: string }>(
      `UPDATE product_orders SET status='canceled', canceled_at=now(), cancel_reason='Payment was not completed before the order expired', updated_at=now()
       WHERE status='pending_payment' AND expires_at IS NOT NULL AND expires_at <= now()
       ${clubId ? "AND club_id = $1" : ""}
       RETURNING id, club_id`,
      clubId ? [clubId] : []
    );
    for (const order of expired.rows) {
      const items = await client.query<{ product_id: string; quantity: number }>(
        "SELECT product_id, quantity FROM product_order_items WHERE order_id=$1",
        [order.id]
      );
      for (const item of items.rows) {
        await client.query("UPDATE products SET inventory_count=inventory_count+$1, updated_at=now() WHERE id=$2", [item.quantity, item.product_id]);
        await client.query(
          "INSERT INTO inventory_events(club_id,product_id,order_id,delta,reason) VALUES ($1,$2,$3,$4,'expired unpaid order restored')",
          [order.club_id, item.product_id, order.id, item.quantity]
        );
      }
    }
    return expired.rowCount || 0;
  });
}

export type OrderRow = {
  id: string;
  club_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  status: "pending_payment" | "paid" | "ready_for_pickup" | "collected" | "canceled";
  payment_method: "pay_at_pickup" | "stripe";
  total_cents: number;
  currency: string;
  expires_at: Date | null;
  pickup_instructions: string;
  pickup_token_hash: string | null;
  created_at: Date;
};

export async function createProductOrder(input: {
  clubId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  paymentMethod: "pay_at_pickup" | "stripe";
  items: Array<{ productId: string; quantity: number }>;
}) {
  if (!input.customerName.trim()) throw new Error("Name is required");
  if (!/^\S+@\S+\.\S+$/.test(input.customerEmail)) throw new Error("A valid email is required");
  if (input.items.length === 0) throw new Error("Choose at least one item");
  const token = createGuestToken();
  try {
    await expireProductOrders(input.clubId);
    const result = await transaction(async (client) => {
      const prepared: Array<{ product: Product; quantity: number }> = [];
      for (const item of input.items) {
        if (!Number.isInteger(item.quantity) || item.quantity <= 0) throw new Error("Invalid quantity");
        const updated = await client.query<Product>(
          `UPDATE products SET inventory_count = inventory_count - $3, updated_at=now()
           WHERE id=$1 AND club_id=$2 AND active AND inventory_count >= $3
           RETURNING *`,
          [item.productId, input.clubId, item.quantity]
        );
        if (!updated.rows[0]) throw new Error("An item just sold out or is unavailable");
        prepared.push({ product: updated.rows[0], quantity: item.quantity });
      }
      const total = prepared.reduce((sum, item) => sum + item.product.price_cents * item.quantity, 0);
      const currency = prepared[0]?.product.currency || "USD";
      const expiry = new Date(Date.now() + (input.paymentMethod === "stripe" ? 15 : 3 * 24 * 60) * 60_000);
      const pickupInstructions = prepared.map((item) => item.product.pickup_instructions).find(Boolean) || "Pick up at the front desk.";
      const orderResult = await client.query<OrderRow>(
        `INSERT INTO product_orders(club_id,customer_name,customer_email,customer_phone,status,payment_method,total_cents,currency,expires_at,pickup_instructions,pickup_token_hash)
         VALUES ($1,$2,$3,$4,'pending_payment',$5,$6,$7,$8,$9,$10) RETURNING *`,
        [
          input.clubId,
          input.customerName.trim(),
          input.customerEmail.trim().toLowerCase(),
          input.customerPhone?.trim() || null,
          input.paymentMethod,
          total,
          currency,
          expiry,
          pickupInstructions,
          hashGuestToken(token)
        ]
      );
      const order = orderResult.rows[0];
      for (const item of prepared) {
        await client.query(
          `INSERT INTO product_order_items(order_id,product_id,quantity,unit_price_cents,product_name_snapshot)
           VALUES ($1,$2,$3,$4,$5)`,
          [order.id, item.product.id, item.quantity, item.product.price_cents, item.product.name]
        );
        await client.query(
          `INSERT INTO inventory_events(club_id,product_id,order_id,delta,reason) VALUES ($1,$2,$3,$4,'order placed')`,
          [input.clubId, item.product.id, order.id, -item.quantity]
        );
      }
      return { order, items: prepared };
    });
    return { ...result, pickupToken: token };
  } catch (error) {
    throw error;
  }
}

export async function listOrders(clubId: string) {
  await expireProductOrders(clubId);
  return many<OrderRow & { items_json: unknown }>(
    `SELECT o.*, COALESCE(json_agg(json_build_object('name',i.product_name_snapshot,'quantity',i.quantity,'unitPriceCents',i.unit_price_cents)) FILTER (WHERE i.id IS NOT NULL),'[]') AS items_json
     FROM product_orders o LEFT JOIN product_order_items i ON i.order_id=o.id
     WHERE o.club_id=$1 GROUP BY o.id ORDER BY o.created_at DESC LIMIT 200`,
    [clubId]
  );
}

async function transitionOrder(input: {
  orderId: string;
  clubId: string;
  from: string[];
  to: string;
  actorUserId?: string;
  timestampColumn?: "paid_at" | "ready_at" | "collected_at" | "canceled_at";
  cancelReason?: string;
}) {
  return transaction(async (client) => {
    const timestamp = input.timestampColumn ? `, ${input.timestampColumn}=now()` : "";
    const cancelReason = input.to === "canceled" ? ", cancel_reason=$4" : "";
    const params: unknown[] = input.to === "canceled"
      ? [input.orderId, input.clubId, input.to, input.cancelReason || ""]
      : [input.orderId, input.clubId, input.to];
    const stateArrayParam = params.length + 1;
    const result = await client.query<OrderRow>(
      `UPDATE product_orders SET status=$3${timestamp}${cancelReason}, updated_at=now()
       WHERE id=$1 AND club_id=$2 AND status = ANY($${stateArrayParam}::text[]) RETURNING *`,
      [...params, input.from]
    );
    if (!result.rows[0]) throw new Error("Order is not in a state that allows that transition");
    const order = result.rows[0];
    if (input.to === "canceled") {
      const items = await client.query<{ product_id: string; quantity: number }>("SELECT product_id,quantity FROM product_order_items WHERE order_id=$1", [order.id]);
      for (const item of items.rows) {
        await client.query("UPDATE products SET inventory_count=inventory_count+$1,updated_at=now() WHERE id=$2", [item.quantity, item.product_id]);
        await client.query(
          "INSERT INTO inventory_events(club_id,product_id,order_id,delta,reason,created_by) VALUES ($1,$2,$3,$4,'order canceled/restored',$5)",
          [input.clubId, item.product_id, order.id, item.quantity, input.actorUserId || null]
        );
      }
    }
    await client.query(
      "INSERT INTO audit_log(club_id,user_id,action,entity_type,entity_id,metadata) VALUES ($1,$2,$3,'product_order',$4,$5)",
      [input.clubId, input.actorUserId || null, `order_${input.to}`, input.orderId, JSON.stringify({ from: input.from, to: input.to })]
    );
    return order;
  });
}

export async function markOrderPaid(orderId: string, clubId: string, actorUserId?: string) {
  return transitionOrder({ orderId, clubId, from: ["pending_payment"], to: "paid", actorUserId, timestampColumn: "paid_at" });
}

export async function markOrderReady(orderId: string, clubId: string, actorUserId?: string) {
  return transitionOrder({ orderId, clubId, from: ["paid"], to: "ready_for_pickup", actorUserId, timestampColumn: "ready_at" });
}

export async function markOrderCollected(orderId: string, clubId: string, actorUserId?: string) {
  return transitionOrder({ orderId, clubId, from: ["ready_for_pickup", "paid"], to: "collected", actorUserId, timestampColumn: "collected_at" });
}

export async function cancelOrder(orderId: string, clubId: string, actorUserId?: string, reason?: string) {
  return transitionOrder({ orderId, clubId, from: ["pending_payment", "paid", "ready_for_pickup"], to: "canceled", actorUserId, timestampColumn: "canceled_at", cancelReason: reason });
}

export async function findOrderByPickupToken(token: string) {
  return one<OrderRow & { club_name: string }>(
    `SELECT o.*, c.name AS club_name FROM product_orders o JOIN clubs c ON c.id=o.club_id WHERE o.pickup_token_hash=$1`,
    [hashGuestToken(token)]
  );
}
