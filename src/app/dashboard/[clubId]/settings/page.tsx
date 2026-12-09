import { requireClubPermission, requireUser, usersForClub } from "@/lib/auth";
import { getClubById } from "@/lib/db/tenancy";
import { getBookingPolicy, getCourts, getRateBands } from "@/lib/services/schedule";
import { listHoursOverrides, listOperatingHours, listStaffMembers } from "@/lib/services/operations";
import { getPaymentSettings } from "@/lib/services/payments";
import { minutesToTime } from "@/lib/time";
import { saveMembershipAction } from "@/server/actions/memberships";
import { saveBookingPolicyAction, saveCourtAction, saveHoursOverrideAction, saveOperatingHoursAction, saveRateBandAction, saveStaffMemberAction } from "@/server/actions/operations";
import { savePaymentSettingsAction } from "@/server/actions/payments";
import { updateClubIdentityAction } from "@/server/actions/content";
import { StatefulForm } from "@/components/StatefulForm";
import { formatMoney } from "@/lib/money";
import { notFound } from "next/navigation";

const dayNames = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default async function SettingsPage({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const user = await requireUser();
  await requireClubPermission(user, clubId, "club:manage");
  const club = await getClubById(clubId);
  if (!club) notFound();
  const [courts, rates, policy, hours, overrides, staff, members, paymentSettings] = await Promise.all([
    getCourts(clubId, true), getRateBands(clubId), getBookingPolicy(clubId), listOperatingHours(clubId), listHoursOverrides(clubId), listStaffMembers(clubId), usersForClub(clubId), getPaymentSettings(clubId)
  ]);
  return (
    <div className="stack">
      <div className="page-title"><span className="eyebrow">Owner settings</span><h1 style={{ fontSize: 46 }}>Club operations setup</h1><p className="lede">One shared source for hours, rates, contacts, booking rules, staff, and payment settings.</p></div>

      <div className="card stack"><h2>Club identity and contact</h2>
        <StatefulForm action={updateClubIdentityAction} className="form-grid" submitLabel="Save identity">
          <input type="hidden" name="clubId" value={clubId} />
          <div className="field"><label>Name</label><input name="name" required defaultValue={club.name} /></div>
          <div className="field"><label>Timezone</label><input name="timezone" required defaultValue={club.timezone} /></div>
          <div className="field"><label>Email</label><input type="email" name="contactEmail" defaultValue={club.contact_email || ""} /></div>
          <div className="field"><label>Phone</label><input name="phone" defaultValue={club.phone || ""} /></div>
          <div className="field full"><label>Address line 1</label><input name="addressLine1" defaultValue={club.address_line1 || ""} /></div>
          <div className="field full"><label>Address line 2</label><input name="addressLine2" defaultValue={club.address_line2 || ""} /></div>
          <div className="field"><label>City</label><input name="city" defaultValue={club.city || ""} /></div>
          <div className="field"><label>Region</label><input name="region" defaultValue={club.region || ""} /></div>
          <div className="field"><label>Postal code</label><input name="postalCode" defaultValue={club.postal_code || ""} /></div>
          <div className="field"><label>Country</label><input name="country" defaultValue={club.country || "US"} /></div>
          <div className="field full"><label>Description</label><textarea name="description" defaultValue={club.description || ""} /></div>
        </StatefulForm>
      </div>

      <div className="grid two">
        <div className="card stack"><h2>Courts</h2>
          <div className="table-wrap"><table><thead><tr><th>Name</th><th>Surface</th><th>Status</th><th>Edit</th></tr></thead><tbody>{courts.map((court) => <tr key={court.id}><td>{court.name}</td><td>{court.surface} · {court.indoor ? "indoor" : "outdoor"}</td><td>{court.active ? "active" : "inactive"}</td><td>
            <details><summary className="button small secondary">Edit</summary>
              <StatefulForm action={saveCourtAction} className="form-grid" submitLabel="Save court" resetKey={court.id}>
                <input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="id" value={court.id} />
                <div className="field"><label>Name</label><input name="name" required defaultValue={court.name} /></div>
                <div className="field"><label>Surface</label><select name="surface" defaultValue={court.surface}><option value="hard">Hard</option><option value="clay">Clay</option><option value="grass">Grass</option><option value="carpet">Carpet</option></select></div>
                <div className="field"><label>Sort order</label><input type="number" name="sortOrder" defaultValue={court.sort_order} /></div>
                <label className="checkbox-row"><input type="checkbox" name="indoor" defaultChecked={court.indoor} /> Indoor</label>
                <label className="checkbox-row"><input type="checkbox" name="active" defaultChecked={court.active} /> Active</label>
              </StatefulForm>
            </details>
          </td></tr>)}</tbody></table></div>
          <h3>Add court</h3>
          <StatefulForm action={saveCourtAction} className="form-grid" submitLabel="Add court">
            <input type="hidden" name="clubId" value={clubId} />
            <div className="field"><label>Name</label><input name="name" required /></div>
            <div className="field"><label>Surface</label><select name="surface"><option value="hard">Hard</option><option value="clay">Clay</option><option value="grass">Grass</option><option value="carpet">Carpet</option></select></div>
            <div className="field"><label>Sort order</label><input type="number" name="sortOrder" defaultValue={courts.length + 1} /></div>
            <label className="checkbox-row"><input type="checkbox" name="indoor" defaultChecked /> Indoor</label>
            <label className="checkbox-row"><input type="checkbox" name="active" defaultChecked /> Active</label>
          </StatefulForm>
        </div>

        <div className="card stack"><h2>Time-of-day rates</h2>
          <div className="table-wrap"><table><thead><tr><th>Name</th><th>Window</th><th>Rate</th><th>Edit</th></tr></thead><tbody>{rates.map((rate) => <tr key={rate.id}><td>{rate.name}</td><td>{rate.days_of_week.join(",")} · {minutesToTime(rate.start_minutes)}-{minutesToTime(rate.end_minutes)}</td><td>{formatMoney(rate.hourly_rate_cents)}/hr</td><td>
            <details><summary className="button small secondary">Edit</summary>
              <StatefulForm action={saveRateBandAction} className="form-grid" submitLabel="Save rate" resetKey={rate.id}>
                <input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="id" value={rate.id} />
                <div className="field"><label>Name</label><input name="name" required defaultValue={rate.name} /></div>
                <div className="field"><label>Hourly rate</label><input type="number" min="0" step="0.01" name="hourlyRate" required defaultValue={(rate.hourly_rate_cents / 100).toFixed(2)} /></div>
                <div className="field"><label>Start</label><input type="time" name="startTime" required defaultValue={minutesToTime(rate.start_minutes)} /></div>
                <div className="field"><label>End</label><input type="time" name="endTime" required defaultValue={minutesToTime(rate.end_minutes)} /></div>
                <div className="field full"><label>Days</label><div className="row">{[1,2,3,4,5,6,7].map((d) => <label className="checkbox-row" key={d}><input type="checkbox" name="daysOfWeek" value={d} defaultChecked={rate.days_of_week.includes(d)} /> {dayNames[d].slice(0,3)}</label>)}</div></div>
                <div className="field"><label>Priority</label><input type="number" name="priority" defaultValue={rate.priority} /></div>
                <label className="checkbox-row"><input type="checkbox" name="active" defaultChecked={rate.active} /> Active</label>
              </StatefulForm>
            </details>
          </td></tr>)}</tbody></table></div>
          <h3>Add rate band</h3>
          <StatefulForm action={saveRateBandAction} className="form-grid" submitLabel="Add rate">
            <input type="hidden" name="clubId" value={clubId} />
            <div className="field"><label>Name</label><input name="name" required placeholder="Prime time" /></div>
            <div className="field"><label>Hourly rate</label><input type="number" min="0" step="0.01" name="hourlyRate" required /></div>
            <div className="field"><label>Start</label><input type="time" name="startTime" required /></div>
            <div className="field"><label>End</label><input type="time" name="endTime" required /></div>
            <div className="field full"><label>Days</label><div className="row">{[1,2,3,4,5,6,7].map((d) => <label className="checkbox-row" key={d}><input type="checkbox" name="daysOfWeek" value={d} /> {dayNames[d].slice(0,3)}</label>)}</div></div>
            <div className="field"><label>Priority</label><input type="number" name="priority" defaultValue={0} /></div>
            <label className="checkbox-row"><input type="checkbox" name="active" defaultChecked /> Active</label>
          </StatefulForm>
          <p className="small muted">If a reservation crosses bands, each minute is charged at the band in effect and fractional cents round once at the end. Quotes are stored on the booking.</p>
        </div>
      </div>

      <div className="card stack"><h2>Booking policy</h2>
        <StatefulForm action={saveBookingPolicyAction} className="form-grid" submitLabel="Save booking policy">
          <input type="hidden" name="clubId" value={clubId} />
          <div className="field"><label>Minimum duration (minutes)</label><input type="number" name="minDurationMinutes" defaultValue={policy.min_duration_minutes} /></div>
          <div className="field"><label>Maximum duration</label><input type="number" name="maxDurationMinutes" defaultValue={policy.max_duration_minutes} /></div>
          <div className="field"><label>Increment</label><input type="number" name="incrementMinutes" defaultValue={policy.increment_minutes} /></div>
          <div className="field"><label>Minimum notice</label><input type="number" name="minBookingNoticeMinutes" defaultValue={policy.min_booking_notice_minutes} /></div>
          <div className="field"><label>Max public booking days ahead</label><input type="number" name="maxBookingDays" defaultValue={policy.max_booking_days} /></div>
          <div className="field"><label>Cancellation cutoff (minutes)</label><input type="number" name="cancellationCutoffMinutes" defaultValue={policy.cancellation_cutoff_minutes} /></div>
          <div className="field"><label>Checkout hold minutes</label><input type="number" name="holdMinutes" defaultValue={policy.hold_minutes} /></div>
          <div className="field"><label>Currency</label><input name="currency" defaultValue={policy.currency} maxLength={3} /></div>
        </StatefulForm>
      </div>

      <div className="grid two">
        <div className="card stack"><h2>Weekly operating hours</h2>
          <StatefulForm action={saveOperatingHoursAction} className="stack" submitLabel="Save hours">
            <input type="hidden" name="clubId" value={clubId} />
            {hours.map((row) => <div className="row" key={row.weekday}><strong style={{ width: 105 }}>{dayNames[row.weekday]}</strong><input type="time" name={`open_${row.weekday}`} defaultValue={minutesToTime(row.open_minutes)} /><span>to</span><input type="time" name={`close_${row.weekday}`} defaultValue={minutesToTime(row.close_minutes)} /><label className="checkbox-row"><input type="checkbox" name={`closed_${row.weekday}`} defaultChecked={row.closed} /> closed</label></div>)}
          </StatefulForm>
          <h3>Holiday / date override</h3>
          <StatefulForm action={saveHoursOverrideAction} className="form-grid" submitLabel="Save override">
            <input type="hidden" name="clubId" value={clubId} />
            <div className="field"><label>Date</label><input type="date" name="date" required /></div>
            <div className="field"><label>Reason</label><input name="reason" placeholder="Holiday or maintenance" /></div>
            <div className="field"><label>Open</label><input type="time" name="openTime" /></div>
            <div className="field"><label>Close</label><input type="time" name="closeTime" /></div>
            <label className="checkbox-row"><input type="checkbox" name="closed" /> Closed all day</label>
          </StatefulForm>
          <div className="small muted">{overrides.map((o) => <div key={o.id}>{String(o.override_date).slice(0,10)} · {o.closed ? "closed" : `${minutesToTime(o.open_minutes)}-${minutesToTime(o.close_minutes)}`} · {o.reason}</div>)}</div>
        </div>

        <div className="card stack"><h2>Visible staff contacts</h2>
          {staff.map((person) => <div key={person.id} className="card flat">
            <div className="spread"><span>{person.name} · {person.role_title}</span><span className="muted small">{person.visible ? "visible" : "hidden"}</span></div>
            <details><summary className="button small secondary">Edit contact</summary>
              <StatefulForm action={saveStaffMemberAction} className="form-grid" submitLabel="Save contact" resetKey={person.id}>
                <input type="hidden" name="clubId" value={clubId} /><input type="hidden" name="id" value={person.id} />
                <div className="field"><label>Name</label><input name="name" required defaultValue={person.name} /></div>
                <div className="field"><label>Title</label><input name="roleTitle" defaultValue={person.role_title || ""} /></div>
                <div className="field"><label>Email</label><input type="email" name="email" defaultValue={person.email || ""} /></div>
                <div className="field"><label>Phone</label><input name="phone" defaultValue={person.phone || ""} /></div>
                <div className="field full"><label>Bio</label><textarea name="bio" defaultValue={person.bio || ""} /></div>
                <div className="field"><label>Sort order</label><input type="number" name="sortOrder" defaultValue={person.sort_order} /></div>
                <label className="checkbox-row"><input type="checkbox" name="visible" defaultChecked={person.visible} /> Visible</label>
              </StatefulForm>
            </details>
          </div>)}
          <h3>Add staff contact</h3>
          <StatefulForm action={saveStaffMemberAction} className="form-grid" submitLabel="Add contact">
            <input type="hidden" name="clubId" value={clubId} />
            <div className="field"><label>Name</label><input name="name" required /></div>
            <div className="field"><label>Title</label><input name="roleTitle" /></div>
            <div className="field"><label>Email</label><input type="email" name="email" /></div>
            <div className="field"><label>Phone</label><input name="phone" /></div>
            <div className="field full"><label>Bio</label><textarea name="bio" /></div>
            <div className="field"><label>Sort order</label><input type="number" name="sortOrder" defaultValue={staff.length + 1} /></div>
            <label className="checkbox-row"><input type="checkbox" name="visible" defaultChecked /> Visible</label>
          </StatefulForm>
        </div>
      </div>

      <div className="grid two">
        <div className="card stack"><h2>Payment settings</h2>
          <StatefulForm action={savePaymentSettingsAction} className="form-grid" submitLabel="Save payment settings">
            <input type="hidden" name="clubId" value={clubId} />
            <label className="checkbox-row"><input type="checkbox" name="payAtClubEnabled" defaultChecked={paymentSettings?.pay_at_club_enabled} /> Pay at the club</label>
            <label className="checkbox-row"><input type="checkbox" name="stripeEnabled" defaultChecked={paymentSettings?.stripe_enabled} /> Stripe hosted checkout</label>
            <div className="field"><label>Stripe connected account ID</label><input name="stripeAccountId" defaultValue={paymentSettings?.stripe_account_id || ""} placeholder="acct_…" /></div>
            <div className="field"><label>Statement descriptor</label><input name="statementDescriptor" defaultValue={paymentSettings?.statement_descriptor || ""} /></div>
          </StatefulForm>
          <p className="small muted">Club card receipts use connected-account destination charges. Platform subscription billing is separate and is not mixed into club payouts.</p>
        </div>

        <div className="card stack"><h2>Staff memberships</h2>
          <div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead><tbody>{members.map((member) => <tr key={member.id}><td>{member.full_name}</td><td>{member.email}</td><td>{member.role.replace("_", " ")}</td></tr>)}</tbody></table></div>
          <StatefulForm action={saveMembershipAction} className="form-grid" submitLabel="Save membership">
            <input type="hidden" name="clubId" value={clubId} />
            <div className="field"><label>Email</label><input type="email" name="email" required /></div>
            <div className="field"><label>Name</label><input name="fullName" /></div>
            <div className="field"><label>Role</label><select name="role"><option value="owner">Owner</option><option value="front_desk">Front Desk</option><option value="content_editor">Content Editor</option></select></div>
          </StatefulForm>
        </div>
      </div>
    </div>
  );
}
