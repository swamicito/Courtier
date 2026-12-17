'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { programs, type Club, type Page, type Slot, type Program } from './content'
import './varsity.css'
type Props = {
  club: Club
  page: Page
  asset: (key: string) => string
  href: (page: Page) => string
  render: (slot: Slot, track?: Program) => ReactNode
}
const paths = {
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  up: 'M5 19 19 5M5 5h14v14',
  down: 'M6 9l6 6 6-6',
  menu: 'M2 7h20M2 16h20',
  close: 'm4 4 16 16M4 20 20 4',
  player: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2',
  juniors:
    'M9 15a6.2 7.8 42 1 1 8.4-11.3A6.2 7.8 42 0 1 9 15ZM9 15l-6 6m3-9v6h6M2 20l2 2M10 6l7 7m-4-9 6 6m-8 2 7-7M9 10l6-6',
  adults: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M6 4a10 10 0 0 1-3 12M18 20a10 10 0 0 1 3-12',
  lessons: 'M2 19h20M4 18V5h16v13M4 8h16M4 16h16M12 5v13M7 8v8m10-8v8M7 12h10',
  summer:
    'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  pickleball:
    'M8 14C5 10 8 6 12 3c3-2 5 0 7 2s4 4 2 7c-3 4-7 7-11 4l-5 6-3-3 6-5ZM8 9l7 7M19 21a2 2 0 1 1 4 0 2 2 0 0 1-4 0',
  bag: 'M4 7h16l1 15H3L4 7ZM8 10V6a4 4 0 0 1 8 0v4',
  pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  pause: 'M9 6v12m6-12v12',
  play: 'M8 5v14l11-7Z',
  check: 'm3 13 6 6L21 5',
}
export function Icon({ id }: { id: keyof typeof paths }) {
  return (
    <svg
      width="22"
      height="22"
      aria-hidden="true"
      viewBox="0 0 24 24"
      stroke="currentColor"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={id === 'pause' ? 3 : 1.65}
    >
      <path d={paths[id]} />
    </svg>
  )
}
function Film({ hero, asset }: { hero: Club['hero']; asset: Props['asset'] }) {
  const video = useRef<HTMLVideoElement>(null)
  const wide = asset(hero.desktop)
  const tall = asset(hero.mobile) || wide

  useEffect(() => {
    const v = video.current!
    if (!v || !window.matchMedia) return
    const portrait = matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)')
    const quiet = matchMedia('(prefers-reduced-motion:reduce)')
    const saving = () =>
      !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    let alive = true

    function start() {
      if (!alive || quiet.matches || saving()) return
      const file = portrait.matches ? tall : wide
      if (!file) return
      if (v.getAttribute('src') !== file) v.src = file
      v.muted = true
      v.loop = true
      v.preload = 'auto'
      const attempt = v.play()
      if (attempt) {
        attempt.catch(() => {
          window.addEventListener('pointerdown', start, { once: true, passive: true })
          window.addEventListener('touchstart', start, { once: true, passive: true })
        })
      }
    }

    function ready() {
      v.classList.add('ready')
    }

    function reset() {
      v.pause()
      v.classList.remove('ready')
      v.removeAttribute('src')
      v.load()
      start()
    }

    function resume() {
      if (!document.hidden && v.paused) start()
    }

    v.addEventListener('loadeddata', ready)
    v.addEventListener('playing', ready)
    v.addEventListener('pause', resume)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('scroll', resume, { passive: true })
    window.addEventListener('pointerdown', resume, { passive: true })
    window.addEventListener('touchstart', resume, { passive: true })
    quiet.addEventListener('change', reset)
    portrait.addEventListener('change', reset)
    start()

    return () => {
      alive = false
      v.removeEventListener('loadeddata', ready)
      v.removeEventListener('playing', ready)
      v.removeEventListener('pause', resume)
      quiet.removeEventListener('change', reset)
      portrait.removeEventListener('change', reset)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('scroll', resume)
      window.removeEventListener('pointerdown', start)
      window.removeEventListener('touchstart', start)
      window.removeEventListener('pointerdown', resume)
      window.removeEventListener('touchstart', resume)
      v.pause()
    }
  }, [wide, tall])

  return (
    <>
      <picture>
        <source
          media="(max-width:760px), (max-aspect-ratio: 1/1)"
          srcSet={asset(hero.tallPoster)}
        />
        <img alt="" fetchPriority="high" src={asset(hero.widePoster)} />
      </picture>
      <video
        ref={video}
        aria-hidden="true"
        preload="auto"
        autoPlay
        muted
        loop
        playsInline
        disablePictureInPicture
        onError={(e) => e.currentTarget.classList.remove('ready')}
      />
    </>
  )
}
function Diagram({ track }: { track: Program }) {
  const i = programs.indexOf(track),
    x = [282, 103, 228, 148, 301][i]
  return (
    <svg
      className="gs-diagram"
      preserveAspectRatio="xMidYMid slice"
      viewBox="0 0 400 312"
      aria-hidden="true"
    >
      <g fill="none" stroke="#b2ceff" strokeWidth="1.4" transform="rotate(-15 200 156)">
        <path fill="#11419d" d="M70-56h260v500H70z" />
        <path d="M101-56v500M299-56v500M101 20h198v272H101zM200 20v272M60 156h280" />
        <path stroke="#fff" strokeWidth="5" d="M59 156h282" />
        <path
          stroke="#e7ff00"
          strokeWidth="3"
          strokeDasharray="7 6"
          d={'M96 399 Q125 132 ' + x + ' 84'}
        />
        <circle cx={x} cy="84" r="46" fill="#e7ff0022" stroke="#e7ff00" />
        <circle cx={x} cy="84" r="30" stroke="#e7ff00" />
        <circle cx={x} cy="84" r="12" fill="#e7ff00" stroke="none" />
      </g>
    </svg>
  )
}
export function Varsity({ club: c, page, asset, href, render }: Props) {
  const [menu, setMenu] = useState(''),
    [track, choose] = useState(c.programs[0])
  const nav = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    setMenu('')
  }, [page])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (menu && e.key === 'Escape') {
        setMenu('')
        trigger.current?.focus()
      }
    }
    const away = (e: Event) => {
      if (!nav.current?.contains(e.target as Node)) setMenu('')
    }
    document.addEventListener('keydown', esc)
    document.addEventListener('pointerdown', away)
    document.addEventListener('focusin', away)
    return () => {
      document.removeEventListener('keydown', esc)
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('focusin', away)
    }
  }, [menu])
  const link = (id: Page, label: ReactNode, cls = '') => (
    <a
      href={href(id)}
      key={id}
      className={cls}
      aria-current={page === id ? 'page' : undefined}
      onClick={() => setMenu('')}
    >
      {label}
    </a>
  )
  const btn = (id: Page, label: string, cls = '') =>
    link(
      id,
      <>
        {label}
        <Icon id="up" />
      </>,
      'gs-btn ' + cls,
    )
  const progLinks = () => c.programs.map((k) => link(k, c.paths[k].name))
  const clubLinks = () => [
    link('club', 'The facility'),
    link('rates', 'Rates & hours'),
    link('updates', 'Club updates'),
    link('champions', 'Hall of fame'),
    link('visit', 'Contact & directions'),
  ]
  const drop = (name: string, children: ReactNode) => (
    <div className="gs-drop">
      <button
        aria-expanded={menu === name}
        onClick={(e) => {
          trigger.current = e.currentTarget
          setMenu(menu === name ? '' : name)
        }}
      >
        {name}
        <Icon id="down" />
      </button>
      {menu === name && <div>{children}</div>}
    </div>
  )
  const header = (
    <header ref={nav}>
      <div className="gs-wrap gs-head">
        {link('home', <img src={asset(c.brand.horizontal)} alt={c.name} />, 'gs-logo')}
        <nav aria-label="Main">
          {drop(
            'Programs',
            <>
              {link('programs', 'All programs')}
              {progLinks()}
            </>,
          )}
          {link('schedule', 'Schedule')}
          {drop('The club', clubLinks())}
          {link('shop', 'Pro shop')}
        </nav>
        <div className="gs-actions">
          {link(
            'player',
            <>
              <Icon id="player" />
              My activity
            </>,
            'gs-player',
          )}
          {btn('book', 'Book a court')}
          <button
            className="gs-menu"
            aria-label={menu === 'mobile' ? 'Close menu' : 'Open menu'}
            aria-expanded={menu === 'mobile'}
            onClick={(e) => {
              trigger.current = e.currentTarget
              setMenu(menu ? '' : 'mobile')
            }}
          >
            <Icon id={menu === 'mobile' ? 'close' : 'menu'} />
          </button>
        </div>
      </div>
      {menu === 'mobile' && (
        <div className="gs-drawer">
          {link('player', 'My activity')}
          {link('schedule', 'Schedule')}
          {link('programs', 'Programs')}
          {progLinks()}
          {link('shop', 'Pro shop')}
          {clubLinks()}
          {link('contract', 'Seasonal courts')}
        </div>
      )}
    </header>
  )
  const footer = (
    <footer>
      <div className="gs-wrap">
        <div>
          <img src={asset(c.brand.seal)} alt={c.name} />
        </div>
        <div>
          <b>On court</b>
          {progLinks()}
        </div>
        <div>
          <b>At the club</b>
          {clubLinks()}
          {link('shop', 'Pro shop')}
        </div>
        <div>
          <b>Front desk</b>
          <a href={'tel:' + c.phone}>{c.phone}</a>
          <a href={'mailto:' + c.email}>{c.email}</a>
          {link('visit', c.address)}
        </div>
      </div>
      <div className="gs-wrap gs-credit">
        <span>{c.name}</span>
        <span>Powered by Courtier</span>
      </div>
    </footer>
  )
  const directory = (
    <section className="gs-wrap gs-space">
      <p className="gs-kicker">Programs</p>
      <h2>Find your game.</h2>
      <div className="gs-index">
        <div>
          {c.programs.map((key, i) => (
            <button key={key} aria-pressed={track === key} onClick={() => choose(key)}>
              <small>0{i + 1}</small>
              {c.paths[key].name}
              <Icon id="arrow" />
            </button>
          ))}
        </div>
        <article>
          <Diagram track={track} />
          <div>
            <b className="gs-label">{c.paths[track].label}</b>
            <h3>{c.paths[track].name}</h3>
            <p>{c.paths[track].intro}</p>
            {btn(track, 'View program')}
          </div>
        </article>
      </div>
    </section>
  )
  const intro = (k: string, h: string, t?: string) => (
    <div className="gs-intro">
      <div className="gs-wrap">
        <p className="gs-kicker">{k}</p>
        <h1>{h}</h1>
        {t && <p>{t}</p>}
      </div>
    </div>
  )
  const rows = (data: [string, string][]) =>
    data.map(([k, v]) => (
      <div className="gs-row" key={k}>
        <span>{k}</span>
        <strong>{v}</strong>
      </div>
    ))
  const map = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.address)
  const visit = (
    <section className="gs-space gs-wrap gs-pair">
      <div>
        <p className="gs-kicker">Visit us</p>
        <h2>{c.location}</h2>
        <p>{c.address}</p>
        <a className="gs-btn gs-dark" href={map} target="_blank" rel="noreferrer">
          Get directions
          <Icon id="up" />
        </a>
      </div>
      <div>
        <h3>Front desk</h3>
        <p>
          <a href={'tel:' + c.phone}>{c.phone}</a>
          <br />
          <a href={'mailto:' + c.email}>{c.email}</a>
        </p>
        {rows(c.hours)}
        <p>Regular hours · {c.season}. Call ahead for holiday changes.</p>
      </div>
    </section>
  )
  function body() {
    if (c.programs.includes(page as Program)) {
      const k = page as Program,
        p = c.paths[k]
      return (
        <>
          {intro(p.label, p.name, p.intro)}
          <section className="gs-wrap gs-space gs-pair">
            <div className="gs-art">
              <Diagram track={k} />
            </div>
            <div>
              {p.groups.map(([name, copy]) => (
                <div className="gs-group" key={name}>
                  <h3>{name}</h3>
                  <p>{copy}</p>
                </div>
              ))}
              {render('application', k)}
            </div>
          </section>
        </>
      )
    }
    switch (page) {
      case 'home':
        return (
          <>
            <section className="gs-hero">
              <Film hero={c.hero} asset={asset} />
              <div className="gs-wrap">
                <div className="gs-copy">
                  <p className="gs-kicker">{c.location}</p>
                  <h1>
                    {c.hero.title[0]}
                    <em>{c.hero.title[1]}</em>
                  </h1>
                  <p>{c.hero.intro}</p>
                  <div className="gs-cta">
                    {link(
                      'programs',
                      <>
                        Explore programs
                        <Icon id="arrow" />
                      </>,
                      'gs-btn',
                    )}
                    {link(
                      'rates',
                      <>
                        Rates & hours
                        <Icon id="up" />
                      </>,
                      'gs-inline',
                    )}
                  </div>
                </div>
              </div>
            </section>
            <nav className="gs-quick" aria-label="Popular programs">
              <div className="gs-wrap">
                {c.programs.map((k) =>
                  link(
                    k,
                    <>
                      <Icon id={k} />
                      <span>{c.paths[k].name}</span>
                      <Icon id="up" />
                    </>,
                  ),
                )}
              </div>
            </nav>
            {directory}
            <section className="gs-wrap gs-space">
              <div className="gs-between gs-updates-head">
                <div>
                  <p className="gs-kicker">Club updates</p>
                  <h2>News from the desk.</h2>
                </div>
                {link(
                  'updates',
                  <>
                    All updates <Icon id="arrow" />
                  </>,
                  'gs-inline',
                )}
              </div>
              {render('updates')}
            </section>
            <div className="gs-band">
              <div className="gs-wrap gs-space">{render('upcoming')}</div>
            </div>
            <div className="gs-wrap gs-space gs-call">
              <img alt="" src={asset(c.brand.seal)} />
              <div>
                <p className="gs-kicker">Garden State history</p>
                <h2>State champions.</h2>
                {link(
                  'champions',
                  <>
                    Meet the players <Icon id="arrow" />
                  </>,
                  'gs-inline',
                )}
              </div>
            </div>
          </>
        )
      case 'programs':
        return (
          <>
            {intro(
              'Training & play',
              'Programs',
              'Choose a path to see the levels, formats and next steps.',
            )}
            {directory}
          </>
        )
      case 'club':
        return (
          <>
            {intro('The facility', c.name, c.facility)}
            {visit}
          </>
        )
      case 'visit':
        return (
          <>
            {intro('Contact', 'Plan your visit.')}
            {visit}
          </>
        )
      case 'champions':
        return (
          <>
            {intro(
              'Hall of fame',
              'State champions.',
              'A selection from the club’s New Jersey high school tennis honor roll.',
            )}
            <div className="gs-wrap gs-space gs-pair">
              <div className="gs-pennant">
                <img src={asset(c.brand.seal)} alt="" />
              </div>
              <div>
                {rows(c.champions)}
                {btn('juniors', 'Junior development', 'gs-dark')}
              </div>
            </div>
          </>
        )
      case 'rates':
        return (
          <>
            {intro('Indoor season', 'Rates & hours', c.season)}
            <div className="gs-wrap gs-space gs-pair">
              <div>
                <h3>Indoor tennis</h3>
                {rows(c.rates)}
                <p>{c.policy}</p>
                {btn('book', 'Book a court', 'gs-dark')}
              </div>
              <div>
                <h3>Regular hours</h3>
                {rows(c.hours)}
                <p>Want the same time each week? Ask about a seasonal court.</p>
                {btn('contract', 'Seasonal courts', 'gs-dark')}
              </div>
            </div>
          </>
        )
      case 'shop':
        return (
          <>
            {intro('Equipment & service', 'Pro shop', c.shop)}
            <div className="gs-wrap gs-space">{render('store')}</div>
          </>
        )
      case 'book':
        return (
          <>
            {intro(c.location, 'Book a court')}
            <div className="gs-wrap gs-space">{render('booking')}</div>
          </>
        )
      case 'schedule':
        return (
          <>
            {intro('This week', 'Schedule')}
            <div className="gs-wrap gs-space">{render('calendar')}</div>
          </>
        )
      case 'updates':
        return (
          <>
            {intro(
              'Front desk',
              'Club updates',
              'Announcements, program news and schedule changes from the front desk.',
            )}
            <div className="gs-wrap gs-space">{render('updates')}</div>
          </>
        )
      case 'player':
        return (
          <>
            {intro('Player hub', 'My activity')}
            <div className="gs-wrap gs-space">{render('account')}</div>
          </>
        )
      case 'apply':
        return (
          <>
            {intro('Junior tennis', 'Player placement')}
            <div className="gs-wrap gs-space">{render('application', 'juniors')}</div>
          </>
        )
      case 'contract':
        return (
          <>
            {intro('Weekly reservations', 'Seasonal courts')}
            <div className="gs-wrap gs-space">{render('season')}</div>
          </>
        )
    }
  }
  return (
    <div className="gs-varsity">
      <a className="gs-skip" href="#gs-content">
        Skip to content
      </a>
      {header}
      <main id="gs-content" tabIndex={-1}>
        {body()}
      </main>
      {footer}
    </div>
  )
}
