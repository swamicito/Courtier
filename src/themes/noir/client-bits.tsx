"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { Club } from "@/lib/types";

const HeroScene = dynamic(() => import("./HeroScene").then((mod) => mod.HeroScene), {
  ssr: false,
  loading: () => null
});

function subscribeToMotionPreference(callback: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function webglCurrentlyUsable() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const canvas = document.createElement("canvas");
  return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
}

export function HeroBackdrop({ video, poster }: { video: string | null; poster: string | null }) {
  const webgl = useSyncExternalStore(subscribeToMotionPreference, webglCurrentlyUsable, () => true);
  if (video) {
    return (
      <video className="noir-hero-video" src={video} poster={poster || undefined} autoPlay muted loop playsInline preload="metadata" aria-label="Club atmosphere video" />
    );
  }
  return <div className="noir-hero-scene" aria-hidden>{webgl ? <HeroScene /> : null}</div>;
}

export function NoirNav({ club, base, shopEnabled, logo, mobileLogo }: { club: Club; base: string; shopEnabled: boolean; logo: string | null; mobileLogo?: string | null }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [menuOpen]);
  return (
    <>
      <nav className={`noir-nav ${scrolled ? "scrolled" : ""}`}>
        <Link className="noir-brand" href={base}>
          {logo ? (
            <picture>
              {mobileLogo ? <source media="(max-width: 900px)" srcSet={mobileLogo} /> : null}
              <img src={logo} alt={club.name} />
            </picture>
          ) : <span>{club.name}</span>}
        </Link>
        <div className="noir-links">
          <Link href={`${base}/programs/adult`}>Adult</Link>
          <Link href={`${base}/programs/junior`}>Junior</Link>
          <Link href={`${base}/updates`}>Updates</Link>
          <Link href={`${base}/contact`}>Contact</Link>
          {shopEnabled ? <Link href={`${base}/shop`}>Shop</Link> : null}
          <Link className="noir-cta" href={`${base}/court-rentals`}>Book a court</Link>
          <button
            type="button"
            className="noir-menu-btn"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span /><span /><span />
          </button>
        </div>
      </nav>
      {menuOpen ? (
        <div className="noir-mobile-menu" role="dialog" aria-modal="true">
          <button type="button" className="noir-mobile-close" aria-label="Close menu" onClick={() => setMenuOpen(false)}>&times;</button>
          <div className="noir-mobile-links">
            <Link href={base} onClick={() => setMenuOpen(false)}>Home</Link>
            <Link href={`${base}/court-rentals`} onClick={() => setMenuOpen(false)}>Book a court</Link>
            <Link href={`${base}/programs/adult`} onClick={() => setMenuOpen(false)}>Adult programs</Link>
            <Link href={`${base}/programs/junior`} onClick={() => setMenuOpen(false)}>Junior programs</Link>
            <Link href={`${base}/updates`} onClick={() => setMenuOpen(false)}>Updates</Link>
            {shopEnabled ? <Link href={`${base}/shop`} onClick={() => setMenuOpen(false)}>Shop</Link> : null}
            <Link href={`${base}/contact`} onClick={() => setMenuOpen(false)}>Contact</Link>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className={`noir-reveal ${visible ? "in" : ""} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

const marqueeItems = ["Book a court", "Year-round play", "Programs for every level", "Members & guests welcome"];

export function Marquee() {
  const row = marqueeItems.concat(marqueeItems);
  return (
    <div className="noir-marquee" aria-hidden>
      <div className="noir-marquee-track">
        {row.map((item, index) => (
          <span key={index} className="noir-marquee-item">{item}<i /></span>
        ))}
      </div>
    </div>
  );
}
