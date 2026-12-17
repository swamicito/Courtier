"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { nav, type Club, type Page } from "./content";
import "./silver.css";

export type BirchProps = {
  page: Page;
  club: Club;
  links: Record<Page, string>;
  images: Record<string, string>;
  booking?: ReactNode;
  shop?: ReactNode;
  openings?: ReactNode;
  notices?: ReactNode;
  inquiries?: Partial<Record<Page, ReactNode>>;
};

function media(src: string | undefined, alt = "", className = "", loading?: "eager" | "lazy") {
  if (!src) return <div className={`ls-missing-media ${className}`} aria-hidden="true" />;
  return <img className={className || undefined} src={src} alt={alt} loading={loading} />;
}

export function Birch({ page: activePage, club, links, images, booking, shop, openings, notices, inquiries = {} }: BirchProps) {
  const [menu, setMenu] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function onEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenu(false);
        toggle.current?.focus();
      }
    }
    if (menu) document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [menu]);

  const logo = (
    <a href={links.home} className="ls-logo" aria-label={`${club.name} home`} onClick={() => setMenu(false)}>
      {media(images[club.logo], club.name)}
    </a>
  );

  const go = (id: Page, title = nav[id], className = "") => (
    <a
      key={id}
      onClick={() => setMenu(false)}
      className={className || undefined}
      href={links[id]}
      aria-current={activePage === id ? "page" : undefined}
    >
      {title}
    </a>
  );

  const bookButton = go("book", "Book a court", "ls-btn");
  const navLinks = (ids: Page[]) => ids.map((id) => go(id));
  const phone = <a href={`tel:${club.phone.replace(/\D/g, "")}`}>{club.phone}</a>;
  const email = <a href={`mailto:${club.email}`}>{club.email}</a>;

  const inquiryBlock = (page: Page, heading = "Ask the front desk.") => {
    const inquiry = inquiries[page];
    if (!inquiry) return null;
    return (
      <div className="ls-inquiry" id="ls-inquiry">
        <small>Front desk inquiry</small>
        <h3>{heading}</h3>
        {inquiry}
      </div>
    );
  };

  const list = (options: Array<[string, string]>) => (
    <div className="ls-list">
      {options.map(([title, body]) => (
        <details key={title}>
          <summary>{title}</summary>
          <p>{body}</p>
          <a className="ls-line" href="#ls-inquiry">Ask the desk</a>
        </details>
      ))}
    </div>
  );

  const cards = (
    <div className="ls-cards">
      {club.paths.map((path) => (
        <a href={links[path.id]} key={path.id}>
          {media(images[path.image], "", "ls-card-image", "lazy")}
          <small>{path.label}</small>
          <h3>{path.name} <span aria-hidden="true">↗</span></h3>
          <p>{path.desc}</p>
        </a>
      ))}
    </div>
  );

  const panel = (tag: string, title: string, imageKey: string, body: ReactNode, inquiry?: ReactNode) => (
    <section className="ls-wrap ls-panel">
      <div>
        <small>{tag}</small>
        <h1>{title}</h1>
        {body}
        {inquiry}
      </div>
      {media(images[imageKey], "", "ls-panel-image")}
    </section>
  );

  const pathway = club.paths.find((path) => path.id === activePage);

  function pageBody() {
    if (pathway) {
      return panel(
        pathway.label,
        pathway.name,
        pathway.image,
        <>
          <p>{pathway.desc}</p>
          {list(pathway.options)}
          {go("programs", "All programs", "ls-line")}
        </>,
        inquiryBlock(activePage, activePage === "junior" ? "Ask about junior programs." : activePage === "lessons" ? "Request a lesson." : "Ask about adult tennis.")
      );
    }

    switch (activePage) {
      case "home":
        return (
          <>
            <section className="ls-hero">
              <div className="ls-copy">
                <small>{club.place} <i aria-hidden="true" /> Est. {club.year}</small>
                <h1>{club.title[0]} <em>{club.title[1]}</em></h1>
                <p>{club.intro}</p>
                <div className="ls-actions">
                  {bookButton}
                  {go("programs", "Explore programs", "ls-line")}
                </div>
              </div>
              <figure>
                {media(images[club.hero], "A player tosses the ball for a serve on a Little Silver court", "ls-hero-image")}
              </figure>
            </section>
            {openings}
            {notices}
            <section className="ls-wrap">
              <small>On the courts</small>
              <h2>Find your <em>game.</em></h2>
              {cards}
            </section>
            <section className="ls-green">
              {media(images["lstc-shop.webp"], "Racquet and tennis balls ready for play", "", "lazy")}
              <div>
                <small>Birch Avenue pro shop</small>
                <h2>Fresh strings <em>by tomorrow.</em></h2>
                <p>Drop off your racquet at the club. Ask the team about string choice, tension and next-day pickup.</p>
                {go("shop", "Visit the shop", "ls-line")}
              </div>
            </section>
            <section className="ls-wrap ls-split">
              <div>
                <small>Recurring court time</small>
                <h2>Keep your <em>usual time.</em></h2>
                {go("contracts", "Explore contracts", "ls-line")}
              </div>
              {list(club.contracts)}
            </section>
          </>
        );
      case "programs":
        return (
          <section className="ls-wrap">
            <small>Lessons, leagues & camp</small>
            <h1>Ways to <em>play.</em></h1>
            {cards}
          </section>
        );
      case "book":
        return (
          <section className="ls-wrap">
            <small>Open court time</small>
            <h1>Book a <em>court.</em></h1>
            <div className="ls-booking-module">{booking}</div>
            <p className="ls-contract-note">For a regular weekly spot, {go("contracts", "explore contracts", "ls-line")}</p>
          </section>
        );
      case "contracts":
        return panel(
          "Seasonal play",
          "Court contracts",
          "lstc-outdoors.webp",
          <>
            <p>Make tennis a standing date. Call {phone} for contract availability, allocations and current terms.</p>
            {list(club.contracts)}
            {go("book", "Single court time", "ls-line")}
          </>,
          inquiryBlock("contracts", "Ask about contract time.")
        );
      case "shop": {
        const servicePanel = panel(
          "Equipment & service",
          "Pro shop",
          "lstc-shop.webp",
          <>
            <p>Pick up equipment and arrange service at the front desk. Call {phone} for prices and timing.</p>
            {list(club.products)}
          </>,
          inquiryBlock("shop", "Ask the pro shop.")
        );
        if (!shop) return servicePanel;
        return (
          <>
            {servicePanel}
            <section className="ls-wrap ls-shop-full">
              <small>Reserve online</small>
              <h2>Pickup <em>checkout.</em></h2>
              {shop}
            </section>
          </>
        );
      }
      case "coaches":
        return panel(
          "The teaching team",
          "Meet the pros",
          "lstc-lessons.webp",
          <>
            <p>Call {phone} to find a coach for your level or ask for a familiar face.</p>
            <ul className="ls-coach-list">
              {club.coaches.map((coach) => (
                <li key={coach.name}>
                  <strong>{coach.name}</strong>
                  {coach.role ? <span>{coach.role}</span> : null}
                </li>
              ))}
            </ul>
            {go("lessons", "Private lessons", "ls-btn")}
          </>,
          inquiryBlock("coaches", "Request a coach.")
        );
      default:
        return panel(
          "Visit us",
          "On Birch Avenue",
          "lstc-contracts.webp",
          <>
            <p>{club.address}</p>
            <a
              className="ls-btn"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(club.address)}`}
              target="_blank"
              rel="noreferrer"
            >
              Get directions
            </a>
            <h3>Front desk</h3>
            <p>{phone}<br />{email}</p>
            <p>Call ahead for court availability, seasonal hours or a lesson with a pro.</p>
          </>,
          inquiryBlock("contact", "Send a message.")
        );
    }
  }

  return (
    <div className="ls">
      <a className="ls-skip" href="#ls-main">Skip to content</a>
      <header>
        <nav aria-label="Primary left">{navLinks(["programs", "contracts", "coaches"])}</nav>
        {logo}
        <nav aria-label="Primary right">
          {navLinks(["shop", "contact"])}
          {bookButton}
        </nav>
        <button ref={toggle} type="button" onClick={() => setMenu((open) => !open)} aria-expanded={menu} aria-controls="ls-mobile-menu">
          {menu ? "Close ×" : "☰  Menu"}
        </button>
        <div>{bookButton}</div>
        {menu ? (
          <nav className="ls-menu" id="ls-mobile-menu" aria-label="Mobile">
            {navLinks(["home", "book", "programs", "adult", "junior", "lessons", "contracts", "coaches", "shop", "contact"])}
          </nav>
        ) : null}
      </header>
      <main tabIndex={-1} id="ls-main">
        {pageBody()}
      </main>
      <footer>
        {logo}
        <div>
          <strong>{club.name}</strong>
          <p>{club.address}</p>
        </div>
        <div>
          {phone}
          <br />
          {email}
        </div>
        {go("contact", "Directions", "ls-line")}
      </footer>
    </div>
  );
}
