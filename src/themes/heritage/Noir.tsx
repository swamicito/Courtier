'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import './noir.css'
import { Flight } from './Flight'
import type { Section, Content, Course, Item, News } from './content'
export type Bindings = {
  club: Content
  page: Section
  href: (page: Section) => string
  asset: (key: string) => string
  openings: ReactNode
  booking: ReactNode
  basket: ReactNode
  count: number
  addItem: (item: Item) => ReactNode
  inquiry: (program: Course) => ReactNode
}
export function Arrow({ angle = 0 }: { angle?: number }) {
  return (
    <svg
      width="21"
      height="21"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      style={{ transform: 'rotate(' + angle + 'deg)' }}
    >
      <path d="M2 12h19m-7-7 7 7-7 7" />
    </svg>
  )
}
export function Noir({
  club: c,
  page,
  asset,
  href,
  openings,
  booking,
  basket,
  count,
  addItem,
  inquiry,
}: Bindings) {
  const [open, O] = useState(false),
    [drop, D] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null),
    program = useRef<HTMLButtonElement>(null),
    header = useRef<HTMLElement>(null)
  function close() {
    O(false)
    D(false)
  }
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (drop) program.current?.focus()
        if (open) toggle.current?.focus()
        close()
      }
    }
    function outside(e: Event) {
      if (!header.current?.contains(e.target as Node)) close()
    }
    window.addEventListener('keydown', esc)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      window.removeEventListener('keydown', esc)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open, drop])
  const link = (p: Section, k: ReactNode, cl = '') => (
    <a className={cl} href={href(p)} aria-current={page === p ? 'page' : undefined} onClick={close}>
      {k}
    </a>
  )
  const book = link(
    'book',
    <>
      Book a court <Arrow angle={-42} />
    </>,
    'wf-button',
  )
  const tel = <a href={'tel:' + c.phone.replace(/\D/g, '')}>{c.phone}</a>
  const email = <a href={'mailto:' + c.email}>{c.email}</a>
  const directions = (
    <a
      className="wf-line"
      href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.address)}
      target="_blank"
      rel="noreferrer"
    >
      Directions <Arrow angle={-42} />
    </a>
  )
  const junior = link('junior', 'Junior tennis'),
    adult = link('adult', 'Adult tennis')
  const links = (
    <>
      {link('news', 'Club news')}
      {link('shop', 'Pro shop')}
      {link('contact', 'Contact')}
    </>
  )
  const mast = (
    <header ref={header}>
      <div className="wf-frame">
        {link('home', <img alt={c.name} src={asset(c.logo)} />, 'wf-logo')}
        <nav aria-label="Main">
          {link('book', 'Court rentals')}
          <div className="wf-drop">
            <button ref={program} onClick={() => D(!drop)} aria-expanded={drop}>
              Programs{' '}
              <svg width="13" viewBox="0 0 14 8" aria-hidden="true">
                <path d="M1 1l6 6 6-6" stroke="currentColor" strokeWidth="1.5" fill="none" />
              </svg>
            </button>
            {drop && (
              <div>
                {adult}
                {junior}
              </div>
            )}
          </div>
          {links}
        </nav>
        <div className="wf-actions">
          {link(
            'basket',
            <>
              <svg
                width="23"
                height="24"
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path d="M4.5 7.5h15l1.5 14H3zM8 10V6a4 4 0 0 1 8 0v4" />
              </svg>
              <span className="wf-hidden">Shopping bag</span>
              {count > 0 && <small>{count}</small>}
            </>,
            'wf-bag',
          )}
          {book}
          <button
            ref={toggle}
            className="wf-hamb"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => O(!open)}
          >
            {open ? (
              '×'
            ) : (
              <svg width="25" height="20" aria-hidden="true">
                <path d="M1 4h23M1 14h23" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            )}
          </button>
        </div>
      </div>
      {open && (
        <nav aria-label="Mobile" className="wf-menu">
          {link('book', 'Court rentals')}
          {adult}
          {junior}
          {links}
          {link('basket', 'Shopping bag (' + count + ')')}
        </nav>
      )}
    </header>
  )
  const hours = (
    <div>
      {c.hours.map(([d, h]) => (
        <div key={d} className="wf-hours">
          <span>{d}</span>
          <b>{h}</b>
        </div>
      ))}
    </div>
  )
  const foot = (
    <footer>
      <div className="wf-frame">
        <div className="wf-foot">
          <div>
            <img src={asset(c.logo)} alt={c.name} />
            <p>{c.address}</p>
            {directions}
          </div>
          <div>
            <b className="wf-label">Front desk</b>
            {tel}
            {email}
          </div>
          <div>
            <b className="wf-label">Regular hours</b>
            {hours}
          </div>
        </div>
        <div className="wf-credit">
          <span>{c.name}</span>
          <span>Design preview by Courtier</span>
        </div>
      </div>
    </footer>
  )
  function entries(list: News[]) {
    return (
      <div className="wf-entries">
        {list.map((n) => (
          <details key={n.key}>
            <summary>
              <span className="wf-label">{n.date}</span>
              {n.name}
            </summary>
            <div>
              <p>{n.body}</p>
              {link(
                n.link,
                <>
                  {n.action}
                  <Arrow />
                </>,
                'wf-line',
              )}
            </div>
          </details>
        ))}
      </div>
    )
  }
  const history =
    c.news.length > 0 ? (
      <div className="wf-frame wf-space wf-pair">
        <div>
          <span className="wf-label">Club news</span>
          <h2>
            From the <em>desk.</em>
          </h2>
        </div>
        {entries(c.news)}
      </div>
    ) : null
  function photo(right: boolean) {
    return (
      <div
        className="wf-portrait"
        style={{
          backgroundImage: 'url("' + asset(c.photos) + '")',
          backgroundPosition: right ? 'right top' : 'left top',
        }}
        aria-hidden="true"
      />
    )
  }
  function cards() {
    return (
      <section className="wf-frame wf-space" id="wf-programs">
        <span className="wf-label">On court</span>
        <h2>
          Ways to <em>play.</em>
        </h2>
        <div className="wf-cards">
          {(['adult', 'junior'] as const).map((k, i) => (
            <a key={k} href={href(k)}>
              {photo(i === 1)}
              <div>
                <span className="wf-label">{i ? 'Ages 4 & up' : 'Groups & cardio'}</span>
                <h3>{i ? 'Junior' : 'Adult'} tennis</h3>
                <span className="wf-circle">
                  <Arrow angle={-45} />
                </span>
              </div>
            </a>
          ))}
        </div>
      </section>
    )
  }
  const { hero } = c
  const title = (label: string, first: string, last: string) => (
    <div className="wf-title">
      <span className="wf-label">{label}</span>
      <h1>
        {first} <em>{last}</em>
      </h1>
    </div>
  )
  const inside = (s: ReactNode) => <section className="wf-frame wf-space wf-inner">{s}</section>
  function body() {
    switch (page) {
      case 'home':
        return (
          <>
            <div className="wf-intro">
              <section className="wf-stage">
                <Flight hero={hero} asset={asset} />
                <div className="wf-frame wf-over">
                  <div>
                    <span className="wf-label">{hero.place}</span>
                    <h1>
                      {hero.title[0]} <em>{hero.title[1]}</em>
                    </h1>
                    <p>{hero.copy}</p>
                    <div className="wf-ctas">
                      {book}
                      <a className="wf-line" href="#wf-programs">
                        Explore programs
                        <Arrow angle={90} />
                      </a>
                    </div>
                  </div>
                </div>
              </section>
            </div>
            <section className="wf-cream">{openings}</section>
            {cards()}
            {history && <section className="wf-cream">{history}</section>}
            <section className="wf-frame wf-space wf-service">
              <div
                className="wf-trip"
                style={{ backgroundImage: 'url("' + asset(c.merch) + '")' }}
              />
              <div>
                <span className="wf-label">Pro shop</span>
                <h2>
                  Fresh <em>strings.</em>
                </h2>
                <p>
                  Drop your racquet at the front desk for a new grip or a restring before your next
                  match.
                </p>
                {link(
                  'shop',
                  <>
                    Visit the shop
                    <Arrow />
                  </>,
                  'wf-line',
                )}
              </div>
            </section>
          </>
        )
      case 'book':
        return inside(
          <>
            {title('Court rentals', 'Find a', 'court.')}
            {booking}
          </>,
        )
      case 'junior':
      case 'adult':
        return inside(
          <div className="wf-course">
            <div>
              {title('Programs', page === 'adult' ? 'Adult' : 'Junior', 'tennis.')}
              {c.courses
                .filter((p) => p.type === page)
                .map((p) => (
                  <article key={p.id}>
                    <h3>{p.name}</h3>
                    <span>{p.when}</span>
                    <p>{p.summary}</p>
                    {inquiry(p)}
                  </article>
                ))}
            </div>
            {photo(page === 'junior')}
          </div>,
        )
      case 'news':
        return inside(
          <>
            {title('Updates', 'Club', 'news.')}
            {c.news.length ? entries(c.news) : <p>For the latest schedule, call {tel}.</p>}
          </>,
        )
      case 'contact':
        return inside(
          <>
            {title('Contact', 'Visit', 'Westfield.')}
            <div className="wf-pair wf-contact">
              <div>
                <h3>{c.address}</h3>
                {directions}
                <p>
                  {tel}
                  <br />
                  {email}
                </p>
              </div>
              <div>
                <h3>Regular hours</h3>
                {hours}
                <p>Call ahead for holiday hours.</p>
                {book}
              </div>
            </div>
          </>,
        )
      case 'shop':
        return inside(
          <>
            {title('Front desk pickup', 'The pro', 'shop.')}
            <div className="wf-between">
              <p>Choose a racquet or service. Sample items and prices.</p>
              {link(
                'basket',
                <>
                  View bag ({count})<Arrow />
                </>,
                'wf-line',
              )}
            </div>
            <div className="wf-products">
              {c.items.map((i) => (
                <article key={i.id}>
                  <div
                    role="img"
                    aria-label={i.name}
                    style={{
                      backgroundImage: 'url("' + asset(c.merch) + '")',
                      backgroundPosition: i.position + '% center',
                    }}
                  />
                  <div className="wf-between">
                    <h3>{i.name}</h3>
                    <b>${i.price}</b>
                  </div>
                  <p>{i.detail}</p>
                  {addItem(i)}
                </article>
              ))}
            </div>
          </>,
        )
      case 'basket':
        return inside(
          <>
            {title('Pro shop', 'Your', 'bag.')}
            {basket}
          </>,
        )
    }
  }
  return (
    <div className={'wf-noir ' + (page === 'home' ? 'wf-home' : '')}>
      <a className="wf-skip" href="#wf-main">
        Skip to content
      </a>
      {mast}
      <main id="wf-main" tabIndex={-1}>
        {body()}
      </main>
      {foot}
    </div>
  )
}
