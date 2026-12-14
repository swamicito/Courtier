"use client";

import { useMemo, useState, useTransition } from "react";
import type { ActionState } from "@/lib/types";
import { AssetUpload } from "@/components/AssetUpload";
import type { ProductFormInitial, VariantDraft } from "@/components/shop/product-form-shared";

const blankProduct: ProductFormInitial = {
  name: "",
  description: "",
  photoAssetId: "",
  sku: "",
  price: "",
  currency: "USD",
  inventoryCount: "0",
  lowStockThreshold: "2",
  sortOrder: "0",
  pickupInstructions: "Pick up at the front desk during staffed hours.",
  active: true,
  hasVariants: false,
  variants: []
};

function toCents(value: string) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.round(number * 100)) : 0;
}

function blankVariant(sortOrder: number, price: string): VariantDraft {
  return {
    name: "",
    sku: "",
    price,
    inventoryCount: "0",
    lowStockThreshold: "2",
    active: true,
    sortOrder
  };
}

export function ProductForm({
  action,
  clubId,
  initial,
  mode
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  clubId: string;
  initial?: ProductFormInitial;
  mode: "create" | "edit";
}) {
  const starting = initial || blankProduct;
  const [state, setState] = useState<ActionState>({ ok: false });
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(starting.name);
  const [description, setDescription] = useState(starting.description);
  const [photoAssetId, setPhotoAssetId] = useState(starting.photoAssetId);
  const [sku, setSku] = useState(starting.sku);
  const [price, setPrice] = useState(starting.price);
  const [inventoryCount, setInventoryCount] = useState(starting.inventoryCount);
  const [lowStockThreshold, setLowStockThreshold] = useState(starting.lowStockThreshold);
  const [sortOrder, setSortOrder] = useState(starting.sortOrder);
  const [pickupInstructions, setPickupInstructions] = useState(starting.pickupInstructions);
  const [active, setActive] = useState(starting.active);
  const [hasVariants, setHasVariants] = useState(starting.hasVariants);
  const [variants, setVariants] = useState<VariantDraft[]>(starting.variants);

  function resetCreateForm() {
    setName("");
    setDescription("");
    setPhotoAssetId("");
    setSku("");
    setPrice("");
    setInventoryCount("0");
    setLowStockThreshold("2");
    setSortOrder("0");
    setPickupInstructions(blankProduct.pickupInstructions);
    setActive(true);
    setHasVariants(false);
    setVariants([]);
  }

  function submitProduct(formData: FormData) {
    startTransition(async () => {
      const result = await action(state, formData);
      setState(result);
      if (result.ok && mode === "create") resetCreateForm();
    });
  }

  const variantsJson = useMemo(() => JSON.stringify(
    hasVariants
      ? variants.map((variant, index) => ({
          id: variant.id,
          name: variant.name.trim(),
          sku: variant.sku.trim(),
          priceCents: toCents(variant.price),
          inventoryCount: Math.max(0, Math.trunc(Number(variant.inventoryCount) || 0)),
          lowStockThreshold: Math.max(0, Math.trunc(Number(variant.lowStockThreshold) || 0)),
          active: variant.active,
          sortOrder: index
        })).filter((variant) => variant.name)
      : []
  ), [hasVariants, variants]);

  function updateVariant(index: number, patch: Partial<VariantDraft>) {
    setVariants((current) => current.map((variant, i) => i === index ? { ...variant, ...patch } : variant));
  }

  function removeVariant(index: number) {
    setVariants((current) => current.filter((_, i) => i !== index));
  }

  return (
    <form action={submitProduct} className="product-editor">
      {state.message ? <div className={`form-message ${state.ok ? "ok" : "error"}`}>{state.message}</div> : null}
      {starting.id ? <input type="hidden" name="id" value={starting.id} /> : null}
      <input type="hidden" name="clubId" value={clubId} />
      <input type="hidden" name="currency" value={starting.currency || "USD"} />
      <input type="hidden" name="variantsJson" value={variantsJson} />
      <input type="hidden" name="hasVariants" value={hasVariants ? "true" : "false"} />

      <div className="product-editor-grid">
        <section className="editor-panel stack">
          <div className="editor-panel-head">
            <span className="eyebrow">Catalog</span>
            <h3>Product essentials</h3>
          </div>
          <div className="form-grid">
            <div className="field full"><label>Product name</label><input name="name" required value={name} onChange={(event) => setName(event.target.value)} placeholder="Club tee, racket restringing, junior racket" /></div>
            <div className="field full"><label>Description</label><textarea name="description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Materials, service timing, fit, or what members should know." /></div>
            <div className="field"><label>SKU</label><input name="sku" value={sku} onChange={(event) => setSku(event.target.value)} placeholder="TEE-001" /></div>
            <div className="field"><label>{hasVariants ? "Display price" : "Price"}</label><input type="number" step="0.01" min="0" name="price" required value={price} onChange={(event) => setPrice(event.target.value)} placeholder="32.00" /></div>
            <div className="field"><label>Sort order</label><input type="number" min="0" name="sortOrder" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} /></div>
            <div className="field"><label>Low-stock alert threshold</label><input type="number" min="0" name="lowStockThreshold" value={lowStockThreshold} onChange={(event) => setLowStockThreshold(event.target.value)} /></div>
            {!hasVariants ? <div className="field"><label>Inventory on hand</label><input type="number" min="0" name="inventoryCount" required value={inventoryCount} onChange={(event) => setInventoryCount(event.target.value)} /></div> : <input type="hidden" name="inventoryCount" value="0" />}
            <div className="field full"><label>Pickup instructions</label><textarea name="pickupInstructions" value={pickupInstructions} onChange={(event) => setPickupInstructions(event.target.value)} /></div>
          </div>
          <div className="row">
            <label className="checkbox-row"><input type="checkbox" name="active" checked={active} onChange={(event) => setActive(event.target.checked)} /> Visible in shop</label>
            <label className="checkbox-row"><input type="checkbox" checked={hasVariants} onChange={(event) => {
              const enabled = event.target.checked;
              setHasVariants(enabled);
              if (enabled && variants.length === 0) setVariants([{ ...blankVariant(0, price), inventoryCount }]);
              if (!enabled) {
                const variantStock = variants.filter((variant) => variant.active).reduce((sum, variant) => sum + Math.max(0, Math.trunc(Number(variant.inventoryCount) || 0)), 0);
                setInventoryCount(String(variantStock));
              }
            }} /> Uses sizes or variants</label>
          </div>
        </section>

        <section className="editor-panel stack">
          <div className="editor-panel-head">
            <span className="eyebrow">Media</span>
            <h3>Product photo</h3>
          </div>
          <div className="product-photo-preview">
            {photoAssetId ? <img src={`/api/files/${photoAssetId}`} alt="Product" /> : <div className="product-photo-empty">No photo yet</div>}
          </div>
          <div className="field"><label>Photo asset ID</label><input name="photoAssetId" value={photoAssetId} onChange={(event) => setPhotoAssetId(event.target.value)} placeholder="Upload below or paste an asset ID" /></div>
          <div className="upload-inline">
            <AssetUpload clubId={clubId} purpose="product" label="Upload product photo" onUploaded={(asset) => {
              if (asset.kind !== "image") return;
              setPhotoAssetId(asset.id);
            }} />
          </div>
          <p className="small muted">Photos use the same direct-to-object-storage pipeline as site media and become public only when attached to a product.</p>
        </section>
      </div>

      {hasVariants ? (
        <section className="editor-panel stack variants-editor">
          <div className="spread">
            <div className="editor-panel-head">
              <span className="eyebrow">Variants</span>
              <h3>Sizes, colors, and stock</h3>
              <p className="muted small">Each variant carries its own price, stock count, SKU, and low-stock threshold. Removed rows are archived rather than deleted so historical orders remain intact.</p>
            </div>
            <button className="button small secondary" type="button" onClick={() => setVariants((current) => [...current, blankVariant(current.length, price)])}>Add variant</button>
          </div>
          <div className="variant-rows">
            {variants.map((variant, index) => (
              <div className="variant-row" key={variant.id || `new-${index}`}>
                <div className="field"><label>Name</label><input value={variant.name} onChange={(event) => updateVariant(index, { name: event.target.value })} placeholder="Size M" /></div>
                <div className="field"><label>SKU</label><input value={variant.sku} onChange={(event) => updateVariant(index, { sku: event.target.value })} placeholder="TEE-M" /></div>
                <div className="field"><label>Price</label><input type="number" min="0" step="0.01" value={variant.price} onChange={(event) => updateVariant(index, { price: event.target.value })} /></div>
                <div className="field"><label>Stock</label><input type="number" min="0" value={variant.inventoryCount} onChange={(event) => updateVariant(index, { inventoryCount: event.target.value })} /></div>
                <div className="field"><label>Alert at</label><input type="number" min="0" value={variant.lowStockThreshold} onChange={(event) => updateVariant(index, { lowStockThreshold: event.target.value })} /></div>
                <label className="checkbox-row variant-active"><input type="checkbox" checked={variant.active} onChange={(event) => updateVariant(index, { active: event.target.checked })} /> Sell</label>
                <button className="button small danger" type="button" onClick={() => removeVariant(index)}>Remove</button>
              </div>
            ))}
            {variants.length === 0 ? <div className="empty-state">No variants yet. Add sizes such as S, M, L, XL or racket grip sizes.</div> : null}
          </div>
        </section>
      ) : null}

      <div className="editor-actions">
        <button className="button" type="submit" disabled={pending}>{pending ? "Saving…" : mode === "create" ? "Create product" : "Save product"}</button>
        <span className="small muted">Inventory changes are validated server-side and archived variants remain attached to historical orders.</span>
      </div>
    </form>
  );
}

