import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getMembership, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { getDraftSiteContent } from "@/lib/services/content";
import { getCourts, getRateBands } from "@/lib/services/schedule";
import { applyBrandAction, publishSiteAction, uploadAssetAction } from "@/server/actions/content";
import { StatefulForm } from "@/components/StatefulForm";
import { BallMark } from "@/components/BrandLogo";

export default async function Onboarding({ params, searchParams }: { params: Promise<{ clubId: string }>; searchParams: Promise<{ step?: string }> }) {
  const { clubId } = await params;
  const { step: stepRaw } = await searchParams;
  const step = Number(stepRaw || 2);
  const user = await requireUser();
  if (!await getMembership(user.id, clubId)) notFound();
  const club = await getClubById(clubId);
  if (!club) notFound();
  if (step < 2 || step > 4) redirect(`/onboarding/${clubId}?step=2`);
  const draft = await getDraftSiteContent(clubId);
  const courts = await getCourts(clubId);
  const rates = await getRateBands(clubId);

  return (
    <main className="platform-shell">
      <nav className="platform-nav"><Link href="/" className="logo-lockup"><BallMark size={28} /> Courtier</Link></nav>
      <section className="container stack" style={{ padding: "42px 0 80px" }}>
        <div className="spread">
          <div>
            <span className="eyebrow">Guided onboarding · Step {step} of 4</span>
            <h1 style={{ fontSize: 50 }}>{club.name}</h1>
          </div>
          <div className="row">
            {step > 2 && <Link className="button secondary" href={`/onboarding/${clubId}?step=${step - 1}`}>Back</Link>}
            {step < 4 && <Link className="button" href={`/onboarding/${clubId}?step=${step + 1}`}>Continue</Link>}
          </div>
        </div>

        {step === 2 && draft ? (
          <div className="grid two">
            <div className="card stack">
              <h2>Brand and visuals</h2>
              <p className="muted">Choose a preset, tune colors, upload a logo or photos, then paste asset IDs into the brand form.</p>
              <StatefulForm action={applyBrandAction} className="form-grid" submitLabel="Save brand draft">
                <>
                      <input type="hidden" name="clubId" value={clubId} />
                      <div className="field"><label>Visual preset</label><select name="preset" defaultValue={draft.content.preset}><option value="classic">Classic Club</option><option value="modern">Modern Performance</option><option value="coastal">Coastal Racquet</option></select></div>
                      <div className="field"><label>Logo asset ID</label><input name="logoAssetId" defaultValue={draft.content.brand.logoAssetId || ""} placeholder="optional" /></div>
                      <div className="field"><label>Primary</label><input type="color" name="primary" defaultValue={draft.content.brand.primary} /></div>
                      <div className="field"><label>Accent</label><input type="color" name="accent" defaultValue={draft.content.brand.accent} /></div>
                      <div className="field"><label>Background</label><input type="color" name="background" defaultValue={draft.content.brand.background} /></div>
                      <div className="field"><label>Text</label><input type="color" name="text" defaultValue={draft.content.brand.text} /></div>
                      <div className="field full"><label>Hero image asset ID</label><input name="heroImageAssetId" defaultValue={draft.content.hero.imageAssetId || ""} /></div>
                      <div className="field full"><label>Facility photo asset IDs</label><textarea name="photoAssetIds" defaultValue={draft.content.brand.photoAssetIds.join("\n")} /></div>
                    </>
              </StatefulForm>
            </div>
            <div className="card stack">
              <h3>Upload photos and brochures</h3>
              <p className="muted">Files stay private until referenced by published content. Maximum 8 MB.</p>
              <StatefulForm action={uploadAssetAction} className="stack" submitLabel="Upload file">
                <input type="hidden" name="clubId" value={clubId} />
                <input type="hidden" name="purpose" value="site" />
                <div className="field"><label>Image or PDF</label><input name="file" type="file" accept="image/*,application/pdf" required /></div>
              </StatefulForm>
              <div className="card flat">
                <h4>What happens next?</h4>
                <p className="muted small">Copy the asset ID returned after upload into the logo, hero, or photo list. The preview uses your draft immediately; the public site only uses it after publishing.</p>
              </div>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="grid two">
            <div className="card stack">
              <h2>Courts and rates</h2>
              <p className="muted">Current setup: {courts.length} courts and {rates.length} rate bands.</p>
              <ul>
                {courts.map((court) => <li key={court.id}>{court.name} · {court.surface} · {court.indoor ? "indoor" : "outdoor"}</li>)}
              </ul>
              <Link className="button secondary" href={`/dashboard/${clubId}/settings`}>Open structured setup forms</Link>
            </div>
            <div className="card stack">
              <h2>Programs and staff contacts</h2>
              <p className="muted">Add seasonal adult/junior sessions and visible coach or front-desk contacts.</p>
              <Link className="button secondary" href={`/dashboard/${clubId}/content`}>Open content forms</Link>
              <Link className="button ghost" href={`/dashboard/${clubId}/settings`}>Open staff/hours forms</Link>
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="card stack">
            <span className="eyebrow">Preview and publish</span>
            <h2>Review the draft exactly as members will see it.</h2>
            <p className="lede">Draft content is private to club staff. Publishing copies the current draft into an immutable public version.</p>
            <div className="row">
              <Link className="button secondary" href={`/dashboard/${clubId}/preview`} target="_blank">Open private preview</Link>
              <form action={publishSiteAction}>
                <input type="hidden" name="clubId" value={clubId} />
                <button className="button" type="submit">Publish site</button>
              </form>
              <Link className="button ghost" href={`/dashboard/${clubId}`}>Open dashboard</Link>
            </div>
          </div>
        ) : null}
      </section>
    </main>
  );
}
