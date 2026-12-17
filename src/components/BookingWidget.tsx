"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { formatMoney } from "@/lib/money";
import { analyticsSessionId } from "@/lib/analytics-client";
import { SignaturePad } from "@/components/SignaturePad";

type Slot = { startsAt: string; endsAt: string; display: string; priceCents: number };
type CourtAvailability = { court: { id: string; name: string; surface: string; indoor: boolean }; slots: Slot[] };
type Availability = { window: { closed: boolean; reason: string; openMinutes: number; closeMinutes: number }; courts: CourtAvailability[] };

type HoldResponse = {
  holdId: string;
  guestToken: string;
  expiresAt: string;
  quote: { totalCents: number; breakdown: Array<{ bandName: string; minutes: number; amountCents: number }> };
  paymentMethods: { payAtClub: boolean; stripe: boolean };
  error?: string;
};

export function BookingWidget({
  slug,
  initialDate,
  initialDuration = 60,
  initialCourtId,
  initialStartsAt,
  waiverText
}: {
  slug: string;
  initialDate: string;
  initialDuration?: number;
  initialCourtId?: string;
  initialStartsAt?: string;
  waiverText?: string;
}) {
  const validInitialDuration = [60, 90, 120].includes(initialDuration) ? initialDuration : 60;
  const [date, setDate] = useState(initialDate);
  const [duration, setDuration] = useState(validInitialDuration);
  const [availabilityResult, setAvailabilityResult] = useState<{ key: string; data?: Availability; error?: string } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [holdError, setHoldError] = useState("");
  const [selected, setSelected] = useState<{ courtId: string; courtName: string; slot: Slot } | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [hold, setHold] = useState<HoldResponse | null>(null);
  const [checkoutMessage, setCheckoutMessage] = useState("");
  const [signature, setSignature] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [requestedSlotMissing, setRequestedSlotMissing] = useState(false);
  const availabilityKey = `${date}|${duration}`;

  const consumedInitialSelection = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/public/${slug}/availability?date=${encodeURIComponent(date)}&duration=${duration}&analyticsSession=${encodeURIComponent(analyticsSessionId())}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Availability failed");
        if (cancelled) return;
        setAvailabilityResult({ key: availabilityKey, data: body });
        if (!consumedInitialSelection.current && initialStartsAt) {
          consumedInitialSelection.current = true;
          let matched = false;
          for (const court of body.courts || []) {
            if (initialCourtId && court.court.id !== initialCourtId) continue;
            const slot = (court.slots || []).find((candidate: Slot) => candidate.startsAt === initialStartsAt);
            if (slot) {
              setSelected({ courtId: court.court.id, courtName: court.court.name, slot });
              matched = true;
              break;
            }
          }
          setRequestedSlotMissing(!matched);
        }
      })
      .catch((err) => {
        if (!cancelled) setAvailabilityResult({ key: availabilityKey, error: err instanceof Error ? err.message : "Availability failed" });
      });
    return () => { cancelled = true; };
  }, [slug, date, duration, availabilityKey, initialCourtId, initialStartsAt]);

  function changeSearch(nextDate: string, nextDuration: number) {
    setDate(nextDate);
    setDuration(nextDuration);
    setSelected(null);
    setHold(null);
    setHoldError("");
    setCheckoutMessage("");
    setSignature("");
    setAgreed(false);
    setRequestedSlotMissing(false);
  }

  const currentAvailability = availabilityResult?.key === availabilityKey ? availabilityResult : null;
  const availability = currentAvailability?.data || null;

  function chooseSlot(courtId: string, courtName: string, slot: Slot) {
    setSelected({ courtId, courtName, slot });
    setRequestedSlotMissing(false);
  }

  const availabilityLoading = !currentAvailability;
  const availabilityError = currentAvailability?.error || "";
  const loading = availabilityLoading || actionLoading;
  const error = availabilityError || holdError;
  const totalSlots = useMemo(() => availability?.courts.reduce((sum, court) => sum + court.slots.length, 0) || 0, [availability]);

  async function createHold() {
    if (!selected) return;
    setActionLoading(true);
    setHoldError("");
    setCheckoutMessage("");
    try {
      const response = await fetch(`/api/public/${slug}/holds`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          courtId: selected.courtId,
          startsAt: selected.slot.startsAt,
          endsAt: selected.slot.endsAt,
          customerName,
          customerEmail,
          customerPhone,
          analyticsSessionId: analyticsSessionId(),
          waiver: { signatureImage: signature, agreedCheckbox: agreed }
        })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not hold that court");
      setHold(body);
    } catch (err) {
      setHoldError(err instanceof Error ? err.message : "Could not hold that court");
    } finally {
      setActionLoading(false);
    }
  }

  async function checkout(method: "pay_at_club" | "stripe") {
    if (!hold) return;
    setActionLoading(true);
    setCheckoutMessage("");
    try {
      const response = await fetch(`/api/public/${slug}/checkout`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ holdId: hold.holdId, guestToken: hold.guestToken, method, analyticsSessionId: analyticsSessionId() })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Checkout failed");
      if (body.checkoutUrl) window.location.href = body.checkoutUrl;
      else if (body.bookingUrl) window.location.href = body.bookingUrl;
    } catch (err) {
      setCheckoutMessage(err instanceof Error ? err.message : "Checkout failed");
      setActionLoading(false);
    }
  }

  const contactDetails = selected ? (
    <div className="card flat stack" style={{ borderStyle: "dashed" }}>
      <h3>3. Your contact details</h3>
      <p className="muted small">{selected.courtName} · {new Date(selected.slot.startsAt).toLocaleString()} · {formatMoney(selected.slot.priceCents)}</p>
      <div className="form-grid">
        <div className="field"><label>Name</label><input value={customerName} onChange={(e) => setCustomerName(e.target.value)} autoComplete="name" /></div>
        <div className="field"><label>Email</label><input type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} autoComplete="email" /></div>
        <div className="field full"><label>Phone (optional)</label><input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} autoComplete="tel" /></div>
      </div>
      {waiverText ? (
        <div className="field full stack" style={{ gap: 8 }}>
          <label style={{ fontWeight: 600 }}>Liability waiver — required</label>
          <div className="waiver-box">{waiverText}</div>
          <label className="row" style={{ gap: 8, alignItems: "flex-start", cursor: "pointer" }}>
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ marginTop: 3 }} />
            <span className="small">I have read and agree to the liability waiver above, and I understand that my drawn signature is legally binding.</span>
          </label>
          <SignaturePad onChange={setSignature} />
        </div>
      ) : null}
      <button className="button" type="button" disabled={loading || !customerName || !customerEmail || (waiverText ? !agreed || !signature : false)} onClick={createHold}>Sign and hold this court</button>
    </div>
  ) : null;

  return (
    <section className="tenant-section" id="book">
      <div className="section-head">
        <div><span className="eyebrow">Book online</span><h2>Find a court</h2></div>
        <span className="pill green">Full price shown before booking</span>
      </div>
      <div className="booking-shell">
        <div className="tenant-card stack price-panel">
          <h3>1. Choose time</h3>
          <div className="field"><label>Date</label><input type="date" value={date} onChange={(e) => changeSearch(e.target.value, duration)} /></div>
          <div className="field"><label>Duration</label><select value={duration} onChange={(e) => changeSearch(date, Number(e.target.value))}><option value={60}>60 minutes</option><option value={90}>90 minutes</option><option value={120}>120 minutes</option></select></div>
          {loading ? <p className="muted">Checking courts…</p> : <p className="muted">{totalSlots} available start times</p>}
          {error ? <div className="form-message error">{error}</div> : null}
          {availability?.window.closed ? <div className="form-message error">Closed{availability.window.reason ? `: ${availability.window.reason}` : ""}</div> : null}
        </div>
        <div className="stack">
          {!hold ? (
            <div className="tenant-card stack">
              <h3>2. Select an available court</h3>
              {requestedSlotMissing ? <div className="form-message error">The requested court time is no longer available. Choose one of the currently available times below.</div> : null}
              {availability?.courts.map((court) => (
                <Fragment key={court.court.id}>
                  <div className="court-availability">
                    <div className="spread"><strong>{court.court.name}</strong><span className="small muted">{court.court.indoor ? "Indoor" : "Outdoor"} · {court.court.surface}</span></div>
                    {court.slots.length ? (
                      <div className="slot-grid">
                        {court.slots.map((slot) => (
                          <button
                            type="button"
                            className={`slot-button ${selected?.courtId === court.court.id && selected.slot.startsAt === slot.startsAt ? "selected" : ""}`}
                            key={`${court.court.id}-${slot.startsAt}`}
                            onClick={() => chooseSlot(court.court.id, court.court.name, slot)}
                          >
                            {slot.display}<br /><span className="small">{formatMoney(slot.priceCents)}</span>
                          </button>
                        ))}
                      </div>
                    ) : <p className="muted small">No public slots for this duration.</p>}
                  </div>
                  {selected?.courtId === court.court.id ? contactDetails : null}
                </Fragment>
              ))}
              {!selected ? <p className="muted">Select an available start time to continue.</p> : null}
            </div>
          ) : (
            <div className="tenant-card stack">
              <span className="pill yellow">Court held for a short checkout window</span>
              <h3>4. Confirm your reservation</h3>
              <p>Total: <strong>{formatMoney(hold.quote.totalCents)}</strong></p>
              <div className="small muted">
                {hold.quote.breakdown.map((segment, index) => <div key={index}>{segment.bandName}: {segment.minutes} min · {formatMoney(segment.amountCents)}</div>)}
              </div>
              <p className="small muted">Hold expires at {new Date(hold.expiresAt).toLocaleTimeString()}. If payment is not completed in time, the court is released.</p>
              <div className="row">
                {hold.paymentMethods.payAtClub ? <button className="button" type="button" disabled={loading} onClick={() => checkout("pay_at_club")}>Confirm · pay at the club</button> : null}
                {hold.paymentMethods.stripe ? <button className="button secondary" type="button" disabled={loading} onClick={() => checkout("stripe")}>Pay by card on Stripe</button> : null}
              </div>
              {checkoutMessage ? <div className="form-message error">{checkoutMessage}</div> : null}
              <p className="small muted">Card entry, when enabled, happens only on the payment provider’s hosted page.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
