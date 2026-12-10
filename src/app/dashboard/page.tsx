import Link from "next/link";
import { membershipsForUser, requireUser } from "@/lib/auth";
import { signOut } from "@/server/actions/auth";
import { BallMark } from "@/components/BrandLogo";

export default async function Dashboard() {
  const user = await requireUser();
  const memberships = await membershipsForUser(user.id);
  return (
    <main className="platform-shell" style={{ minHeight: "100vh" }}>
      <nav className="platform-nav">
        <Link href="/" className="logo-lockup"><BallMark size={28} /> Courtier</Link>
        <div className="nav-links">
          <span className="muted small">{user.email}</span>
          <form action={signOut}><button className="button secondary small" type="submit">Sign out</button></form>
        </div>
      </nav>
      <section className="container stack" style={{ padding: "46px 0 80px" }}>
        <div className="spread">
          <div>
            <span className="eyebrow">Clubs</span>
            <h1>Your clubs</h1>
          </div>
          <Link className="button" href="/onboarding/new">Create a club</Link>
        </div>
        {memberships.length === 0 ? (
          <div className="card stack">
            <h3>No clubs yet</h3>
            <p className="muted">Start guided onboarding to create identity, branding, courts, rates, programs, and publish your first site.</p>
            <Link className="button" href="/onboarding/new">Start onboarding</Link>
          </div>
        ) : (
          <div className="grid three">
            {memberships.map((membership) => (
              <Link key={membership.club_id} href={`/dashboard/${membership.club_id}`} className="card stack" style={{ textDecoration: "none" }}>
                <span className="pill green">{membership.role.replace("_", " ")}</span>
                <h3>{membership.club_name}</h3>
                <p className="muted small">/clubs/{membership.slug}</p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
