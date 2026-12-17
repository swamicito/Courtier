import Link from "next/link";
import { membershipsForUser, requireUser } from "@/lib/auth";
import { signOut } from "@/server/actions/auth";
import { BallMark } from "@/components/BrandLogo";

export default async function Dashboard() {
  const user = await requireUser();
  const memberships = await membershipsForUser(user.id);
  return (
    <main className="platform-shell dashboard-home">
      <nav className="platform-nav">
        <Link href="/" className="logo-lockup"><BallMark size={28} /> Courtier</Link>
        <div className="nav-links">
          <span className="muted small">{user.email}</span>
          <form action={signOut}><button className="button secondary small" type="submit">Sign out</button></form>
        </div>
      </nav>
      <section className="container stack dashboard-home-body">
        <div className="dashboard-home-hero">
          <div>
            <span className="eyebrow">Club portfolio</span>
            <h1>Choose a command center.</h1>
            <p className="lede">Each club gets its own branded website, operating dashboard, booking inventory, waivers, payments, leads, and shop.</p>
          </div>
          <Link className="button accent" href="/onboarding/new">Create a club</Link>
        </div>
        {memberships.length === 0 ? (
          <div className="card stack">
            <h3>No clubs yet</h3>
            <p className="muted">Start guided onboarding to create identity, branding, courts, rates, programs, and publish your first site.</p>
            <Link className="button" href="/onboarding/new">Start onboarding</Link>
          </div>
        ) : (
          <div className="grid three dashboard-club-grid">
            {memberships.map((membership) => (
              <Link key={membership.club_id} href={`/dashboard/${membership.club_id}`} className="club-card">
                <span className="pill green">{membership.role.replace("_", " ")}</span>
                <h3>{membership.club_name}</h3>
                <p>/clubs/{membership.slug}</p>
                <span className="club-card-cta">Open dashboard →</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
