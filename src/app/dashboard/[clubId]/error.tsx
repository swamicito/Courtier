"use client";

import Link from "next/link";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card stack" style={{ maxWidth: 680, margin: "60px auto" }}>
      <span className="eyebrow">Access restricted</span>
      <h1 style={{ fontSize: 38 }}>You do not have permission to use this club area.</h1>
      <p className="muted">Ask an owner to update your club membership role, or switch to a club where you have the required responsibility.</p>
      <div className="row">
        <button className="button secondary" type="button" onClick={reset}>Try again</button>
        <Link className="button ghost" href="/dashboard">Back to clubs</Link>
      </div>
    </div>
  );
}
