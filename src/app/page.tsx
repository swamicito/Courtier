import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";

export default async function Home() {
  const user = await getCurrentUser();
  return (
    <main className="platform-shell">
      <nav className="platform-nav">
        <Link href="/" className="logo-lockup"><span className="logo-ball" /> Courtier</Link>
        <div className="nav-links">
          <a href="#product">Product</a>
          <a href="#demo">Demo</a>
          {user ? <Link className="button small" href="/dashboard">Dashboard</Link> : <Link className="button small" href="/signin">Sign in</Link>}
        </div>
      </nav>
      <section className="container hero-platform">
        <div className="stack">
          <span className="eyebrow">Independent tennis clubs</span>
          <h1>Your club website, courts, and shop in one calm system.</h1>
          <p className="lede">
            Courtier gives small tennis clubs a branded public site, conflict-safe court reservations,
            guest booking, payment tracking, and a pickup-only pro shop — without a large staff or custom code.
          </p>
          <div className="hero-actions">
            <Link className="button" href="/signin">Start onboarding</Link>
            <Link className="button secondary" href="/clubs/demo-tennis">View demo club</Link>
          </div>
        </div>
        <div className="card stack" id="product">
          <span className="demo-label">Demo product preview</span>
          <h2>Built for phone calls, walk-ins, contracts, and online players.</h2>
          <p className="muted">
            One shared inventory protects staff reservations, recurring lessons, contracts, online holds,
            and confirmed guest bookings at the database level.
          </p>
          <div className="grid two">
            <div className="card flat"><h4>Publishable sites</h4><p className="muted small">Guided onboarding, presets, posts, programs, hours, and announcements.</p></div>
            <div className="card flat"><h4>Front desk calendar</h4><p className="muted small">Court columns, recurring blocks, reschedule, cancellation, and payment state.</p></div>
            <div className="card flat"><h4>Guest booking</h4><p className="muted small">Real-time availability, transparent pricing, short holds, and hosted payment support.</p></div>
            <div className="card flat"><h4>Pickup pro shop</h4><p className="muted small">Inventory-safe orders and staff fulfillment states after checkout.</p></div>
          </div>
        </div>
      </section>
      <section className="container" id="demo" style={{ paddingBottom: 70 }}>
        <div className="card spread">
          <div>
            <span className="demo-label">Fictional demo data</span>
            <h3>Demo Tennis Club is ready for evaluation.</h3>
            <p className="muted">A five-court indoor club with time-of-day pricing, programs, updates, a closure notice, and a pickup shop.</p>
          </div>
          <div className="row">
            <Link className="button secondary" href="/clubs/riverside-racquet">Second tenant</Link>
            <Link className="button" href="/clubs/demo-tennis">Open demo site</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
