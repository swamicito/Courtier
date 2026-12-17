import Link from "next/link";
import { notFound } from "next/navigation";
import { getMembership, requireUser, roleCan } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { signOut } from "@/server/actions/auth";
import { BallMark } from "@/components/BrandLogo";
import { SidebarNav } from "@/components/SidebarNav";

export default async function ClubDashboardLayout({ children, params }: { children: React.ReactNode; params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const user = await requireUser();
  const membership = await getMembership(user.id, clubId);
  if (!membership) notFound();
  const club = await getClubById(clubId);
  if (!club) notFound();
  const items: Array<[string, string]> = [
    ["Overview", `/dashboard/${clubId}`],
    ["Site builder", `/dashboard/${clubId}/site`],
    ["Content", `/dashboard/${clubId}/content`],
    ["Leads", `/dashboard/${clubId}/leads`],
    ["Messages", `/dashboard/${clubId}/messages`],
    ["Calendar", `/dashboard/${clubId}/calendar`],
    ["Waivers", `/dashboard/${clubId}/waivers`],
    ["Payments", `/dashboard/${clubId}/payments`],
    ["Pro shop", `/dashboard/${clubId}/shop`],
    ["Settings", `/dashboard/${clubId}/settings`],
    ["Preview", `/dashboard/${clubId}/preview`]
  ];
  if (roleCan(membership.role, "analytics:view")) items.splice(4, 0, ["Analytics", `/dashboard/${clubId}/analytics`]);
  return (
    <div className="dashboard-layout">
      <aside className="sidebar">
        <Link href="/dashboard" className="logo-lockup"><BallMark size={26} /> Courtier</Link>
        <div className="club-name">{club.name}</div>
        <div className="role-row"><span className="pill yellow">{membership.role.replace("_", " ")}</span></div>
        <SidebarNav items={items} />
        <div className="sidebar-foot">
          <Link className="sidebar-external" href={`/present/${clubId}`} target="_blank">Open presentation ↗</Link>
          <Link className="sidebar-external" href={`/clubs/${club.slug}`} target="_blank">View public site ↗</Link>
          <form action={signOut}><button className="button small" type="submit" style={{ background: "rgba(255,255,255,0.1)", boxShadow: "none", border: "1px solid rgba(255,255,255,0.16)" }}>Sign out</button></form>
        </div>
      </aside>
      <main className="dashboard-main">{children}</main>
    </div>
  );
}
