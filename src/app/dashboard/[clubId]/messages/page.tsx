import { notFound } from "next/navigation";
import { requireClubPermission, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { listContactMessages } from "@/lib/services/contact-messages";
import { updateContactMessageStatus } from "@/server/actions/contact";

export const dynamic = "force-dynamic";

export default async function MessagesPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "reservations:manage");
  const club = await getClubById(clubId);
  if (!club) notFound();
  const messages = await listContactMessages(clubId);
  const fresh = messages.filter((m) => m.status === "new").length;
  return (
    <div className="stack">
      <div className="page-title">
        <span className="eyebrow">Front desk inbox</span>
        <h1>Contact messages</h1>
        <p className="lede">
          Everything sent through the website contact form — one place, nothing lost in email.
          {fresh ? ` ${fresh} new.` : ""}
        </p>
      </div>
      {messages.length === 0 ? (
        <div className="card"><p className="muted">No messages yet. When someone writes in from the contact page, it appears here.</p></div>
      ) : (
        messages.map((m) => (
          <div className="card" key={String(m.id)} style={m.status === "new" ? { borderLeft: "3px solid #d8e94e" } : undefined}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 14, justifyContent: "space-between" }}>
              <div style={{ minWidth: 240, flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <strong style={{ fontSize: 16 }}>{String(m.subject || "Message")}</strong>
                  {m.status === "new" ? <span className="pill yellow">new</span> : null}
                </div>
                <div className="small muted" style={{ marginTop: 3 }}>
                  {String(m.name)} · {String(m.email)}{m.phone ? ` · ${String(m.phone)}` : ""}
                </div>
                <p style={{ margin: "10px 0 4px", fontSize: 14.5, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{String(m.message)}</p>
                <div className="small muted">{new Date(String(m.created_at)).toLocaleString()}</div>
              </div>
              <form action={updateContactMessageStatus} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <input type="hidden" name="clubId" value={clubId} />
                <input type="hidden" name="messageId" value={String(m.id)} />
                <select name="status" defaultValue={String(m.status)}>
                  <option value="new">New</option>
                  <option value="read">Read</option>
                  <option value="replied">Replied</option>
                  <option value="archived">Archived</option>
                </select>
                <button className="button small" type="submit">Save</button>
              </form>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
