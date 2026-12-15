import type { loadSiteData } from "@/lib/services/public-site";
import { ClubhouseShell, type ClubhouseProps } from "./ClubhouseShell";

type SiteData = Awaited<ReturnType<typeof loadSiteData>>;

function money(cents: number | null) {
  if (cents == null) return null;
  return `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: cents % 100 ? 2 : 0 })}`;
}

export function ClubhouseShopPage({ club, content, data, preview = false }: ClubhouseProps & { data: SiteData; preview?: boolean }) {
  const products = (data.products || []) as Array<Record<string, unknown>>;
  return (
    <ClubhouseShell club={club} content={content} preview={preview}>
      <section className="ch-page-head">
        <span className="ch-eyebrow">Pro shop</span>
        <h1>Racquet services first.</h1>
        <p className="ch-lede">Stringing while you wait for a match, demo frames, and the equipment wall. Special orders are requests — never a promise of stock or shipping dates.</p>
      </section>
      <section className="ch-section" style={{ paddingTop: 0 }}>
        {products.length ? (
          <div className="ch-catalog-grid">
            {products.map((p) => (
              <article className="ch-catalog-card" key={String(p.id)}>
                <span className="ch-program-audience">{"Pro shop"}</span>
                <h3>{String(p.name)}</h3>
                {p.description ? <p className="ch-catalog-desc">{String(p.description)}</p> : null}
                <div className="ch-catalog-foot">
                  {p.price_cents != null ? <strong className="ch-catalog-price">{money(Number(p.price_cents))}</strong> : null}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="ch-empty">
            <h3>The shop opens with the club&rsquo;s approval.</h3>
            <p>Racquet stringing, demo loans and equipment requests will appear here once services are confirmed with staff.</p>
          </div>
        )}
        <p className="ch-schedule-note" style={{ marginTop: 26 }}>Stringing turnaround depends on court volume — the desk quotes a promised pickup time when you drop the frame.</p>
      </section>
    </ClubhouseShell>
  );
}
