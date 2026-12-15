"use client";

import { useMemo, useState } from "react";
import { analyticsSessionId } from "@/lib/analytics-client";
import { formatMoney } from "@/lib/money";

type ProductVariantInput = {
  id: string;
  name: string;
  sku: string;
  priceCents: number;
  inventoryCount: number;
  active: boolean;
};

type Product = {
  id: string;
  name: string;
  description: string;
  photoAssetId: string | null;
  priceCents: number;
  currency: string;
  inventoryCount: number;
  hasVariants: boolean;
  pickupInstructions: string;
  variants: ProductVariantInput[];
};

type SellableItem = {
  key: string;
  productId: string;
  productVariantId?: string;
  productName: string;
  label: string;
  priceCents: number;
  currency: string;
  inventoryCount: number;
};

function flattenSellableItems(products: Product[]): SellableItem[] {
  return products.flatMap((product) => {
    if (product.hasVariants) {
      return product.variants.filter((variant) => variant.active).map((variant) => ({
        key: variant.id,
        productId: product.id,
        productVariantId: variant.id,
        productName: product.name,
        label: variant.name,
        priceCents: variant.priceCents,
        currency: product.currency,
        inventoryCount: variant.inventoryCount
      }));
    }
    return [{
      key: product.id,
      productId: product.id,
      productName: product.name,
      label: "Standard",
      priceCents: product.priceCents,
      currency: product.currency,
      inventoryCount: product.inventoryCount
    }];
  });
}

function displayPrice(product: Product) {
  const activeVariants = product.variants.filter((variant) => variant.active);
  if (!product.hasVariants || activeVariants.length === 0) return formatMoney(product.priceCents, product.currency);
  const prices = activeVariants.map((variant) => variant.priceCents);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatMoney(min, product.currency) : `${formatMoney(min, product.currency)}–${formatMoney(max, product.currency)}`;
}

export function ShopStorefront({ slug, products, stripeEnabled = false }: { slug: string; products: Product[]; stripeEnabled?: boolean }) {
  const sellables = useMemo(() => flattenSellableItems(products), [products]);
  const sellableByKey = useMemo(() => new Map(sellables.map((item) => [item.key, item])), [sellables]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [message, setMessage] = useState("");
  const [orderUrl, setOrderUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const items = Object.entries(quantities).flatMap(([key, quantity]) => {
    if (quantity <= 0) return [];
    const sellable = sellableByKey.get(key);
    return sellable ? [{ productId: sellable.productId, productVariantId: sellable.productVariantId, quantity }] : [];
  });
  const total = useMemo(() => Object.entries(quantities).reduce((sum, [key, quantity]) => sum + (sellableByKey.get(key)?.priceCents || 0) * quantity, 0), [quantities, sellableByKey]);
  const firstSelected = items[0] ? sellableByKey.get(items[0].productVariantId || items[0].productId) : undefined;
  const totalCurrency = firstSelected?.currency || products[0]?.currency || "USD";

  function setQuantity(item: SellableItem, value: number) {
    const quantity = Math.max(0, Math.min(item.inventoryCount, Math.trunc(value) || 0));
    setQuantities((current) => ({ ...current, [item.key]: quantity }));
  }

  async function submitOrder(paymentMethod: "pay_at_pickup" | "stripe" = "pay_at_pickup") {
    setLoading(true);
    setMessage("");
    setOrderUrl("");
    try {
      const response = await fetch(`/api/public/${slug}/orders`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          paymentMethod,
          items,
          analyticsSessionId: analyticsSessionId()
        })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Order failed");
      if (body.checkoutUrl) {
        window.location.href = body.checkoutUrl;
        return;
      }
      setOrderUrl(body.orderUrl);
      setMessage(`Order placed. Total ${formatMoney(body.totalCents)}. A confirmation email is on its way if email is configured; keep your secure pickup link too.`);
      setQuantities({});
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Order failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="tenant-section">
      <div className="grid two shop-storefront-grid">
        <div className="shop-product-list">
          {products.map((product) => {
            const productSellables = sellables.filter((item) => item.productId === product.id);
            return (
              <article className="tenant-card stack storefront-product" key={product.id}>
                {product.photoAssetId ? <img src={`/api/files/${product.photoAssetId}`} alt="" className="storefront-product-image" /> : null}
                <div className="spread"><h3>{product.name}</h3><strong>{displayPrice(product)}</strong></div>
                <p>{product.description}</p>
                <p className="small muted">{product.inventoryCount > 0 ? `${product.inventoryCount} in stock` : "Sold out"} · {product.pickupInstructions}</p>
                <div className="storefront-variant-list">
                  {productSellables.map((item) => (
                    <div className="storefront-variant-row" key={item.key}>
                      <div>
                        <strong>{product.hasVariants ? item.label : "Quantity"}</strong>
                        <span className="small muted">{formatMoney(item.priceCents, item.currency)} · {item.inventoryCount > 0 ? `${item.inventoryCount} available` : "sold out"}</span>
                      </div>
                      <input
                        aria-label={`Quantity for ${product.name}${product.hasVariants ? ` ${item.label}` : ""}`}
                        type="number"
                        min={0}
                        max={item.inventoryCount}
                        value={quantities[item.key] || 0}
                        disabled={item.inventoryCount === 0}
                        onChange={(event) => setQuantity(item, Number(event.target.value))}
                      />
                    </div>
                  ))}
                  {productSellables.length === 0 ? <p className="small muted">No sellable variants are currently available.</p> : null}
                </div>
              </article>
            );
          })}
        </div>
        <div className="tenant-card stack price-panel">
          <span className="eyebrow">Pickup checkout</span>
          <h3>Your order</h3>
          {items.length ? <ul className="order-items">{items.map((item) => {
            const sellable = sellableByKey.get(item.productVariantId || item.productId)!;
            return <li key={item.productVariantId || item.productId}>{item.quantity} × {sellable.productName}{sellable.label !== "Standard" ? ` · ${sellable.label}` : ""} — {formatMoney(sellable.priceCents * item.quantity, sellable.currency)}</li>;
          })}</ul> : <p className="muted">Choose items to reserve them for pickup.</p>}
          <strong>Total: {formatMoney(total, totalCurrency)}</strong>
          <div className="field"><label>Name</label><input value={customerName} onChange={(e) => setCustomerName(e.target.value)} autoComplete="name" /></div>
          <div className="field"><label>Email</label><input type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} autoComplete="email" /></div>
          <div className="field"><label>Phone</label><input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} autoComplete="tel" /></div>
          <button className="button" type="button" disabled={loading || !items.length || !customerName || !customerEmail} onClick={() => submitOrder("pay_at_pickup")}>{loading ? "Placing order…" : "Reserve for pickup"}</button>
          {stripeEnabled ? (
            <button className="button secondary" type="button" disabled={loading || !items.length || !customerName || !customerEmail} onClick={() => submitOrder("stripe")}>{loading ? "Placing order…" : "Pay by card now"}</button>
          ) : null}
          {message ? <div className={`form-message ${orderUrl ? "ok" : "error"}`}>{message}</div> : null}
          {orderUrl ? <a className="button secondary" href={orderUrl}>View secure order link</a> : null}
          <p className="small muted">Inventory is decremented atomically when the order is placed. Unpaid expired orders restore inventory automatically.</p>
        </div>
      </div>
    </section>
  );
}
