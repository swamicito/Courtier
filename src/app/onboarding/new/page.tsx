import Link from "next/link";
import { createClubAction } from "@/server/actions/content";
import { StatefulForm } from "@/components/StatefulForm";
import { BallMark } from "@/components/BrandLogo";

const timezones = ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Europe/London"];

export default function NewClub() {
  return (
    <main className="platform-shell">
      <nav className="platform-nav"><Link href="/" className="logo-lockup"><BallMark size={28} /> Courtier</Link></nav>
      <section className="narrow" style={{ padding: "48px 0 80px" }}>
        <div className="card stack">
          <span className="eyebrow">Step 1 of 4</span>
          <h1>Tell us about the club.</h1>
          <p className="lede">Identity, contact details, location, timezone, and default hours start here. Everything can be edited later without code.</p>
          <StatefulForm action={createClubAction} className="form-grid" submitLabel="Create club and continue">
            <>
                  <div className="field full"><label>Club name</label><input name="name" required defaultValue={""} placeholder="Example Tennis Club" /></div>
                  <div className="field"><label>Contact email</label><input name="contactEmail" type="email" required defaultValue={""} /></div>
                  <div className="field"><label>Phone</label><input name="phone" required defaultValue={""} /></div>
                  <div className="field full"><label>Address line 1</label><input name="addressLine1" required defaultValue={""} /></div>
                  <div className="field full"><label>Address line 2</label><input name="addressLine2" defaultValue={""} /></div>
                  <div className="field"><label>City</label><input name="city" required defaultValue={""} /></div>
                  <div className="field"><label>State / region</label><input name="region" required defaultValue={""} /></div>
                  <div className="field"><label>Postal code</label><input name="postalCode" required defaultValue={""} /></div>
                  <div className="field"><label>Country</label><input name="country" defaultValue={"US"} /></div>
                  <div className="field full"><label>Club timezone</label><select name="timezone" defaultValue={"America/New_York"}>{timezones.map((tz) => <option key={tz} value={tz}>{tz}</option>)}</select></div>
                  <div className="field full"><label>Short club description</label><textarea name="description" defaultValue={""} placeholder="What should players know first?" /></div>
                </>
          </StatefulForm>
        </div>
      </section>
    </main>
  );
}
