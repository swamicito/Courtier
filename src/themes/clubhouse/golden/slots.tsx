// Server-rendered slot content for the golden Clubhouse theme — real platform
// data only. Modules not yet built for membership clubs render honest
// placeholder panels rather than sample data, per the integration handoff.
import type { loadSiteData } from "@/lib/services/public-site";
import { minutesToTime12 } from "@/lib/time";

type SiteData = Awaited<ReturnType<typeof loadSiteData>>;
type HoursRow = { weekday?: number; open_minutes?: number | null; close_minutes?: number | null; closed?: boolean };

function hourRows(data: SiteData): HoursRow[] {
  return (data.hours || []) as unknown as HoursRow[];
}

export function TodayPanel({ data, timezone }: { data: SiteData; timezone: string }) {
  const weekday = Number(new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "short" }).format(new Date()).replace(/[^0-9]/g, "")) || null;
  const rows = hourRows(data);
  // operating_hours.weekday: 0=Sunday..6=Saturday per seed ordering
  const dayIdx = new Date().getDay();
  const today = rows.find((r) => r.weekday === dayIdx) || rows[dayIdx];
  const open = today?.open_minutes != null ? minutesToTime12(today.open_minutes) : null;
  const close = today?.close_minutes != null ? minutesToTime12(today.close_minutes) : null;
  void weekday;
  return (
    <div style={{ padding: "28px 0" }}>
      <h2 style={{ margin: "0 0 10px" }}>Today at the club</h2>
      {open && close ? (
        <p style={{ margin: 0, fontSize: 17 }}>Open {open} – {close}. Courts, pool and studio run on today&apos;s club schedule — check with the front desk for same-day availability.</p>
      ) : (
        <p style={{ margin: 0, fontSize: 17 }}>Hours vary by area — check with the front desk for today&apos;s availability.</p>
      )}
    </div>
  );
}

export function SchedulePanel({ data }: { data: SiteData }) {
  const programs = data.programs.filter((p) => p.status === "published" || p.status == null);
  if (programs.length === 0) {
    return <p style={{ padding: "30px 0", fontSize: 17 }}>The season&apos;s schedule is being finalized — contact the club for current class times.</p>;
  }
  return (
    <div style={{ padding: "24px 0" }}>
      <h2 style={{ margin: "0 0 16px" }}>Programs &amp; schedule</h2>
      <div style={{ display: "grid", gap: 14 }}>
        {programs.map((p) => (
          <div key={p.id} style={{ borderBottom: "1px solid rgba(16,61,50,0.15)", paddingBottom: 12 }}>
            <strong>{p.title}</strong>
            <div style={{ fontSize: 14.5, opacity: 0.75 }}>
              {[p.schedule_text, p.level, p.audience].filter(Boolean).join(" · ")}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MembersPanel() {
  return (
    <div style={{ padding: "30px 0", maxWidth: 560 }}>
      <h2 style={{ margin: "0 0 10px" }}>Member entry</h2>
      <p style={{ fontSize: 17, lineHeight: 1.6 }}>
        Household itineraries, enrollment status, court reservations and pro-shop orders will live behind member sign-in.
        The member wing opens when the club approves household imports.
      </p>
      <p style={{ fontSize: 15, opacity: 0.75 }}>
        Members sign in through the club&apos;s portal link. Questions — call the front desk.
      </p>
    </div>
  );
}
