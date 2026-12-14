import { requireClubPermission, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { listWaivers, countWaivers } from "@/lib/services/waivers";
import { notFound } from "next/navigation";

export default async function WaiversPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "reservations:manage");
  const club = await getClubById(clubId);
  if (!club) notFound();
  const [waivers, total] = await Promise.all([listWaivers(clubId), countWaivers(clubId)]);
  return (
    <div className="stack">
      <div className="page-title">
        <span className="eyebrow">Liability protection</span>
        <h1>Signed waivers</h1>
        <p className="lede">
          Every online court booking requires a drawn signature before the court can be held.
          Each record stores the exact waiver text version, timestamp, and signer details —
          the evidence you need if a liability question ever arises. {total} on file.
        </p>
      </div>
      {waivers.length === 0 ? (
        <div className="card"><p className="muted">No waivers signed yet. They appear here automatically as members book courts online.</p></div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid rgba(23,33,27,0.12)" }}>
                <th style={{ padding: "10px 14px" }}>Signer</th>
                <th style={{ padding: "10px 14px" }}>Signed</th>
                <th style={{ padding: "10px 14px" }}>Waiver version</th>
                <th style={{ padding: "10px 14px" }}>Signature</th>
              </tr>
            </thead>
            <tbody>
              {waivers.map((w) => (
                <tr key={w.id} style={{ borderBottom: "1px solid rgba(23,33,27,0.07)" }}>
                  <td style={{ padding: "10px 14px" }}>
                    <strong>{w.signer_name}</strong>
                    <div className="small muted">{w.signer_email}</div>
                  </td>
                  <td style={{ padding: "10px 14px" }} className="small">
                    {new Date(w.signed_at).toLocaleString()}
                    {w.hold_id ? <div className="muted">linked to booking</div> : <div className="muted">hold expired</div>}
                  </td>
                  <td style={{ padding: "10px 14px" }} className="small muted">{w.waiver_hash}</td>
                  <td style={{ padding: "10px 14px" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={w.signature_image} alt={`Signature of ${w.signer_name}`} style={{ height: 34, background: "#fff", borderRadius: 4, border: "1px solid rgba(23,33,27,0.12)" }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="small muted">
        Have your attorney review the waiver text for your state. The club-specific text can be customized —
        every signature permanently stores the exact wording the signer agreed to.
      </p>
    </div>
  );
}
