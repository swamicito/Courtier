export type VariantDraft = {
  id?: string;
  name: string;
  sku: string;
  price: string;
  inventoryCount: string;
  lowStockThreshold: string;
  active: boolean;
  sortOrder: number;
};

export type ProductFormInitial = {
  id?: string;
  name: string;
  description: string;
  photoAssetId: string;
  sku: string;
  price: string;
  currency: string;
  inventoryCount: string;
  lowStockThreshold: string;
  sortOrder: string;
  pickupInstructions: string;
  active: boolean;
  hasVariants: boolean;
  variants: VariantDraft[];
};

export function productToFormInitial(product: {
  id: string;
  name: string;
  description: string;
  photo_asset_id: string | null;
  sku: string;
  price_cents: number;
  currency: string;
  inventory_count: number;
  low_stock_threshold: number;
  sort_order: number;
  pickup_instructions: string;
  active: boolean;
  has_variants: boolean;
  variants: Array<{
    id: string;
    name: string;
    sku: string;
    price_cents: number;
    inventory_count: number;
    low_stock_threshold: number;
    active: boolean;
    sort_order: number;
  }>;
}): ProductFormInitial {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    photoAssetId: product.photo_asset_id || "",
    sku: product.sku,
    price: (product.price_cents / 100).toFixed(2),
    currency: product.currency,
    inventoryCount: String(product.inventory_count),
    lowStockThreshold: String(product.low_stock_threshold),
    sortOrder: String(product.sort_order),
    pickupInstructions: product.pickup_instructions,
    active: product.active,
    hasVariants: product.has_variants,
    variants: product.variants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      sku: variant.sku,
      price: (variant.price_cents / 100).toFixed(2),
      inventoryCount: String(variant.inventory_count),
      lowStockThreshold: String(variant.low_stock_threshold),
      active: variant.active,
      sortOrder: variant.sort_order
    }))
  };
}
