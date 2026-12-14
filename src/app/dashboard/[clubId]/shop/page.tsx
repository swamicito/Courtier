import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClubPermission, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { formatMoney } from "@/lib/money";
import { getPickupBoard, listLowStockAlerts, listOrders, listProductCatalog, type OrderListItem, type ProductWithVariants } from "@/lib/services/shop";
import { OrderStatusSteps } from "@/components/shop/OrderStatus";
import { OrderTransitionControls } from "@/components/shop/OrderTransitionControls";

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value || "";
}

function orderItems(order: OrderListItem) {
  return Array.isArray(order.items_json) ? order.items_json as Array<{ name: string; variantName?: string; quantity: number; unitPriceCents: number }> : [];
}

function productPrice(product: ProductWithVariants) {
  const activeVariants = product.variants.filter((variant) => variant.active);
  if (!product.has_variants || activeVariants.length === 0) return formatMoney(product.price_cents, product.currency);
  const prices = activeVariants.map((variant) => variant.price_cents);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatMoney(min, product.currency) : `${formatMoney(min, product.currency)}–${formatMoney(max, product.currency)}`;
}

function stockLabel(product: ProductWithVariants) {
  if (!product.has_variants) return `${product.inventory_count} on hand`;
  const active = product.variants.filter((variant) => variant.active);
  return `${product.inventory_count} total · ${active.length} variant${active.length === 1 ? "" : "s"}`;
}

const statusOptions = [
  ["open", "Open worklist"],
  ["", "All statuses"],
  ["pending_payment", "Pending payment"],
  ["paid", "Paid / preparing"],
  ["ready_for_pickup", "Ready for pickup"],
  ["collected", "Collected"],
  ["expired", "Expired"],
  ["canceled", "Canceled"]
] as const;

export default async function ShopDashboard({ params, searchParams }: {
  params: Promise<{ clubId: string }>;
  searchParams: Promise<{ status?: string | string[]; q?: string | string[] }>;
}) {
  const { clubId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "shop:manage");
  const club = await getClubById(clubId);
  if (!club) notFound();
  const queryParams = await searchParams;
  const explicitStatus = firstParam(queryParams.status);
  const status = explicitStatus || "open";
  const q = firstParam(queryParams.q);
  const [products, orders, lowStock, pickupBoard] = await Promise.all([
    listProductCatalog(clubId, true),
    listOrders(clubId, { status, search: q, limit: 150 }),
    listLowStockAlerts(clubId),
    getPickupBoard(clubId, club.timezone)
  ]);
  const liveProducts = products.filter((product) => product.active && !product.archived_at);
  const openOrders = orders.filter((order) => ["pending_payment", "paid", "ready_for_pickup"].includes(order.status));
  const filtered = Boolean(explicitStatus || q);

  return (
    <div className="stack shop-admin-page">
      <section className="shop-command-hero">
        <div className="shop-command-copy">
          <span className="eyebrow">Pro shop command</span>
          <h1>Products, orders, and pickup flow.</h1>
          <p>Run the club shop like a real counter operation: catalog and variant stock, one-click fulfillment, low-stock signals, and a front-desk pickup board.</p>
          <div className="row">
            <Link className="button accent" href={`/dashboard/${clubId}/shop/products/new`}>New product</Link>
            <Link className="button ghost" href={`/dashboard/${clubId}/shop/pickups`}>Today’s pickup board</Link>
          </div>
        </div>
        <div className="shop-command-metrics">
          <div><span>Live products</span><strong>{liveProducts.length}</strong></div>
          <div><span>Open orders</span><strong>{openOrders.length}</strong></div>
          <div><span>Ready now</span><strong>{pickupBoard.ready.length}</strong></div>
          <div><span>Stock alerts</span><strong>{lowStock.length}</strong></div>
        </div>
      </section>

      <nav className="shop-local-nav" aria-label="Shop sections">
        <a href="#catalog">Catalog</a>
        <a href="#inventory-alerts">Inventory alerts</a>
        <a href="#orders">Order queue</a>
        <Link href={`/dashboard/${clubId}/shop/pickups`}>Pickup board</Link>
      </nav>

      <section className="editor-panel stack" id="catalog">
        <div className="spread">
          <div className="editor-panel-head">
            <span className="eyebrow">Catalog</span>
            <h2>Products and variants</h2>
            <p className="muted small">Sizes and variants carry independent stock and price. Archived products remain attached to order history.</p>
          </div>
          <Link className="button" href={`/dashboard/${clubId}/shop/products/new`}>Add product</Link>
        </div>
        <div className="shop-product-grid">
          {products.map((product) => {
            const alerts = lowStock.filter((alert) => alert.product_id === product.id);
            const activeVariants = product.variants.filter((variant) => variant.active);
            return (
              <article className={`shop-product-card ${product.archived_at ? "archived" : ""}`} key={product.id}>
                <Link href={`/dashboard/${clubId}/shop/products/${product.id}`} className="shop-product-image" aria-label={`Edit ${product.name}`}>
                  {product.photo_asset_id ? <img src={`/api/files/${product.photo_asset_id}`} alt="" /> : <span>{product.name.slice(0, 1)}</span>}
                </Link>
                <div className="shop-product-body">
                  <div className="spread">
                    <div>
                      <h3><Link href={`/dashboard/${clubId}/shop/products/${product.id}`}>{product.name}</Link></h3>
                      <p className="small muted">{product.sku || "No SKU"} · {stockLabel(product)}</p>
                    </div>
                    <strong>{productPrice(product)}</strong>
                  </div>
                  {product.has_variants ? (
                    <div className="variant-stock-list">
                      {activeVariants.slice(0, 4).map((variant) => <span key={variant.id}>{variant.name}: {variant.inventory_count}</span>)}
                      {activeVariants.length > 4 ? <span>+{activeVariants.length - 4} more</span> : null}
                    </div>
                  ) : null}
                  <div className="row">
                    {product.archived_at ? <span className="pill red">archived</span> : product.active ? <span className="pill green">live</span> : <span className="pill yellow">hidden</span>}
                    {alerts.length ? <span className="pill red">{alerts.length} low-stock alert{alerts.length === 1 ? "" : "s"}</span> : null}
                  </div>
                </div>
              </article>
            );
          })}
          {products.length === 0 ? <div className="empty-state">No products yet. Create the first item for the pickup-only shop.</div> : null}
        </div>
      </section>

      <section className="editor-panel stack" id="inventory-alerts">
        <div className="spread">
          <div className="editor-panel-head">
            <span className="eyebrow">Inventory alerts</span>
            <h2>Low-stock watchlist</h2>
          </div>
          <span className={`pill ${lowStock.length ? "red" : "green"}`}>{lowStock.length ? `${lowStock.length} alerts` : "healthy"}</span>
        </div>
        {lowStock.length ? (
          <div className="low-stock-grid">
            {lowStock.map((alert) => (
              <Link className="low-stock-card" href={`/dashboard/${clubId}/shop/products/${alert.product_id}`} key={`${alert.product_id}-${alert.variant_id || "simple"}`}>
                <span className={alert.inventory_count === 0 ? "out" : "low"}>{alert.inventory_count}</span>
                <div><strong>{alert.product_name}</strong><p>{alert.variant_name || "Simple product"} · alert at {alert.low_stock_threshold}</p></div>
              </Link>
            ))}
          </div>
        ) : <div className="empty-state success">Stock levels are above every configured threshold.</div>}
      </section>

      <section className="editor-panel stack" id="orders">
        <div className="spread">
          <div className="editor-panel-head">
            <span className="eyebrow">Order operations</span>
            <h2>Order queue</h2>
            <p className="muted small">Filter by fulfillment state or search customer name, email, and phone. Select an order for the full detail view.</p>
          </div>
          <Link className="button secondary" href={`/dashboard/${clubId}/shop/pickups`}>Open pickup board</Link>
        </div>
        <form className="order-filter-bar" method="get">
          <label><span>Status</span><select name="status" defaultValue={status}>{statusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="grow"><span>Customer search</span><input name="q" defaultValue={q} placeholder="Name, email, or phone" /></label>
          <button className="button small" type="submit">Filter</button>
          {filtered ? <Link className="button small secondary" href={`/dashboard/${clubId}/shop`}>Reset</Link> : null}
        </form>
        <div className="table-wrap shop-order-table">
          <table>
            <thead><tr><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Placed</th><th>Fulfillment</th></tr></thead>
            <tbody>
              {orders.map((order) => {
                const items = orderItems(order);
                return (
                  <tr key={order.id}>
                    <td>
                      <Link className="order-customer-link" href={`/dashboard/${clubId}/shop/orders/${order.id}`}><strong>{order.customer_name}</strong></Link>
                      <br /><span className="muted small">{order.customer_email}</span>
                      {order.customer_phone ? <><br /><span className="muted small">{order.customer_phone}</span></> : null}
                    </td>
                    <td><ul className="order-items">{items.map((item, index) => <li key={index}>{item.quantity} × {item.name}{item.variantName ? ` · ${item.variantName}` : ""}</li>)}</ul></td>
                    <td><strong>{formatMoney(order.total_cents, order.currency)}</strong></td>
                    <td><OrderStatusSteps status={order.status} compact /></td>
                    <td><span className="small muted">{new Date(order.created_at).toLocaleString()}</span></td>
                    <td><OrderTransitionControls clubId={clubId} orderId={order.id} status={order.status} /></td>
                  </tr>
                );
              })}
              {orders.length === 0 ? <tr><td colSpan={6} className="muted">{filtered ? "No orders match those filters." : "No orders yet."}</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
