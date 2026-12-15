"use client";

import { useState } from "react";
import Link from "next/link";

export function ClubhouseNav({ base, clubName, logo }: { base: string; clubName: string; logo: string | null }) {
  const [open, setOpen] = useState(false);
  const links: Array<[string, string]> = [
    ["Programs", `${base}/programs`],
    ["Membership", `${base}/membership`],
    ["Schedule", `${base}/schedule`],
    ["Shop", `${base}/shop`],
    ["Visit", `${base}/visit`]
  ];
  return (
    <header className="ch-nav">
      <Link href={base} className="ch-brand" onClick={() => setOpen(false)}>
        {logo ? <img src={logo} alt={clubName} /> : <span className="ch-brand-text">{clubName}</span>}
      </Link>
      <nav className="ch-nav-links">
        {links.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
      </nav>
      <div className="ch-nav-ctas">
        <Link className="ch-button ch-button-ghost" href={`${base}/members`}>Member sign in</Link>
        <Link className="ch-button" href={`${base}/membership`}>Plan a tour</Link>
        <button
          type="button"
          className="ch-menu-toggle"
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          <span /><span /><span />
        </button>
      </div>
      {open ? (
        <nav className="ch-mobile-menu">
          {links.map(([label, href]) => (
            <Link key={href} href={href} onClick={() => setOpen(false)}>{label}</Link>
          ))}
          <Link href={`${base}/members`} onClick={() => setOpen(false)}>Member sign in</Link>
        </nav>
      ) : null}
    </header>
  );
}
