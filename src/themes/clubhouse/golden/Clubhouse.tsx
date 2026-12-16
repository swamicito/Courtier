'use client'
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from 'react'
import { type Page, type ClubContent, type Sport, type Art } from './content'
import './clubhouse.css'

export type Slots =
  | 'members'
  | 'schedule'
  | 'shop'
  | 'tour'
  | 'apply'
  | 'book'
  | 'book-squash'
  | 'today'
export type ThemeProps = {
  club: ClubContent
  page: Page
  href: (page: Page) => string
  render: (slot: Slots) => ReactNode
  asset?: (filename: string) => string
  mark?: ReactNode
  preview?: boolean
}
const Theme = createContext<ThemeProps | null>(null)
export function useClub() {
  const c = useContext(Theme)
  if (!c) throw Error('Mount inside Clubhouse')
  return c
}
const paths: Record<string, string> = {
  arrow: 'M3 12H21M14 5L21 12L14 19',
  left: 'M21 12H3M10 5L3 12L10 19',
  up: 'M5 19L19 5M6 5H19V18',
  down: 'M6 9L12 15L18 9',
  menu: 'M2 7H22M2 16H22',
  close: 'M4 4L20 20M4 20L20 4',
  plus: 'M4 12H20M12 4V20',
  minus: 'M4 12H20',
  user: 'M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0M4 21v-2c0-3 3-5 8-5s8 2 8 5v2',
  check: 'M3 12L9 18L21 5',
  calendar:
    'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M8 14h1M12 14h1M16 14h1M8 17h1M12 17h1',
  pin: 'M12 22s8-8 8-13A8 8 0 1 0 4 9c0 5 8 13 8 13M15 9a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  clock: 'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M12 6v6l4 2',
}
export function Icon({
  id = 'arrow',
  size = 19,
}: {
  id?: string
  size?: number
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[id]} />
    </svg>
  )
}
function Crest() {
  return (
    <svg className="mc-crest" viewBox="0 0 58 68" fill="none" aria-hidden>
      <path d="M3 4 Q29 -2 55 4V32Q55 54 29 66Q3 54 3 32Z" fill="#103d32" />
      <path d="M6 6 Q29 1 52 6V32Q52 52 29 62Q6 52 6 32Z" stroke="#f5c46f" />
      <path
        d="M10 37h8v-1l-3-1V15l12 22h1l11-23v21l-3 1v1h12v-1l-3-1V12l3-1v-1h-9l-10 21-11-21h-8v1l3 1v23l-3 1Z"
        fill="#fff8e8"
      />
      <g transform="translate(29 48)" stroke="#f5c46f" strokeWidth="1.3">
        {[-47, 47].map((a) => (
          <g key={a} transform={'rotate(' + a + ')'}>
            <ellipse cy="-6" rx="3" ry="4.7" />
            <path d="M0 -1.3V10" />
          </g>
        ))}
      </g>
      <circle cx="29" cy="41" r="1.7" fill="#f5c46f" />
    </svg>
  )
}
export function Link({
  to,
  children,
  cls = '',
  onClick,
}: {
  to: Page
  children: ReactNode
  cls?: string
  onClick?: () => void
}) {
  const { href, page } = useClub()
  return (
    <a
      className={cls}
      href={href(to)}
      onClick={onClick}
      aria-current={page === to ? 'page' : undefined}
    >
      {children}
    </a>
  )
}
function Brand() {
  const { club: c, mark } = useClub()
  return (
    <Link to="home" cls="mc-brand">
      {mark || <Crest />}
      <span>
        {c.name}
        <small>{c.descriptor}</small>
      </span>
    </Link>
  )
}
function Nav() {
  const { club: c, page } = useClub()
  const [menu, set] = useState(''),
    [drawer, toggle] = useState(false)
  const el = useRef<HTMLElement>(null),
    trigger = useRef<HTMLButtonElement>(null)
  function close() {
    set('')
    toggle(false)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (drawer) trigger.current?.focus()
        else
          el.current
            ?.querySelector<HTMLButtonElement>('button[aria-expanded=true]')
            ?.focus()
        close()
      }
    }
    const outside = (e: Event) => {
      if (!el.current?.contains(e.target as Node)) close()
    }
    document.addEventListener('keydown', key)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [drawer])
  useEffect(close, [page])
  function drop(label: string, items: [Page, string][]) {
    return (
      <div className="mc-dropdown">
        <button
          onClick={() => set(menu === label ? '' : label)}
          aria-expanded={menu === label}
        >
          {label} <Icon id="down" size={13} />
        </button>
        {menu === label && (
          <div className="mc-fly">
            {items.map(([to, name]) => (
              <Link onClick={close} key={to} to={to}>
                {name}
                <Icon id="up" size={14} />
              </Link>
            ))}
          </div>
        )}
      </div>
    )
  }
  return (
    <header ref={el} className="mc-header">
      <div className="mc-bar">
        <Brand />
        <nav id="mc-nav" className={drawer ? 'is-open' : ''} aria-label="Main">
          {drop('The Club', [
            ['visit', 'Visit & hours'],
            ['membership', 'Membership'],
            ['bistro', 'Serve Bistro'],
            ['contact', 'Contact & directions'],
          ])}
          {drop('Programs', [
            ['programs', 'All programs'],
            ...c.disciplines.map((d) => [d.id, d.name] as [Page, string]),
          ])}
          <Link to="schedule" onClick={close}>
            Schedule
          </Link>
          <Link to="membership" onClick={close}>
            Membership
          </Link>
          <Link to="shop" onClick={close}>
            Pro shop
          </Link>
          <Link to="members" cls="mc-drawerOnly" onClick={close}>
            Member portal
          </Link>
        </nav>
        <div className="mc-tools">
          <Link cls="mc-user" to="members">
            <Icon id="user" size={17} /> Members
          </Link>
          <Link cls="mc-button pine" to="book">
            Book a court <Icon id="up" size={16} />
          </Link>
          <button
            ref={trigger}
            className="mc-toggle"
            aria-label={drawer ? 'Close navigation' : 'Open navigation'}
            aria-controls="mc-nav"
            aria-expanded={drawer}
            onClick={() => {
              set('')
              toggle(!drawer)
            }}
          >
            <Icon id={drawer ? 'close' : 'menu'} size={25} />
          </button>
        </div>
      </div>
    </header>
  )
}
export function Picture({
  id,
  mobile,
  eager = false,
}: {
  id: Art
  mobile?: Art
  eager?: boolean
}) {
  const { club, asset } = useClub()
  const url = (i: Art) =>
    asset ? asset(club.art[i]) : '/clubhouse/' + club.art[i]
  return (
    <picture>
      {mobile && <source media="(max-width: 760px)" srcSet={url(mobile)} />}
      <img
        decoding="async"
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'auto'}
        src={url(id)}
        alt={club.alt[id]}
      />
    </picture>
  )
}
function Hero() {
  const { club: c } = useClub()
  const [i, set] = useState(0),
    s = c.slides[i]
  const change = (n: number) => set((i + n + c.slides.length) % c.slides.length)
  const touch = useRef([0, 0])
  return (
    <section
      className={'mc-hero scene' + i}
      aria-label="Club highlights"
      aria-roledescription="carousel"
      onTouchStart={(e) =>
        (touch.current = [e.touches[0].clientX, e.touches[0].clientY])
      }
      onTouchEnd={(e) => {
        const p = e.changedTouches[0],
          dx = p.clientX - touch.current[0]
        if (
          Math.abs(dx) > 60 &&
          Math.abs(dx) > Math.abs(p.clientY - touch.current[1]) * 1.5
        )
          change(dx < 0 ? 1 : -1)
      }}
    >
      <div key={i} className="mc-film">
        <Picture id={s.image as Art} mobile={s.mobile as Art} eager />
      </div>
      <div
        className="mc-copy"
        aria-live="polite"
        aria-atomic="true"
        key={'slide' + i}
      >
        <span className="mc-kicker">
          {c.location} <b /> Est. {c.since}
        </span>
        <h1>
          {s.title}
          <br />
          <i>{s.accent}</i>
        </h1>
        <p>{s.body}</p>
        <div className="mc-row">
          <Link to={s.action as Page} cls="mc-button gold">
            {s.cta} <Icon />
          </Link>
          <Link to="visit" cls="mc-under">
            Plan a tour <Icon id="up" size={16} />
          </Link>
        </div>
      </div>
      {c.slides.length > 1 && (
        <div className="mc-controls">
          <button onClick={() => change(-1)} aria-label="Previous illustration">
            <Icon id="left" />
          </button>
          <button onClick={() => change(1)} aria-label="Next illustration">
            <Icon />
          </button>
          <span className="mc-counter">0{i + 1}</span>
          <span className="mc-progress">
            <b
              style={{
                width: 100 / c.slides.length + '%',
                left: (i * 100) / c.slides.length + '%',
              }}
            />
          </span>
          <span className="mc-counter faded">0{c.slides.length}</span>
        </div>
      )}
    </section>
  )
}
function SportIcon({ id }: { id: Sport }) {
  return (
    <svg
      width="44"
      height="44"
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {id === 'tennis' ? (
        <>
          <circle cx="24" cy="24" r="18" />
          <path d="M6 22Q20 20 22 6M42 26Q28 28 26 42" />
        </>
      ) : id === 'swim' ? (
        <>
          <path d="M6 25Q12 31 18 25T30 25T42 25M6 33Q12 39 18 33T30 33T42 33M9 23L21 13L27 21M21 13L17 7L9 11" />
          <circle cx="34" cy="16" r="4" />
        </>
      ) : id === 'fitness' ? (
        <g transform="rotate(-32 24 24)">
          <path d="M13 21h22v6H13zM4 21H1v6h3M44 21h3v6h-3" />
          {[4, 9, 34, 39].map((x, i) => (
            <rect
              key={x}
              x={x}
              y={i === 0 || i === 3 ? 16 : 11}
              width={5}
              height={i === 0 || i === 3 ? 16 : 26}
              rx="1.6"
            />
          ))}
        </g>
      ) : (
        <>
          <g transform="rotate(39 24 24)">
            <ellipse cx="24" cy="15" rx={id === 'junior' ? 10 : 8} ry="13" />
            <path
              d="M17 25L24 33L31 25M22.5 32h3v13h-3zM19 6v18M24 3v24M29 6v18M17 9h14M16 15h16M17 21h14"
              strokeWidth="1.1"
            />
          </g>
          <circle cx="34" cy="36" r={id === 'junior' ? 5 : 3} />
        </>
      )}
    </svg>
  )
}
function Disciplines() {
  const { club } = useClub()
  return (
    <nav className="mc-sports" aria-label="Sports">
      {club.disciplines.map((d) => (
        <Link to={d.id} key={d.id}>
          <SportIcon id={d.id} />
          <span>{d.name}</span>
          <Icon id="up" size={15} />
        </Link>
      ))}
    </nav>
  )
}
function Feature({
  art,
  title,
  accent,
  tag,
  desc,
  action,
  label,
  reverse = false,
}: {
  art: Art
  title: string
  accent: string
  tag: string
  desc: string
  action: Page
  label: string
  reverse?: boolean
}) {
  return (
    <section className={'mc-feature mc-bound ' + (reverse ? 'reverse' : '')}>
      <div className="mc-featureArt">
        <Picture id={art} />
      </div>
      <div className="mc-text">
        <span className="mc-kicker">{tag}</span>
        {action === 'contact' ? (
          <h1>
            {title}
            <br />
            <i>{accent}</i>
          </h1>
        ) : (
          <h2>
            {title}
            <br />
            <i>{accent}</i>
          </h2>
        )}
        <p>{desc}</p>
        <Link to={action} cls="mc-button pine">
          {label}
          <Icon />
        </Link>
      </div>
    </section>
  )
}
function Home() {
  const { club: c, render } = useClub()
  return (
    <>
      <Hero />
      <Disciplines />
      <Feature
        art="junior"
        tag="Junior tennis"
        title={c.juniorTitle}
        accent={c.juniorEm}
        desc={c.juniorText}
        action="junior"
        label="Find a junior program"
      />
      <section className="mc-today">
        <div className="mc-bound">{render('today')}</div>
      </section>
      <Feature
        reverse
        art="bistro"
        tag="Serve Bistro"
        title="A table above"
        accent="the courts."
        desc="Meet for coffee after a swim, or watch the last few points of a match over lunch."
        action="bistro"
        label="Discover Serve Bistro"
      />
      <section className="mc-band">
        <Picture id="swim" />
        <div>
          <span className="mc-kicker">Membership</span>
          <h2>
            Make McLean <i>yours.</i>
          </h2>
          <Link to="membership" cls="mc-button gold">
            Compare memberships <Icon />
          </Link>
        </div>
      </section>
    </>
  )
}
export function Title({
  tag,
  title,
  intro,
}: {
  tag: string
  title: string
  intro?: string
}) {
  return (
    <div className="mc-title">
      <span className="mc-kicker">{tag}</span>
      <h1>{title}</h1>
      {intro && <p>{intro}</p>}
    </div>
  )
}
function Programs() {
  const { club: c } = useClub()
  return (
    <section className="mc-bound mc-page">
      <Title
        tag="Programs"
        title="Find your game."
        intro="Choose a court, head to the pool or meet us in the studio."
      />
      <div className="mc-catalog">
        {c.disciplines.map((d) => (
          <Link key={d.id} to={d.id}>
            <Picture id={d.id} />
            <h2>
              {d.name}
              <Icon id="up" />
            </h2>
            <p>{d.subtitle}</p>
          </Link>
        ))}
      </div>
    </section>
  )
}
function SportDetail({ id }: { id: Sport }) {
  const { club } = useClub()
  const d = club.disciplines.find((i) => i.id === id)
  if (!d) return <Programs />
  return (
    <section className="mc-bound mc-page mc-detail">
      <div>
        <Link to="programs" cls="mc-back">
          <Icon id="left" size={16} /> All programs
        </Link>
        <Title tag={d.name} title={d.heading} intro={d.intro} />
        <div className="mc-list">
          {d.options.map(([name, desc, to]) => (
            <Link key={name} to={to as Page}>
              <div>
                <h3>{name}</h3>
                <p>{desc}</p>
              </div>
              <Icon id="up" />
            </Link>
          ))}
        </div>
        {id === 'junior' && (
          <Link to="apply" cls="mc-button pine">
            Start an application <Icon />
          </Link>
        )}
      </div>
      <Picture id={id} eager />
    </section>
  )
}
function Membership() {
  const { club } = useClub()
  return (
    <section className="mc-bound mc-page mc-detail">
      <div>
        <Title
          tag="Membership"
          title="Your club, your way."
          intro="Compare regular access below. Ask about current dues, guest visits and junior options when you tour."
        />
        {club.plans.map(([title, sub, text], i) => (
          <details key={title} open={i === 0}>
            <summary>
              <span>
                {title}
                <small>{sub}</small>
              </span>
              <Icon id="plus" />
            </summary>
            <p>{text}</p>
          </details>
        ))}
        <Link to="visit" cls="mc-button pine">
          Plan a tour <Icon />
        </Link>
      </div>
      <Picture id="tennis" eager />
    </section>
  )
}
function Visit({ contact }: { contact: boolean }) {
  const { club: c, render } = useClub()
  return (
    <section className="mc-bound mc-page mc-detail">
      <div>
        <Title
          tag={c.location}
          title={contact ? 'Get in touch.' : 'Come by for a tour.'}
          intro="Walk the courts, meet the team and get a feel for the club."
        />
        <address>
          <a
            target="_blank"
            rel="noreferrer"
            href={
              'https://www.google.com/maps/search/?api=1&query=' +
              encodeURIComponent(c.address)
            }
          >
            <Icon id="pin" />
            {c.address}
          </a>
          <a href={'tel:' + c.phone.replace(/\D/g, '')}>{c.phone}</a>
          <a href={'mailto:' + c.email}>{c.email}</a>
        </address>
        <h2>Opening hours</h2>
        <table>
          <thead>
            <tr>
              <th>Location</th>
              <th>Mon – Fri</th>
              <th>Sat – Sun</th>
            </tr>
          </thead>
          <tbody>
            {c.hours.map((row) => (
              <tr key={row[0]}>
                {row.map((str) => (
                  <td key={str}>{str}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mc-note">Eastern time. Holiday hours may vary.</p>
      </div>
      {render('tour')}
    </section>
  )
}
function Footer() {
  const { club: c, preview } = useClub()
  return (
    <footer>
      <div className="mc-bound">
        <div className="mc-foot">
          <div>
            <Brand />
            <p>{c.address}</p>
            <a href={'tel:' + c.phone.replace(/\D/g, '')}>{c.phone}</a>
          </div>
          <div>
            <h3>Play</h3>
            <Link to="book">Book a court</Link>
            <Link to="junior">Junior tennis</Link>
            <Link to="schedule">Schedule</Link>
            <Link to="shop">Pro shop</Link>
          </div>
          <div>
            <h3>Visit</h3>
            <Link to="membership">Membership</Link>
            <Link to="visit">Tours & hours</Link>
            <Link to="bistro">Serve Bistro</Link>
            <Link to="contact">Contact</Link>
          </div>
          <div>
            <h3>Club hours</h3>
            <p>
              Mon – Fri &nbsp; {c.hours[0]?.[1]}
              <br />
              Sat – Sun &nbsp; {c.hours[0]?.[2]}
            </p>
            <Link to="members" cls="mc-under">
              Member portal <Icon id="up" size={16} />
            </Link>
          </div>
        </div>
        <div className="mc-colophon">
          <span>
            {preview
              ? 'Design preview · Illustrated settings and sample transactions'
              : '© ' + c.name + ' ' + c.descriptor}
          </span>
          <span>Powered by Courtier</span>
        </div>
      </div>
    </footer>
  )
}
function Body() {
  const { page, render } = useClub()
  switch (page) {
    case 'home':
      return <Home />
    case 'programs':
      return <Programs />
    case 'tennis':
    case 'junior':
    case 'fitness':
    case 'squash':
    case 'swim':
      return <SportDetail id={page} />
    case 'membership':
      return <Membership />
    case 'visit':
    case 'contact':
      return <Visit contact={page === 'contact'} />
    case 'bistro':
      return (
        <Feature
          art="bistro"
          tag="Serve Bistro"
          title="Meet you"
          accent="after the match."
          desc="Pull up a chair with a view of the tennis courts. Ask the front desk about the day’s menu, opening hours and visiting with friends."
          action="contact"
          label="Contact the club"
        />
      )
    default:
      return render(page)
  }
}
export function Clubhouse(props: ThemeProps) {
  return (
    <Theme.Provider value={props}>
      <div className="mc-club">
        <a
          href="#mc-main"
          className="mc-skip"
          onClick={(e) => {
            e.preventDefault()
            document.getElementById('mc-main')?.focus()
          }}
        >
          Skip to content
        </a>
        <Nav />
        <main key={props.page} id="mc-main" tabIndex={-1}>
          <Body />
        </main>
        <Footer />
      </div>
    </Theme.Provider>
  )
}
