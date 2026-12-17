import type pg from "pg";
import { many, one, query, transaction } from "@/lib/db";
import { invalidateAnalyticsDashboard } from "@/lib/services/analytics";
import { hashGuestToken, createGuestToken } from "@/lib/services/bookings";
import { safelySendOrderCancelledEmail, safelySendOrderPlacedEmails, safelySendOrderReadyForPickupEmail } from "@/lib/services/email";
import { encryptPickupToken } from "@/lib/secure-tokens";
import type { Product, ProductVariant } from "@/lib/types";

export type ProductWithVariants = Product & { variants: ProductVariant[] };

export type ProductVariantInput = {
  id?: string;
  name: string;
  sku?: string;
  priceCents: number;
  inventoryCount: number;
  lowStockThreshold?: number;
  active: boolean;
  sortOrder?: number;
};

export type OrderStatus = "pending_payment" | "paid" | "ready_for_pickup" | "collected" | "canceled" | "expired";

export type OrderRow = {
  id: string;
  club_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  status: OrderStatus;
  payment_method: "pay_at_pickup" | "stripe";
  total_cents: number;
  currency: string;
  expires_at: Date | null;
  pickup_instructions: string;
  pickup_token_hash: string | null;
  pickup_token_ciphertext: string | null;
  paid_at: Date | null;
  ready_at: Date | null;
  collected_at: Date | null;
  canceled_at: Date | null;
  expired_at: Date | null;
  cancel_reason: string | null;
  created_at: Date;
  updated_at: Date;
};

export type OrderItemRow = {
  id: string;
  order_id: string;
  product_id: string;
  product_variant_id: string | null;
  quantity: number;
  unit_price_cents: number;
  product_name_snapshot: string;
  variant_name_snapshot: string;
};

function assertNonNegativeCents(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 100_000_000) throw new Error(`${label} must be a valid non-negative amount`);
}

function assertNonNegativeInventory(value: number, label = "Inventory") {
  if (!Number.isSafeInteger(value) || value < 0 || value > 1_000_000) throw new Error(`${label} must be a non-negative whole number`);
}

function normalizeThreshold(value: number | undefined, fallback = 2) {
  const threshold = value ?? fallback;
  if (!Number.isSafeInteger(threshold) || threshold < 0 || threshold > 100_000) throw new Error("Low-stock threshold must be a non-negative whole number");
  return threshold;
}

async function syncVariantAggregate(client: pg.PoolClient, productId: string) {
  await client.query(
    `UPDATE products p SET inventory_count=COALESCE((
       SELECT sum(v.inventory_count)::int FROM product_variants v WHERE v.product_id=p.id AND v.active
     ),0), updated_at=now()
     WHERE p.id=$1 AND p.has_variants`,
    [productId]
  );
}

async function writeInventoryAuditEvent(client: pg.PoolClient, input: {
  clubId: string;
  productId: string;
  productVariantId?: string | null;
  delta: number;
  reason: string;
  actorUserId?: string;
}) {
  if (!input.delta) return;
  await client.query(
    `INSERT INTO inventory_events(club_id,product_id,product_variant_id,delta,reason,created_by)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [input.clubId, input.productId, input.productVariantId || null, input.delta, input.reason, input.actorUserId || null]
  );
}

async function listVariantsForProducts(client: pg.PoolClient | null, clubId: string, productIds: string[]) {
  if (productIds.length === 0) return [] as ProductVariant[];
  const sql = `SELECT * FROM product_variants WHERE club_id=$1 AND product_id = ANY($2::uuid[]) ORDER BY product_id, sort_order, name`;
  if (client) {
    const result = await client.query<ProductVariant>(sql, [clubId, productIds]);
    return result.rows;
  }
  return many<ProductVariant>(sql, [clubId, productIds]);
}

function attachVariants(products: Product[], variants: ProductVariant[]): ProductWithVariants[] {
  const grouped = new Map<string, ProductVariant[]>();
  for (const variant of variants) {
    const current = grouped.get(variant.product_id) || [];
    current.push(variant);
    grouped.set(variant.product_id, current);
  }
  return products.map((product) => ({ ...product, variants: grouped.get(product.id) || [] }));
}

export async function listProducts(clubId: string, includeInactive = false) {
  return many<Product>(
    `SELECT * FROM products WHERE club_id=$1 ${includeInactive ? "" : "AND active AND archived_at IS NULL"}
     ORDER BY sort_order, lower(name)`,
    [clubId]
  );
}

export async function listProductCatalog(clubId: string, includeInactive = false): Promise<ProductWithVariants[]> {
  const products = await listProducts(clubId, includeInactive);
  const variants = await listVariantsForProducts(null, clubId, products.map((product) => product.id));
  return attachVariants(products, variants);
}

export async function getProductForClub(productId: string, clubId: string): Promise<ProductWithVariants | undefined> {
  const product = await one<Product>("SELECT * FROM products WHERE id=$1 AND club_id=$2", [productId, clubId]);
  if (!product) return undefined;
  const variants = await listVariantsForProducts(null, clubId, [product.id]);
  return { ...product, variants };
}

function validateVariantInputs(variants: ProductVariantInput[]) {
  const seen = new Set<string>();
  for (const [index, variant] of variants.entries()) {
    if (!variant.name.trim()) throw new Error(`Variant ${index + 1} needs a name such as “Size M”`);
    if (variant.name.trim().length > 80) throw new Error("Variant names must be 80 characters or fewer");
    const key = variant.name.trim().toLowerCase();
    if (seen.has(key)) throw new Error(`Variant “${variant.name}” is duplicated`);
    seen.add(key);
    assertNonNegativeCents(variant.priceCents, `Price for ${variant.name}`);
    assertNonNegativeInventory(variant.inventoryCount, `Inventory for ${variant.name}`);
    normalizeThreshold(variant.lowStockThreshold);
  }
}

export async function upsertProduct(input: {
  id?: string;
  clubId: string;
  name: string;
  description: string;
  photoAssetId?: string | null;
  sku?: string;
  priceCents: number;
  currency?: string;
  inventoryCount: number;
  lowStockThreshold?: number;
  sortOrder?: number;
  pickupInstructions: string;
  active: boolean;
  variants?: ProductVariantInput[];
  actorUserId?: string;
}) {
  const name = input.name.trim();
  if (!name) throw new Error("Product name is required");
  if (name.length > 140) throw new Error("Product names must be 140 characters or fewer");
  assertNonNegativeCents(input.priceCents, "Price");
  assertNonNegativeInventory(input.inventoryCount);
  const lowStockThreshold = normalizeThreshold(input.lowStockThreshold);
  const variants = input.variants;
  if (variants) validateVariantInputs(variants);
  if (input.photoAssetId) {
    const asset = await one<{ id: string; kind: string }>("SELECT id,kind FROM assets WHERE id=$1 AND club_id=$2", [input.photoAssetId, input.clubId]);
    if (!asset) throw new Error("Product photo does not belong to this club");
    if (asset.kind !== "image") throw new Error("Product photo must be an image asset");
  }

  const product = await transaction(async (client) => {
    let existing: Product | undefined;
    if (input.id) {
      const existingResult = await client.query<Product>("SELECT * FROM products WHERE id=$1 AND club_id=$2 FOR UPDATE", [input.id, input.clubId]);
      existing = existingResult.rows[0];
      if (!existing) throw new Error("Product not found");
    }

    const hasVariants = variants ? variants.length > 0 : Boolean(existing?.has_variants);
    const baseInventory = hasVariants ? 0 : input.inventoryCount;
    const values = [
      input.clubId,
      name,
      input.description.trim(),
      input.photoAssetId || null,
      input.sku?.trim() || "",
      input.priceCents,
      input.currency || existing?.currency || "USD",
      baseInventory,
      hasVariants,
      lowStockThreshold,
      input.sortOrder ?? existing?.sort_order ?? 0,
      input.pickupInstructions.trim(),
      input.active
    ];
    const result = input.id
      ? await client.query<Product>(
          `UPDATE products SET club_id=$1,name=$2,description=$3,photo_asset_id=$4,sku=$5,price_cents=$6,currency=$7,inventory_count=$8,
             has_variants=$9,low_stock_threshold=$10,sort_order=$11,pickup_instructions=$12,active=$13,updated_at=now()
           WHERE id=$14 AND club_id=$1 RETURNING *`,
          [...values, input.id]
        )
      : await client.query<Product>(
          `INSERT INTO products(club_id,name,description,photo_asset_id,sku,price_cents,currency,inventory_count,has_variants,low_stock_threshold,sort_order,pickup_instructions,active)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
          values
        );
    const saved = result.rows[0];
    if (!saved) throw new Error("Product not found");

    if (!saved.has_variants) {
      const priorInventory = existing && !existing.has_variants ? existing.inventory_count : 0;
      await writeInventoryAuditEvent(client, {
        clubId: input.clubId,
        productId: saved.id,
        delta: saved.inventory_count - priorInventory,
        reason: input.id ? "inventory edited in product form" : "initial stock on product creation",
        actorUserId: input.actorUserId
      });
    }

    if (variants) {
      const existingVariantsResult = await client.query<ProductVariant>("SELECT * FROM product_variants WHERE product_id=$1 FOR UPDATE", [saved.id]);
      const existingVariants = existingVariantsResult.rows;
      const retainedIds = new Set<string>();
      for (const [index, variant] of variants.entries()) {
        const variantValues = [
          saved.club_id,
          saved.id,
          variant.name.trim(),
          variant.sku?.trim() || "",
          variant.priceCents,
          variant.inventoryCount,
          normalizeThreshold(variant.lowStockThreshold),
          variant.active,
          variant.sortOrder ?? index
        ];
        if (variant.id) {
          const updated = await client.query<ProductVariant>(
            `UPDATE product_variants SET club_id=$1,product_id=$2,name=$3,sku=$4,price_cents=$5,inventory_count=$6,low_stock_threshold=$7,active=$8,sort_order=$9,updated_at=now()
             WHERE id=$10 AND product_id=$2 AND club_id=$1 RETURNING *`,
            [...variantValues, variant.id]
          );
          const savedVariant = updated.rows[0];
          if (!savedVariant) throw new Error("A product variant no longer belongs to this product");
          retainedIds.add(savedVariant.id);
          const priorVariant = existingVariants.find((row) => row.id === savedVariant.id);
          await writeInventoryAuditEvent(client, {
            clubId: input.clubId,
            productId: saved.id,
            productVariantId: savedVariant.id,
            delta: savedVariant.inventory_count - (priorVariant?.inventory_count || 0),
            reason: input.id ? "variant inventory edited in product form" : "initial variant stock on product creation",
            actorUserId: input.actorUserId
          });
        } else {
          const inserted = await client.query<ProductVariant>(
            `INSERT INTO product_variants(club_id,product_id,name,sku,price_cents,inventory_count,low_stock_threshold,active,sort_order)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
             ON CONFLICT (product_id,name) DO UPDATE SET
               sku=excluded.sku,price_cents=excluded.price_cents,inventory_count=excluded.inventory_count,
               low_stock_threshold=excluded.low_stock_threshold,active=excluded.active,sort_order=excluded.sort_order,updated_at=now()
             RETURNING *`,
            variantValues
          );
          const savedVariant = inserted.rows[0];
          retainedIds.add(savedVariant.id);
          const normalizedName = variant.name.trim().toLowerCase();
          const priorVariant = existingVariants.find((row) => row.id === savedVariant.id || row.name.trim().toLowerCase() === normalizedName);
          await writeInventoryAuditEvent(client, {
            clubId: input.clubId,
            productId: saved.id,
            productVariantId: savedVariant.id,
            delta: savedVariant.inventory_count - (priorVariant?.inventory_count || 0),
            reason: input.id ? "variant inventory edited in product form" : "initial variant stock on product creation",
            actorUserId: input.actorUserId
          });
        }
      }
      for (const oldVariant of existingVariants) {
        if (!retainedIds.has(oldVariant.id)) {
          await client.query("UPDATE product_variants SET active=false, updated_at=now() WHERE id=$1", [oldVariant.id]);
        }
      }
    }

    if (saved.has_variants) await syncVariantAggregate(client, saved.id);
    const finalResult = await client.query<Product>("SELECT * FROM products WHERE id=$1", [saved.id]);
    await client.query(
      "INSERT INTO audit_log(club_id,user_id,action,entity_type,entity_id,metadata) VALUES ($1,$2,'product_saved','product',$3,$4)",
      [input.clubId, input.actorUserId || null, saved.id, JSON.stringify({ hasVariants: saved.has_variants, active: input.active })]
    );
    return finalResult.rows[0];
  });

  if (input.photoAssetId) {
    await query("UPDATE assets SET visibility='public' WHERE id=$1 AND club_id=$2", [input.photoAssetId, input.clubId]);
  }
  return product;
}

export async function archiveProduct(productId: string, clubId: string, actorUserId?: string) {
  const result = await query<Product>(
    `UPDATE products SET active=false, archived_at=COALESCE(archived_at, now()), updated_at=now()
     WHERE id=$1 AND club_id=$2 RETURNING *`,
    [productId, clubId]
  );
  if (!result.rows[0]) throw new Error("Product not found");
  await query(
    "INSERT INTO audit_log(club_id,user_id,action,entity_type,entity_id,metadata) VALUES ($1,$2,'product_archived','product',$3,'{}'::jsonb)",
    [clubId, actorUserId || null, productId]
  );
  return result.rows[0];
}

export async function restoreProduct(productId: string, clubId: string, actorUserId?: string) {
  const result = await query<Product>(
    `UPDATE products SET active=true, archived_at=NULL, updated_at=now()
     WHERE id=$1 AND club_id=$2 RETURNING *`,
    [productId, clubId]
  );
  if (!result.rows[0]) throw new Error("Product not found");
  await query(
    "INSERT INTO audit_log(club_id,user_id,action,entity_type,entity_id,metadata) VALUES ($1,$2,'product_restored','product',$3,'{}'::jsonb)",
    [clubId, actorUserId || null, productId]
  );
  return result.rows[0];
}

export async function adjustInventory(input: {
  clubId: string;
  productId: string;
  productVariantId?: string;
  delta: number;
  reason: string;
  actorUserId?: string;
}) {
  if (!Number.isSafeInteger(input.delta) || input.delta === 0 || Math.abs(input.delta) > 100_000) throw new Error("Enter a non-zero inventory adjustment");
  const reason = input.reason.trim();
  if (reason.length < 3) throw new Error("Add a short audit reason for the inventory adjustment");
  return transaction(async (client) => {
    const productResult = await client.query<Product>("SELECT * FROM products WHERE id=$1 AND club_id=$2 FOR UPDATE", [input.productId, input.clubId]);
    const product = productResult.rows[0];
    if (!product) throw new Error("Product not found");
    let variant: ProductVariant | undefined;
    let resultingInventory: number;
    if (product.has_variants) {
      if (!input.productVariantId) throw new Error("Choose a variant to adjust");
      const updated = await client.query<ProductVariant>(
        `UPDATE product_variants SET inventory_count=inventory_count+$3, updated_at=now()
         WHERE id=$1 AND product_id=$2 AND club_id=$4 AND inventory_count + $3 >= 0
         RETURNING *`,
        [input.productVariantId, input.productId, input.delta, input.clubId]
      );
      variant = updated.rows[0];
      if (!variant) throw new Error("Adjustment would make variant inventory negative");
      resultingInventory = variant.inventory_count;
      await syncVariantAggregate(client, input.productId);
    } else {
      if (input.productVariantId) throw new Error("This product does not use variants");
      const updated = await client.query<Product>(
        `UPDATE products SET inventory_count=inventory_count+$3, updated_at=now()
         WHERE id=$1 AND club_id=$2 AND inventory_count + $3 >= 0
         RETURNING *`,
        [input.productId, input.clubId, input.delta]
      );
      if (!updated.rows[0]) throw new Error("Adjustment would make inventory negative");
      resultingInventory = updated.rows[0].inventory_count;
    }
    await client.query(
      `INSERT INTO inventory_events(club_id,product_id,product_variant_id,delta,reason,created_by)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [input.clubId, input.productId, input.productVariantId || null, input.delta, reason, input.actorUserId || null]
    );
    await client.query(
      "INSERT INTO audit_log(club_id,user_id,action,entity_type,entity_id,metadata) VALUES ($1,$2,'inventory_adjusted','product',$3,$4)",
      [input.clubId, input.actorUserId || null, input.productId, JSON.stringify({ variantId: input.productVariantId || null, delta: input.delta, resultingInventory, reason })]
    );
    return { productId: input.productId, productVariantId: input.productVariantId || null, resultingInventory };
  });
}

export type InventoryEventRow = {
  id: string;
  product_id: string;
  product_variant_id: string | null;
  order_id: string | null;
  delta: number;
  reason: string;
  created_at: Date | string;
  product_name: string;
  variant_name: string | null;
  actor_name: string | null;
};

export async function listInventoryEvents(clubId: string, productId?: string, limit = 80) {
  return many<InventoryEventRow>(
    `SELECT e.id,e.product_id,e.product_variant_id,e.order_id,e.delta,e.reason,e.created_at,
            p.name AS product_name, v.name AS variant_name, u.full_name AS actor_name
     FROM inventory_events e
     JOIN products p ON p.id=e.product_id
     LEFT JOIN product_variants v ON v.id=e.product_variant_id
     LEFT JOIN users u ON u.id=e.created_by
     WHERE e.club_id=$1 ${productId ? "AND e.product_id=$2" : ""}
     ORDER BY e.created_at DESC LIMIT $${productId ? 3 : 2}`,
    productId ? [clubId, productId, Math.max(1, Math.min(200, limit))] : [clubId, Math.max(1, Math.min(200, limit))]
  );
}

async function restoreOrderInventory(client: pg.PoolClient, input: { orderId: string; clubId: string; reason: string; actorUserId?: string }) {
  const items = await client.query<OrderItemRow>("SELECT * FROM product_order_items WHERE order_id=$1", [input.orderId]);
  const affectedProducts = new Set<string>();
  for (const item of items.rows) {
    if (item.product_variant_id) {
      await client.query("UPDATE product_variants SET inventory_count=inventory_count+$1, updated_at=now() WHERE id=$2", [item.quantity, item.product_variant_id]);
      affectedProducts.add(item.product_id);
    } else {
      await client.query("UPDATE products SET inventory_count=inventory_count+$1, updated_at=now() WHERE id=$2 AND NOT has_variants", [item.quantity, item.product_id]);
    }
    await client.query(
      "INSERT INTO inventory_events(club_id,product_id,product_variant_id,order_id,delta,reason,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7)",
      [input.clubId, item.product_id, item.product_variant_id, input.orderId, item.quantity, input.reason, input.actorUserId || null]
    );
  }
  for (const productId of affectedProducts) await syncVariantAggregate(client, productId);
}

export async function expireProductOrders(clubId?: string) {
  return transaction(async (client) => {
    const expired = await client.query<{ id: string; club_id: string }>(
      `UPDATE product_orders SET status='expired', expired_at=now(), updated_at=now()
       WHERE status='pending_payment' AND expires_at IS NOT NULL AND expires_at <= now()
       ${clubId ? "AND club_id = $1" : ""}
       RETURNING id, club_id`,
      clubId ? [clubId] : []
    );
    for (const order of expired.rows) {
      await restoreOrderInventory(client, { orderId: order.id, clubId: order.club_id, reason: "expired unpaid order restored" });
      await client.query(
        "INSERT INTO audit_log(club_id,action,entity_type,entity_id,metadata) VALUES ($1,'order_expired','product_order',$2,'{}'::jsonb)",
        [order.club_id, order.id]
      );
    }
    return expired.rowCount || 0;
  });
}

type PreparedOrderItem = {
  product: Product;
  variant?: ProductVariant;
  quantity: number;
  unitPriceCents: number;
};

async function prepareOrderItem(client: pg.PoolClient, input: { clubId: string; productId: string; productVariantId?: string; quantity: number }): Promise<PreparedOrderItem> {
  const productResult = await client.query<Product>(
    `SELECT * FROM products WHERE id=$1 AND club_id=$2 AND active AND archived_at IS NULL FOR UPDATE`,
    [input.productId, input.clubId]
  );
  const product = productResult.rows[0];
  if (!product) throw new Error("An item just sold out or is unavailable");
  if (product.has_variants) {
    if (!input.productVariantId) throw new Error(`Choose a variant for ${product.name}`);
    const variantResult = await client.query<ProductVariant>(
      `UPDATE product_variants SET inventory_count=inventory_count-$3, updated_at=now()
       WHERE id=$1 AND product_id=$2 AND club_id=$4 AND active AND inventory_count >= $3
       RETURNING *`,
      [input.productVariantId, input.productId, input.quantity, input.clubId]
    );
    const variant = variantResult.rows[0];
    if (!variant) throw new Error(`${product.name} just sold out in the selected variant`);
    return { product, variant, quantity: input.quantity, unitPriceCents: variant.price_cents };
  }
  if (input.productVariantId) throw new Error(`${product.name} does not have selectable variants`);
  const updated = await client.query<Product>(
    `UPDATE products SET inventory_count=inventory_count-$3, updated_at=now()
     WHERE id=$1 AND club_id=$2 AND inventory_count >= $3
     RETURNING *`,
    [input.productId, input.clubId, input.quantity]
  );
  if (!updated.rows[0]) throw new Error(`${product.name} just sold out or is unavailable`);
  return { product, quantity: input.quantity, unitPriceCents: product.price_cents };
}

export async function createProductOrder(input: {
  clubId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  paymentMethod: "pay_at_pickup" | "stripe";
  items: Array<{ productId: string; productVariantId?: string; quantity: number }>;
}) {
  if (!input.customerName.trim()) throw new Error("Name is required");
  if (!/^\S+@\S+\.\S+$/.test(input.customerEmail)) throw new Error("A valid email is required");
  if (input.items.length === 0) throw new Error("Choose at least one item");
  if (input.items.reduce((sum, item) => sum + item.quantity, 0) > 50) throw new Error("Orders are limited to 50 total items");
  const token = createGuestToken();
  await expireProductOrders(input.clubId);
  const result = await transaction(async (client) => {
    const consolidated = new Map<string, { productId: string; productVariantId?: string; quantity: number }>();
    for (const item of input.items) {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) throw new Error("Invalid quantity");
      const key = `${item.productId}:${item.productVariantId || "simple"}`;
      const existing = consolidated.get(key);
      if (existing) existing.quantity += item.quantity;
      else consolidated.set(key, { productId: item.productId, productVariantId: item.productVariantId, quantity: item.quantity });
    }
    const orderedItems = [...consolidated.values()].sort((a, b) =>
      `${a.productId}:${a.productVariantId || ""}`.localeCompare(`${b.productId}:${b.productVariantId || ""}`)
    );
    const prepared: PreparedOrderItem[] = [];
    const affectedVariantProducts = new Set<string>();
    for (const item of orderedItems) {
      const preparedItem = await prepareOrderItem(client, {
        clubId: input.clubId,
        productId: item.productId,
        productVariantId: item.productVariantId,
        quantity: item.quantity
      });
      if (preparedItem.variant) affectedVariantProducts.add(preparedItem.product.id);
      prepared.push(preparedItem);
    }
    for (const productId of affectedVariantProducts) await syncVariantAggregate(client, productId);

    const currency = prepared[0]?.product.currency || "USD";
    if (prepared.some((item) => item.product.currency !== currency)) throw new Error("All items in an order must use the same currency");
    const total = prepared.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0);
    const expiry = new Date(Date.now() + (input.paymentMethod === "stripe" ? 15 : 3 * 24 * 60) * 60_000);
    const pickupInstructions = prepared.map((item) => item.product.pickup_instructions).find(Boolean) || "Pick up at the front desk.";
    const orderResult = await client.query<OrderRow>(
      `INSERT INTO product_orders(club_id,customer_name,customer_email,customer_phone,status,payment_method,total_cents,currency,expires_at,pickup_instructions,pickup_token_hash,pickup_token_ciphertext)
       VALUES ($1,$2,$3,$4,'pending_payment',$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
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
        hashGuestToken(token),
        encryptPickupToken(token)
      ]
    );
    const order = orderResult.rows[0];
    for (const item of prepared) {
      await client.query(
        `INSERT INTO product_order_items(order_id,product_id,product_variant_id,quantity,unit_price_cents,product_name_snapshot,variant_name_snapshot)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [order.id, item.product.id, item.variant?.id || null, item.quantity, item.unitPriceCents, item.product.name, item.variant?.name || ""]
      );
      await client.query(
        `INSERT INTO inventory_events(club_id,product_id,product_variant_id,order_id,delta,reason) VALUES ($1,$2,$3,$4,$5,'order placed')`,
        [input.clubId, item.product.id, item.variant?.id || null, order.id, -item.quantity]
      );
    }
    return { order, items: prepared };
  });
  await safelySendOrderPlacedEmails(result.order.id);
  return { ...result, pickupToken: token };
}

export type OrderListItem = OrderRow & { items_json: unknown; item_count: number };

const validOrderStatuses = new Set(["pending_payment", "paid", "ready_for_pickup", "collected", "canceled", "expired"]);

export async function listOrders(clubId: string, options: { status?: string; search?: string; limit?: number } = {}) {
  await expireProductOrders(clubId);
  const requestedStatus = (options.status || "").trim();
  const status = requestedStatus === "open" ? "open" : validOrderStatuses.has(requestedStatus) ? requestedStatus : "";
  const search = (options.search || "").trim().slice(0, 100);
  const limit = Math.max(1, Math.min(500, options.limit || 200));
  return many<OrderListItem>(
    `SELECT o.*, COALESCE(json_agg(json_build_object(
         'name',i.product_name_snapshot,
         'variantName',i.variant_name_snapshot,
         'quantity',i.quantity,
         'unitPriceCents',i.unit_price_cents
       ) ORDER BY i.product_name_snapshot, i.variant_name_snapshot) FILTER (WHERE i.id IS NOT NULL),'[]') AS items_json,
       count(i.id)::int AS item_count
     FROM product_orders o LEFT JOIN product_order_items i ON i.order_id=o.id
     WHERE o.club_id=$1
       AND ($2::text='' OR ($2::text='open' AND o.status IN ('pending_payment','paid','ready_for_pickup')) OR o.status=$2)
       AND ($3::text='' OR o.customer_name ILIKE '%'||$3||'%' OR o.customer_email ILIKE '%'||$3||'%' OR COALESCE(o.customer_phone,'') ILIKE '%'||$3||'%')
     GROUP BY o.id ORDER BY o.created_at DESC LIMIT $4`,
    [clubId, status, search, limit]
  );
}

export async function getOrderDetail(orderId: string, clubId: string) {
  await expireProductOrders(clubId);
  const order = await one<OrderRow>("SELECT * FROM product_orders WHERE id=$1 AND club_id=$2", [orderId, clubId]);
  if (!order) return undefined;
  const [items, emails, audit] = await Promise.all([
    many<OrderItemRow>("SELECT * FROM product_order_items WHERE order_id=$1 ORDER BY product_name_snapshot,variant_name_snapshot", [orderId]),
    many<{
      id: string;
      template: string;
      recipient: string;
      subject: string;
      status: string;
      provider: string;
      error: string;
      attempts: number;
      sent_at: Date | string | null;
      created_at: Date | string;
    }>(
      `SELECT id,template,recipient,subject,status,provider,error,attempts,sent_at,created_at
       FROM transactional_emails WHERE order_id=$1 ORDER BY created_at`,
      [orderId]
    ),
    many<{
      id: string;
      action: string;
      metadata: unknown;
      created_at: Date | string;
      actor_name: string | null;
    }>(
      `SELECT a.id,a.action,a.metadata,a.created_at,u.full_name AS actor_name
       FROM audit_log a LEFT JOIN users u ON u.id=a.user_id
       WHERE a.club_id=$1 AND a.entity_type='product_order' AND a.entity_id=$2
       ORDER BY a.created_at DESC`,
      [clubId, orderId]
    )
  ]);
  return { order, items, emails, audit };
}

async function transitionOrder(input: {
  orderId: string;
  clubId: string;
  from: string[];
  to: OrderStatus;
  actorUserId?: string;
  cancelReason?: string;
}) {
  return transaction(async (client) => {
    const result = await client.query<OrderRow>(
      `UPDATE product_orders SET status=$3,
         paid_at=CASE WHEN $3='paid' THEN now() ELSE paid_at END,
         ready_at=CASE WHEN $3='ready_for_pickup' THEN now() ELSE ready_at END,
         collected_at=CASE WHEN $3='collected' THEN now() ELSE collected_at END,
         canceled_at=CASE WHEN $3='canceled' THEN now() ELSE canceled_at END,
         cancel_reason=CASE WHEN $3='canceled' THEN $4 ELSE cancel_reason END,
         updated_at=now()
       WHERE id=$1 AND club_id=$2 AND status = ANY($5::text[]) RETURNING *`,
      [input.orderId, input.clubId, input.to, input.cancelReason || "", input.from]
    );
    if (!result.rows[0]) throw new Error("Order is not in a state that allows that transition");
    const order = result.rows[0];
    if (input.to === "canceled") {
      await restoreOrderInventory(client, { orderId: order.id, clubId: input.clubId, reason: "order canceled/restored", actorUserId: input.actorUserId });
    }
    await client.query(
      "INSERT INTO audit_log(club_id,user_id,action,entity_type,entity_id,metadata) VALUES ($1,$2,$3,'product_order',$4,$5)",
      [input.clubId, input.actorUserId || null, `order_${input.to}`, input.orderId, JSON.stringify({ from: input.from, to: input.to })]
    );
    return order;
  });
}

export async function markOrderPaid(orderId: string, clubId: string, actorUserId?: string) {
  const order = await transitionOrder({ orderId, clubId, from: ["pending_payment"], to: "paid", actorUserId });
  invalidateAnalyticsDashboard(clubId);
  return order;
}

export async function markOrderReady(orderId: string, clubId: string, actorUserId?: string) {
  const order = await transitionOrder({ orderId, clubId, from: ["paid"], to: "ready_for_pickup", actorUserId });
  invalidateAnalyticsDashboard(clubId);
  await safelySendOrderReadyForPickupEmail(order.id);
  return order;
}

export async function markOrderCollected(orderId: string, clubId: string, actorUserId?: string) {
  const order = await transitionOrder({ orderId, clubId, from: ["ready_for_pickup", "paid"], to: "collected", actorUserId });
  invalidateAnalyticsDashboard(clubId);
  return order;
}

export async function cancelOrder(orderId: string, clubId: string, actorUserId?: string, reason?: string) {
  const order = await transitionOrder({ orderId, clubId, from: ["pending_payment", "paid", "ready_for_pickup"], to: "canceled", actorUserId, cancelReason: reason });
  invalidateAnalyticsDashboard(clubId);
  await safelySendOrderCancelledEmail(order.id);
  return order;
}

export async function findOrderByPickupToken(token: string) {
  return one<OrderRow & { club_name: string }>(
    `SELECT o.*, c.name AS club_name FROM product_orders o JOIN clubs c ON c.id=o.club_id WHERE o.pickup_token_hash=$1`,
    [hashGuestToken(token)]
  );
}

export type PickupBoard = {
  ready: OrderListItem[];
  preparing: OrderListItem[];
  awaitingPayment: OrderListItem[];
  collectedToday: OrderListItem[];
};

export async function getPickupBoard(clubId: string, timezone: string): Promise<PickupBoard> {
  await expireProductOrders(clubId);
  const rows = await many<OrderListItem>(
    `SELECT o.*, COALESCE(json_agg(json_build_object(
         'name',i.product_name_snapshot,
         'variantName',i.variant_name_snapshot,
         'quantity',i.quantity,
         'unitPriceCents',i.unit_price_cents
       ) ORDER BY i.product_name_snapshot, i.variant_name_snapshot) FILTER (WHERE i.id IS NOT NULL),'[]') AS items_json,
       count(i.id)::int AS item_count
     FROM product_orders o LEFT JOIN product_order_items i ON i.order_id=o.id
     WHERE o.club_id=$1 AND (
       o.status IN ('pending_payment','paid','ready_for_pickup') OR
       (o.status='collected' AND o.collected_at IS NOT NULL AND (o.collected_at AT TIME ZONE $2)::date = (now() AT TIME ZONE $2)::date)
     )
     GROUP BY o.id
     ORDER BY CASE o.status WHEN 'ready_for_pickup' THEN 0 WHEN 'paid' THEN 1 ELSE 2 END, COALESCE(o.ready_at,o.paid_at,o.created_at)`,
    [clubId, timezone]
  );
  return {
    ready: rows.filter((row) => row.status === "ready_for_pickup"),
    preparing: rows.filter((row) => row.status === "paid"),
    awaitingPayment: rows.filter((row) => row.status === "pending_payment"),
    collectedToday: rows.filter((row) => row.status === "collected")
  };
}

export type LowStockAlert = {
  product_id: string;
  product_name: string;
  product_sku: string;
  variant_id: string | null;
  variant_name: string | null;
  variant_sku: string | null;
  inventory_count: number;
  low_stock_threshold: number;
};

export async function listLowStockAlerts(clubId: string, limit = 30) {
  return many<LowStockAlert>(
    `SELECT * FROM (
       SELECT p.id AS product_id,p.name AS product_name,p.sku AS product_sku,
              NULL::uuid AS variant_id,NULL::text AS variant_name,NULL::text AS variant_sku,
              p.inventory_count,p.low_stock_threshold,
              CASE WHEN p.inventory_count=0 THEN 0 ELSE 1 END AS severity,p.sort_order
       FROM products p
       WHERE p.club_id=$1 AND p.active AND p.archived_at IS NULL AND NOT p.has_variants AND p.inventory_count <= p.low_stock_threshold
       UNION ALL
       SELECT p.id AS product_id,p.name AS product_name,p.sku AS product_sku,
              v.id AS variant_id,v.name AS variant_name,v.sku AS variant_sku,
              v.inventory_count,v.low_stock_threshold,
              CASE WHEN v.inventory_count=0 THEN 0 ELSE 1 END AS severity,p.sort_order
       FROM products p JOIN product_variants v ON v.product_id=p.id
       WHERE p.club_id=$1 AND p.active AND p.archived_at IS NULL AND p.has_variants AND v.active AND v.inventory_count <= v.low_stock_threshold
     ) alerts
     ORDER BY severity, inventory_count, sort_order, product_name
     LIMIT $2`,
    [clubId, Math.max(1, Math.min(100, limit))]
  );
}
