import { requireClubPermission, requireUser } from "@/lib/auth";
import { listOrders, listProducts } from "@/lib/services/shop";
import { cancelOrderAction, markOrderCollectedAction, markOrderPaidAction, markOrderReadyAction, saveProductAction } from "@/server/actions/shop";
import { StatefulForm } from "@/components/StatefulForm";
import { formatMoney } from "@/lib/money";
import { notFound } from "next/navigation";
import { getClubById } from "@/lib/db/tenancy";

export default async function ShopDashboard({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "shop:manage");
  const club = await getClubById(clubId);
  if (!club) notFound();
  const [products, orders] = await Promise.all([listProducts(clubId, true), listOrders(clubId)]);
  return (
    <div className="stack">
      <div className="page-title"><span className="eyebrow">Pickup-only pro shop</span><h1 style={{ fontSize: 46 }}>Products and fulfillment</h1><p className="lede">Inventory is decremented atomically at checkout and restored when unpaid orders expire or are canceled.</p></div>
      <div className="grid two">
        <div className="card stack"><h2>Add product</h2>
          <StatefulForm action={saveProductAction} className="form-grid" submitLabel="Save product">
            <>
                <input type="hidden" name="clubId" value={clubId} />
                <div className="field"><label>Name</label><input name="name" required defaultValue={""} /></div>
                <div className="field"><label>Price</label><input type="number" step="0.01" min="0" name="price" required defaultValue={""} /></div>
                <div className="field full"><label>Description</label><textarea name="description" defaultValue={""} /></div>
                <div className="field"><label>Photo asset ID</label><input name="photoAssetId" defaultValue={""} /></div>
                <div className="field"><label>Inventory</label><input type="number" min="0" name="inventoryCount" required defaultValue={"0"} /></div>
                <div className="field full"><label>Pickup instructions</label><textarea name="pickupInstructions" defaultValue={"Pick up at the front desk during staffed hours."} /></div>
                <label className="checkbox-row"><input type="checkbox" name="active" defaultChecked /> Active</label>
              </>
          </StatefulForm>
        </div>
        <div className="card stack"><h2>Inventory</h2>
          <div className="table-wrap"><table><thead><tr><th>Product</th><th>Price</th><th>Inventory</th><th>Status</th></tr></thead><tbody>{products.map((product) => <tr key={product.id}><td><strong>{product.name}</strong><br /><span className="muted small">{product.pickup_instructions}</span></td><td>{formatMoney(product.price_cents, product.currency)}</td><td>{product.inventory_count}</td><td>{product.active ? "active" : "inactive"}</td></tr>)}</tbody></table></div>
        </div>
      </div>
      <div className="card stack"><h2>Orders</h2>
        <div className="table-wrap"><table><thead><tr><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Fulfillment</th></tr></thead><tbody>
          {orders.map((order) => {
            const items = Array.isArray(order.items_json) ? order.items_json as Array<{ name: string; quantity: number; unitPriceCents: number }> : [];
            return <tr key={order.id}><td>{order.customer_name}<br /><span className="muted small">{order.customer_email}</span></td><td><ul className="order-items">{items.map((item, i) => <li key={i}>{item.quantity} × {item.name}</li>)}</ul></td><td>{formatMoney(order.total_cents, order.currency)}</td><td><span className={`pill ${order.status === "canceled" ? "red" : order.status === "pending_payment" ? "yellow" : "green"}`}>{order.status.replaceAll("_", " ")}</span></td><td>
              <div className="row">
                {order.status === "pending_payment" ? <form action={markOrderPaidAction}><input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="orderId" value={order.id} /><button className="button small" type="submit">Mark paid</button></form> : null}
                {order.status === "paid" ? <form action={markOrderReadyAction}><input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="orderId" value={order.id} /><button className="button small" type="submit">Ready for pickup</button></form> : null}
                {["paid", "ready_for_pickup"].includes(order.status) ? <form action={markOrderCollectedAction}><input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="orderId" value={order.id} /><button className="button small secondary" type="submit">Collected</button></form> : null}
                {["pending_payment", "paid", "ready_for_pickup"].includes(order.status) ? <form action={cancelOrderAction}><input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="orderId" value={order.id} /><button className="button small danger" type="submit">Cancel/restock</button></form> : null}
              </div>
            </td></tr>;
          })}
          {orders.length === 0 ? <tr><td colSpan={5} className="muted">No orders yet.</td></tr> : null}
        </tbody></table></div>
      </div>
    </div>
  );
}
