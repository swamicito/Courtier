"use client";

import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/money";

type Product = {
  id: string;
  name: string;
  description: string;
  photoAssetId: string | null;
  priceCents: number;
  currency: string;
  inventoryCount: number;
  pickupInstructions: string;
};

export function ShopStorefront({ slug, products }: { slug: string; products: Product[] }) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [message, setMessage] = useState("");
  const [orderUrl, setOrderUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const items = Object.entries(quantities).filter(([, qty]) => qty > 0).map(([productId, quantity]) => ({ productId, quantity }));
  const total = useMemo(() => items.reduce((sum, item) => sum + (products.find((p) => p.id === item.productId)?.priceCents || 0) * item.quantity, 0), [items, products]);

  async function submitOrder() {
    setLoading(true);
    setMessage("");
    setOrderUrl("");
    try {
      const response = await fetch(`/api/public/${slug}/orders`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ customerName, customerEmail, customerPhone, paymentMethod: "pay_at_pickup", items })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Order failed");
      setOrderUrl(body.orderUrl);
      setMessage(`Order placed. Total ${formatMoney(body.totalCents)}. Keep your secure pickup link.`);
      setQuantities({});
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Order failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="tenant-section">
      <div className="grid two">
        <div className="stack">
          {products.map((product) => (
            <article className="tenant-card stack" key={product.id}>
              {product.photoAssetId ? <img src={`/api/files/${product.photoAssetId}`} alt="" style={{ borderRadius: 16, aspectRatio: "16/9", objectFit: "cover" }} /> : null}
              <div className="spread"><h3>{product.name}</h3><strong>{formatMoney(product.priceCents, product.currency)}</strong></div>
              <p>{product.description}</p>
              <p className="small muted">{product.inventoryCount > 0 ? `${product.inventoryCount} in stock` : "Sold out"} · {product.pickupInstructions}</p>
              <div className="row">
                <label className="small muted" htmlFor={`qty-${product.id}`}>Quantity</label>
                <input
                  id={`qty-${product.id}`}
                  type="number"
                  min={0}
                  max={product.inventoryCount}
                  value={quantities[product.id] || 0}
                  disabled={product.inventoryCount === 0}
                  onChange={(e) => setQuantities((current) => ({ ...current, [product.id]: Math.max(0, Math.min(product.inventoryCount, Number(e.target.value) || 0)) }))}
                  style={{ width: 86, padding: 9, borderRadius: 10, border: "1px solid #cfd9d0" }}
                />
              </div>
            </article>
          ))}
        </div>
        <div className="tenant-card stack price-panel">
          <span className="eyebrow">Pickup checkout</span>
          <h3>Your order</h3>
          {items.length ? <ul className="order-items">{items.map((item) => {
            const product = products.find((p) => p.id === item.productId)!;
            return <li key={item.productId}>{item.quantity} × {product.name} — {formatMoney(product.priceCents * item.quantity, product.currency)}</li>;
          })}</ul> : <p className="muted">Choose items to reserve them for pickup.</p>}
          <strong>Total: {formatMoney(total, products[0]?.currency || "USD")}</strong>
          <div className="field"><label>Name</label><input value={customerName} onChange={(e) => setCustomerName(e.target.value)} autoComplete="name" /></div>
          <div className="field"><label>Email</label><input type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} autoComplete="email" /></div>
          <div className="field"><label>Phone</label><input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} autoComplete="tel" /></div>
          <button className="button" type="button" disabled={loading || !items.length || !customerName || !customerEmail} onClick={submitOrder}>{loading ? "Placing order…" : "Reserve for pickup"}</button>
          {message ? <div className={`form-message ${orderUrl ? "ok" : "error"}`}>{message}</div> : null}
          {orderUrl ? <a className="button secondary" href={orderUrl}>View secure order link</a> : null}
          <p className="small muted">Inventory is decremented atomically when the order is placed. Unpaid expired orders restore inventory automatically.</p>
        </div>
      </div>
    </section>
  );
}
