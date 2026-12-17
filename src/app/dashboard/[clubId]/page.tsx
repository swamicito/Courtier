import Link from "next/link";
import { getMembership, requireUser, roleCan } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { getDraftSiteContent, getPublishedSiteContent } from "@/lib/services/content";
import { listUncollectedReservations } from "@/lib/services/payments";
import { listLowStockAlerts, listOrders } from "@/lib/services/shop";
import { listDayEvents } from "@/lib/services/bookings";
import { listTourLeads } from "@/lib/services/tour-leads";
import { listContactMessages } from "@/lib/services/contact-messages";
import { publishSiteAction } from "@/server/actions/content";
import { formatMoney } from "@/lib/money";
import { isoDateToday, utcToClub } from "@/lib/time";
import { notFound } from "next/navigation";

export default async function ClubOverview({ params, searchParams }: { params: Promise<{ clubId: string }>; searchParams: Promise<{ published?: string }> }) {
  const { clubId } = await params;
  const club = await getClubById(clubId);
  if (!club) notFound();
  const user = await requireUser();
  const membership = await getMembership(user.id, clubId);
  const canManageShop = !!membership && roleCan(membership.role, "shop:manage");
  const query = await searchParams;
  const today = isoDateToday(club.timezone);
  const [draft, published, uncollected, lowStockAlerts, dayEvents, leads, messages, openOrders] = await Promise.all([
    getDraftSiteContent(clubId),
    getPublishedSiteContent(clubId),
    listUncollectedReservations(clubId),
    canManageShop ? listLowStockAlerts(clubId, 6) : Promise.resolve([]),
    listDayEvents({ clubId, timezone: club.timezone, dateIso: today }),
    listTourLeads(clubId),
    listContactMessages(clubId),
    canManageShop ? listOrders(clubId, { status: "open", limit: 25 }) : Promise.resolve([])
  ]);

  const confirmedToday = dayEvents.filter((event) => event.event_type === "reservation" && event.event_status !== "cancelled");
  const pendingCancellations = dayEvents.filter((event) => event.event_status === "cancellation_requested").length;
  const newLeads = leads.filter((lead) => lead.status === "new").length;
  const unreadMessages = messages.filter((message) => message.status === "new").length;
  const pickupsDue = openOrders.filter((order) => order.status === "paid" || order.status === "ready_for_pickup").length;
  const outstandingCents = uncollected.reduce((sum, event) => sum + event.outstanding_cents, 0);
  const currency = uncollected[0]?.currency || "USD";
  const upcoming = dayEvents
    .filter((event) => event.event_status !== "cancelled" && event.event_status !== "expired")
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
    .slice(0, 5);

  return (
    <div className="stack dashboard-overview">
      <section className="dashboard-command">
        <div className="dashboard-command-copy">
          <span className="eyebrow">Club command center</span>
          <h1>{club.name}</h1>
          <p>Website, bookings, waivers, payments, leads, and shop operations in one place.</p>
          <div className="row">
            <Link className="button accent" href={`/dashboard/${clubId}/calendar`}>Open live calendar</Link>
            <Link className="button ghost-light" href={`/present/${clubId}`} target="_blank">Present website</Link>
            <form action={publishSiteAction}><input type="hidden" name="clubId" value={clubId} /><button className="button ghost-light" type="submit">Publish draft</button></form>
          </div>
        </div>
        <div className="dashboard-command-stats">
          <div><span>Today&apos;s bookings</span><strong>{confirmedToday.length}</strong><small>{dayEvents.length} total calendar items</small></div>
          <div><span>Needs attention</span><strong>{pendingCancellations + newLeads + unreadMessages + pickupsDue}</strong><small>ops items across the club</small></div>
          <div><span>Site status</span><strong>{published ? `v${published.version}` : "Draft"}</strong><small>{draft ? "draft ready to publish" : "site draft missing"}</small></div>
          <div><span>Open balance</span><strong>{formatMoney(outstandingCents, currency)}</strong><small>{uncollected.length} uncollected reservations</small></div>
        </div>
      </section>
      {query.published ? <div className="form-message ok">Site published successfully.</div> : null}

      <section className="grid four dashboard-attention-grid">
        <Link className="attention-card" href={`/dashboard/${clubId}/calendar`}>
          <span>Cancellation requests</span><strong>{pendingCancellations}</strong><small>Approve or leave bookings intact</small>
        </Link>
        <Link className="attention-card" href={`/dashboard/${clubId}/leads`}>
          <span>New tour leads</span><strong>{newLeads}</strong><small>Follow up while interest is hot</small>
        </Link>
        <Link className="attention-card" href={`/dashboard/${clubId}/messages`}>
          <span>Unread messages</span><strong>{unreadMessages}</strong><small>Member and prospect inquiries</small>
        </Link>
        {canManageShop ? (
          <Link className="attention-card" href={`/dashboard/${clubId}/shop/pickups`}>
            <span>Pickup queue</span><strong>{pickupsDue}</strong><small>Paid orders waiting at the desk</small>
          </Link>
        ) : (
          <Link className="attention-card" href={`/dashboard/${clubId}/payments`}>
            <span>Uncollected balances</span><strong>{uncollected.length}</strong><small>Record desk payments</small>
          </Link>
        )}
      </section>

      <section className="grid two dashboard-work-grid">
        <div className="card stack today-schedule-card">
          <div className="spread">
            <div>
              <span className="eyebrow">Today</span>
              <h2>Live court schedule</h2>
            </div>
            <Link className="button secondary small" href={`/dashboard/${clubId}/calendar`}>Manage calendar</Link>
          </div>
          <div className="today-event-list">
            {upcoming.map((event) => {
              const time = utcToClub(event.starts_at, club.timezone);
              return (
                <div className="today-event" key={event.id}>
                  <span className="today-time">{time.time12}</span>
                  <div>
                    <strong>{event.event_type === "block" ? event.block_title : event.customer_name || "Court reservation"}</strong>
                    <p>{event.event_type} · {event.event_status.replaceAll("_", " ")}</p>
                  </div>
                  <span className={`pill ${event.event_status === "cancellation_requested" ? "red" : event.event_type === "block" ? "blue" : "green"}`}>{event.event_type}</span>
                </div>
              );
            })}
            {upcoming.length === 0 ? <p className="muted">No court activity scheduled today. Create a phone or walk-in reservation from the calendar.</p> : null}
          </div>
        </div>

        <div className="stack">
          <div className="card stack dashboard-next-step">
            <span className="eyebrow">Sales moment</span>
            <h3>Show the reservation appear instantly.</h3>
            <p className="muted">Have the owner book on their phone, then open the live calendar here and manage the reservation from the same inventory.</p>
            <div className="row"><Link className="button" href={`/dashboard/${clubId}/calendar`}>Open calendar</Link><Link className="button secondary" href={`/clubs/${club.slug}`} target="_blank">Public site</Link></div>
          </div>
          <div className="grid two dashboard-mini-grid">
            <Link className="mini-card" href={`/dashboard/${clubId}/payments`}><span>Collections</span><strong>{formatMoney(outstandingCents, currency)}</strong><small>Outstanding court balance</small></Link>
            <Link className="mini-card" href={`/dashboard/${clubId}/analytics`}><span>Marketing</span><strong>Analytics</strong><small>Traffic and conversion</small></Link>
          </div>
        </div>
      </section>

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
    </div>
  );
}
