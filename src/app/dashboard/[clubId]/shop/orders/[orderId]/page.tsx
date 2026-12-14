import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClubPermission, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { formatMoney } from "@/lib/money";
import { getOrderDetail } from "@/lib/services/shop";
import { decryptPickupToken } from "@/lib/secure-tokens";
import { OrderStatusSteps } from "@/components/shop/OrderStatus";
import { OrderTransitionControls } from "@/components/shop/OrderTransitionControls";
import { resendOrderEmailAction } from "@/server/actions/shop";

function dateTime(value: Date | string | null | undefined) {
  return value ? new Date(value).toLocaleString() : "—";
}

export default async function OrderDetailPage({ params }: { params: Promise<{ clubId: string; orderId: string }> }) {
  const { clubId, orderId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "shop:manage");
  const club = await getClubById(clubId);
  if (!club) notFound();
  const detail = await getOrderDetail(orderId, clubId);
  if (!detail) notFound();
  const { order, items, emails, audit } = detail;
  const unitCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const pickupToken = decryptPickupToken(order.pickup_token_ciphertext);

  return (
    <div className="stack shop-admin-page order-detail-page">
      <div className="page-title spread">
        <div>
          <span className="eyebrow">Order detail</span>
          <h1>{order.customer_name}</h1>
          <p className="lede">Placed {dateTime(order.created_at)} · {unitCount} item{unitCount === 1 ? "" : "s"} · {formatMoney(order.total_cents, order.currency)}</p>
        </div>
        <div className="row">
          <Link className="button secondary" href={`/dashboard/${clubId}/shop`}>Order queue</Link>
          <Link className="button secondary" href={`/dashboard/${clubId}/shop/pickups`}>Pickup board</Link>
        </div>
      </div>

      <section className="order-detail-hero">
        <div>
          <span className="eyebrow">Fulfillment state</span>
          <OrderStatusSteps status={order.status} />
          <div className="order-timestamp-grid">
            <div><span>Paid</span><strong>{dateTime(order.paid_at)}</strong></div>
            <div><span>Ready</span><strong>{dateTime(order.ready_at)}</strong></div>
            <div><span>Collected</span><strong>{dateTime(order.collected_at)}</strong></div>
            <div><span>{order.status === "expired" ? "Expired" : "Cancel/expiry"}</span><strong>{dateTime(order.expired_at || order.canceled_at || order.expires_at)}</strong></div>
          </div>
          {order.cancel_reason ? <p className="small muted">Reason: {order.cancel_reason}</p> : null}
        </div>
        <div className="order-detail-actions">
          <OrderTransitionControls clubId={clubId} orderId={order.id} status={order.status} detail />
        </div>
      </section>

      <div className="grid two order-detail-grid">
        <section className="editor-panel stack">
          <div className="editor-panel-head"><span className="eyebrow">Customer</span><h3>Contact and pickup</h3></div>
          <div className="contact-card-lines">
            <strong>{order.customer_name}</strong>
            <a href={`mailto:${order.customer_email}`}>{order.customer_email}</a>
            {order.customer_phone ? <a href={`tel:${order.customer_phone}`}>{order.customer_phone}</a> : <span className="muted">No phone supplied</span>}
          </div>
          <div className="pickup-instructions-box">
            <span className="small muted">Pickup instructions</span>
            <p>{order.pickup_instructions}</p>
          </div>
          <div className="small muted">Payment method: {order.payment_method.replaceAll("_", " ")}</div>
          {pickupToken ? <Link className="button small secondary" href={`/order/${pickupToken}`} target="_blank">Open customer secure link</Link> : null}
        </section>

        <section className="editor-panel stack">
          <div className="editor-panel-head"><span className="eyebrow">Items</span><h3>Order breakdown</h3></div>
          <div className="table-wrap flat-table">
            <table>
              <thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td><strong>{item.product_name_snapshot}</strong>{item.variant_name_snapshot ? <><br /><span className="muted small">{item.variant_name_snapshot}</span></> : null}</td>
                    <td>{item.quantity}</td>
                    <td>{formatMoney(item.unit_price_cents, order.currency)}</td>
                    <td><strong>{formatMoney(item.unit_price_cents * item.quantity, order.currency)}</strong></td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={3}><strong>Total</strong></td><td><strong>{formatMoney(order.total_cents, order.currency)}</strong></td></tr></tfoot>
            </table>
          </div>
        </section>
      </div>

      <div className="grid two order-detail-grid">
        <section className="editor-panel stack">
          <div className="editor-panel-head">
            <span className="eyebrow">Transactional email</span>
            <h3>Customer notifications</h3>
            <p className="muted small">Confirmation is sent when the order is placed; ready-for-pickup is sent on the fulfillment transition. Rows are idempotent per order and template.</p>
          </div>
          <div className="email-event-list">
            {emails.map((email) => (
              <div className="email-event" key={email.id}>
                <div><strong>{email.template.replaceAll("_", " ")}</strong><span>{email.subject}</span></div>
                <div className="row">
                  <span className={`pill ${email.status === "sent" ? "green" : email.status === "failed" ? "red" : "yellow"}`}>{email.status}</span>
                  <span className="small muted">{email.provider}{email.sent_at ? ` · ${dateTime(email.sent_at)}` : ""}</span>
                </div>
                {email.error ? <p className="small muted">{email.error}</p> : null}
                {email.status === "failed" ? (
                  <form action={resendOrderEmailAction}>
                    <input type="hidden" name="clubId" value={clubId} />
                    <input type="hidden" name="orderId" value={order.id} />
                    <input type="hidden" name="template" value={email.template} />
                    <button className="button small secondary" type="submit">Retry delivery</button>
                  </form>
                ) : null}
              </div>
            ))}
            {emails.length === 0 ? <div className="empty-state">No email events recorded for this order.</div> : null}
          </div>
        </section>

        <section className="editor-panel stack">
          <div className="editor-panel-head"><span className="eyebrow">Audit</span><h3>State history</h3></div>
          <div className="audit-timeline">
            <div className="audit-event"><span /><div><strong>Order placed</strong><small>{dateTime(order.created_at)} · customer checkout</small></div></div>
            {audit.map((event) => (
              <div className="audit-event" key={event.id}>
                <span />
                <div><strong>{event.action.replaceAll("_", " ")}</strong><small>{dateTime(event.created_at)} · {event.actor_name || "system"}</small></div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
