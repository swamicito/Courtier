import Link from "next/link";
import type { loadSiteData } from "@/lib/services/public-site";
import { minutesToTime12 } from "@/lib/time";
import { ClubhouseShell, type ClubhouseProps } from "./ClubhouseShell";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function ClubhouseHomePage({ club, content, data, preview = false }: ClubhouseProps & { data: Awaited<ReturnType<typeof loadSiteData>> }) {
  const base = preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`;
  const todayIdx = new Date().getDay();
  const todayHours = data.hours.find((h) => h.weekday === todayIdx);
  const programs = (data.programs || []).slice(0, 4) as Array<{ id: string; title: string; audience: string; description: string | null; coach_name: string | null; schedule_text: string | null; tuition_cents: number | null; currency: string | null }>;
  return (
    <ClubhouseShell club={club} content={content} preview={preview}>
      <section className="ch-hero">
        <div className="ch-hero-inner">
          <span className="ch-eyebrow">{club.city ? `${club.city}, Virginia` : ""} · A private family club</span>
          <h1>Five indoor courts.<br /><em>One family club.</em></h1>
          <p className="ch-lede">
            Tennis, squash, fitness, aquatics, and a table worth staying for —
            a private club woven into family life, minutes from home.
          </p>
          <div className="ch-hero-ctas">
            <Link className="ch-button ch-button-lg" href={`${base}/programs?department=tennis&audience=junior`}>Find junior tennis</Link>
            <Link className="ch-button ch-button-lg ch-button-clay" href={`${base}/membership`}>Plan a tour</Link>
            <Link className="ch-button ch-button-lg ch-button-ghost" href={`${base}/members`}>Member entry</Link>
          </div>
        </div>
      </section>

      <section className="ch-section ch-hours-band">
        <div className="ch-section-head">
          <span className="ch-eyebrow">Today at the club</span>
          <h2>Open hours.</h2>
        </div>
        <div className="ch-hours-grid">
          <div className="ch-hour-card ch-hour-feature">
            <span className="ch-hour-dept">Club today</span>
            <strong>{todayHours && !todayHours.closed ? `${minutesToTime12(todayHours.open_minutes)} – ${minutesToTime12(todayHours.close_minutes)}` : "Closed today"}</strong>
            <span className="ch-hour-note">{DAY_NAMES[todayIdx]}</span>
          </div>
          {[
            ["Tennis courts", "Bookable by members — no court fees"],
            ["Salt-water pool", "Lap lanes & family swim"],
            ["Fitness floor", "Cardio, strength, group classes"],
            ["Serve Bistro", "Lunch, dinner, wine bar"]
          ].map(([dept, note]) => (
            <div className="ch-hour-card" key={dept}>
              <span className="ch-hour-dept">{dept}</span>
              <span className="ch-hour-note">{note}</span>
            </div>
          ))}
        </div>
      </section>

      {programs.length ? (
        <section className="ch-section">
          <div className="ch-section-head">
            <span className="ch-eyebrow">Now enrolling</span>
            <h2>Programs in season.</h2>
            <Link className="ch-button ch-button-ghost" href={`${base}/programs`}>Browse all programs</Link>
          </div>
          <div className="ch-program-grid">
            {programs.map((p) => (
              <Link href={`${base}/programs`} className="ch-program-card" key={p.id}>
                <span className="ch-program-audience">{p.audience === "junior" ? "Junior" : "Adult"}</span>
                <strong>{p.title}</strong>
                {p.schedule_text ? <span className="ch-program-meta">{p.schedule_text}{p.coach_name ? ` · ${p.coach_name}` : ""}</span> : null}
                {p.description ? <p className="ch-clamp">{p.description}</p> : null}
                {p.tuition_cents != null ? <span className="ch-program-price">from ${Math.round(p.tuition_cents / 100)}</span> : null}
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="ch-section ch-pine-band">
        <div className="ch-section-head">
          <span className="ch-eyebrow ch-eyebrow-brass">Membership</span>
          <h2>One club, every generation.</h2>
        </div>
        <div className="ch-tier-grid">
          {[
            ["Gold", "Tennis & squash, no court fees — the full club."],
            ["Squash / Fitness", "Six international squash courts plus the fitness floor."],
            ["Fitness", "Gym, salt-water pool, and group exercise."]
          ].map(([tier, desc]) => (
            <div className="ch-tier-card" key={tier}>
              <strong>{tier}</strong>
              <p>{desc}</p>
            </div>
          ))}
        </div>
        <div style={{ textAlign: "center", marginTop: 34 }}>
          <Link className="ch-button ch-button-lg ch-button-brass" href={`${base}/membership`}>Compare memberships</Link>
        </div>
      </section>

      <section className="ch-section ch-visit-strip">
        <div>
          <span className="ch-eyebrow">Serve Bistro · wine bar</span>
          <h2>Stay for dinner.</h2>
          <p className="ch-lede">A full-service restaurant inside the club — lunch, dinner, happy hour, and the table where matches get re-played.</p>
        </div>
        <Link className="ch-button ch-button-lg ch-button-clay" href={`${base}/visit`}>Plan your visit</Link>
      </section>
    </ClubhouseShell>
  );
}
