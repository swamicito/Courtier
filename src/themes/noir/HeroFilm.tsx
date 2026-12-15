"use client";

import { useEffect, useRef, type ReactNode } from "react";

type Props = { src: string; poster: string; mobileSrc?: string | null; mobilePoster?: string | null; children: ReactNode };

export function HeroFilm({ src, poster, mobileSrc, mobilePoster, children }: Props) {
  const intro = useRef<HTMLElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const dim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = intro.current!;
    const video = film.current!;
    const media = video.parentElement!;
    const dimmer = dim.current!;
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const narrow = matchMedia("(max-width: 799px)");
    let disconnect: (() => void) | undefined;

    function effectiveSrc() {
      return narrow.matches && mobileSrc ? mobileSrc : src;
    }

    function configure() {
      disconnect?.();
      disconnect = undefined;
      if (!motion.matches) return;

      // Narrow/touch devices get continuous playback: hardware decoders are
      // built for forward play, not rapid seeking, so scroll-scrubbing stutters
      // on phones. The scroll-linked parallax and dimming still apply.
      const scrub = !narrow.matches;
      let frame = 0;
      let visible = false;
      let progress = -1;
      let lastTime = 0;
      let lastSeek = -Infinity;

      function schedule() {
        if (visible && !frame && !document.hidden) frame = requestAnimationFrame(update);
      }

      function seek(now: number) {
        if (!visible || video.seeking || !Number.isFinite(video.duration)) return;
        const time = progress * Math.max(0, video.duration - 1 / 24);
        if (Math.abs(video.currentTime - time) < 1 / 48) return;
        // Keep the transform at display refresh rate but leave time to decode each seek.
        if (now - lastSeek < 32) {
          schedule();
          return;
        }
        lastSeek = now;
        video.currentTime = time;
      }

      function update(now: number) {
        frame = 0;
        if (!visible) return;
        const rect = section.getBoundingClientRect();
        const distance = Math.max(1, rect.height - video.clientHeight);
        const target = Math.min(1, Math.max(0, -rect.top / distance));
        const elapsed = lastTime ? Math.min(50, now - lastTime) : 16;
        lastTime = now;
        if (progress < 0 || Math.abs(target - progress) < 0.001) progress = target;
        else progress += (target - progress) * (1 - Math.exp(-elapsed / 65));

        media.style.transform = `translate3d(0,${progress * 4}%,0) scale(${1.01 + progress * 0.115})`;
        // The film carries the opening sections, so it darkens progressively for
        // readability and lands exactly on the page background as the track ends.
        dimmer.style.opacity = String(progress * progress * (3 - 2 * progress));
        if (scrub) seek(now);
        if (progress !== target) schedule();
      }

      function reveal() {
        video.style.opacity = "1";
        schedule();
      }
      function fallback() {
        video.style.opacity = "0";
      }

      const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) {
          lastTime = 0;
          progress = -1;
          if (!scrub && !video.paused) video.pause();
          return;
        }
        const wanted = effectiveSrc();
        if (video.getAttribute("src") !== wanted) video.src = wanted;
        if (!scrub) {
          video.loop = true;
          video.muted = true;
          const tryPlay = () => {
            const attempt = video.play();
            if (attempt) attempt.then(() => { video.style.opacity = ""; }).catch(() => { video.style.opacity = "0"; });
          };
          tryPlay();
          // Autoplay-blocked browsers (e.g. Brave) reject the first play() but
          // must allow playback after any user gesture — retry on first touch
          // or scroll, which on a phone is effectively immediate.
          const retry = () => {
            if (!video.paused) { window.removeEventListener("pointerdown", retry); window.removeEventListener("touchstart", retry); window.removeEventListener("scroll", retry); return; }
            video.muted = true;
            video.style.opacity = "";
            const attempt = video.play();
            if (attempt) attempt.then(() => {
              window.removeEventListener("pointerdown", retry);
              window.removeEventListener("touchstart", retry);
              window.removeEventListener("scroll", retry);
            }).catch(() => {});
          };
          window.addEventListener("pointerdown", retry, { passive: true });
          window.addEventListener("touchstart", retry, { passive: true });
          window.addEventListener("scroll", retry, { passive: true });
        }
        schedule();
      });
      observer.observe(section);
      video.addEventListener("loadeddata", reveal);
      video.addEventListener("error", fallback);
      video.addEventListener("seeked", schedule);
      window.addEventListener("scroll", schedule, { passive: true });
      window.addEventListener("resize", schedule);
      document.addEventListener("visibilitychange", schedule);
      if (!scrub) {
        // playback mode: keep parallax/dim easing alive while visible
        const tick = () => { if (visible && !document.hidden) { if (!frame) frame = requestAnimationFrame(update); } };
        video.addEventListener("playing", tick);
        window.addEventListener("scroll", tick, { passive: true });
      }
      disconnect = () => {
        observer.disconnect();
        cancelAnimationFrame(frame);
        window.removeEventListener("scroll", schedule);
        window.removeEventListener("resize", schedule);
        document.removeEventListener("visibilitychange", schedule);
        video.removeEventListener("loadeddata", reveal);
        video.removeEventListener("seeked", schedule);
        video.removeEventListener("error", fallback);
        media.removeAttribute("style");
        dimmer.removeAttribute("style");
        video.removeAttribute("style");
        video.removeAttribute("src");
        video.load();
      };
    }

    configure();
    motion.addEventListener("change", configure);
    narrow.addEventListener("change", configure);
    return () => {
      motion.removeEventListener("change", configure);
      narrow.removeEventListener("change", configure);
      disconnect?.();
    };
  }, [src, mobileSrc]);

  return (
    <section className="noir-intro" ref={intro}>
      <div className="noir-stage" aria-hidden="true">
        <div className="noir-film">
          <picture>
            {mobilePoster ? <source media="(max-width: 799px)" srcSet={mobilePoster} /> : null}
            <img src={poster} alt="" fetchPriority="high" />
          </picture>
          <video ref={film} muted playsInline disablePictureInPicture preload="auto" poster={poster} />
        </div>
        <div className="noir-film-dim" ref={dim} />
      </div>
      <div className="noir-film-flow">{children}</div>
    </section>
  );
}
