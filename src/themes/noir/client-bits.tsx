"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { Club } from "@/lib/types";

const HeroScene = dynamic(() => import("./HeroScene").then((mod) => mod.HeroScene), {
  ssr: false,
  loading: () => null
});

export function HeroBackdrop({ video, poster }: { video: string | null; poster: string | null }) {
  const [webgl, setWebgl] = useState(true);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canvas = document.createElement("canvas");
    const supported = Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    if (reduced || !supported) setWebgl(false);
  }, []);
  if (video) {
    return (
      <video className="noir-hero-video" src={video} poster={poster || undefined} autoPlay muted loop playsInline preload="metadata" aria-label="Club atmosphere video" />
    );
  }
  return <div className="noir-hero-scene" aria-hidden>{webgl ? <HeroScene /> : null}</div>;
}

export function NoirNav({ club, base, shopEnabled, logo }: { club: Club; base: string; shopEnabled: boolean; logo: string | null }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <nav className={`noir-nav ${scrolled ? "scrolled" : ""}`}>
      <Link className="noir-brand" href={base}>
        {logo ? <img src={logo} alt="" /> : null}
        <span>{club.name}</span>
      </Link>
      <div className="noir-links">
        <Link href={`${base}/programs/adult`}>Adult</Link>
        <Link href={`${base}/programs/junior`}>Junior</Link>
        <Link href={`${base}/updates`}>Updates</Link>
        <Link href={`${base}/contact`}>Contact</Link>
        {shopEnabled ? <Link href={`${base}/shop`}>Shop</Link> : null}
        <Link className="noir-cta" href={`${base}/court-rentals`}>Book a court</Link>
      </div>
    </nav>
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
