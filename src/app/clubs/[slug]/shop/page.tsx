import { notFound } from "next/navigation";
import { getClubBySlug } from "@/lib/db/tenancy";
import { getPublishedSiteContent } from "@/lib/services/content";
import { loadSiteData } from "@/lib/services/public-site";
import { ShopPageShell } from "@/components/TenantSite";
import { ShopStorefront } from "@/components/ShopStorefront";
import { getPaymentSettings } from "@/lib/services/payments";

export const dynamic = "force-dynamic";

export default async function Shop({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const club = await getClubBySlug(slug);
  if (!club) notFound();
  const published = await getPublishedSiteContent(club.id);
  if (!published) notFound();
  const isBirch = published.content.theme === "birch-avenue";
  if (!isBirch && !published.content.features.shopEnabled) notFound();
  const data = await loadSiteData(club, false);
  if (published.content.theme === "heritage") {
    const { renderHeritagePath } = await import("@/themes/heritage/render");
    return renderHeritagePath({ club, content: published.content, data, preview: false, segments: ["shop"] });
  }
  if (isBirch) {
    const { renderBirchPath } = await import("@/themes/birch/render");
    return renderBirchPath({ club, content: published.content, data, preview: false, segments: ["shop"] });
  }
  if (published.content.theme === "varsity") {
    const { renderVarsityPath } = await import("@/themes/varsity/render");
    return renderVarsityPath({ club, content: published.content, data, preview: false, segments: ["shop"] });
  }
  if (published.content.theme === "clubhouse") {
    const { renderClubhousePath } = await import("@/themes/clubhouse/render");
    return renderClubhousePath({ club, content: published.content, data, preview: false, segments: ["shop"] });
  }
  const paymentSettings = await getPaymentSettings(club.id);
  return (
    <ShopPageShell club={club} content={published.content}>
      <ShopStorefront slug={club.slug} stripeEnabled={!!paymentSettings?.stripe_enabled} products={data.products.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        photoAssetId: p.photo_asset_id,
        priceCents: p.price_cents,
        currency: p.currency,
        inventoryCount: p.inventory_count,
        hasVariants: p.has_variants,
        pickupInstructions: p.pickup_instructions,
        variants: p.variants.map((variant) => ({
          id: variant.id,
          name: variant.name,
          sku: variant.sku,
          priceCents: variant.price_cents,
          inventoryCount: variant.inventory_count,
          active: variant.active
        }))
      }))} />
    </ShopPageShell>
  );
}
