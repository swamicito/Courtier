import { notFound, redirect } from "next/navigation";
import { formatMoney } from "@/lib/money";
import { utcToClub } from "@/lib/time";
import { findReservationByGuestToken, requestGuestCancellation } from "@/lib/services/bookings";
import { paymentSummaryForCourtEvent } from "@/lib/services/payments";

export const dynamic = "force-dynamic";

async function cancelAction(formData: FormData) {
  "use server";
  const token = String(formData.get("token") || "");
  const result = await requestGuestCancellation(token);
  redirect(`/booking/${token}?cancel=${result.state}`);
}

export default async function BookingPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ checkout?: string; cancel?: string }> }) {
  const { token } = await params;
  const queryParams = await searchParams;
  const reservation = await findReservationByGuestToken(token);
  if (!reservation) notFound();
  const summary = await paymentSummaryForCourtEvent(reservation.id);
  const start = utcToClub(reservation.starts_at, reservation.timezone);
  const end = utcToClub(reservation.ends_at, reservation.timezone);
  const breakdown = Array.isArray(reservation.price_breakdown) ? reservation.price_breakdown as Array<{ bandName: string; minutes: number; amountCents: number }> : [];
  return (
    <main className="platform-shell" style={{ minHeight: "100vh" }}>
      <section className="narrow" style={{ padding: "60px 0" }}>
        <div className="card stack">
          <span className="eyebrow">Secure reservation link</span>
          <h1 style={{ fontSize: 46 }}>{reservation.club_name}</h1>
          {queryParams.checkout === "success" ? <div className="form-message ok">Payment checkout returned successfully. If you paid by card, confirmation appears after the signed webhook is processed.</div> : null}
          {queryParams.cancel === "cancelled" ? <div className="form-message ok">This reservation has been cancelled.</div> : null}
          {queryParams.cancel === "requested" ? <div className="form-message ok">Cancellation was requested. The club will review it because the cutoff has passed.</div> : null}
          <div className="grid two">
            <div className="card flat"><span className="muted small">Court</span><h3>{reservation.court_name}</h3></div>
            <div className="card flat"><span className="muted small">Status</span><h3>{reservation.event_status.replaceAll("_", " ")}</h3></div>
            <div className="card flat"><span className="muted small">Date</span><h3>{start.dateDisplay}</h3></div>
            <div className="card flat"><span className="muted small">Club time</span><h3>{start.time}–{end.time}</h3></div>
          </div>
          <div className="card flat">
            <h3>Price quote</h3>
            <p><strong>{formatMoney(reservation.quoted_total_cents, reservation.currency)}</strong></p>
            {breakdown.map((segment, index) => <p className="small muted" key={index}>{segment.bandName}: {segment.minutes} minutes · {formatMoney(segment.amountCents, reservation.currency)}</p>)}
            <p className="small muted">Collected: {formatMoney(summary.netCents, reservation.currency)} · Outstanding: {formatMoney((reservation.quoted_total_cents || 0) - summary.netCents, reservation.currency)}</p>
          </div>
          <div className="card flat">
            <h3>Contact</h3>
            <p>{reservation.customer_name}<br />{reservation.customer_email}{reservation.customer_phone ? ` · ${reservation.customer_phone}` : ""}</p>
          </div>
          {!["cancelled"].includes(reservation.event_status) ? (
            <form action={cancelAction}>
              <input type="hidden" name="token" value={token} />
              <button className="button danger" type="submit">Cancel or request cancellation</button>
              <p className="small muted" style={{ marginTop: 8 }}>If the club cancellation cutoff has passed, this sends a request instead of cancelling automatically.</p>
            </form>
          ) : null}
        </div>
      </section>
    </main>
  );
}
