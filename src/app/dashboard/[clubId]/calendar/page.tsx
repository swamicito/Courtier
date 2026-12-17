import { requireClubPermission, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { getCourts } from "@/lib/services/schedule";
import { eventTimeInputs, listDayEvents } from "@/lib/services/bookings";
import { isoDateToday } from "@/lib/time";
import { formatMoney } from "@/lib/money";
import { cancelEventAction, createBlockAction, createRecurringBlockAction, createStaffReservationAction, rescheduleEventAction } from "@/server/actions/reservations";
import { StatefulForm } from "@/components/StatefulForm";
import { notFound } from "next/navigation";

export default async function CalendarPage({ params, searchParams }: { params: Promise<{ clubId: string }>; searchParams: Promise<{ date?: string }> }) {
  const { clubId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "reservations:manage");
  const club = await getClubById(clubId);
  if (!club) notFound();
  const date = query.date || isoDateToday(club.timezone);
  const [courts, events] = await Promise.all([getCourts(clubId), listDayEvents({ clubId, timezone: club.timezone, dateIso: date })]);
  return (
    <div className="stack">
      <div className="page-title spread">
        <div><span className="eyebrow">Court operations</span><h1>Staff calendar</h1><p className="lede">Every court is a column. Staff and online bookings use the same conflict-safe inventory.</p></div>
        <form method="get" className="row"><input type="date" name="date" defaultValue={date} /><button className="button secondary" type="submit">Go</button></form>
      </div>

      <div className="calendar-wrap">
        <div className="calendar-grid" style={{ "--court-count": Math.max(courts.length, 1) } as React.CSSProperties}>
          <div className="calendar-cell head">Time</div>
          {courts.map((court) => <div className="calendar-cell head" key={court.id}>{court.name}<br /><span className="muted small">{court.surface}</span></div>)}
          <div className="calendar-cell">
            {Array.from({ length: 17 }, (_, i) => <div key={i} style={{ minHeight: 42 }}>{String(i + 6).padStart(2, "0")}:00</div>)}
          </div>
          {courts.map((court) => {
            const courtEvents = events.filter((event) => event.court_id === court.id);
            return <div className="calendar-cell" key={court.id}>
              {courtEvents.length === 0 ? <p className="muted small" style={{ padding: 8 }}>No bookings</p> : courtEvents.map((event) => {
                const times = eventTimeInputs(event, club.timezone);
                const cls = event.event_type === "block" ? "block" : event.event_type === "hold" ? "hold" : event.event_status;
                return <div key={event.id} className={`calendar-event ${cls}`} style={{ marginBottom: 8 }}>
                  <strong>{times.startTime}–{times.endTime} · {event.event_type === "block" ? event.block_title : event.customer_name}</strong>
                  <div>{event.event_type} · {event.event_status}{event.quoted_total_cents != null ? ` · ${formatMoney(event.quoted_total_cents, event.currency)}` : ""}</div>
                  {event.series_id ? <div>series occurrence · exception can be moved/cancelled</div> : null}
                  <details style={{ marginTop: 5 }}>
                    <summary>Manage</summary>
                    <div style={{ background: "white", color: "#17211b", padding: 8, borderRadius: 8, marginTop: 5 }}>
                      <StatefulForm action={rescheduleEventAction} className="stack" submitLabel="Reschedule" resetKey={event.id}>
                        <input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="eventId" value={event.id} />
                        <div className="field"><label>Date</label><input type="date" name="date" defaultValue={times.date} /></div>
                        <div className="field"><label>Start</label><input type="time" name="startTime" defaultValue={times.startTime} /></div>
                        <div className="field"><label>End</label><input type="time" name="endTime" defaultValue={times.endTime} /></div>
                      </StatefulForm>
                      <form action={cancelEventAction} style={{ marginTop: 8 }}>
                        <input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="eventId" value={event.id} />
                        <input type="hidden" name="reason" value="staff cancellation" />
                        <button className="button danger small" type="submit">Cancel</button>
                      </form>
                    </div>
                  </details>
                </div>;
              })}
            </div>;
          })}
        </div>
      </div>

      <section className="stack">
        <div className="spread">
          <div><span className="eyebrow">Front desk tools</span><h2>Create bookings and court blocks</h2><p className="lede">Phone reservations, lessons, contracts, maintenance, and closures share the same conflict-safe inventory as online bookings.</p></div>
        </div>
        <div className="grid three">
        <div className="card stack"><h3>Phone / walk-in reservation</h3>
          <StatefulForm action={createStaffReservationAction} className="form-grid" submitLabel="Create reservation">
            <input type="hidden" name="clubId" value={clubId} />
            <div className="field"><label>Date</label><input type="date" name="date" required defaultValue={date} /></div>
            <div className="field"><label>Court</label><select name="courtId">{courts.map((court) => <option key={court.id} value={court.id}>{court.name}</option>)}</select></div>
            <div className="field"><label>Start</label><input type="time" name="startTime" required /></div>
            <div className="field"><label>End</label><input type="time" name="endTime" required /></div>
            <div className="field full"><label>Customer name</label><input name="customerName" required /></div>
            <div className="field"><label>Email</label><input type="email" name="customerEmail" /></div>
            <div className="field"><label>Phone</label><input name="customerPhone" /></div>
            <div className="field full"><label>Notes</label><textarea name="notes" /></div>
          </StatefulForm>
        </div>
        <div className="card stack"><h3>One-time lesson / contract block</h3>
          <StatefulForm action={createBlockAction} className="form-grid" submitLabel="Create block">
            <input type="hidden" name="clubId" value={clubId} />
            <div className="field"><label>Date</label><input type="date" name="date" required defaultValue={date} /></div>
            <div className="field"><label>Court</label><select name="courtId">{courts.map((court) => <option key={court.id} value={court.id}>{court.name}</option>)}</select></div>
            <div className="field"><label>Start</label><input type="time" name="startTime" required /></div>
            <div className="field"><label>End</label><input type="time" name="endTime" required /></div>
            <div className="field"><label>Type</label><select name="blockType"><option value="lesson">Lesson</option><option value="contract">Contract</option><option value="maintenance">Maintenance</option><option value="closure">Closure</option><option value="other">Other</option></select></div>
            <div className="field"><label>Title</label><input name="title" required /></div>
            <div className="field full"><label>Notes</label><textarea name="notes" /></div>
          </StatefulForm>
        </div>
        <div className="card stack"><h3>Weekly recurring block</h3>
          <StatefulForm action={createRecurringBlockAction} className="form-grid" submitLabel="Create recurring series">
            <input type="hidden" name="clubId" value={clubId} />
            <div className="field"><label>First date</label><input type="date" name="date" required defaultValue={date} /></div>
            <div className="field"><label>Court</label><select name="courtId">{courts.map((court) => <option key={court.id} value={court.id}>{court.name}</option>)}</select></div>
            <div className="field"><label>Start</label><input type="time" name="startTime" required /></div>
            <div className="field"><label>End</label><input type="time" name="endTime" required /></div>
            <div className="field"><label>Occurrences</label><input type="number" min="1" max="104" name="occurrences" defaultValue={8} /></div>
            <div className="field"><label>Type</label><select name="blockType"><option value="lesson">Lesson</option><option value="contract">Contract</option><option value="maintenance">Maintenance</option><option value="other">Other</option></select></div>
            <div className="field"><label>Title</label><input name="title" required /></div>
            <div className="field full"><label>Notes</label><textarea name="notes" /></div>
          </StatefulForm>
          <p className="small muted">All affected dates are inserted in one transaction. If any occurrence conflicts, the series is not created. Individual occurrences can then be cancelled or moved as exceptions.</p>
        </div>
        </div>
      </section>
    </div>
  );
}
