import Link from "next/link";
import type { loadSiteData } from "@/lib/services/public-site";
import { minutesToTime12 } from "@/lib/time";
import { ClubhouseShell, type ClubhouseProps } from "./ClubhouseShell";
import { TourLeadForm } from "./TourLeadForm";

type SiteData = Awaited<ReturnType<typeof loadSiteData>>;
type Program = SiteData["programs"][number];
type Props = ClubhouseProps & { data: SiteData; preview?: boolean };

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function money(cents: number | null) {
  if (cents == null) return null;
  return `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: cents % 100 ? 2 : 0 })}`;
}

function programDay(program: Program): string {
  const text = String(program.schedule_text || "");
  for (const day of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]) {
    if (text.toLowerCase().includes(day.toLowerCase()) || text.toLowerCase().includes(day.slice(0, 3).toLowerCase() + "s")) return day;
  }
  return "";
}

export function ClubhouseProgramsPage({ club, content, data, preview = false, filters }: Props & { filters: { audience?: string; day?: string; level?: string; status?: string } }) {
  const base = preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`;
  const all = data.programs as Program[];
  const levels = Array.from(new Set(all.map((p) => String(p.level || "")).filter(Boolean))).sort();
  const days = Array.from(new Set(all.map(programDay).filter(Boolean)));
  const statuses = Array.from(new Set(all.map((p) => String(p.registration_status || "")).filter(Boolean)));

  const filtered = all.filter((p) => {
    if (filters.audience && p.audience !== filters.audience) return false;
    if (filters.level && String(p.level) !== filters.level) return false;
    if (filters.status && String(p.registration_status) !== filters.status) return false;
    if (filters.day && programDay(p) !== filters.day) return false;
    return true;
  });

  return (
    <ClubhouseShell club={club} content={content} preview={preview}>
      <section className="ch-page-head">
        <span className="ch-eyebrow">Programs</span>
        <h1>The catalog.</h1>
        <p className="ch-lede">Every program currently in season. Placement is confirmed by the club — an inquiry is the first step, never a charge.</p>
      </section>

      <section className="ch-section" style={{ paddingTop: 0 }}>
        <form className="ch-filter-bar" method="get" action={`${base}/programs`}>
          {all.some((p) => p.audience) ? (
            <label>Who
              <select name="audience" defaultValue={filters.audience || ""}>
                <option value="">Everyone</option>
                <option value="junior">Junior</option>
                <option value="adult">Adult</option>
              </select>
            </label>
          ) : null}
          {days.length ? (
            <label>Day
              <select name="day" defaultValue={filters.day || ""}>
                <option value="">Any day</option>
                {days.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
          ) : null}
          {levels.length ? (
            <label>Level
              <select name="level" defaultValue={filters.level || ""}>
                <option value="">Any level</option>
                {levels.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </label>
          ) : null}
          {statuses.length ? (
            <label>Enrollment
              <select name="status" defaultValue={filters.status || ""}>
                <option value="">Any status</option>
                {statuses.map((s) => <option key={s} value={s}>{s === "inquiry" ? "Inquiry" : s}</option>)}
              </select>
            </label>
          ) : null}
          <button className="ch-button" type="submit">Apply</button>
          {(filters.audience || filters.day || filters.level || filters.status) ? (
            <Link className="ch-filter-clear" href={`${base}/programs`}>Clear</Link>
          ) : null}
        </form>

        {filtered.length ? (
          <div className="ch-catalog-grid">
            {filtered.map((p) => (
              <article className="ch-catalog-card" key={String(p.id)}>
                <div className="ch-catalog-top">
                  <span className="ch-program-audience">{p.audience === "junior" ? "Junior" : "Adult"}</span>
                  {p.level ? <span className="ch-catalog-level">{String(p.level)}</span> : null}
                </div>
                <h3>{String(p.title)}</h3>
                <dl className="ch-catalog-meta">
                  {p.schedule_text ? <div><dt>Schedule</dt><dd>{String(p.schedule_text)}</dd></div> : null}
                  {p.coach_name ? <div><dt>Coach</dt><dd>{String(p.coach_name)}</dd></div> : null}
                  {p.age_range ? <div><dt>Ages</dt><dd>{String(p.age_range)}</dd></div> : null}
                </dl>
                {p.description ? <p className="ch-catalog-desc">{String(p.description)}</p> : null}
                <div className="ch-catalog-foot">
                  {p.tuition_cents != null ? <strong className="ch-catalog-price">{money(Number(p.tuition_cents))}<span> season</span></strong> : <span className="ch-catalog-price ch-muted">Pricing on inquiry</span>}
                  <span className="ch-catalog-status">{String(p.registration_status) === "inquiry" ? "Inquiry — club confirms placement" : String(p.registration_status)}</span>
                </div>
                <Link className="ch-button ch-button-ghost" href={`${base}/programs/${p.id}`}>What happens next</Link>
              </article>
            ))}
          </div>
        ) : (
          <div className="ch-empty">
            <h3>Nothing matches those filters.</h3>
            <p>The season&rsquo;s catalog is small and curated — try widening a filter or two.</p>
          </div>
        )}
      </section>
    </ClubhouseShell>
  );
}

const TIERS = [
  {
    name: "Gold",
    tag: "The full club",
    features: ["Tennis & squash with no court fees", "Fitness floor and group exercise", "Salt-water pool", "Serve Bistro member pricing", "Playroom privileges"],
    featured: true
  },
  {
    name: "Squash / Fitness",
    tag: "Court and conditioning",
    features: ["Six international squash courts", "Fitness floor and group exercise", "Salt-water pool", "Serve Bistro member pricing"],
    featured: false
  },
  {
    name: "Fitness",
    tag: "The club without courts",
    features: ["Fitness floor and group exercise", "Salt-water pool", "Serve Bistro member pricing", "Does not include tennis court access"],
    featured: false
  }
];

export function ClubhouseMembershipPage({ club, content, preview = false }: Props) {
  const base = preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`;
  return (
    <ClubhouseShell club={club} content={content} preview={preview}>
      <section className="ch-page-head">
        <span className="ch-eyebrow">Membership</span>
        <h1>One club, <em>every generation.</em></h1>
        <p className="ch-lede">Three ways in. Every membership is a household membership — the club is built for families, not keycards.</p>
      </section>

      <section className="ch-section" style={{ paddingTop: 0 }}>
        <div className="ch-compare-grid">
          {TIERS.map((tier) => (
            <article className={`ch-compare-card${tier.featured ? " ch-compare-featured" : ""}`} key={tier.name}>
              {tier.featured ? <span className="ch-compare-badge">Most complete</span> : null}
              <h3>{tier.name}</h3>
              <span className="ch-compare-tag">{tier.tag}</span>
              <ul>
                {tier.features.map((f) => <li key={f}>{f}</li>)}
              </ul>
            </article>
          ))}
        </div>
        <div className="ch-tier-notes">
          <p><strong>Weekday memberships</strong> follow the same shape with access 9:00 am – 4:30 pm, Monday through Friday. <strong>Teen memberships</strong> are priced by age band. Rates, guest privileges and initiation details are reviewed in person — they change seasonally and we would rather tell you the truth than publish a stale number.</p>
        </div>
      </section>

      <section className="ch-section ch-tour-section" id="tour">
        <div className="ch-tour-grid">
          <div>
            <span className="ch-eyebrow">Plan a tour</span>
            <h2>Come see it <em>in person.</em></h2>
            <p className="ch-lede">Tell us when your household tends to be free and what you&rsquo;re curious about. Membership staff will reply within one business day using your preferred method — nothing is confirmed until a real person writes back.</p>
            <ul className="ch-tour-notes">
              <li>Tours run about 40 minutes, shoes-off-the-court welcome</li>
              <li>Bring the family — the playroom is part of the tour</li>
              <li>No obligation, no paperwork on the day</li>
            </ul>
          </div>
          <TourLeadForm slug={club.slug} base={base} />
        </div>
      </section>
    </ClubhouseShell>
  );
}

export function ClubhouseVisitPage({ club, content, preview = false }: Props) {
  const base = preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`;
  const address = [club.address_line1, club.city].filter(Boolean).join(", ");
  return (
    <ClubhouseShell club={club} content={content} preview={preview}>
      <section className="ch-page-head">
        <span className="ch-eyebrow">Visit</span>
        <h1>Minutes from home.</h1>
      </section>
      <section className="ch-section" style={{ paddingTop: 0 }}>
        <div className="ch-visit-grid">
          <article className="ch-visit-card">
            <h3>The club</h3>
            <p>{address}<br />{club.phone}{club.contact_email ? <><br />{club.contact_email}</> : null}</p>
            {address ? (
              <a className="ch-button ch-button-ghost" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer">Directions</a>
            ) : null}
          </article>
          <article className="ch-visit-card">
            <h3>Serve Bistro</h3>
            <p>A full-service restaurant and wine bar inside the club — lunch after morning clinics, dinner after evening matches, and the table where junior trophies end up.</p>
          </article>
          <article className="ch-visit-card">
            <h3>The playroom</h3>
            <p>Supervised childcare while you play. Socks required, reservations recommended at peak times, and please — no arrivals within fifteen minutes of closing.</p>
          </article>
          <article className="ch-visit-card">
            <h3>First time?</h3>
            <p>The front desk will walk you in. Court shoes on court surfaces, a towel from the fitness desk, and fifteen minutes early is on time.</p>
            <Link className="ch-button" href={`${base}/membership#tour`}>Plan a tour</Link>
          </article>
        </div>
      </section>
    </ClubhouseShell>
  );
}

export function ClubhouseSchedulePage({ club, content, data, preview = false }: Props) {
  const todayIdx = new Date().getDay();
  const orderedHours = [...data.hours].sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7));
  return (
    <ClubhouseShell club={club} content={content} preview={preview}>
      <section className="ch-page-head">
        <span className="ch-eyebrow">Schedule</span>
        <h1>The week at the club.</h1>
        <p className="ch-lede">Operating hours and standing program times. Class substitutions and holiday exceptions are posted at the club — this page reflects the standing week, not a live feed.</p>
      </section>
      <section className="ch-section" style={{ paddingTop: 0 }}>
        <div className="ch-schedule-cols">
          <div>
            <h2 className="ch-schedule-h">Hours by day</h2>
            <table className="ch-schedule-table">
              <tbody>
                {orderedHours.map((h) => (
                  <tr key={h.weekday} className={h.weekday === todayIdx ? "ch-schedule-today" : ""}>
                    <th>{DAY_NAMES[h.weekday]}{h.weekday === todayIdx ? <span className="ch-today-pill">today</span> : null}</th>
                    <td>{h.closed ? "Closed" : `${minutesToTime12(h.open_minutes)} – ${minutesToTime12(h.close_minutes)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="ch-schedule-note">Lap lane availability is posted poolside and differs from class start times. Holiday hours appear at the club and in member notices.</p>
          </div>
          <div>
            <h2 className="ch-schedule-h">Standing programs</h2>
            <ul className="ch-schedule-programs">
              {(data.programs as Program[]).map((p) => (
                <li key={String(p.id)}>
                  <strong>{String(p.title)}</strong>
                  <span>{String(p.schedule_text || "Schedule on inquiry")}{p.coach_name ? ` · ${String(p.coach_name)}` : ""}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </ClubhouseShell>
  );
}

export function ClubhouseJuniorsPage({ club, content, data, preview = false }: Props) {
  const base = preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`;
  const juniors = (data.programs as Program[]).filter((p) => p.audience === "junior");
  return (
    <ClubhouseShell club={club} content={content} preview={preview}>
      <section className="ch-page-head">
        <span className="ch-eyebrow">Junior tennis</span>
        <h1>Where the game <em>begins.</em></h1>
        <p className="ch-lede">Red ball to college prep — a pathway taught by career professionals, a hallway from the bistro. Placement is by the tennis office, never first-come.</p>
      </section>
      <section className="ch-section" style={{ paddingTop: 0 }}>
        <div className="ch-pathway-grid">
          {[
            ["Casey & Kristina's program", "Season classes", "The club's own winter/spring season — weekly classes by age band, placed by the tennis office. Application for the season opens here."],
            ["Tennis DNA pathway", "Year-round", "Red through Black level training operated by the club's partner — join anytime, prorated. Registration happens with Tennis DNA."],
            ["Junior match play", "In season", "Supervised competitive play through the season — the bridge from classes to real matches."],
            ["Seasonal camps", "School breaks", "Thanksgiving, winter break and summer camps — member and non-member places, posted as dates are confirmed."]
          ].map(([name, kind, desc]) => (
            <article className="ch-pathway-card" key={name}>
              <span className="ch-program-audience">{kind}</span>
              <h3>{name}</h3>
              <p>{desc}</p>
            </article>
          ))}
        </div>

        {juniors.length ? (
          <>
            <h2 className="ch-schedule-h" style={{ marginTop: 46 }}>In season now</h2>
            <div className="ch-catalog-grid">
              {juniors.map((p) => (
                <article className="ch-catalog-card" key={String(p.id)}>
                  <div className="ch-catalog-top">
                    <span className="ch-program-audience">Junior</span>
                    {p.level ? <span className="ch-catalog-level">{String(p.level)}</span> : null}
                  </div>
                  <h3>{String(p.title)}</h3>
                  <dl className="ch-catalog-meta">
                    {p.schedule_text ? <div><dt>Schedule</dt><dd>{String(p.schedule_text)}</dd></div> : null}
                    {p.coach_name ? <div><dt>Coach</dt><dd>{String(p.coach_name)}</dd></div> : null}
                  </dl>
                  <div className="ch-catalog-foot">
                    {p.tuition_cents != null ? <strong className="ch-catalog-price">{money(Number(p.tuition_cents))}<span> season</span></strong> : null}
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : null}

        <div className="ch-partner-card">
          <div>
            <span className="ch-eyebrow">Club partner</span>
            <h3>Tennis DNA</h3>
            <p>The year-round pathway — Red through Black, first swings at age four to high-school and college preparation — is operated at the club by Tennis DNA. Registration happens with the partner, not through the club; following the link takes you to their site.</p>
          </div>
          <a className="ch-button ch-button-ghost" href={`${base}/go/tennis-dna`}>Visit Tennis DNA<span className="ch-partner-arrow">↗</span></a>
        </div>
      </section>
    </ClubhouseShell>
  );
}

export function ClubhouseMembersPage({ club, content, preview = false }: ClubhouseProps) {
  return (
    <ClubhouseShell club={club} content={content} preview={preview}>
      <section className="ch-page-head">
        <span className="ch-eyebrow">Members</span>
        <h1>Member entry.</h1>
        <p className="ch-lede">Household itineraries, enrollment status, court reservations and pro-shop orders will live behind member sign-in. For the private pilot, the member wing opens when the club approves household imports.</p>
        <Link className="ch-button ch-button-lg" href="/signin">Sign in</Link>
      </section>
    </ClubhouseShell>
  );
}
