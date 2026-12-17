import Link from "next/link";
import { redirect } from "next/navigation";
import { authProvider, getCurrentUser } from "@/lib/auth";
import { signInDemo } from "@/server/actions/auth";
import { BallMark } from "@/components/BrandLogo";

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");
  const requiresAccessCode = Boolean(process.env.DEMO_ACCESS_CODE);
  return (
    <main className="platform-shell">
      <nav className="platform-nav">
        <Link href="/" className="logo-lockup"><BallMark size={28} /> Courtier</Link>
      </nav>
      <section className="narrow" style={{ padding: "70px 0" }}>
        <div className="card stack">
          <span className="eyebrow">Demo authentication</span>
          <h1>Sign in to manage a club.</h1>
          <p className="lede">
            Local development uses a passwordless demo identity adapter. Production deployments are designed
            to plug in managed authentication and map provider subjects into the same membership model.
          </p>
          {error ? <div className="form-message error">{error}</div> : null}
          {authProvider() === "oidc" ? (
            <div className="stack">
              <p className="muted">Authentication is delegated to the configured managed OpenID Connect provider.</p>
              <a className="button" href="/api/auth/oidc/start">Continue with managed sign-in</a>
            </div>
          ) : (
          <form action={signInDemo} className="form-grid">
            <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" required defaultValue="owner@demotennis.example" /></div>
            <div className="field"><label htmlFor="fullName">Name</label><input id="fullName" name="fullName" defaultValue="Demo Owner" /></div>
            {requiresAccessCode ? <div className="field full"><label htmlFor="accessCode">Demo access code</label><input id="accessCode" name="accessCode" type="password" required autoComplete="off" /></div> : null}
            <div className="full row">
              <button className="button" type="submit">Continue</button>
              <span className="muted small">No password is used in the local demo adapter.</span>
            </div>
          </form>
          )}
          {authProvider() === "dev" && !requiresAccessCode ? (
          <div className="grid three">
            {[
              ["owner@demotennis.example", "Owner"],
              ["frontdesk@demotennis.example", "Front Desk"],
              ["editor@demotennis.example", "Content Editor"]
            ].map(([email, label]) => (
              <form key={email} action={signInDemo} className="card flat stack">
                <input type="hidden" name="email" value={email} />
                <input type="hidden" name="fullName" value={`Demo ${label}`} />
                <strong>{label}</strong><span className="muted small">{email}</span>
                <button className="button secondary small" type="submit">Use demo identity</button>
              </form>
            ))}
          </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
