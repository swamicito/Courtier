import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClubPermission, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { getAnalyticsDashboard, parseAnalyticsRange } from "@/lib/services/analytics";
import { formatMoney } from "@/lib/money";

const numberFormat = new Intl.NumberFormat("en-US");

function formatDuration(ms: number) {
  if (!ms) return "0:00";
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function conversion(current: number, previous: number) {
  if (!previous) return "—";
  return `${Math.round((current / previous) * 100)}%`;
}

function chartPath(values: number[], width: number, height: number) {
  const max = Math.max(1, ...values);
  return values.map((value, index) => {
    const x = values.length === 1 ? width / 2 : (index / (values.length - 1)) * width;
    const y = height - (value / max) * height;
    return `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(" ");
}

function MiniTable({ title, rows, empty, firstHeader }: { title: string; rows: Array<[string, number, number?]>; empty: string; firstHeader: string }) {
  return (
    <div className="card stack">
      <h3>{title}</h3>
      <div className="table-wrap"><table><thead><tr><th>{firstHeader}</th><th>Views</th>{rows.some((row) => row[2] !== undefined) ? <th>Visitors</th> : null}</tr></thead><tbody>
        {rows.map(([label, views, visitors]) => <tr key={label}><td>{label}</td><td>{numberFormat.format(views)}</td>{visitors !== undefined ? <td>{numberFormat.format(visitors)}</td> : rows.some((row) => row[2] !== undefined) ? <td /> : null}</tr>)}
        {rows.length === 0 ? <tr><td colSpan={3} className="muted">{empty}</td></tr> : null}
      </tbody></table></div>
    </div>
  );
}

export default async function AnalyticsPage({ params, searchParams }: { params: Promise<{ clubId: string }>; searchParams: Promise<{ range?: string | string[] }> }) {
  const { clubId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "analytics:view");
  const club = await getClubById(clubId);
  if (!club) notFound();
  const query = await searchParams;
  const days = parseAnalyticsRange(query.range);
  const analytics = await getAnalyticsDashboard(clubId, days, club.timezone);
  const chartWidth = 720;
  const chartHeight = 150;
  const pageviewPath = chartPath(analytics.timeseries.map((point) => point.pageviews), chartWidth, chartHeight);
  const visitorPath = chartPath(analytics.timeseries.map((point) => point.visitors), chartWidth, chartHeight);
  const maxPageviews = Math.max(1, ...analytics.timeseries.map((point) => point.pageviews));
  const funnelSteps = [
    ["Court-rentals view", analytics.funnel.courtRentalsViews, "100%"],
    ["Availability check", analytics.funnel.availabilityChecks, conversion(analytics.funnel.availabilityChecks, analytics.funnel.courtRentalsViews)],
    ["Hold created", analytics.funnel.holdsCreated, conversion(analytics.funnel.holdsCreated, analytics.funnel.availabilityChecks)],
    ["Booking confirmed", analytics.funnel.bookingsConfirmed, conversion(analytics.funnel.bookingsConfirmed, analytics.funnel.holdsCreated)]
  ] as const;
  const maxFunnel = Math.max(1, ...funnelSteps.map((step) => step[1]));

  return (
    <div className="stack">
      <div className="page-title spread">
        <div>
          <span className="eyebrow">Marketing analytics</span>
          <h1>Audience and conversion</h1>
          <p className="lede">First-party, cookieless measurement with daily-rotating visitor hashes. No raw IP addresses or third-party trackers.</p>
        </div>
        <div className="row">
          {[7, 30, 90].map((range) => <Link key={range} className={`button small ${days === range ? "" : "secondary"}`} href={`/dashboard/${clubId}/analytics?range=${range}d`}>{range} days</Link>)}
        </div>
      </div>

      <div className="grid four">
        <div className="card"><span className="muted small">Visitors</span><h3 className="metric-value">{numberFormat.format(analytics.summary.visitors)}</h3><p className="muted small">Daily-rotating privacy hash</p></div>
        <div className="card"><span className="muted small">Pageviews</span><h3 className="metric-value">{numberFormat.format(analytics.summary.pageviews)}</h3><p className="muted small">{numberFormat.format(analytics.summary.sessions)} sessions</p></div>
        <div className="card"><span className="muted small">Bounce rate</span><h3 className="metric-value">{analytics.summary.bounceRate.toFixed(0)}%</h3><p className="muted small">Sessions with one pageview</p></div>
        <div className="card"><span className="muted small">Avg session</span><h3 className="metric-value">{formatDuration(analytics.summary.averageSessionDurationMs)}</h3><p className="muted small">Measured without cookies</p></div>
      </div>

      <div className="grid two analytics-feature-grid">
        <div className="card stack">
          <div className="spread"><div><h3>Booking conversion funnel</h3><p className="muted small">Unique analytics sessions reaching each step.</p></div><span className="pill green">killer metric</span></div>
          <div className="stack" style={{ gap: 12 }}>
            {funnelSteps.map(([label, count, rate]) => (
              <div className="funnel-row" key={label}>
                <div className="spread"><strong>{label}</strong><span><strong>{numberFormat.format(count)}</strong> <span className="muted small">{rate}</span></span></div>
                <div className="funnel-track"><div className="funnel-fill" style={{ width: `${Math.max(2, (count / maxFunnel) * 100)}%` }} /></div>
              </div>
            ))}
          </div>
          <p className="small muted">Full-funnel conversion: {conversion(analytics.funnel.bookingsConfirmed, analytics.funnel.courtRentalsViews)} of court-rental views confirm a booking.</p>
        </div>

        <div className="card stack">
          <div className="spread"><div><h3>Traffic over time</h3><p className="muted small">Pageviews and visitors by club-local day.</p></div><span className="pill blue">{days}d</span></div>
          <svg className="analytics-chart" viewBox={`0 0 ${chartWidth} ${chartHeight + 18}`} role="img" aria-label="Pageviews and visitors over time">
            <line x1="0" x2={chartWidth} y1={chartHeight} y2={chartHeight} className="chart-axis" />
            <path d={pageviewPath} className="chart-pageviews" />
            <path d={visitorPath} className="chart-visitors" />
          </svg>
          <div className="row small"><span className="legend pageviews" /> Pageviews <span className="legend visitors" /> Visitors <span className="muted">peak {numberFormat.format(maxPageviews)} pageviews/day</span></div>
        </div>
      </div>

      <div className="shop-analytics-section stack">
        <div className="spread">
          <div>
            <span className="eyebrow">Pro shop revenue</span>
            <h2>Sales and storefront conversion</h2>
            <p className="muted small">Recognized sales include paid, ready-for-pickup, and collected orders. Conversion uses privacy-preserving shop pageview sessions.</p>
          </div>
          <span className="pill green">shop intelligence</span>
        </div>
        <div className="grid four">
          <div className="card"><span className="muted small">Shop revenue</span><h3 className="metric-value">{formatMoney(analytics.shop.summary.revenueCents, analytics.shop.summary.currency)}</h3><p className="muted small">Paid, ready, or collected</p></div>
          <div className="card"><span className="muted small">Orders</span><h3 className="metric-value">{numberFormat.format(analytics.shop.summary.orders)}</h3><p className="muted small">Recognized pickup orders</p></div>
          <div className="card"><span className="muted small">Units sold</span><h3 className="metric-value">{numberFormat.format(analytics.shop.summary.units)}</h3><p className="muted small">Across products and variants</p></div>
          <div className="card"><span className="muted small">Shop conversion</span><h3 className="metric-value">{conversion(analytics.shop.funnel.ordersPlaced, analytics.shop.funnel.shopViews)}</h3><p className="muted small">Order sessions ÷ shop pageview sessions</p></div>
        </div>
        <div className="grid two">
          <div className="card stack">
            <div className="spread"><div><h3>Shop conversion funnel</h3><p className="muted small">Unique sessions viewing the shop and placing an order.</p></div><span className="pill blue">pageview → order</span></div>
            <div className="shop-funnel-visual">
              <div><span>Shop views</span><strong>{numberFormat.format(analytics.shop.funnel.shopViews)}</strong></div>
              <div><span>Orders placed</span><strong>{numberFormat.format(analytics.shop.funnel.ordersPlaced)}</strong></div>
            </div>
            <p className="small muted">This is intentionally conservative: direct API calls or privacy-protected visitors without a usable anonymous session do not count as converted sessions.</p>
          </div>
          <div className="card stack">
            <div className="spread"><div><h3>Top products</h3><p className="muted small">Ranked by recognized revenue in this range.</p></div><span className="pill yellow">inventory signal</span></div>
            <div className="table-wrap"><table><thead><tr><th>Product</th><th>Units</th><th>Revenue</th></tr></thead><tbody>
              {analytics.shop.topProducts.map((row) => <tr key={`${row.productName}-${row.variantName}`}><td><strong>{row.productName}</strong><br /><span className="muted small">{row.variantName}</span></td><td>{numberFormat.format(row.units)}</td><td>{formatMoney(row.revenueCents, analytics.shop.summary.currency)}</td></tr>)}
              {analytics.shop.topProducts.length === 0 ? <tr><td colSpan={3} className="muted">No recognized shop sales in this range yet.</td></tr> : null}
            </tbody></table></div>
          </div>
        </div>
      </div>

      <div className="grid two">
        <MiniTable title="Top pages" firstHeader="Path" rows={analytics.topPages.map((row) => [row.path, row.views, row.visitors])} empty="No pageviews in this range yet." />
        <MiniTable title="Referrers" firstHeader="Source" rows={analytics.referrers.map((row) => [row.referrer.replace(/^https?:\/\//, ""), row.views, row.visitors])} empty="No external referrers yet." />
      </div>
      <div className="grid three">
        <MiniTable title="UTM campaigns" firstHeader="Source / medium / campaign" rows={analytics.campaigns.map((row) => [row.campaign, row.views, row.visitors])} empty="No UTM traffic yet." />
        <MiniTable title="Devices" firstHeader="Device" rows={analytics.devices.map((row) => [row.deviceType, row.views])} empty="No device data yet." />
        <MiniTable title="Countries" firstHeader="Country" rows={analytics.countries.map((row) => [row.country, row.views, row.visitors])} empty="Country headers are not available in this environment." />
      </div>
    </div>
  );
}
