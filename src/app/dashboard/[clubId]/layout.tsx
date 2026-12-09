import Link from "next/link";
import { notFound } from "next/navigation";
import { getMembership, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { signOut } from "@/server/actions/auth";

export default async function ClubDashboardLayout({ children, params }: { children: React.ReactNode; params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const user = await requireUser();
  const membership = await getMembership(user.id, clubId);
  if (!membership) notFound();
  const club = await getClubById(clubId);
  if (!club) notFound();
  const items = [
    ["Overview", `/dashboard/${clubId}`],
    ["Site builder", `/dashboard/${clubId}/site`],
    ["Content", `/dashboard/${clubId}/content`],
    ["Calendar", `/dashboard/${clubId}/calendar`],
    ["Payments", `/dashboard/${clubId}/payments`],
    ["Pro shop", `/dashboard/${clubId}/shop`],
    ["Settings", `/dashboard/${clubId}/settings`],
    ["Preview", `/dashboard/${clubId}/preview`]
  ];
  return (
    <div className="dashboard-layout">
      <aside className="sidebar">
        <Link href="/dashboard" className="logo-lockup" style={{ color: "white" }}><span className="logo-ball" /> Courtier</Link>
        <div className="club-name">{club.name}</div>
        <div className="pill yellow" style={{ marginBottom: 16 }}>{membership.role.replace("_", " ")}</div>
        <nav className="stack" style={{ gap: 2 }}>
          {items.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
        </nav>
        <div style={{ marginTop: 28 }}>
          <Link href={`/clubs/${club.slug}`} target="_blank">Public site ↗</Link>
          <form action={signOut} style={{ marginTop: 12 }}><button className="button secondary small" type="submit">Sign out</button></form>
        </div>
      </aside>
      <main className="dashboard-main">{children}</main>
    </div>
  );
}
