// Server-rendered slot panels for Varsity — real platform data only.
import type { loadSiteData } from "@/lib/services/public-site";

type SiteData = Awaited<ReturnType<typeof loadSiteData>>;

export function UpcomingPanel({ data }: { data: SiteData }) {
  const programs = data.programs.filter((p) => p.status === "published" || p.status == null).slice(0, 6);
  if (programs.length === 0) {
    return <p style={{ padding: "18px 0" }}>The season&apos;s calendar is being finalized — call the front desk for this week&apos;s clinics and open play.</p>;
  }
  return (
    <div style={{ padding: "18px 0" }}>
      <h2 style={{ margin: "0 0 14px" }}>On the calendar</h2>
      <div style={{ display: "grid", gap: 12 }}>
        {programs.map((p) => (
          <div key={p.id} style={{ borderBottom: "1px solid rgba(255,255,255,0.14)", paddingBottom: 10 }}>
            <strong>{p.title}</strong>
            <div style={{ fontSize: 14, opacity: 0.78 }}>
              {[p.schedule_text, p.level, p.audience].filter(Boolean).join(" · ")}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AccountPanel() {
  return (
    <div style={{ padding: "26px 0", maxWidth: 560 }}>
      <h2 style={{ margin: "0 0 10px" }}>My activity</h2>
      <p style={{ fontSize: 16, lineHeight: 1.6 }}>
        Court reservations, program enrollment and pro-shop orders will appear here once member sign-in opens for the club.
        For now the front desk can confirm any booking by phone.
      </p>
    </div>
  );
}
