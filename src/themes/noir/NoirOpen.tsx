import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { minutesToTime12 } from "@/lib/time";
import { ContactForm } from "@/components/ContactForm";
import type { Club, SiteContent } from "@/lib/types";
import type { loadSiteData } from "@/lib/services/public-site";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { HeroBackdrop, Marquee, NoirNav, Reveal } from "./client-bits";
import { HeroFilm } from "./HeroFilm";

type SiteData = Awaited<ReturnType<typeof loadSiteData>>;
type Props = { club: Club; content: SiteContent; data: SiteData; preview?: boolean };

const dayNames = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const dayNamesFull = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function assetUrl(id: string | null | undefined) {
  return id ? `/api/files/${id}` : null;
}

function posterUrl(asset: { poster_asset_id: string | null } | undefined) {
  return asset?.poster_asset_id ? assetUrl(asset.poster_asset_id) : null;
}

export function NoirShell({ club, content, children, preview = false }: { club: Club; content: SiteContent; children: React.ReactNode; preview?: boolean }) {
  const base = preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`;
  const logo = assetUrl(content.brand.logoAssetId);
  const footerLogo = assetUrl(content.brand.footerLogoAssetId);
  const mobileLogo = assetUrl(content.brand.mobileLogoAssetId);
  const tenantVars = {
    "--tenant-primary": "#17543A",
    "--tenant-accent": content.brand.accent,
    "--tenant-bg": content.brand.background,
    "--tenant-text": content.brand.text,
    "--noir-accent": content.brand.accent,
    ...(content.brand.darkSurface ? {
      "--noir-bg": content.brand.darkSurface,
      "--noir-bg-soft": `color-mix(in srgb, ${content.brand.darkSurface} 88%, white 12%)`
    } : {})
  } as React.CSSProperties;
  return (
    <div className="noir" style={tenantVars}>
      {preview ? <div className="tenant-preview-bar">Private draft preview — unpublished changes are not visible to the public.</div> : <AnalyticsTracker slug={club.slug} />}
      <div className="noir-grain" aria-hidden />
      <NoirNav club={club} base={base} shopEnabled={content.features.shopEnabled} logo={logo} mobileLogo={mobileLogo} />
      <div style={{ flex: 1 }}>{children}</div>
      <footer className="noir-footer">
        {footerLogo
          ? <div className="noir-footer-logo" aria-hidden><img src={footerLogo} alt="" /></div>
          : <div className="noir-footer-word" aria-hidden>{club.name}</div>}
        <div className="noir-footer-meta">
          <div>
            <strong>{club.name}</strong>
            <p>{club.address_line1}{club.city ? `, ${club.city}` : ""}<br />{club.phone}{club.contact_email ? ` · ${club.contact_email}` : ""}</p>
          </div>
          <p className="noir-powered">Powered by Courtier · demo content is fictional</p>
        </div>
      </footer>
    </div>
  );
}

function NoirRates({ content, data, link = true, base }: Props & { link?: boolean; base: string }) {
  return (
    <section className="noir-section">
      {link ? (
        <Reveal>
          <div className="noir-section-head">
            <span className="noir-eyebrow">Court rentals</span>
            <h2>Court time,<br /><em>on your terms.</em></h2>
            <Link className="noir-button" href={`${base}/court-rentals`}>Check availability</Link>
          </div>
        </Reveal>
      ) : null}
      {content.copy.rentalsIntro ? <Reveal delay={60}><p className="noir-lede">{content.copy.rentalsIntro}</p></Reveal> : null}
      <div className="noir-rates-grid">
        <Reveal delay={80}>
          <div className="noir-panel">
            {data.rateBands.map((band, index) => (
              <div className="noir-rate-row" key={band.id}>
                <span className="noir-rate-index">{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <strong>{band.name}</strong>
                  <p>{band.days_of_week.map((d: number) => dayNames[d]).join(" · ")} · {minutesToTime12(band.start_minutes)}–{minutesToTime12(band.end_minutes)}</p>
                </div>
                <span className="noir-rate-price">{formatMoney(band.hourly_rate_cents)}<small>/hr</small></span>
              </div>
            ))}
          </div>
        </Reveal>
        <Reveal delay={160}>
          <div className="noir-panel noir-panel-inverse">
            <h3>Club hours</h3>
            <div className="noir-hours">
              {data.hours.map((row) => (
                <div className="noir-hours-row" key={row.id}>
                  <span>{dayNamesFull[row.weekday]}</span>
                  <strong>{row.closed ? "Closed" : `${minutesToTime12(row.open_minutes)}–${minutesToTime12(row.close_minutes)}`}</strong>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function NoirPrograms({ data, audience }: { data: SiteData; audience?: "adult" | "junior" }) {
  const programs = audience ? data.programs.filter((p) => p.audience === audience) : data.programs;
  return (
    <section className="noir-section">
      <Reveal>
        <div className="noir-section-head">
          <span className="noir-eyebrow">Programs</span>
          <h2>{audience === "adult" ? <>Adult <em>programs.</em></> : audience === "junior" ? <>Junior <em>programs.</em></> : <>Seasonal <em>programs.</em></>}</h2>
        </div>
      </Reveal>
      {programs.length ? (
        <div className="noir-program-grid">
          {programs.map((program, index) => (
            <Reveal key={program.id} delay={index * 70}>
              <article className="noir-program">
                <div className="noir-program-top">
                  <span className="noir-rate-index">{String(index + 1).padStart(2, "0")}</span>
                  <div className="noir-program-pills">
                    <span className="noir-pill">{program.audience}</span>
                    <span className="noir-pill accent">{program.registration_status.replace("_", " ")}</span>
                  </div>
                </div>
                <h3>{program.title}</h3>
                <p>{program.description}</p>
                <dl className="noir-program-meta">
                  {program.age_range ? <div><dt>Ages</dt><dd>{program.age_range}</dd></div> : null}
                  {program.level ? <div><dt>Level</dt><dd>{program.level}</dd></div> : null}
                  {program.schedule_text ? <div><dt>Schedule</dt><dd>{program.schedule_text}</dd></div> : null}
                  {program.coach_name ? <div><dt>Coach</dt><dd>{program.coach_name}</dd></div> : null}
                </dl>
                <div className="noir-program-foot">
                  <strong>{program.tuition_cents != null ? formatMoney(program.tuition_cents, program.currency) : "Inquire"}</strong>
                  {program.registration_url ? <a className="noir-button small" href={program.registration_url} target="_blank" rel="noreferrer">Register</a> : <span className="noir-inquire">Registration inquiry</span>}
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      ) : <Reveal><p className="noir-empty">Programs will be posted soon.</p></Reveal>}
    </section>
  );
}

function NoirGallery({ content, data }: { content: SiteContent; data: SiteData }) {
  const mediaAssetIds = content.brand.photoAssetIds;
  const items = (mediaAssetIds.length ? mediaAssetIds : []).slice(0, 6);
  return (
    <section className="noir-section">
      <Reveal>
        <div className="noir-section-head">
          <span className="noir-eyebrow">The facility</span>
          <h2>Inside <em>the club.</em></h2>
        </div>
      </Reveal>
      <div className="noir-gallery">
        {items.length === 0 ? <Reveal><p className="noir-empty">Photography and film of the club will appear here.</p></Reveal> : null}
        {items.map((id, index) => {
          const asset = data.assets[id];
          const isVideo = asset?.kind === "video";
          return (
            <Reveal key={id} delay={index * 60} className={`noir-tile noir-tile-${index % 6}`}>
              {isVideo ? (
                <video src={`/api/files/${id}`} poster={posterUrl(asset) || undefined} controls preload="none" playsInline aria-label="Club facility video" />
              ) : (
                <img src={`/api/files/${id}`} alt="Club facility" loading="lazy" />
              )}
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

function NoirAnnouncements({ data }: { data: SiteData }) {
  if (data.announcements.length === 0) return null;
  return (
    <section className="noir-section">
      <Reveal>
        <div className="noir-section-head">
          <span className="noir-eyebrow">Notices</span>
          <h2>Club <em>notices.</em></h2>
        </div>
      </Reveal>
      <div className="noir-notices">
        {data.announcements.map((announcement, index) => (
          <Reveal key={announcement.id} delay={index * 60}>
            <div className="noir-notice">
              <span className={`noir-pill ${announcement.severity === "urgent" ? "accent" : ""}`}>{announcement.severity}</span>
              <h3>{announcement.title}</h3>
              <p>{announcement.body}</p>
              <p className="noir-notice-dates">Visible {new Date(announcement.starts_at).toLocaleDateString()} – {new Date(announcement.ends_at).toLocaleDateString()}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function NoirUpdates({ data, home = false }: { data: SiteData; home?: boolean }) {
  const posts = home ? data.posts.filter((p) => p.featured_home).concat(data.posts.filter((p) => !p.featured_home)).slice(0, 3) : data.posts;
  return (
    <section className="noir-section">
      <Reveal>
        <div className="noir-section-head">
          <span className="noir-eyebrow">Journal</span>
          <h2>News from <em>the club.</em></h2>
        </div>
      </Reveal>
      {posts.length ? (
        <div className="noir-journal">
          {posts.map((post, index) => (
            <Reveal key={post.id} delay={index * 70}>
              <article className="noir-post">
                {post.image_asset_id ? <div className="noir-post-image"><img src={`/api/files/${post.image_asset_id}`} alt="" loading="lazy" /></div> : null}
                <div className="noir-post-body">
                  {post.featured_home ? <span className="noir-pill accent">Featured</span> : null}
                  <h3>{post.title}</h3>
                  <p>{post.body.length > 260 ? `${post.body.slice(0, 260)}…` : post.body}</p>
                  {post.link_url ? <Link className="noir-button small ghost" href={post.link_url}>{post.link_label || "Read more"}</Link> : null}
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      ) : <Reveal><p className="noir-empty">No updates have been posted yet.</p></Reveal>}
    </section>
  );
}

function NoirContact({ club, data, bare = false }: { club: Club; data: SiteData; bare?: boolean }) {
  return (
    <section className="noir-section noir-contact-section">
      {bare ? null : (
        <Reveal>
          <div className="noir-section-head">
            <span className="noir-eyebrow">Contact</span>
            <h2>Visit <em>the club.</em></h2>
          </div>
        </Reveal>
      )}
      <div className="noir-contact-grid">
        <Reveal delay={60}>
          <div className="noir-contact-card">
            <h3>{club.name}</h3>
            <p className="noir-contact-lines">
              {club.address_line1}{club.address_line2 ? `, ${club.address_line2}` : ""}<br />
              {club.city}, {club.region} {club.postal_code}
            </p>
            <p className="noir-contact-lines">
              <strong>{club.phone}</strong><br />
              <a href={`mailto:${club.contact_email}`}>{club.contact_email}</a>
            </p>
          </div>
        </Reveal>
        <Reveal delay={140}>
          <div className="noir-contact-card">
            <h3>Front desk</h3>
            <div className="noir-staff-list">
              {data.staff.filter((s) => s.visible).map((person) => (
                <div key={person.id}>
                  <strong>{person.name}</strong>
                  <p>{person.role_title} · {person.email || person.phone || "Front desk"}</p>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
      <Reveal delay={200}>
        <div className="noir-contact-form-wrap">
          <div className="noir-contact-form-intro">
            <h3>Write <em>to the club.</em></h3>
            <p>Questions about a booking, programs, stringing, or anything at all — this lands on the front desk dashboard directly, and the club replies within one business day.</p>
          </div>
          <ContactForm slug={club.slug} className="noir-contact-form" />
        </div>
      </Reveal>
    </section>
  );
}

export function NoirHomePage({ club, content, data, preview = false }: Props) {
  const sections = new Map(content.sections.filter((s) => s.visible).map((s) => [s.id, s]));
  const heroImage = assetUrl(content.hero.imageAssetId);
  const heroVideoAsset = content.hero.videoAssetId ? data.assets[content.hero.videoAssetId] : undefined;
  const heroVideo = assetUrl(content.hero.videoAssetId);
  const heroPoster = posterUrl(heroVideoAsset) || heroImage;
  const heroMobileVideoAsset = content.hero.mobileVideoAssetId ? data.assets[content.hero.mobileVideoAssetId] : undefined;
  const heroMobileVideo = assetUrl(content.hero.mobileVideoAssetId);
  const heroMobilePoster = posterUrl(heroMobileVideoAsset);
  const base = preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`;
  const ordered = content.sections.filter((s) => s.visible).map((s) => s.id);
  const renderSection = (section: string) => {
    if (section === "rates") return <NoirRates key="rates" club={club} content={content} data={data} base={base} />;
    if (section === "programs") return <NoirPrograms key="programs" data={data} />;
    if (section === "announcements") return <NoirAnnouncements key="announcements" data={data} />;
    if (section === "photos") return <NoirGallery key="photos" content={content} data={data} />;
    if (section === "updates") return <NoirUpdates key="updates" data={data} home />;
    if (section === "contact") return <NoirContact key="contact" club={club} data={data} />;
    return null;
  };
  const filmActive = Boolean(heroVideo && heroPoster && sections.has("hero"));
  const heroIndex = ordered.indexOf("hero");
  // The film track carries the hero plus the next visible section as a
  // scroll-scrubbed sequence; those sections render inside the track instead of standalone.
  const filmSections = filmActive ? ordered.slice(heroIndex, heroIndex + 2) : [];
  const filmCarried = new Set(filmSections.slice(1));
  return (
    <NoirShell club={club} content={content} preview={preview}>
      {ordered.map((section) => {
        if (section === "hero" && sections.has("hero")) {
          const heroCopy = (
            <>
              <span className="noir-eyebrow noir-hero-eyebrow">Members & guests welcome</span>
              <h1>{content.hero.headline || club.hero_headline || club.name}</h1>
              <p className="noir-lede">{content.hero.subheadline || club.hero_subheadline || club.description}</p>
              <div className="noir-hero-actions">
                <Link className="noir-button" href={`${base}/court-rentals`}>{content.hero.ctaLabel}</Link>
                <Link className="noir-button ghost" href={`${base}/contact`}>Contact the club</Link>
              </div>
            </>
          );
          if (filmActive) {
            return [
              <HeroFilm key="hero" src={heroVideo!} poster={heroPoster!} mobileSrc={heroMobileVideo} mobilePoster={heroMobilePoster} mode={content.hero.motion} position={content.hero.objectPosition} portraitPosition={content.hero.portraitObjectPosition}>
                <div className="noir-film-hero">
                  {heroCopy}
                  <div className="noir-scroll-cue" aria-hidden><span />Scroll</div>
                </div>
                {filmCarried.size > 0 ? filmSections.slice(1).map((carried) => renderSection(carried)) : null}
              </HeroFilm>,
              <Marquee key="marquee" />
            ];
          }
          return [
            <section className="noir-hero" key="hero">
              <HeroBackdrop video={heroVideo} poster={heroPoster} />
              <div className="noir-hero-shade" aria-hidden />
              <div className="noir-hero-inner">{heroCopy}</div>
              <div className="noir-scroll-cue" aria-hidden><span />Scroll</div>
            </section>,
            <Marquee key="marquee" />
          ];
        }
        if (filmCarried.has(section)) return null;
        return renderSection(section);
      })}
    </NoirShell>
  );
}

export function NoirRatesPage({ club, content, data, children, preview = false }: Props & { children?: React.ReactNode }) {
  const base = preview ? `/dashboard/${club.id}/preview` : `/clubs/${club.slug}`;
  return (
    <NoirShell club={club} content={content} preview={preview}>
      <div className="noir-subhead"><span className="noir-eyebrow">Court rentals</span><h1>Book <em>a court.</em></h1></div>
      <NoirRates club={club} content={content} data={data} link={false} base={base} />
      {children ? <section className="noir-section noir-booking"><div className="noir-booking-surface">{children}</div></section> : null}
    </NoirShell>
  );
}

export function NoirAdultProgramsPage({ club, content, data, preview = false }: Props) {
  return (
    <NoirShell club={club} content={content} preview={preview}>
      <div className="noir-subhead"><span className="noir-eyebrow">Adult programs</span><h1>Sharpen <em>your game.</em></h1>
        {content.copy.adultProgramsIntro ? <p className="noir-lede">{content.copy.adultProgramsIntro}</p> : null}
      </div>
      <NoirPrograms data={data} audience="adult" />
    </NoirShell>
  );
}

export function NoirJuniorProgramsPage({ club, content, data, preview = false }: Props) {
  return (
    <NoirShell club={club} content={content} preview={preview}>
      <div className="noir-subhead"><span className="noir-eyebrow">Junior programs</span><h1>Start them <em>young.</em></h1>
        {content.copy.juniorProgramsIntro ? <p className="noir-lede">{content.copy.juniorProgramsIntro}</p> : null}
      </div>
      <NoirPrograms data={data} audience="junior" />
    </NoirShell>
  );
}

export function NoirUpdatesPage({ club, content, data, preview = false }: Props) {
  return (
    <NoirShell club={club} content={content} preview={preview}>
      <div className="noir-subhead"><span className="noir-eyebrow">Journal</span><h1>Club <em>journal.</em></h1></div>
      <NoirUpdates data={data} />
    </NoirShell>
  );
}

export function NoirContactPage({ club, content, data, preview = false }: Props) {
  return (
    <NoirShell club={club} content={content} preview={preview}>
      <div className="noir-subhead"><span className="noir-eyebrow">Contact</span><h1>We&rsquo;re <em>expecting you.</em></h1></div>
      <NoirContact club={club} data={data} bare />
    </NoirShell>
  );
}

export function NoirShopPageShell({ club, content, children, preview = false }: { club: Club; content: SiteContent; children: React.ReactNode; preview?: boolean }) {
  return (
    <NoirShell club={club} content={content} preview={preview}>
      <div className="noir-subhead"><span className="noir-eyebrow">Pro shop</span><h1>The <em>club shop.</em></h1>
        {content.copy.shopIntro ? <p className="noir-lede">{content.copy.shopIntro}</p> : null}
      </div>
      <section className="noir-section noir-booking"><div className="noir-booking-surface">{children}</div></section>
    </NoirShell>
  );
}
