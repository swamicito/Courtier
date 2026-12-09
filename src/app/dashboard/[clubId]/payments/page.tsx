import { requireClubPermission, requireUser } from "@/lib/auth";
import { listPaymentsForClub, listUncollectedReservations } from "@/lib/services/payments";
import { recordPaymentAction, refundPaymentAction } from "@/server/actions/payments";
import { StatefulForm } from "@/components/StatefulForm";
import { formatMoney } from "@/lib/money";
import { utcToClub } from "@/lib/time";
import { getClubById } from "@/lib/db/tenancy";
import { notFound } from "next/navigation";

export default async function PaymentsPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "payments:manage");
  const club = await getClubById(clubId);
  if (!club) notFound();
  const [uncollected, payments] = await Promise.all([listUncollectedReservations(clubId), listPaymentsForClub(clubId)]);
  return (
    <div className="stack">
      <div className="page-title"><span className="eyebrow">Payments</span><h1 style={{ fontSize: 46 }}>Collections and refunds</h1><p className="lede">Record cash, check, or external terminal payments. Hosted card payments arrive through signed idempotent webhooks.</p></div>
      <div className="card stack">
        <h2>Uncollected reservations</h2>
        <div className="table-wrap"><table><thead><tr><th>When</th><th>Customer</th><th>Quoted</th><th>Outstanding</th><th>Record payment</th></tr></thead><tbody>
          {uncollected.map((event) => {
            const time = utcToClub(event.starts_at, club.timezone);
            return <tr key={event.id}><td>{time.display}</td><td>{event.customer_name}<br /><span className="muted small">{event.customer_email || event.customer_phone}</span></td><td>{formatMoney(event.quoted_total_cents, event.currency)}</td><td><strong>{formatMoney(event.outstanding_cents, event.currency)}</strong></td><td>
              <StatefulForm action={recordPaymentAction} className="row" submitLabel="Record" resetKey={event.id}>
                <input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="courtEventId" value={event.id} /><input type="hidden" name="currency" value={event.currency} />
                <input type="number" step="0.01" min="0" name="amount" defaultValue={(event.outstanding_cents / 100).toFixed(2)} style={{ width: 95 }} />
                <select name="method" defaultValue="cash"><option value="cash">Cash</option><option value="check">Check</option><option value="external_terminal">External terminal</option></select>
              </StatefulForm>
            </td></tr>;
          })}
          {uncollected.length === 0 ? <tr><td colSpan={5} className="muted">No uncollected reservation balances.</td></tr> : null}
        </tbody></table></div>
      </div>
      <div className="card stack">
        <h2>Payment ledger</h2>
        <div className="table-wrap"><table><thead><tr><th>Created</th><th>Customer/order</th><th>Method</th><th>Status</th><th>Net amount</th><th>Actions</th></tr></thead><tbody>
          {payments.map((payment) => <tr key={payment.id}><td>{new Date(payment.created_at).toLocaleString()}</td><td>{payment.customer_name || (payment.product_order_id ? "Shop order" : "Reservation")}</td><td>{payment.method}</td><td><span className={`pill ${payment.status.includes("late") ? "red" : payment.status.includes("refund") ? "yellow" : "green"}`}>{payment.status.replaceAll("_", " ")}</span></td><td>{formatMoney(payment.amount_cents - payment.refunded_amount_cents, payment.currency)}</td><td>
            {payment.refunded_amount_cents < payment.amount_cents ? <form action={refundPaymentAction}><input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="paymentId" value={payment.id} /><button className="button small danger" type="submit">Refund full amount</button></form> : <span className="muted small">fully refunded</span>}
          </td></tr>)}
          {payments.length === 0 ? <tr><td colSpan={6} className="muted">No payments recorded yet.</td></tr> : null}
        </tbody></table></div>
      </div>
    </div>
  );
}
