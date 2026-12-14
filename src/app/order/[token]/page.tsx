import { notFound } from "next/navigation";
import { formatMoney } from "@/lib/money";
import { findOrderByPickupToken } from "@/lib/services/shop";
import { many } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await findOrderByPickupToken(token);
  if (!order) notFound();
  const items = await many<{ id: string; product_name_snapshot: string; variant_name_snapshot: string; quantity: number; unit_price_cents: number }>(
    "SELECT * FROM product_order_items WHERE order_id=$1",
    [order.id]
  );
  return (
    <main className="platform-shell" style={{ minHeight: "100vh" }}>
      <section className="narrow" style={{ padding: "60px 0" }}>
        <div className="card stack">
          <span className="eyebrow">Secure pickup order link</span>
          <h1>{order.club_name}</h1>
          <div className="grid two">
            <div className="card flat"><span className="muted small">Order status</span><h3>{order.status.replaceAll("_", " ")}</h3></div>
            <div className="card flat"><span className="muted small">Total</span><h3>{formatMoney(order.total_cents, order.currency)}</h3></div>
          </div>
          <div className="card flat">
            <h3>Items</h3>
            <ul className="order-items">{items.map((item) => <li key={item.id}>{item.quantity} × {item.product_name_snapshot}{item.variant_name_snapshot ? ` · ${item.variant_name_snapshot}` : ""} — {formatMoney(item.unit_price_cents * item.quantity, order.currency)}</li>)}</ul>
          </div>
          <div className="card flat">
            <h3>Pickup instructions</h3>
            <p>{order.pickup_instructions}</p>
            <p className="small muted">Bring this secure link or your confirmation email to the front desk.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
