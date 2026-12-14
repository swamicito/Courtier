import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClubPermission, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { formatMoney } from "@/lib/money";
import { getProductForClub, listInventoryEvents } from "@/lib/services/shop";
import { adjustInventoryAction, archiveProductAction, restoreProductAction, saveProductAction } from "@/server/actions/shop";
import { ProductForm } from "@/components/shop/ProductForm";
import { productToFormInitial } from "@/components/shop/product-form-shared";
import { StatefulForm } from "@/components/StatefulForm";

function signed(value: number) {
  return value > 0 ? `+${value}` : String(value);
}

export default async function EditProductPage({ params }: { params: Promise<{ clubId: string; productId: string }> }) {
  const { clubId, productId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "shop:manage");
  const club = await getClubById(clubId);
  if (!club) notFound();
  const product = await getProductForClub(productId, clubId);
  if (!product) notFound();
  const inventoryEvents = await listInventoryEvents(clubId, productId, 40);
  const archived = !!product.archived_at;

  return (
    <div className="stack shop-admin-page">
      <div className="page-title spread">
        <div>
          <span className="eyebrow">Pro shop catalog</span>
          <h1>{product.name}</h1>
          <p className="lede">Edit product details, sizes, stock thresholds, photos, and fulfillment instructions. Inventory adjustments are written to an audit trail.</p>
        </div>
        <div className="row">
          <Link className="button secondary" href={`/dashboard/${clubId}/shop`}>Back to shop</Link>
          {archived ? (
            <form action={restoreProductAction}><input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="productId" value={product.id} /><button className="button" type="submit">Restore product</button></form>
          ) : (
            <form action={archiveProductAction}><input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="productId" value={product.id} /><button className="button danger" type="submit">Archive product</button></form>
          )}
        </div>
      </div>

      {archived ? <div className="form-message error">This product is archived. It is hidden from the public shop but remains attached to historical orders.</div> : null}

      <div className="shop-product-summary">
        <div className="summary-tile"><span>Status</span><strong>{archived ? "Archived" : product.active ? "Live" : "Hidden"}</strong></div>
        <div className="summary-tile"><span>Inventory</span><strong>{product.inventory_count}</strong></div>
        <div className="summary-tile"><span>Base price</span><strong>{formatMoney(product.price_cents, product.currency)}</strong></div>
        <div className="summary-tile"><span>Variants</span><strong>{product.has_variants ? product.variants.filter((variant) => variant.active).length : "—"}</strong></div>
      </div>

      <ProductForm action={saveProductAction} clubId={clubId} mode="edit" initial={productToFormInitial(product)} />

      <div className="grid two inventory-workspace">
        <section className="editor-panel stack">
          <div className="editor-panel-head">
            <span className="eyebrow">Inventory</span>
            <h3>Adjustment with audit trail</h3>
            <p className="muted small">Use positive numbers for receiving shipments or recount corrections upward, and negative numbers for damage, shrinkage, or corrections downward.</p>
          </div>
          <StatefulForm action={adjustInventoryAction} className="form-grid" submitLabel="Record adjustment" resetKey={`adjust-${product.id}`}>
            <>
              <input type="hidden" name="clubId" value={clubId} />
              <input type="hidden" name="productId" value={product.id} />
              {product.has_variants ? (
                <div className="field full"><label>Variant</label><select name="productVariantId" required defaultValue="">
                  <option value="" disabled>Choose variant</option>
                  {product.variants.filter((variant) => variant.active).map((variant) => <option key={variant.id} value={variant.id}>{variant.name} · {variant.inventory_count} on hand</option>)}
                </select></div>
              ) : null}
              <div className="field"><label>Adjustment</label><input type="number" name="delta" required defaultValue="" placeholder="+12 or -2" /></div>
              <div className="field"><label>Audit reason</label><input name="reason" required defaultValue="" placeholder="Received shipment / cycle count / damaged" /></div>
            </>
          </StatefulForm>
        </section>

        <section className="editor-panel stack">
          <div className="editor-panel-head">
            <span className="eyebrow">Audit trail</span>
            <h3>Inventory ledger</h3>
          </div>
          <div className="inventory-ledger">
            {inventoryEvents.map((event) => (
              <div className="inventory-ledger-row" key={event.id}>
                <div><strong>{signed(event.delta)}</strong><span>{event.product_name}{event.variant_name ? ` · ${event.variant_name}` : ""}</span></div>
                <p>{event.reason}</p>
                <small>{new Date(event.created_at).toLocaleString()} · {event.actor_name || "system"}{event.order_id ? " · order-linked" : ""}</small>
              </div>
            ))}
            {inventoryEvents.length === 0 ? <div className="empty-state">No inventory events yet.</div> : null}
          </div>
        </section>
      </div>
    </div>
  );
}
