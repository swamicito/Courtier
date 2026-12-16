export type Section = 'home' | 'book' | 'adult' | 'junior' | 'news' | 'shop' | 'contact' | 'basket'
export type Item = { id: string; name: string; detail: string; price: number; position: number }
export type Course = {
  id: string
  type: 'adult' | 'junior'
  name: string
  when: string
  summary: string
}
export type News = {
  expires?: string
  key: string
  date: string
  name: string
  body: string
  link: Section
  action: string
}
export type Content = {
  name: string
  address: string
  phone: string
  email: string
  hours: [string, string][]
  hero: {
    place: string
    title: [string, string]
    copy: string
    poster: string
    portrait: string
    film: string
    mobile: string
  }
  logo: string
  mark: string
  photos: string
  merch: string
  courses: Course[]
  news: News[]
  items: Item[]
}
export const westfield: Content = {
  name: 'Westfield Indoor Tennis Club',
  phone: '(908) 233-9480',
  email: 'clubinfo@westfieldindoortennis.com',
  address: '225 East Grove Street, Westfield, NJ 07090',
  hours: [
    ['Monday – Thursday', '8 am – 11 pm'],
    ['Friday – Sunday', '7 am – 6 pm'],
  ],
  logo: 'Westfield-Heritage-Clear.svg',
  mark: 'Westfield-Heritage-Mark.svg',
  photos: 'coaching.webp',
  merch: 'strings.webp',
  hero: {
    place: 'Westfield, New Jersey',
    title: ['Five courts.', 'One tradition.'],
    copy: 'Indoor tennis on East Grove Street for over 50 years. Rent a court by the hour, no membership required.',
    poster: 'Web.webp',
    portrait: 'Mobile.webp',
    film: 'The-Flight-Web.mp4',
    mobile: 'The-Flight-Mobile.mp4',
  },
  courses: [
    {
      id: 'group',
      type: 'adult',
      name: 'Adult group lessons',
      when: 'Weekdays, evenings & weekends',
      summary:
        'Practice the shots that decide a point. Join a group at your level or bring five friends and ask about a time of your own.',
    },
    {
      id: 'cardio',
      type: 'adult',
      name: 'Cardio tennis',
      when: 'Saturdays, 9:30 – 10:30 am · $48',
      summary: 'An hour of fast feeds, footwork and short rallies. Sign up one Saturday at a time.',
    },
    {
      id: 'junior',
      type: 'junior',
      name: 'Junior development',
      when: 'Ages 4 and up · Grouped by level',
      summary:
        'From a first rally to a full set, players learn to move, keep score and build a point with others at the same stage.',
    },
    {
      id: 'high',
      type: 'junior',
      name: 'High School Intense',
      when: 'Ages 14–18 · Fall and winter',
      summary:
        'Train for team competition with live points, serve and return practice, and match situations.',
    },
  ],
  news: [
    {
      key: 'winter',
      expires: '2027-03-15',
      date: 'Winter 2027',
      name: 'Find your winter group',
      body: 'Adult groups meet on weekdays, weeknights and weekends. For junior placement, tell the front desk how long your child has played and whether they can serve and keep score.',
      link: 'junior',
      action: 'Explore junior tennis',
    },
    {
      key: 'holidays',
      expires: '2027-01-02',
      date: 'Dec 19 – Jan 1',
      name: 'Holiday court time',
      body: 'Holiday open time is $44 per court per hour from December 19, 2026 through January 1, 2027. The club is closed Christmas Day. Call to check holiday hours and openings.',
      link: 'contact',
      action: 'Contact the club',
    },
    {
      key: 'saturdays',
      date: 'Saturday mornings',
      name: 'Saturday cardio tennis',
      body: 'The Saturday group meets from 9:30 to 10:30 am. Each session is $48 and registration is weekly. Call the front desk to join the next group.',
      link: 'adult',
      action: 'Explore adult tennis',
    },
  ],
  items: [
    {
      id: 'racket',
      name: 'Junior racquet',
      detail:
        '19–26 inches. Ask the front desk to help your junior find a comfortable fit at pickup.',
      price: 45,
      position: 0,
    },
    {
      id: 'grip',
      name: 'Regripping',
      detail: 'Bring your racquet to the desk for a new replacement grip.',
      price: 12,
      position: 50,
    },
    {
      id: 'string',
      name: 'Restringing',
      detail: 'Drop off your frame and confirm your preferred string and tension with the team.',
      price: 35,
      position: 100,
    },
  ],
}
