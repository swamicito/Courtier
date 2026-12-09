import { requireClubPermission, requireUser } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { listAnnouncements, listPosts, listPrograms } from "@/lib/services/content";
import { duplicateProgramAction, saveAnnouncementAction, savePostAction, saveProgramAction } from "@/server/actions/content";
import { StatefulForm } from "@/components/StatefulForm";
import { formatMoney } from "@/lib/money";
import { utcToClub } from "@/lib/time";
import { notFound } from "next/navigation";

function moneyInput(cents: number | null) {
  return cents == null ? "" : (cents / 100).toFixed(2);
}

export default async function ContentManager({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "content:edit");
  const club = await getClubById(clubId);
  if (!club) notFound();
  const [posts, programs, announcements] = await Promise.all([listPosts(clubId), listPrograms(clubId), listAnnouncements(clubId)]);
  return (
    <div className="stack">
      <div className="page-title"><span className="eyebrow">Content</span><h1 style={{ fontSize: 46 }}>Posts, programs, and announcements</h1><p className="lede">Structured forms write draft or published content. Failed validation returns the typed values so staff do not lose work.</p></div>

      <div className="card stack">
        <h2>New club update</h2>
        <StatefulForm action={savePostAction} className="form-grid" submitLabel="Save post">
          <>
              <input type="hidden" name="clubId" value={clubId} />
              <div className="field"><label>Title</label><input name="title" required defaultValue={""} /></div>
              <div className="field"><label>Status</label><select name="status" defaultValue={"draft"}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></div>
              <div className="field full"><label>Body</label><textarea name="body" required defaultValue={""} /></div>
              <div className="field"><label>Optional image asset ID</label><input name="imageAssetId" defaultValue={""} /></div>
              <div className="field"><label>Optional link URL</label><input name="linkUrl" defaultValue={""} /></div>
              <div className="field"><label>Link label</label><input name="linkLabel" defaultValue={""} /></div>
              <label className="checkbox-row"><input type="checkbox" name="featuredHome" /> Feature on homepage</label>
            </>
        </StatefulForm>
      </div>

      <div className="card stack">
        <h2>Existing updates</h2>
        <div className="table-wrap"><table><thead><tr><th>Title</th><th>Status</th><th>Featured</th><th>Edit</th></tr></thead><tbody>
          {posts.map((post) => <tr key={post.id}><td>{post.title}</td><td><span className="pill blue">{post.status}</span></td><td>{post.featured_home ? "yes" : "no"}</td><td>
            <details><summary className="button small secondary">Edit</summary>
              <StatefulForm action={savePostAction} className="form-grid" submitLabel="Save update" resetKey={post.id}>
                <input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="id" value={post.id} />
                <div className="field"><label>Title</label><input name="title" required defaultValue={post.title} /></div>
                <div className="field"><label>Status</label><select name="status" defaultValue={post.status}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></div>
                <div className="field full"><label>Body</label><textarea name="body" required defaultValue={post.body} /></div>
                <div className="field"><label>Image asset ID</label><input name="imageAssetId" defaultValue={post.image_asset_id || ""} /></div>
                <div className="field"><label>Link URL</label><input name="linkUrl" defaultValue={post.link_url || ""} /></div>
                <div className="field"><label>Link label</label><input name="linkLabel" defaultValue={post.link_label || ""} /></div>
                <label className="checkbox-row"><input type="checkbox" name="featuredHome" defaultChecked={post.featured_home} /> Feature on homepage</label>
              </StatefulForm>
            </details>
          </td></tr>)}
        </tbody></table></div>
      </div>

      <div className="card stack">
        <h2>New program session</h2>
        <StatefulForm action={saveProgramAction} className="form-grid" submitLabel="Save program">
          <>
              <input type="hidden" name="clubId" value={clubId} />
              <div className="field"><label>Audience</label><select name="audience" defaultValue={"adult"}><option value="adult">Adult</option><option value="junior">Junior</option></select></div>
              <div className="field"><label>Status</label><select name="status" defaultValue={"draft"}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></div>
              <div className="field full"><label>Title</label><input name="title" required defaultValue={""} /></div>
              <div className="field full"><label>Description</label><textarea name="description" required defaultValue={""} /></div>
              <div className="field"><label>Coach</label><input name="coachName" defaultValue={""} /></div>
              <div className="field"><label>Age range</label><input name="ageRange" defaultValue={""} /></div>
              <div className="field"><label>Level</label><input name="level" defaultValue={""} /></div>
              <div className="field"><label>Schedule</label><input name="scheduleText" defaultValue={""} placeholder="Tuesdays 7-8:30 PM" /></div>
              <div className="field"><label>Start date</label><input type="date" name="startDate" defaultValue={""} /></div>
              <div className="field"><label>End date</label><input type="date" name="endDate" defaultValue={""} /></div>
              <div className="field"><label>Tuition</label><input type="number" step="0.01" min="0" name="tuition" defaultValue={""} /></div>
              <div className="field"><label>Registration status</label><select name="registrationStatus" defaultValue={"inquiry"}><option value="open">Open</option><option value="waitlist">Waitlist</option><option value="closed">Closed</option><option value="inquiry">Inquiry</option></select></div>
              <div className="field full"><label>Optional registration URL</label><input name="registrationUrl" defaultValue={""} /></div>
              <label className="checkbox-row"><input type="checkbox" name="featured" /> Featured</label>
            </>
        </StatefulForm>
      </div>

      <div className="card stack">
        <h2>Program sessions</h2>
        <div className="table-wrap"><table><thead><tr><th>Program</th><th>Audience</th><th>Tuition</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {programs.map((program) => <tr key={program.id}><td><strong>{program.title}</strong><br /><span className="muted small">{program.schedule_text}</span></td><td>{program.audience}</td><td>{program.tuition_cents == null ? "Inquire" : formatMoney(program.tuition_cents, program.currency)}</td><td><span className="pill blue">{program.status}</span></td><td>
            <div className="row">
              <form action={duplicateProgramAction}><input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="programId" value={program.id} /><button className="button small secondary" type="submit">Duplicate to draft</button></form>
              <details><summary className="button small secondary">Edit</summary>
                <StatefulForm action={saveProgramAction} className="form-grid" submitLabel="Save program" resetKey={program.id}>
                  <input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="id" value={program.id} />
                  <div className="field"><label>Audience</label><select name="audience" defaultValue={program.audience}><option value="adult">Adult</option><option value="junior">Junior</option></select></div>
                  <div className="field"><label>Status</label><select name="status" defaultValue={program.status}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></div>
                  <div className="field full"><label>Title</label><input name="title" required defaultValue={program.title} /></div>
                  <div className="field full"><label>Description</label><textarea name="description" required defaultValue={program.description} /></div>
                  <div className="field"><label>Coach</label><input name="coachName" defaultValue={program.coach_name} /></div>
                  <div className="field"><label>Age range</label><input name="ageRange" defaultValue={program.age_range} /></div>
                  <div className="field"><label>Level</label><input name="level" defaultValue={program.level} /></div>
                  <div className="field"><label>Schedule</label><input name="scheduleText" defaultValue={program.schedule_text} /></div>
                  <div className="field"><label>Start date</label><input type="date" name="startDate" defaultValue={program.start_date ? String(program.start_date).slice(0, 10) : ""} /></div>
                  <div className="field"><label>End date</label><input type="date" name="endDate" defaultValue={program.end_date ? String(program.end_date).slice(0, 10) : ""} /></div>
                  <div className="field"><label>Tuition</label><input type="number" step="0.01" min="0" name="tuition" defaultValue={moneyInput(program.tuition_cents)} /></div>
                  <div className="field"><label>Registration status</label><select name="registrationStatus" defaultValue={program.registration_status}><option value="open">Open</option><option value="waitlist">Waitlist</option><option value="closed">Closed</option><option value="inquiry">Inquiry</option></select></div>
                  <div className="field full"><label>Registration URL</label><input name="registrationUrl" defaultValue={program.registration_url || ""} /></div>
                  <label className="checkbox-row"><input type="checkbox" name="featured" defaultChecked={program.featured} /> Featured</label>
                </StatefulForm>
              </details>
            </div>
          </td></tr>)}
        </tbody></table></div>
      </div>

      <div className="card stack">
        <h2>New announcement</h2>
        <StatefulForm action={saveAnnouncementAction} className="form-grid" submitLabel="Save announcement">
          <>
              <input type="hidden" name="clubId" value={clubId} />
              <div className="field"><label>Title</label><input name="title" required defaultValue={""} /></div>
              <div className="field"><label>Severity</label><select name="severity" defaultValue={"info"}><option value="info">Info</option><option value="warning">Warning</option><option value="urgent">Urgent</option></select></div>
              <div className="field full"><label>Body</label><textarea name="body" required defaultValue={""} /></div>
              <div className="field"><label>Start date (club time)</label><input type="date" name="startDate" required defaultValue={""} /></div>
              <div className="field"><label>Start time</label><input type="time" name="startTime" required defaultValue={"08:00"} /></div>
              <div className="field"><label>End date (club time)</label><input type="date" name="endDate" required defaultValue={""} /></div>
              <div className="field"><label>End time</label><input type="time" name="endTime" required defaultValue={"20:00"} /></div>
              <div className="field"><label>Status</label><select name="status" defaultValue={"draft"}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></div>
            </>
        </StatefulForm>
        <div className="table-wrap"><table><thead><tr><th>Announcement</th><th>Club-time window</th><th>Status</th><th>Edit</th></tr></thead><tbody>
          {announcements.map((announcement) => {
            const start = utcToClub(announcement.starts_at, club.timezone);
            const end = utcToClub(announcement.ends_at, club.timezone);
            return <tr key={announcement.id}><td><strong>{announcement.title}</strong><br /><span className="muted small">{announcement.body}</span></td><td>{start.display}<br />to {end.display}</td><td><span className="pill blue">{announcement.status}</span></td><td>
              <details><summary className="button small secondary">Edit</summary>
                <StatefulForm action={saveAnnouncementAction} className="form-grid" submitLabel="Save announcement" resetKey={announcement.id}>
                  <input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="id" value={announcement.id} />
                  <div className="field"><label>Title</label><input name="title" required defaultValue={announcement.title} /></div>
                  <div className="field"><label>Severity</label><select name="severity" defaultValue={announcement.severity}><option value="info">Info</option><option value="warning">Warning</option><option value="urgent">Urgent</option></select></div>
                  <div className="field full"><label>Body</label><textarea name="body" required defaultValue={announcement.body} /></div>
                  <div className="field"><label>Start date</label><input type="date" name="startDate" required defaultValue={start.date} /></div>
                  <div className="field"><label>Start time</label><input type="time" name="startTime" required defaultValue={start.time} /></div>
                  <div className="field"><label>End date</label><input type="date" name="endDate" required defaultValue={end.date} /></div>
                  <div className="field"><label>End time</label><input type="time" name="endTime" required defaultValue={end.time} /></div>
                  <div className="field"><label>Status</label><select name="status" defaultValue={announcement.status}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></div>
                </StatefulForm>
              </details>
            </td></tr>;
          })}
        </tbody></table></div>
      </div>
    </div>
  );
}
