export const programs = ['juniors', 'adults', 'lessons', 'pickleball', 'summer'] as const
export type Program = (typeof programs)[number]
export type Page =
  | Program
  | 'home'
  | 'club'
  | 'rates'
  | 'programs'
  | 'schedule'
  | 'shop'
  | 'player'
  | 'book'
  | 'apply'
  | 'visit'
  | 'champions'
  | 'contract'
  | 'updates'
export type Slot =
  | 'booking'
  | 'application'
  | 'season'
  | 'calendar'
  | 'store'
  | 'account'
  | 'upcoming'
  | 'updates'
export type Track = { name: string; label: string; intro: string; groups: [string, string][] }
export type Club = {
  name: string
  location: string
  address: string
  phone: string
  email: string
  brand: { horizontal: string; monogram: string; seal: string; icon: string }
  hero: {
    title: [string, string]
    intro: string
    desktop: string
    mobile: string
    widePoster: string
    tallPoster: string
  }
  paths: Record<Program, Track>
  season: string
  hours: [string, string][]
  rates: [string, string][]
  policy: string
  facility: string
  shop: string
  champions: [string, string][]
  programs: Program[]
}
export const edison: Club = {
  name: 'Garden State Tennis Center',
  location: 'Edison, New Jersey',
  address: '1 Villa Drive, Edison, NJ 08820',
  phone: '908-226-9300',
  email: 'gstcinquiries@gmail.com',
  brand: {
    horizontal: 'GSTC-Horizontal-Night.svg',
    monogram: 'GSTC-Monogram-Night.svg',
    seal: 'GSTC-Edison-Seal-Split.svg',
    icon: 'GSTC-Favicon.svg',
  },
  hero: {
    title: ['Play here.', 'Go further.'],
    intro:
      'Eight indoor courts in Edison. Year-round training for everyone from first-time players to state champions.',
    desktop: 'GSTC-Desktop.mp4',
    mobile: 'GSTC-Mobile.mp4',
    widePoster: 'GSTC-Desktop.webp',
    tallPoster: 'GSTC-Mobile.webp',
  },
  programs: [...programs],
  paths: {
    juniors: {
      name: 'Junior tennis',
      label: 'Six levels',
      intro:
        'Start with the rally. Build the footwork, timing and decision-making to play a full match under pressure.',
      groups: [
        [
          'Net Generation',
          'Ages nine and under. Learn to track the ball, move to it and rally with a partner.',
        ],
        [
          'Pre-tournament  ·  Levels 1–2',
          'Build a repeatable swing and learn to serve, return and keep score.',
        ],
        [
          'Tournament  ·  Levels 3–5',
          'Train for match play with point construction, recovery and tactical patterns.',
        ],
      ],
    },
    adults: {
      name: 'Adult clinics',
      label: 'Group training',
      intro:
        'Come back to the game or sharpen a shot that keeps getting away. Find a group that fits the pace you like to play.',
      groups: [
        [
          'Beginner clinic',
          'Get comfortable with the grip, balance and footwork behind a clean first rally.',
        ],
        [
          'Intermediate & advanced',
          'Drill with a group, play out pressure points and work on doubles positioning.',
        ],
        [
          'Doubles play',
          'Practice taking the net together, covering the middle and reading the return.',
        ],
      ],
    },
    lessons: {
      name: 'Private lessons',
      label: 'One-on-one',
      intro:
        'Bring a single problem to the court. Leave with a pattern you can repeat the next time the score gets tight.',
      groups: [
        [
          'Stroke work',
          'Refine your timing on the forehand or find a cleaner contact point on the backhand.',
        ],
        [
          'Serve & return',
          'Set a target, build a repeatable toss and plan the first ball after the serve.',
        ],
        ['Match preparation', 'Rehearse the points and patterns that matter in your next match.'],
      ],
    },
    pickleball: {
      name: 'Pickleball',
      label: 'Open play',
      intro:
        'Pick up a paddle, meet a partner and get a game going. Ask the desk about the next open play block.',
      groups: [
        [
          'Open play',
          'Join a rotating group for practice points and doubles. Confirm the latest schedule with the club.',
        ],
        ['Clinics', 'Learn how to reset the point, move as a pair and play the kitchen line.'],
        ['Private instruction', 'Work with a coach on the part of your game you want to improve.'],
      ],
    },
    summer: {
      name: 'Summer camp',
      label: 'Seasonal',
      intro:
        'More court time while school is out. Explore junior training in daytime and evening sessions.',
      groups: [
        ['Full day', 'Spend the day working on strokes, movement and point play.'],
        ['Half day', 'A shorter block for juniors building consistent practice habits.'],
        [
          'Evening',
          'Keep training around daytime commitments. Ask the desk for the next summer dates.',
        ],
      ],
    },
  },
  season: 'September 8, 2026 – June 20, 2027',
  hours: [
    ['Monday – Friday', '8 am – 10 pm'],
    ['Saturday', '8 am – 6 pm'],
    ['Sunday', '8 am – 5 pm'],
  ],
  rates: [
    ['Weekdays before 3 pm', '$56 / hr'],
    ['Weekdays from 3 pm', '$64 / hr'],
    ['Saturday & Sunday', '$64 / hr'],
    ['Enrolled junior players', '$40 / hr'],
  ],
  policy:
    'Cancel at least 24 hours ahead to avoid the full court fee. Enrolled junior players can also walk on to an open court at no charge. Check holiday hours with the desk.',
  facility:
    'Eight indoor hard courts, a full-service pro shop with on-site stringing, locker rooms and a lobby where families can watch the action between sets.',
  shop: 'Ask about Wilson demos, fresh grips and on-site stringing at Drake’s Pro Shop.',
  champions: [
    ['2025', 'Nina Abalos · Girls singles'],
    ['2024', 'Nina Abalos · Girls singles'],
    ['2024', 'Ron Gualario · NJSIAA singles & doubles final'],
    ['2023', 'Nina Abalos · Girls singles'],
    ['2018', 'Andrea Cerdan · Girls singles'],
    ['2016', 'Andrea Cerdan · Girls singles'],
    ['2015', 'Stephanie Schrage · Girls singles'],
    ['2015', 'Marchalik · Boys singles'],
    ['2014', 'Michael Chen · Boys singles'],
    ['2013', 'Maverick Lin · Boys singles'],
    ['2012', 'Jonathan Carcione · Boys singles'],
    ['2011', 'Jonathan Carcione · Boys singles'],
    ['2009', 'Amanda Mulliawan · Girls singles'],
    ['2009', 'Mike Lampa · Boys singles'],
    ['2007', 'Tahlia Smoke · Girls singles'],
    ['2006', 'Anna Mungo · Girls singles'],
    ['2006', 'Justen Roth · Boys singles'],
    ['2005', 'Andrew Sharnov · Boys singles'],
    ['2004', 'Vivek Subramanian · Boys singles'],
  ],
}
