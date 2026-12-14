import Link from "next/link";
import { getMembership, requireUser, roleCan } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { getDraftSiteContent, getPublishedSiteContent } from "@/lib/services/content";
import { listUncollectedReservations } from "@/lib/services/payments";
import { listLowStockAlerts } from "@/lib/services/shop";
import { publishSiteAction } from "@/server/actions/content";
import { notFound } from "next/navigation";

export default async function ClubOverview({ params, searchParams }: { params: Promise<{ clubId: string }>; searchParams: Promise<{ published?: string }> }) {
  const { clubId } = await params;
  const club = await getClubById(clubId);
  if (!club) notFound();
  const user = await requireUser();
  const membership = await getMembership(user.id, clubId);
  const canManageShop = !!membership && roleCan(membership.role, "shop:manage");
  const query = await searchParams;
  const [draft, published, uncollected, lowStockAlerts] = await Promise.all([
    getDraftSiteContent(clubId),
    getPublishedSiteContent(clubId),
    listUncollectedReservations(clubId),
    canManageShop ? listLowStockAlerts(clubId, 6) : Promise.resolve([])
  ]);
  return (
    <div className="stack">
      <div className="page-title spread">
        <div>
          <span className="eyebrow">Dashboard</span>
          <h1>{club.name}</h1>
          <p className="lede">Publish content, operate court inventory, track payments, and fulfill pickup orders.</p>
        </div>
        <form action={publishSiteAction}><input type="hidden" name="clubId" value={clubId} /><button className="button" type="submit">Publish current draft</button></form>
      </div>
      {query.published ? <div className="form-message ok">Site published successfully.</div> : null}
      <div className="grid four">
        <div className="card"><span className="muted small">Draft</span><h3>{draft ? "Ready" : "Missing"}</h3><Link href={`/dashboard/${clubId}/site`}>Edit site</Link></div>
        <div className="card"><span className="muted small">Published version</span><h3>{published ? `v${published.version}` : "Not live"}</h3><Link href={`/clubs/${club.slug}`} target="_blank">View public</Link></div>
        <div className="card"><span className="muted small">Uncollected court balances</span><h3>{uncollected.length}</h3><Link href={`/dashboard/${clubId}/payments`}>Review payments</Link></div>
        {canManageShop ? <div className={`card overview-alert-card ${lowStockAlerts.length ? "warning" : ""}`}><span className="muted small">Shop stock alerts</span><h3>{lowStockAlerts.length}</h3><Link href={`/dashboard/${clubId}/shop#inventory-alerts`}>{lowStockAlerts.length ? "Review inventory" : "Inventory healthy"}</Link></div> : null}
        <div className="card"><span className="muted small">Public URL</span><h3 style={{ fontSize: 18 }}>/clubs/{club.slug}</h3><span className="muted small">Subdomain-ready tenant path</span></div>
      </div>
      {canManageShop && lowStockAlerts.length ? (
        <div className="card stack overview-low-stock">
          <div className="spread">
            <div><h3>Low-stock attention</h3><p className="muted small">Pro shop items at or below their configured threshold.</p></div>
            <Link className="button small secondary" href={`/dashboard/${clubId}/shop#inventory-alerts`}>Open inventory alerts</Link>
          </div>
          <div className="low-stock-grid">
            {lowStockAlerts.map((alert) => (
              <Link className="low-stock-card" href={`/dashboard/${clubId}/shop/products/${alert.product_id}`} key={`${alert.product_id}-${alert.variant_id || "simple"}`}>
                <span className={alert.inventory_count === 0 ? "out" : "low"}>{alert.inventory_count}</span>
                <div><strong>{alert.product_name}</strong><p>{alert.variant_name || "Simple product"} · alert at {alert.low_stock_threshold}</p></div>
              </Link>
            ))}
          </div>
        </div>
      ) : null}
      <div className="grid two">
        <div className="card stack">
          <h3>Today at the front desk</h3>
          <p className="muted">Create phone and walk-in reservations, recurring lesson blocks, or resolve cancellation requests.</p>
          <Link className="button secondary" href={`/dashboard/${clubId}/calendar`}>Open staff calendar</Link>
        </div>
        <div className="card stack">
          <h3>Content operations</h3>
          <p className="muted">Post closures, seasonal programs, announcements, updates, and reorder or hide approved public sections.</p>
          <Link className="button secondary" href={`/dashboard/${clubId}/content`}>Manage content</Link>
        </div>
      </div>
    </div>
  );
}
