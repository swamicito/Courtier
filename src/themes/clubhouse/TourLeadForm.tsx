"use client";

import { useState } from "react";

const WINDOWS: Array<[string, string]> = [
  ["weekday_morning", "Weekday mornings"],
  ["weekday_midday", "Weekday midday"],
  ["weekday_evening", "Weekday evenings"],
  ["weekend", "Weekends"]
];
const INTERESTS: Array<[string, string]> = [
  ["tennis", "Tennis"],
  ["squash", "Squash"],
  ["fitness", "Fitness"],
  ["aquatics", "Pool"],
  ["family", "Family / junior"],
  ["dining", "Serve Bistro"]
];

export function TourLeadForm({ slug, base }: { slug: string; base: string }) {
  const [state, setState] = useState<"idle" | "submitting" | "done" | "error">("idle");
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("submitting");
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = {
      name: data.get("name"),
      email: data.get("email"),
      phone: data.get("phone"),
      notes: data.get("notes"),
      preferredWindows: data.getAll("windows"),
      householdInterest: data.getAll("interests"),
      preferredReply: data.get("reply") || "email",
      website: data.get("website")
    };
    try {
      const res = await fetch(`/clubs/${slug}/api/tour-lead`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Something went wrong — please try again.");
      }
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong — please try again.");
      setState("error");
    }
  }

  if (state === "done") {
    return (
      <div className="ch-tour-form ch-tour-success">
        <h3>Thank you — the club has your note.</h3>
        <p>Membership staff will reply within one business day using your preferred method. No time is booked yet — a real person will confirm the actual window with you.</p>
        <a className="ch-button ch-button-ghost" href={`${base}/visit`}>Plan the rest of your visit</a>
      </div>
    );
  }

  return (
    <form className="ch-tour-form" onSubmit={onSubmit}>
      <div className="ch-field">
        <label htmlFor="tl-name">Your name</label>
        <input id="tl-name" name="name" required autoComplete="name" />
      </div>
      <div className="ch-field-row">
        <div className="ch-field">
          <label htmlFor="tl-email">Email</label>
          <input id="tl-email" name="email" type="email" required autoComplete="email" />
        </div>
        <div className="ch-field">
          <label htmlFor="tl-phone">Phone <span className="ch-optional">optional</span></label>
          <input id="tl-phone" name="phone" type="tel" autoComplete="tel" />
        </div>
      </div>
      <fieldset className="ch-fieldset">
        <legend>When is your household usually free?</legend>
        <div className="ch-check-grid">
          {WINDOWS.map(([value, label]) => (
            <label key={value} className="ch-check"><input type="checkbox" name="windows" value={value} /><span>{label}</span></label>
          ))}
        </div>
      </fieldset>
      <fieldset className="ch-fieldset">
        <legend>What are you curious about?</legend>
        <div className="ch-check-grid">
          {INTERESTS.map(([value, label]) => (
            <label key={value} className="ch-check"><input type="checkbox" name="interests" value={value} /><span>{label}</span></label>
          ))}
        </div>
      </fieldset>
      <div className="ch-field">
        <label htmlFor="tl-reply">Preferred reply</label>
        <select id="tl-reply" name="reply" defaultValue="email">
          <option value="email">Email</option>
          <option value="phone">Phone call</option>
          <option value="text">Text message</option>
        </select>
      </div>
      <div className="ch-field">
        <label htmlFor="tl-notes">Anything we should know? <span className="ch-optional">optional</span></label>
        <textarea id="tl-notes" name="notes" rows={3} placeholder="Ages of the kids, current NTRP, what you're looking for…" />
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="ch-honeypot" aria-hidden="true" />
      {state === "error" ? <p className="ch-form-error">{error}</p> : null}
      <button className="ch-button ch-button-lg" type="submit" disabled={state === "submitting"}>
        {state === "submitting" ? "Sending…" : "Request a tour"}
      </button>
      <p className="ch-form-note">This sends a note to membership staff — it does not book a time or commit you to anything.</p>
    </form>
  );
}
