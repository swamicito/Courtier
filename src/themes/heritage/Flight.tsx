'use client'
import { useEffect, useRef } from 'react'
import type { Content } from './content'

export function Flight({ hero, asset }: { hero: Content['hero']; asset: (key: string) => string }) {
  const movie = useRef<HTMLVideoElement>(null)
  const wide = asset(hero.film)
  const narrow = asset(hero.mobile)

  useEffect(() => {
    const video = movie.current!
    if (!video || !window.matchMedia) return
    const portrait = matchMedia('(max-width: 730px), (max-aspect-ratio: 1/1)')
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    const saveData = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)
    let alive = true

    function selectedSource() {
      return portrait.matches ? narrow || wide : wide || narrow
    }

    function start() {
      if (!alive || reduce.matches || saveData()) return
      const src = selectedSource()
      if (!src) return
      if (video.getAttribute('src') !== src) video.src = src
      video.muted = true
      video.loop = true
      video.preload = 'auto'
      const attempt = video.play()
      if (attempt) {
        attempt.catch(() => {
          window.addEventListener('pointerdown', start, { once: true, passive: true })
          window.addEventListener('touchstart', start, { once: true, passive: true })
        })
      }
    }

    function ready() {
      video.classList.add('wf-ready')
    }

    function reset() {
      video.pause()
      video.classList.remove('wf-ready')
      video.removeAttribute('src')
      video.load()
      start()
    }

    function resume() {
      if (!document.hidden && video.paused) start()
    }

    video.addEventListener('loadeddata', ready)
    video.addEventListener('playing', ready)
    video.addEventListener('pause', resume)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('scroll', resume, { passive: true })
    window.addEventListener('pointerdown', resume, { passive: true })
    window.addEventListener('touchstart', resume, { passive: true })
    portrait.addEventListener('change', reset)
    reduce.addEventListener('change', reset)
    start()

    return () => {
      alive = false
      video.removeEventListener('loadeddata', ready)
      video.removeEventListener('playing', ready)
      video.removeEventListener('pause', resume)
      document.removeEventListener('visibilitychange', resume)
      portrait.removeEventListener('change', reset)
      reduce.removeEventListener('change', reset)
      window.removeEventListener('scroll', resume)
      window.removeEventListener('pointerdown', start)
      window.removeEventListener('touchstart', start)
      window.removeEventListener('pointerdown', resume)
      window.removeEventListener('touchstart', resume)
      video.pause()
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
        autoPlay
        muted
        loop
        playsInline
        disablePictureInPicture
        aria-hidden="true"
        preload="auto"
        onError={(e) => e.currentTarget.classList.remove('wf-ready')}
      />
    </>
  )
}
