import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { minutesToTime12 } from "@/lib/time";
import type { Club, SiteContent } from "@/lib/types";
import type { loadSiteData } from "@/lib/services/public-site";
import { BallMark, CourtMark } from "@/components/BrandLogo";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { NoirHomePage, NoirRatesPage, NoirAdultProgramsPage, NoirJuniorProgramsPage, NoirUpdatesPage, NoirContactPage, NoirShopPageShell } from "@/themes/noir/NoirOpen";
import { ClubhouseHomePage } from "@/themes/clubhouse/ClubhouseHome";

type SiteData = Awaited<ReturnType<typeof loadSiteData>>;

const dayNames = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const dayNamesFull = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function assetUrl(id: string | null | undefined) {
  return id ? `/api/files/${id}` : null;
}

function posterUrl(asset: { poster_asset_id: string | null } | undefined) {
  return asset?.poster_asset_id ? assetUrl(asset.poster_asset_id) : null;
}

export function TenantShell({
  club,
  content,
  children,
  preview = false
}: {
  club: Club;
  content: SiteContent;
  children: React.ReactNode;
  preview?: boolean;
}) {
  const base = preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`;
  const shopEnabled = content.features.shopEnabled;
  const style = {
    "--tenant-primary": content.brand.primary,
    "--tenant-accent": content.brand.accent,
    "--tenant-bg": content.brand.background,
    "--tenant-text": content.brand.text
  } as React.CSSProperties;
  const logo = assetUrl(content.brand.logoAssetId);
  return (
    <div className="tenant-site" style={style}>
      {preview ? <div className="tenant-preview-bar">Private draft preview — unpublished changes are not visible to the public.</div> : <AnalyticsTracker slug={club.slug} />}
      <nav className="tenant-nav">
        <Link className="tenant-brand" href={base}>
          {logo ? <img src={logo} alt="" /> : <BallMark size={30} />}
          {club.name}
        </Link>
        <div className="tenant-links">
          <Link href={base}>Home</Link>
          <Link href={`${base}/programs/adult`}>Adult</Link>
          <Link href={`${base}/programs/junior`}>Junior</Link>
          <Link href={`${base}/updates`}>Updates</Link>
          <Link href={`${base}/contact`}>Contact</Link>
          {shopEnabled ? <Link href={`${base}/shop`}>Shop</Link> : null}
          <Link className="tenant-cta" href={`${base}/court-rentals`}>Book a court</Link>
        </div>
      </nav>
      <div style={{ flex: 1 }}>{children}</div>
      <footer className="tenant-footer">
        <div className="container">
          <div className="stack" style={{ gap: 6 }}>
            <strong>{club.name}</strong>
            <p className="small">Powered by Courtier · demo content is fictional</p>
          </div>
          <div className="small" style={{ lineHeight: 1.8 }}>
            {club.address_line1}{club.city ? `, ${club.city}` : ""}<br />
            {club.phone}{club.contact_email ? ` · ${club.contact_email}` : ""}
          </div>
        </div>
      </footer>
    </div>
  );
}

function ProgramCard({ program }: { program: SiteData["programs"][number] }) {
  return (
    <article className="tenant-card program-card">
      <div className="program-meta">
        <span className="pill blue">{program.audience}</span>
        <span className="pill yellow">{program.registration_status.replace("_", " ")}</span>
        {program.featured ? <span className="pill green">featured</span> : null}
      </div>
      <h3>{program.title}</h3>
      <p>{program.description}</p>
      <div className="small muted" style={{ display: "grid", gap: 3 }}>
        {program.age_range ? <div>Ages · {program.age_range}</div> : null}
        {program.level ? <div>Level · {program.level}</div> : null}
        {program.schedule_text ? <div>Schedule · {program.schedule_text}</div> : null}
        {program.start_date ? <div>Dates · {String(program.start_date).slice(0, 10)}{program.end_date ? ` – ${String(program.end_date).slice(0, 10)}` : ""}</div> : null}
        {program.coach_name ? <div>Coach · {program.coach_name}</div> : null}
      </div>
      <div className="spread" style={{ marginTop: 4 }}>
        <strong>{program.tuition_cents != null ? formatMoney(program.tuition_cents, program.currency) : "Inquire"}</strong>
        {program.registration_url ? <a className="button small secondary" href={program.registration_url} target="_blank" rel="noreferrer">Registration link</a> : <span className="small muted">Registration inquiry</span>}
      </div>
    </article>
  );
}

function AnnouncementSection({ data }: { data: SiteData }) {
  if (data.announcements.length === 0) return null;
  return (
    <section className="tenant-section">
      <div className="section-head"><div><span className="eyebrow">Announcements</span><h2>Timely club notices</h2></div></div>
      <div className="stack">
        {data.announcements.map((announcement) => (
          <div key={announcement.id} className="tenant-card announcement">
            <span className={`pill ${announcement.severity === "urgent" ? "red" : announcement.severity === "warning" ? "yellow" : "blue"}`}>{announcement.severity}</span>
            <h3>{announcement.title}</h3>
            <p style={{ marginTop: 6 }}>{announcement.body}</p>
            <p className="small muted" style={{ marginTop: 10 }}>Visible {new Date(announcement.starts_at).toLocaleString()} – {new Date(announcement.ends_at).toLocaleString()}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function RatesSection({ club, content, data, link = true }: { club: Club; content: SiteContent; data: SiteData; link?: boolean }) {
  return (
    <section className="tenant-section">
      <div className="section-head">
        <div><span className="eyebrow">Court rentals</span><h2>Simple, transparent court rates</h2></div>
        {link ? <Link className="button" href={`/clubs/${club.slug}/court-rentals`}>Check availability</Link> : null}
      </div>
      {content.copy.rentalsIntro ? <p className="lede" style={{ marginBottom: 22 }}>{content.copy.rentalsIntro}</p> : null}
      <div className="grid two">
        <div className="tenant-card">
          {data.rateBands.map((band) => (
            <div className="rate-line" key={band.id}>
              <div><strong>{band.name}</strong><p className="small muted">{band.days_of_week.map((d: number) => dayNames[d]).join(" · ")} · {minutesToTime12(band.start_minutes)}–{minutesToTime12(band.end_minutes)}</p></div>
              <strong>{formatMoney(band.hourly_rate_cents)}/hr</strong>
            </div>
          ))}
        </div>
        <div className="tenant-card dark">
          <h3>Club hours</h3>
          <div className="stack" style={{ marginTop: 16, gap: 10 }}>
            {data.hours.map((row) => <div className="spread" key={row.id}><span style={{ opacity: 0.85 }}>{dayNamesFull[row.weekday]}</span><strong>{row.closed ? "Closed" : `${minutesToTime12(row.open_minutes)}–${minutesToTime12(row.close_minutes)}`}</strong></div>)}
          </div>
        </div>
      </div>
    </section>
  );
}

function ProgramsSection({ data, audience }: { data: SiteData; audience?: "adult" | "junior" }) {
  const programs = audience ? data.programs.filter((p) => p.audience === audience) : data.programs;
  return (
    <section className="tenant-section">
      <div className="section-head"><div><span className="eyebrow">Programs</span><h2>{audience === "adult" ? "Adult programs" : audience === "junior" ? "Junior programs" : "Seasonal programs"}</h2></div></div>
      {programs.length ? <div className="grid two">{programs.map((program) => <ProgramCard key={program.id} program={program} />)}</div> : <div className="tenant-card"><p className="muted">Programs will be posted soon.</p></div>}
    </section>
  );
}

function PhotosSection({ content, data }: { content: SiteContent; data: SiteData }) {
  const mediaAssetIds = content.brand.photoAssetIds;
  return (
    <section className="tenant-section">
      <div className="section-head"><div><span className="eyebrow">The facility</span><h2>Inside the club</h2></div></div>
      <div className="photo-grid">
        {(mediaAssetIds.length ? mediaAssetIds : [null, null, null]).slice(0, 6).map((id, index) => {
          const asset = id ? data.assets[id] : undefined;
          const isVideo = asset?.kind === "video";
          return (
            <div className={`photo-tile ${id ? "" : "no-image"}`} key={id || index}>
              {id ? isVideo ? (
                <video src={`/api/files/${id}`} poster={posterUrl(asset) || undefined} controls preload="none" playsInline aria-label="Club facility video">
                  Your browser does not support the video tag.
                </video>
              ) : <img src={`/api/files/${id}`} alt="Club facility" loading="lazy" /> : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function UpdatesSection({ data, home = false }: { data: SiteData; home?: boolean }) {
  const posts = home ? data.posts.filter((p) => p.featured_home).concat(data.posts.filter((p) => !p.featured_home)).slice(0, 3) : data.posts;
  return (
    <section className="tenant-section">
      <div className="section-head"><div><span className="eyebrow">Club updates</span><h2>News from the front desk</h2></div></div>
      {posts.length ? <div className="grid three">{posts.map((post) => (
        <article className="tenant-card stack" key={post.id}>
          {post.image_asset_id ? <img src={`/api/files/${post.image_asset_id}`} alt="" style={{ borderRadius: 16, aspectRatio: "16/9", objectFit: "cover" }} /> : null}
          {post.featured_home ? <span className="pill green">Featured</span> : null}
          <h3>{post.title}</h3>
          <p>{post.body.length > 260 ? `${post.body.slice(0, 260)}…` : post.body}</p>
          {post.link_url ? <Link className="button small secondary" style={{ justifySelf: "start" }} href={post.link_url}>{post.link_label || "Read more"}</Link> : null}
        </article>
      ))}</div> : <div className="tenant-card"><p className="muted">No updates have been posted yet.</p></div>}
    </section>
  );
}

function ContactSection({ club, data }: { club: Club; data: SiteData }) {
  return (
    <section className="tenant-section">
      <div className="section-head"><div><span className="eyebrow">Contact</span><h2>Visit or call the club</h2></div></div>
      <div className="grid two">
        <div className="tenant-card stack">
          <h3>{club.name}</h3>
          <p>{club.address_line1}{club.address_line2 ? `, ${club.address_line2}` : ""}<br />{club.city}, {club.region} {club.postal_code}</p>
          <p><strong>{club.phone}</strong><br /><a href={`mailto:${club.contact_email}`}>{club.contact_email}</a></p>
          <p className="small muted">Timezone: {club.timezone}. All booking times are shown in club time.</p>
        </div>
        <div className="tenant-card">
          <h3>Staff contacts</h3>
          <div className="stack" style={{ marginTop: 14, gap: 12 }}>
            {data.staff.filter((s) => s.visible).map((person) => <div key={person.id}><strong>{person.name}</strong><p className="small muted">{person.role_title} · {person.email || person.phone || "Front desk"}</p></div>)}
          </div>
        </div>
      </div>
    </section>
  );
}

export function HomePage({ club, content, data, preview = false }: { club: Club; content: SiteContent; data: SiteData; preview?: boolean }) {
  if (content.theme === "noir-open") return <NoirHomePage club={club} content={content} data={data} preview={preview} />;
  if (content.theme === "clubhouse") return <ClubhouseHomePage club={club} content={content} data={data} preview={preview} />;
  const sections = new Map(content.sections.filter((s) => s.visible).map((s) => [s.id, s]));
  const heroImage = assetUrl(content.hero.imageAssetId);
  const heroVideoAsset = content.hero.videoAssetId ? data.assets[content.hero.videoAssetId] : undefined;
  const heroVideo = assetUrl(content.hero.videoAssetId);
  const heroPoster = posterUrl(heroVideoAsset) || heroImage;
  const base = preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`;
  const ordered = content.sections.filter((s) => s.visible).map((s) => s.id);
  return (
    <TenantShell club={club} content={content} preview={preview}>
      {ordered.map((section) => {
        if (section === "hero" && sections.has("hero")) {
          return (
            <section className="tenant-hero" key="hero">
              <div className="stack">
                <span className="eyebrow no-rule rise">Members & guests welcome</span>
                <h1 className="rise rise-1">{content.hero.headline || club.hero_headline || club.name}</h1>
                <p className="lede rise rise-2">{content.hero.subheadline || club.hero_subheadline || club.description}</p>
                {content.copy.aboutBody ? <p className="muted rise rise-2">{content.copy.aboutBody}</p> : null}
                <div className="hero-actions rise rise-3">
                  <Link className="button" href={`${base}/court-rentals`}>{content.hero.ctaLabel}</Link>
                  <Link className="button secondary" href={`${base}/contact`}>Contact the club</Link>
                </div>
              </div>
              <div className="tenant-hero-art rise rise-2">
                {heroVideo ? (
                  <video
                    className="hero-video"
                    src={heroVideo}
                    poster={heroPoster || undefined}
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    aria-label="Club facility video"
                  >
                    Your browser does not support the video tag.
                  </video>
                ) : heroImage ? <img className="hero-photo" src={heroImage} alt="Club courts" /> : (
                  <>
                    <CourtMark className="court-lines-art" />
                    <div className="court-ball"><BallMark size={110} /></div>
                    <div className="hero-art-caption">Demo club content — fictional</div>
                  </>
                )}
              </div>
            </section>
          );
        }
        if (section === "rates") return <RatesSection key="rates" club={club} content={content} data={data} />;
        if (section === "programs") return <ProgramsSection key="programs" data={data} />;
        if (section === "announcements") return <AnnouncementSection key="announcements" data={data} />;
        if (section === "photos") return <PhotosSection key="photos" content={content} data={data} />;
        if (section === "updates") return <UpdatesSection key="updates" data={data} home />;
        if (section === "contact") return <ContactSection key="contact" club={club} data={data} />;
        return null;
      })}
    </TenantShell>
  );
}

export function RatesPage({ club, content, data, children, preview = false }: { club: Club; content: SiteContent; data: SiteData; children?: React.ReactNode; preview?: boolean }) {
  if (content.theme === "noir-open") return <NoirRatesPage club={club} content={content} data={data} preview={preview}>{children}</NoirRatesPage>;
  return <TenantShell club={club} content={content} preview={preview}><RatesSection club={club} content={content} data={data} link={false} />{children}</TenantShell>;
}
export function AdultProgramsPage({ club, content, data, preview = false }: { club: Club; content: SiteContent; data: SiteData; preview?: boolean }) {
  if (content.theme === "noir-open") return <NoirAdultProgramsPage club={club} content={content} data={data} preview={preview} />;
  return <TenantShell club={club} content={content} preview={preview}><section className="tenant-section" style={{ paddingBottom: 0 }}><p className="lede">{content.copy.adultProgramsIntro}</p></section><ProgramsSection data={data} audience="adult" /></TenantShell>;
}
export function JuniorProgramsPage({ club, content, data, preview = false }: { club: Club; content: SiteContent; data: SiteData; preview?: boolean }) {
  if (content.theme === "noir-open") return <NoirJuniorProgramsPage club={club} content={content} data={data} preview={preview} />;
  return <TenantShell club={club} content={content} preview={preview}><section className="tenant-section" style={{ paddingBottom: 0 }}><p className="lede">{content.copy.juniorProgramsIntro}</p></section><ProgramsSection data={data} audience="junior" /></TenantShell>;
}
export function UpdatesPage({ club, content, data, preview = false }: { club: Club; content: SiteContent; data: SiteData; preview?: boolean }) {
  if (content.theme === "noir-open") return <NoirUpdatesPage club={club} content={content} data={data} preview={preview} />;
  return <TenantShell club={club} content={content} preview={preview}><UpdatesSection data={data} /></TenantShell>;
}
export function ContactPage({ club, content, data, preview = false }: { club: Club; content: SiteContent; data: SiteData; preview?: boolean }) {
  if (content.theme === "noir-open") return <NoirContactPage club={club} content={content} data={data} preview={preview} />;
  return <TenantShell club={club} content={content} preview={preview}><ContactSection club={club} data={data} /></TenantShell>;
}
export function ShopPageShell({ club, content, children, preview = false }: { club: Club; content: SiteContent; children: React.ReactNode; preview?: boolean }) {
  if (content.theme === "noir-open") return <NoirShopPageShell club={club} content={content} preview={preview}>{children}</NoirShopPageShell>;
  return <TenantShell club={club} content={content} preview={preview}><section className="tenant-section" style={{ paddingBottom: 8 }}><span className="eyebrow">Pickup-only pro shop</span><h2 style={{ color: "var(--tenant-primary)" }}>Club shop</h2><p className="lede" style={{ marginTop: 8 }}>{content.copy.shopIntro}</p></section>{children}</TenantShell>;
}
