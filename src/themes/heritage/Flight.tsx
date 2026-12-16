'use client'
import { useEffect, useRef, useState } from 'react'
import type { Content } from './content'
export function Flight({ hero, asset }: { hero: Content['hero']; asset: (key: string) => string }) {
  const movie = useRef<HTMLVideoElement>(null),
    control = useRef(() => {}),
    [playing, setPlaying] = useState(false)
  const wide = asset(hero.film),
    narrow = asset(hero.mobile)
  useEffect(() => {
    if (!window.matchMedia) return
    const v = movie.current!,
      stage = v.closest<HTMLElement>('.wf-intro')!,
      top = v.parentElement!
    const portrait = matchMedia('(max-width: 730px), (max-aspect-ratio: 1/1)'),
      reduce = matchMedia('(prefers-reduced-motion: reduce)')
    const save = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection
      ?.saveData
    let frame = 0,
      target = 0,
      held = false,
      alive = true,
      visible = true,
      lastY = window.scrollY
    function seek() {
      if (!visible || held || !v.paused || !v.duration || v.seeking || !v.hasAttribute('src'))
        return
      const seconds = target * (v.duration - 0.045)
      if (Math.abs(v.currentTime - seconds) > 0.023) v.currentTime = seconds
    }
    function draw() {
      frame = 0
      if (!visible) return
      const box = stage.getBoundingClientRect()
      const travel = Math.max(1, box.height - top.offsetHeight)
      target = Math.min(1, Math.max(0, -box.top / travel))
      const moved = Math.abs(window.scrollY - lastY) > 2
      if (moved) lastY = window.scrollY
      if (reduce.matches || portrait.matches || save) return
      if (moved && (!v.paused || held)) {
        v.pause()
        held = false
      }
      if (held || !v.paused) return
      top.style.setProperty('--drift', String(1 + target * 0.045))
      top.style.setProperty('--veil', String(Math.max(0, target - 0.76) * 1.75))
      if (target > 0 && !v.hasAttribute('src') && wide) v.src = wide
      seek()
    }
    function queue() {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    function reset() {
      held = false
      v.pause()
      v.classList.remove('wf-ready')
      v.removeAttribute('src')
      v.load()
      top.style.removeProperty('--drift')
      top.style.removeProperty('--veil')
      if (!reduce.matches && !portrait.matches && !save && wide) {
        v.src = wide
        v.preload = 'auto'
      }
      queue()
    }
    function pause() {
      if (!v.paused) {
        v.pause()
        held = true
      }
    }
    function hide() {
      if (document.hidden) pause()
    }
    function ready() {
      v.classList.add('wf-ready')
      seek()
    }
    function end() {
      held = true
      setPlaying(false)
    }
    control.current = () => {
      if (!v.paused) {
        pause()
        return
      }
      const src = portrait.matches ? narrow || wide : wide || narrow
      if (!src) return
      held = true
      top.style.setProperty('--veil', '0')
      if (!v.hasAttribute('src')) v.src = src
      if (v.ended || v.currentTime > v.duration - 0.2) v.currentTime = 0
      v.muted = true
      v.play().catch(() => {
        if (alive) setPlaying(false)
      })
    }
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([e]) => {
            visible = e.isIntersecting
            if (!visible) pause()
            else queue()
          })
    observer?.observe(stage)
    v.addEventListener('loadeddata', ready)
    v.addEventListener('seeked', seek)
    v.addEventListener('ended', end)
    reduce.addEventListener('change', reset)
    portrait.addEventListener('change', reset)
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    document.addEventListener('visibilitychange', hide)
    reset()
    return () => {
      alive = false
      observer?.disconnect()
      window.removeEventListener('scroll', queue)
      window.removeEventListener('resize', queue)
      cancelAnimationFrame(frame)
      v.removeEventListener('loadeddata', ready)
      v.removeEventListener('seeked', seek)
      v.removeEventListener('ended', end)
      document.removeEventListener('visibilitychange', hide)
      reduce.removeEventListener('change', reset)
      portrait.removeEventListener('change', reset)
      v.pause()
    }
  }, [wide, narrow])
  return (
    <>
      <picture>
        <source media="(max-width: 730px), (max-aspect-ratio: 1/1)" srcSet={asset(hero.portrait)} />
        <img fetchPriority="high" src={asset(hero.poster)} alt="" />
      </picture>
      <video
        ref={movie}
        muted
        playsInline
        disablePictureInPicture
        aria-hidden="true"
        preload="none"
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={(e) => {
          e.currentTarget.classList.remove('wf-ready')
          setPlaying(false)
        }}
      />
      {(wide || narrow) && (
        <button
          className="wf-play"
          aria-label={playing ? 'Pause film' : 'Play film'}
          onClick={() => control.current()}
        >
          <span>
            <svg viewBox="0 0 24 24" fill="currentColor" width="18" aria-hidden="true">
              <path d={playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4v16l13-8z'} />
            </svg>
          </span>
          {playing ? 'Pause film' : 'Play film'}
        </button>
      )}
    </>
  )
}
