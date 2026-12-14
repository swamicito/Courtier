import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClubPermission, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { formatMoney } from "@/lib/money";
import { getPickupBoard, type OrderListItem } from "@/lib/services/shop";
import { OrderStatusSteps } from "@/components/shop/OrderStatus";
import { OrderTransitionControls } from "@/components/shop/OrderTransitionControls";
import { PrintButton } from "@/components/shop/PrintButton";
import { clubNow } from "@/lib/time";

function itemsFor(order: OrderListItem) {
  return Array.isArray(order.items_json) ? order.items_json as Array<{ name: string; variantName?: string; quantity: number; unitPriceCents: number }> : [];
}

function relevantTime(order: OrderListItem) {
  if (order.status === "ready_for_pickup") return order.ready_at;
  if (order.status === "paid") return order.paid_at;
  if (order.status === "collected") return order.collected_at;
  return order.created_at;
}

function PickupTicket({ clubId, order }: { clubId: string; order: OrderListItem }) {
  const items = itemsFor(order);
  const time = relevantTime(order);
  return (
    <article className="pickup-ticket">
      <div className="pickup-ticket-main">
        <div className="spread">
          <div>
            <h3><Link href={`/dashboard/${clubId}/shop/orders/${order.id}`}>{order.customer_name}</Link></h3>
            <p className="small muted">{time ? new Date(time).toLocaleString() : "—"}</p>
          </div>
          <OrderStatusSteps status={order.status} compact />
        </div>
        <ul className="pickup-item-list">
          {items.map((item, index) => <li key={index}><strong>{item.quantity}×</strong> {item.name}{item.variantName ? <span> · {item.variantName}</span> : null}</li>)}
        </ul>
        <div className="row small muted">
          <span>{order.customer_email}</span>
          {order.customer_phone ? <span>{order.customer_phone}</span> : null}
          <span>{formatMoney(order.total_cents, order.currency)}</span>
          {order.status === "pending_payment" && order.expires_at ? <span>expires {new Date(order.expires_at).toLocaleString()}</span> : null}
        </div>
      </div>
      <div className="pickup-ticket-actions"><OrderTransitionControls clubId={clubId} orderId={order.id} status={order.status} /></div>
    </article>
  );
}

function PickupSection({ title, eyebrow, orders, empty, clubId }: { title: string; eyebrow: string; orders: OrderListItem[]; empty: string; clubId: string }) {
  return (
    <section className="editor-panel stack pickup-section">
      <div className="spread">
        <div className="editor-panel-head"><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div>
        <span className="pill blue">{orders.length}</span>
      </div>
      <div className="pickup-list">
        {orders.map((order) => <PickupTicket clubId={clubId} order={order} key={order.id} />)}
        {orders.length === 0 ? <div className="empty-state">{empty}</div> : null}
      </div>
    </section>
  );
}

export default async function PickupBoardPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "shop:manage");
  const club = await getClubById(clubId);
  if (!club) notFound();
  const board = await getPickupBoard(clubId, club.timezone);
  const activeCount = board.ready.length + board.preparing.length + board.awaitingPayment.length;
  const today = clubNow(club.timezone).toFormat("cccc, LLLL d");

  return (
    <div className="stack shop-admin-page pickup-board-page">
      <section className="shop-command-hero pickup-hero">
        <div className="shop-command-copy">
          <span className="eyebrow">Front desk · {today}</span>
          <h1>Today’s pickup board.</h1>
          <p>The operational counter view: who may walk in, what they ordered, how to reach them, and the next one-click fulfillment step.</p>
          <div className="row no-print">
            <Link className="button ghost" href={`/dashboard/${clubId}/shop`}>Back to shop command</Link>
            <PrintButton />
          </div>
        </div>
        <div className="shop-command-metrics">
          <div><span>Ready now</span><strong>{board.ready.length}</strong></div>
          <div><span>Preparing</span><strong>{board.preparing.length}</strong></div>
          <div><span>Awaiting payment</span><strong>{board.awaitingPayment.length}</strong></div>
          <div><span>Collected today</span><strong>{board.collectedToday.length}</strong></div>
        </div>
      </section>

      {activeCount === 0 ? <div className="form-message ok no-print">No active pickups right now. New orders will appear here automatically.</div> : null}
      <PickupSection title="Ready now" eyebrow="Hand off first" orders={board.ready} empty="No orders are waiting at the counter." clubId={clubId} />
      <PickupSection title="Being prepared" eyebrow="Paid · stage items" orders={board.preparing} empty="No paid orders are waiting to be staged." clubId={clubId} />
      <PickupSection title="Awaiting payment" eyebrow="Reserved stock" orders={board.awaitingPayment} empty="No reserved orders are waiting for payment." clubId={clubId} />
      <PickupSection title="Collected today" eyebrow="Completed handoffs" orders={board.collectedToday} empty="Nothing collected yet today." clubId={clubId} />
    </div>
  );
}
