import Link from "next/link";
import { getClubById } from "@/lib/db/tenancy";
import { getDraftSiteContent, getPublishedSiteContent } from "@/lib/services/content";
import { listUncollectedReservations } from "@/lib/services/payments";
import { publishSiteAction } from "@/server/actions/content";
import { notFound } from "next/navigation";

export default async function ClubOverview({ params, searchParams }: { params: Promise<{ clubId: string }>; searchParams: Promise<{ published?: string }> }) {
  const { clubId } = await params;
  const club = await getClubById(clubId);
  if (!club) notFound();
  const query = await searchParams;
  const [draft, published, uncollected] = await Promise.all([
    getDraftSiteContent(clubId),
    getPublishedSiteContent(clubId),
    listUncollectedReservations(clubId)
  ]);
  return (
    <div className="stack">
      <div className="page-title spread">
        <div>
          <span className="eyebrow">Dashboard</span>
          <h1 style={{ fontSize: 48 }}>{club.name}</h1>
          <p className="lede">Publish content, operate court inventory, track payments, and fulfill pickup orders.</p>
        </div>
        <form action={publishSiteAction}><input type="hidden" name="clubId" value={clubId} /><button className="button" type="submit">Publish current draft</button></form>
      </div>
      {query.published ? <div className="form-message ok">Site published successfully.</div> : null}
      <div className="grid four">
        <div className="card"><span className="muted small">Draft</span><h3>{draft ? "Ready" : "Missing"}</h3><Link href={`/dashboard/${clubId}/site`}>Edit site</Link></div>
        <div className="card"><span className="muted small">Published version</span><h3>{published ? `v${published.version}` : "Not live"}</h3><Link href={`/clubs/${club.slug}`} target="_blank">View public</Link></div>
        <div className="card"><span className="muted small">Uncollected court balances</span><h3>{uncollected.length}</h3><Link href={`/dashboard/${clubId}/payments`}>Review payments</Link></div>
        <div className="card"><span className="muted small">Public URL</span><h3 style={{ fontSize: 18 }}>/clubs/{club.slug}</h3><span className="muted small">Subdomain-ready tenant path</span></div>
      </div>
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
