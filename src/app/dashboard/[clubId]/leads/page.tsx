import { notFound } from "next/navigation";
import { requireClubPermission, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { listTourLeads } from "@/lib/services/tour-leads";
import { listStaffMembers } from "@/lib/services/operations";
import { saveTourLeadDisposition } from "@/server/actions/tour-leads";

export const dynamic = "force-dynamic";

const WINDOW_LABELS: Record<string, string> = {
  weekday_morning: "Weekday mornings",
  weekday_midday: "Weekday midday",
  weekday_evening: "Weekday evenings",
  weekend: "Weekends"
};
const STATUS_LABELS: Record<string, string> = {
  new: "New", contacted: "Contacted", tour_scheduled: "Tour scheduled", completed: "Completed", closed: "Closed"
};

export default async function LeadsPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "content:edit");
  const club = await getClubById(clubId);
  if (!club) notFound();
  const [leads, staff] = await Promise.all([listTourLeads(clubId), listStaffMembers(clubId, true)]);
  const open = leads.filter((l) => l.status === "new" || l.status === "contacted").length;
  return (
    <div className="stack">
      <div className="page-title">
        <span className="eyebrow">Membership pipeline</span>
        <h1>Tour requests</h1>
        <p className="lede">
          Every tour request from the website lands here. Assign an owner, log the disposition and next action —
          nothing is ever confirmed to the household until staff write back personally. {open} open.
        </p>
      </div>
      {leads.length === 0 ? (
        <div className="card"><p className="muted">No tour requests yet. They appear here as soon as the first household writes in from the membership page.</p></div>
      ) : (
        leads.map((lead) => (
          <div className="card" key={String(lead.id)}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 18, justifyContent: "space-between" }}>
              <div style={{ minWidth: 240, flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <strong style={{ fontSize: 17 }}>{String(lead.name)}</strong>
                  <span className={`pill ${lead.status === "new" ? "yellow" : ""}`}>{STATUS_LABELS[String(lead.status)] || String(lead.status)}</span>
                </div>
                <div className="small muted" style={{ marginTop: 4 }}>
                  {String(lead.email)}{lead.phone ? ` · ${String(lead.phone)}` : ""} · prefers {String(lead.preferred_reply)}
                </div>
                <div className="small" style={{ marginTop: 8 }}>
                  {(lead.preferred_windows as string[]).length ? <>Windows: {(lead.preferred_windows as string[]).map((w) => WINDOW_LABELS[w] || w).join(", ")}</> : "No window preference"}
                </div>
                {(lead.household_interest as string[]).length ? (
                  <div className="small muted">Interested in: {(lead.household_interest as string[]).join(", ")}</div>
                ) : null}
                {lead.notes ? <p className="small" style={{ marginTop: 8, fontStyle: "italic" }}>“{String(lead.notes)}”</p> : null}
                <div className="small muted" style={{ marginTop: 8 }}>{new Date(String(lead.created_at)).toLocaleString()}</div>
              </div>
              <form action={saveTourLeadDisposition} style={{ minWidth: 260, flex: 1, display: "grid", gap: 8 }}>
                <input type="hidden" name="clubId" value={clubId} />
                <input type="hidden" name="leadId" value={String(lead.id)} />
                <div style={{ display: "flex", gap: 8 }}>
                  <label className="small" style={{ flex: 1 }}>Status
                    <select name="status" defaultValue={String(lead.status)} style={{ width: "100%" }}>
                      {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label className="small" style={{ flex: 1 }}>Owner
                    <select name="ownerStaffId" defaultValue={lead.owner_staff_id ? String(lead.owner_staff_id) : ""} style={{ width: "100%" }}>
                      <option value="">Unassigned</option>
                      {staff.map((s) => <option key={String(s.id)} value={String(s.id)}>{String(s.name)}</option>)}
                    </select>
                  </label>
                </div>
                <label className="small">Disposition
                  <input name="disposition" defaultValue={String(lead.disposition || "")} placeholder="e.g. Replied by email, sent rates sheet" />
                </label>
                <label className="small">Next action
                  <input name="nextAction" defaultValue={String(lead.next_action || "")} placeholder="e.g. Call Tuesday to confirm Saturday window" />
                </label>
                <div><button className="button small" type="submit">Save</button></div>
              </form>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
