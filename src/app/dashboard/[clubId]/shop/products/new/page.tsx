import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClubPermission, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { saveProductAction } from "@/server/actions/shop";
import { ProductForm } from "@/components/shop/ProductForm";

export default async function NewProductPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "shop:manage");
  const club = await getClubById(clubId);
  if (!club) notFound();
  return (
    <div className="stack shop-admin-page">
      <div className="page-title spread">
        <div>
          <span className="eyebrow">Pro shop catalog</span>
          <h1>New product</h1>
          <p className="lede">Create a pickup-only product with photos, optional sizes or variants, stock alerts, and fulfillment instructions.</p>
        </div>
        <Link className="button secondary" href={`/dashboard/${clubId}/shop`}>Back to shop</Link>
      </div>
      <ProductForm action={saveProductAction} clubId={clubId} mode="create" />
    </div>
  );
}
