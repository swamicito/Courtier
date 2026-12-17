"use client";

import { useState } from "react";

const DEFAULT_SUBJECTS = [
  "Court booking question",
  "Programs & lessons",
  "Pro shop & stringing",
  "Membership & billing",
  "Feedback for the club",
  "Something else"
];

export function ContactForm({
  slug,
  className = "",
  style,
  defaultSubject = "Court booking question",
  subjectOptions
}: {
  slug: string;
  className?: string;
  style?: React.CSSProperties;
  defaultSubject?: string;
  subjectOptions?: string[];
}) {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const baseSubjects = subjectOptions?.length ? subjectOptions : DEFAULT_SUBJECTS;
  const subjects = baseSubjects.includes(defaultSubject) ? baseSubjects : [defaultSubject, ...baseSubjects];

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("sending");
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      const res = await fetch(`/clubs/${slug}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"), email: data.get("email"), phone: data.get("phone"),
          subject: data.get("subject"), message: data.get("message"), website: data.get("website")
        })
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
      <div className={className} style={style}>
        <h3 style={{ marginTop: 0 }}>Message received.</h3>
        <p style={{ opacity: 0.75, fontSize: 14.5, lineHeight: 1.6 }}>Thank you — your message has been sent to the club’s front desk team. They will follow up using the contact details you provided.</p>
      </div>
    );
  }

  return (
    <form className={className} style={style} onSubmit={onSubmit}>
      <div style={{ display: "grid", gap: 12 }}>
        <div className="contact-form-row">
          <label className="contact-field">Name
            <input name="name" required autoComplete="name" />
          </label>
          <label className="contact-field">Email
            <input name="email" type="email" required autoComplete="email" />
          </label>
        </div>
        <label className="contact-field">Phone <span style={{ opacity: 0.5, fontWeight: 400 }}>optional</span>
          <input name="phone" type="tel" autoComplete="tel" />
        </label>
        <label className="contact-field">Subject
          <select name="subject" defaultValue={defaultSubject}>
            {subjects.map((subject) => <option key={subject}>{subject}</option>)}
          </select>
        </label>
        <label className="contact-field">Message
          <textarea name="message" rows={4} required placeholder="What can the club help with?" />
        </label>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" style={{ position: "absolute", left: -9999, opacity: 0, height: 1, width: 1 }} aria-hidden="true" />
        {state === "error" ? <p style={{ color: "#ff9d8a", fontSize: 13.5, margin: 0, fontWeight: 600 }}>{error}</p> : null}
        <button className="noir-cta" type="submit" disabled={state === "sending"} style={{ justifySelf: "start", cursor: "pointer", border: "none", fontFamily: "inherit" }}>
          {state === "sending" ? "Sending…" : "Send to the front desk"}
        </button>
      </div>
    </form>
  );
}
