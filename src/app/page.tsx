import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { BallMark, CourtMark } from "@/components/BrandLogo";

function FeatureIcon({ children }: { children: React.ReactNode }) {
  return <div className="feature-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg></div>;
}

export default async function Home() {
  const user = await getCurrentUser();
  return (
    <main className="platform-shell">
      <nav className="platform-nav">
        <Link href="/" className="logo-lockup"><BallMark size={30} /> Courtier</Link>
        <div className="nav-links">
          <a href="#product">Product</a>
          <a href="#how">How it works</a>
          <a href="#demo">Demo</a>
          {user ? <Link className="button small" href="/dashboard">Dashboard</Link> : <Link className="button small" href="/signin">Sign in</Link>}
        </div>
      </nav>

      <section className="container hero-platform">
        <div className="stack">
          <span className="eyebrow rise">For independent tennis clubs</span>
          <h1 className="rise rise-1">The club that runs itself <em>beautifully.</em></h1>
          <p className="lede rise rise-2">
            Courtier gives your club a website worth belonging to — conflict-safe court reservations,
            guest booking, payments, and a pickup pro shop, all in one calm system your front desk will actually love.
          </p>
          <div className="hero-actions rise rise-3">
            <Link className="button" href="/signin">Start your club</Link>
            <Link className="button secondary" href="/clubs/demo-tennis">View the demo club</Link>
          </div>
          <div className="stat-strip rise rise-4" style={{ marginTop: 34 }}>
            <div className="stat"><strong>5 min</strong><span>from sign-up to a published, branded club site</span></div>
            <div className="stat"><strong>1</strong><span>shared inventory for phone, walk-in, and online bookings</span></div>
            <div className="stat"><strong>0</strong><span>double-bookings — enforced at the database, not the honor system</span></div>
          </div>
        </div>
        <div className="court-art rise rise-2">
          <CourtMark className="court-lines-art" />
          <div className="court-ball"><BallMark size={120} /></div>
          <div className="court-art-caption">
            <div className="serif">Every court, every hour, one source of truth.</div>
            <div className="num">est. your club</div>
          </div>
        </div>
      </section>

      <section className="section-band tint" id="product">
        <div className="container stack" style={{ gap: 34 }}>
          <div className="stack" style={{ maxWidth: 640 }}>
            <span className="eyebrow">The whole operation</span>
            <h2>Small staff. Big club energy.</h2>
            <p className="lede">Everything an independent club needs to look established and run smoothly — without hiring an operations team.</p>
          </div>
          <div className="grid four">
            <div className="feature-card">
              <FeatureIcon><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M3 9h18M8 4v16" /></FeatureIcon>
              <h4>A website worth belonging to</h4>
              <p className="muted small">Guided onboarding, elegant presets, programs, announcements, hours, and posts — published when you say so.</p>
            </div>
            <div className="feature-card">
              <FeatureIcon><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M3 10h18M8 4v3M16 4v3M7 14h4M7 17h7" /></FeatureIcon>
              <h4>Front-desk calendar</h4>
              <p className="muted small">Every court in a column. Phone bookings, walk-ins, weekly contracts, and lesson blocks in one view.</p>
            </div>
            <div className="feature-card">
              <FeatureIcon><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" /></FeatureIcon>
              <h4>Guest booking that just works</h4>
              <p className="muted small">Players see real availability and full pricing before they book. Short holds, hosted card payments, or pay at the club.</p>
            </div>
            <div className="feature-card">
              <FeatureIcon><path d="M6 7h12l1 13H5L6 7Z" /><path d="M9 7a3 3 0 0 1 6 0" /></FeatureIcon>
              <h4>Pickup pro shop</h4>
              <p className="muted small">Sell grips, balls, and merch for front-desk pickup. Inventory-safe checkout, no shipping complexity.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section-band" id="how">
        <div className="container grid two" style={{ alignItems: "start", gap: 48 }}>
          <div className="stack" style={{ position: "sticky", top: 32 }}>
            <span className="eyebrow">How it works</span>
            <h2>Live before your next open court.</h2>
            <p className="lede">No designers, no developers, no plugins. Answer a few questions and your club is ready for members.</p>
            <div className="hero-actions"><Link className="button accent" href="/signin">Begin onboarding</Link></div>
          </div>
          <div className="card" style={{ padding: "10px 26px" }}>
            <div className="step-row"><div className="step-num">1</div><div><h4>Tell us about the club</h4><p className="muted small">Identity, location, timezone, and hours. Five courts or fifteen — the shape of the club is data, not code.</p></div></div>
            <div className="step-row"><div className="step-num">2</div><div><h4>Make it yours</h4><p className="muted small">Logo, photos, brand colors, and a visual preset. Preview exactly what members will see, draft stays private.</p></div></div>
            <div className="step-row"><div className="step-num">3</div><div><h4>Add courts, rates, and programs</h4><p className="muted small">Time-of-day pricing, seasonal adult and junior programs, coaches, and staff contacts.</p></div></div>
            <div className="step-row"><div className="step-num">4</div><div><h4>Publish and open the doors</h4><p className="muted small">Your site goes live, players book online, and the front desk works from one shared calendar.</p></div></div>
          </div>
        </div>
      </section>

      <section className="section-band tint" id="demo">
        <div className="container">
          <div className="card spread" style={{ padding: 34 }}>
            <div className="stack" style={{ maxWidth: 560 }}>
              <span className="demo-label">Fictional demo data</span>
              <h2 style={{ fontSize: "clamp(26px, 3vw, 38px)" }}>Walk through Demo Tennis Club.</h2>
              <p className="muted">A five-court indoor club with time-of-day pricing, seasonal programs, a closure notice, and a pickup shop — exactly what your members would see.</p>
            </div>
            <div className="row">
              <Link className="button secondary" href="/clubs/riverside-racquet">Second tenant</Link>
              <Link className="button" href="/clubs/demo-tennis">Open the demo site</Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="platform-footer">
        <div className="container spread">
          <Link href="/" className="logo-lockup" style={{ fontSize: 18 }}><BallMark size={22} /> Courtier</Link>
          <p className="small">The operating system for independent tennis clubs · demo content is fictional</p>
        </div>
      </footer>
    </main>
  );
}
