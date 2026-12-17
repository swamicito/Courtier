import Link from "next/link";
import { requireClubPermission, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { getDraftSiteContent, getPublishedSiteContent } from "@/lib/services/content";
import { applyBrandAction, publishSiteAction, saveCopyAction, saveSectionsAction } from "@/server/actions/content";
import { StatefulForm } from "@/components/StatefulForm";
import { AssetUpload } from "@/components/AssetUpload";
import { listAssetsForClub } from "@/lib/storage";
import { notFound } from "next/navigation";

const labels: Record<string, string> = {
  hero: "Hero",
  rates: "Court rates",
  programs: "Program cards",
  announcements: "Announcements",
  photos: "Facility media",
  updates: "Updates",
  contact: "Contact details"
};

function formatBytes(value: number | string) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes)) return "—";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default async function SiteBuilder({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "site:edit");
  const club = await getClubById(clubId);
  const draft = await getDraftSiteContent(clubId);
  const published = await getPublishedSiteContent(clubId);
  const assets = await listAssetsForClub(clubId, 24);
  if (!club || !draft) notFound();
  const content = draft.content;
  return (
    <div className="stack">
      <div className="page-title spread">
        <div><span className="eyebrow">Site builder</span><h1>Branded public site</h1><p className="lede">Edit draft content safely, preview it privately, then publish an immutable public version.</p></div>
        <div className="row">
          <Link className="button secondary" href={`/dashboard/${clubId}/preview`} target="_blank">Preview draft</Link>
          <form action={publishSiteAction}><input type="hidden" name="clubId" value={clubId} /><button className="button" type="submit">Publish</button></form>
        </div>
      </div>
      <div className="card spread">
        <div><strong>Publication state</strong><p className="muted small">Published: {published ? `version ${published.version}` : "never"}. Draft edits are private and do not affect the public site.</p></div>
        <span className="pill green">Shared renderer · template {content.template}</span>
      </div>
      <div className="grid two">
        <div className="card stack">
          <h3>Brand and visuals</h3>
          <StatefulForm action={applyBrandAction} className="form-grid" submitLabel="Save brand draft">
            <>
                <input type="hidden" name="clubId" value={clubId} />
                <div className="field"><label>Site theme</label><select name="theme" defaultValue={content.theme}><option value="classic">Classic Club</option><option value="noir-open">Noir Open — cinematic dark</option><option value="clubhouse">Clubhouse — golden country club</option><option value="varsity">Varsity — athletic editorial</option><option value="heritage">Heritage — cinematic prestige</option><option value="birch-avenue">Birch Avenue — editorial family club</option><option value="club-blanc">Club Blanc — quiet luxury (coming soon)</option><option value="hard-court">Hard Court — bold athletic (coming soon)</option><option value="grass-court">Grass Court — heritage prestige (coming soon)</option></select></div>
                <div className="field"><label>Visual preset</label><select name="preset" defaultValue={content.preset}><option value="classic">Classic Club</option><option value="modern">Modern Performance</option><option value="coastal">Coastal Racquet</option></select></div>
                <div className="field"><label>Logo asset ID</label><input name="logoAssetId" defaultValue={content.brand.logoAssetId || ""} /></div>
                <div className="field"><label>Footer logo asset ID</label><input name="footerLogoAssetId" defaultValue={content.brand.footerLogoAssetId || ""} /></div>
                <div className="field"><label>Mobile logo asset ID (compact mark)</label><input name="mobileLogoAssetId" defaultValue={content.brand.mobileLogoAssetId || ""} /></div>
                <div className="field"><label>Icon asset ID (favicon, square)</label><input name="iconAssetId" defaultValue={content.brand.iconAssetId || ""} /></div>
                <div className="field"><label>Primary</label><input type="color" name="primary" defaultValue={content.brand.primary} /></div>
                <div className="field"><label>Accent</label><input type="color" name="accent" defaultValue={content.brand.accent} /></div>
                <div className="field"><label>Background</label><input type="color" name="background" defaultValue={content.brand.background} /></div>
                <div className="field"><label>Text</label><input type="color" name="text" defaultValue={content.brand.text} /></div>
                <div className="field full"><label>Hero image asset ID</label><input name="heroImageAssetId" defaultValue={content.hero.imageAssetId || ""} /></div>
                <div className="field full"><label>Hero video asset ID (optional; overrides image)</label><input name="heroVideoAssetId" defaultValue={content.hero.videoAssetId || ""} /></div>
                <div className="field full"><label>Mobile hero video asset ID (optional; vertical cut for phones)</label><input name="heroMobileVideoAssetId" defaultValue={content.hero.mobileVideoAssetId || ""} /></div>
                <div className="field full"><label>Facility media asset IDs, one per line</label><textarea name="photoAssetIds" defaultValue={content.brand.photoAssetIds.join("\n")} /></div>
              </>
          </StatefulForm>
          <div className="card flat">
            <h4>Upload media</h4>
            <p className="muted small">Videos upload directly to object storage and can be up to 200 MB. Images and PDFs can be up to 8 MB. Video poster frames are generated in your browser when supported.</p>
            <AssetUpload clubId={clubId} purpose="site" />
          </div>
          <div className="card flat stack">
            <h4>Recent assets</h4>
            <div className="table-wrap"><table><thead><tr><th>Asset ID</th><th>File</th><th>Type</th><th>Size</th><th>Visibility</th></tr></thead><tbody>
              {assets.map((asset) => <tr key={asset.id}><td><code style={{ overflowWrap: "anywhere" }}>{asset.id}</code></td><td>{asset.filename}</td><td>{asset.kind}</td><td>{formatBytes(asset.byte_size)}</td><td>{asset.visibility}</td></tr>)}
              {assets.length === 0 ? <tr><td colSpan={5} className="muted">No files uploaded yet.</td></tr> : null}
            </tbody></table></div>
          </div>
        </div>
        <div className="card stack">
          <h3>Homepage and section copy</h3>
          <StatefulForm action={saveCopyAction} className="form-grid" submitLabel="Save copy draft">
            <>
                <input type="hidden" name="clubId" value={clubId} />
                <div className="field full"><label>Hero headline</label><input name="headline" required defaultValue={content.hero.headline} /></div>
                <div className="field full"><label>Hero subheadline</label><textarea name="subheadline" required defaultValue={content.hero.subheadline} /></div>
                <div className="field"><label>CTA label</label><input name="ctaLabel" defaultValue={content.hero.ctaLabel} /></div>
                <label className="checkbox-row"><input type="checkbox" name="shopEnabled" defaultChecked={content.features.shopEnabled} /> Enable optional shop</label>
                <div className="field"><label>About title</label><input name="aboutTitle" defaultValue={content.copy.aboutTitle} /></div>
                <div className="field full"><label>About body</label><textarea name="aboutBody" defaultValue={content.copy.aboutBody} /></div>
                <div className="field full"><label>Court rental intro</label><textarea name="rentalsIntro" defaultValue={content.copy.rentalsIntro} /></div>
                <div className="field full"><label>Adult programs intro</label><textarea name="adultProgramsIntro" defaultValue={content.copy.adultProgramsIntro} /></div>
                <div className="field full"><label>Junior programs intro</label><textarea name="juniorProgramsIntro" defaultValue={content.copy.juniorProgramsIntro} /></div>
                <div className="field full"><label>Shop intro</label><textarea name="shopIntro" defaultValue={content.copy.shopIntro} /></div>
              </>
          </StatefulForm>
        </div>
      </div>
      <div className="card stack">
        <h3>Reorder or hide approved sections</h3>
        <p className="muted">Enter comma-separated section IDs in the desired order. Valid IDs: {Object.keys(labels).join(", ")}</p>
        <StatefulForm action={saveSectionsAction} className="stack" submitLabel="Save section layout">
          <input type="hidden" name="clubId" value={clubId} />
          <div className="field"><label>Section order</label><input name="sectionOrder" defaultValue={content.sections.map((s) => s.id).join(",")} /></div>
          <div className="grid four">
            {content.sections.map((section) => <label className="checkbox-row" key={section.id}><input type="checkbox" name={`visible_${section.id}`} defaultChecked={section.visible} /> {labels[section.id]}</label>)}
          </div>
        </StatefulForm>
      </div>
    </div>
  );
}
