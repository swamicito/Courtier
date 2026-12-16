export const art = {
  desktop: '01-Serve-Desktop.webp',
  mobile: '02-Serve-Mobile.webp',
  junior: '03-Junior-Tennis.webp',
  swim: '04-Aquatics.webp',
  squash: '05-Squash.webp',
  fitness: '06-Group-Fitness.webp',
  bistro: '07-Serve-Bistro.webp',
  shop: '08-Pro-Shop.webp',
  tennis: '09-Original-Court.webp',
}
export type Art = keyof typeof art
export const alt: Record<Art, string> = {
  desktop: 'A tennis player tosses the ball beneath sunlit arches.',
  mobile: 'A tennis player serving on a pine-green indoor court.',
  junior: 'A young player high-fives her coach.',
  swim: 'A swimmer crosses a ribbon of sunlight.',
  squash: 'A player lunges toward the front wall of a squash court.',
  fitness: 'A group holds Warrior II in a sunlit studio.',
  bistro: 'Coffee and a croissant beside a window overlooking the court.',
  shop: 'A racquet, bag and three tennis balls on a wooden bench.',
  tennis: 'An overhead view of a tennis player at the baseline.',
}
export const disciplines = [
  {
    id: 'tennis',
    name: 'Tennis',
    subtitle: 'Indoor courts',
    heading: 'Find your next match.',
    intro:
      'Play a morning set on one of five indoor courts, work on your serve with a coach or find a group at your level.',
    options: [
      [
        'Court time',
        'Pick a day and time for singles or doubles at McLean.',
        'book',
      ],
      [
        'Adult clinics',
        'Work on placement, consistency and match play with a group.',
        'schedule',
      ],
      [
        'Private instruction',
        'Tell the tennis desk what you want to work on.',
        'contact',
      ],
      [
        'Junior tennis',
        'Explore coaching and match play for younger players.',
        'junior',
      ],
    ],
  },
  {
    id: 'junior',
    name: 'Junior tennis',
    subtitle: 'Lessons & match play',
    heading: 'A place to start.',
    intro:
      'Tell us how your child plays today. A coach reviews new players before a family is asked to pay.',
    options: [
      [
        'First rallies',
        'For younger players learning to track the ball and make contact.',
        'apply',
      ],
      [
        'Junior development',
        'For players starting to serve, rally and keep score.',
        'apply',
      ],
      ['Match play', 'For juniors ready to build points and compete.', 'apply'],
    ],
  },
  {
    id: 'squash',
    name: 'Squash',
    subtitle: 'Courts & coaching',
    heading: 'Take the front wall.',
    intro:
      'Play on one of three McLean courts, learn the angles in a private lesson or join a clinic. Ask the desk about separate access at Tysons.',
    options: [
      [
        'Court time',
        'Reserve a squash court at the McLean location.',
        'book-squash',
      ],
      [
        'Squash clinics',
        'Build confidence with movement drills and live rallies.',
        'schedule',
      ],
      [
        'Private coaching',
        'Ask the squash desk about a one-on-one session.',
        'contact',
      ],
    ],
  },
  {
    id: 'swim',
    name: 'Aquatics',
    subtitle: 'Swim & instruction',
    heading: 'A lane of your own.',
    intro:
      'Start the day with a swim in the indoor saltwater pool. Lessons run from a child’s first float to adult stroke work.',
    options: [
      [
        'Lap swimming',
        'Check the swim schedule before you head to the pool.',
        'schedule',
      ],
      [
        'Children’s lessons',
        'Ask about the right group for your child’s experience.',
        'contact',
      ],
      [
        'Adult instruction',
        'Get help with breathing, technique and endurance.',
        'contact',
      ],
    ],
  },
  {
    id: 'fitness',
    name: 'Fitness',
    subtitle: 'Studio & training',
    heading: 'Move at your pace.',
    intro:
      'Meet on the mat for yoga, build strength in the weight room or set a plan with a personal trainer.',
    options: [
      [
        'Group exercise',
        'Choose a yoga, strength or movement class.',
        'schedule',
      ],
      [
        'Personal training',
        'Talk to the team about a training assessment.',
        'contact',
      ],
      [
        'Fitness membership',
        'Compare access to the gym, group classes and pool.',
        'membership',
      ],
    ],
  },
] as const
export type Sport = (typeof disciplines)[number]['id']
export const plans = [
  [
    'Gold',
    'For tennis players',
    'Tennis and squash without standard court fees, plus fitness, group exercise and the pool.',
  ],
  [
    'Squash / Fitness',
    'For squash players',
    'Squash without standard court fees, plus the fitness center, group classes and pool.',
  ],
  [
    'Fitness',
    'For the studio and pool',
    'Weights, cardio, group exercise and the indoor saltwater pool.',
  ],
  [
    'Weekday',
    'For a daytime routine',
    'Monday through Friday, 9 am to 4:30 pm. Ask the membership team which activities are included.',
  ],
]
export const mclean = {
  name: 'McLean',
  descriptor: 'Racquet & Health Club',
  location: 'McLean, Virginia',
  since: '1972',
  email: 'mrhcinfo@gmail.com',
  phone: '(703) 356-3300',
  address: '1472 Chain Bridge Road, McLean, VA 22101',
  hours: [
    ['The club', '6 am – 10 pm', '7 am – 8 pm'],
    ['Pool', '6 am – 9:30 pm', '7 am – 7:30 pm'],
    ['Playroom', '8 am – 7 pm', '9 am – 1 pm'],
  ],
  slides: [
    {
      title: 'Five indoor courts.',
      accent: 'One family club.',
      body: 'Tennis, squash, swimming and fitness in the heart of McLean, Virginia.',
      image: 'desktop',
      mobile: 'mobile',
      label: 'Tennis',
      action: 'programs',
      cta: 'Explore programs',
    },
    {
      title: 'An early start.',
      accent: 'A quiet lane.',
      body: 'Swim laps in the indoor saltwater pool or find a lesson for a new swimmer.',
      image: 'swim',
      mobile: 'swim',
      label: 'Aquatics',
      action: 'swim',
      cta: 'Explore aquatics',
    },
    {
      title: 'After the match,',
      accent: 'stay for coffee.',
      body: 'Bring a friend to Serve Bistro and watch the next point from the table.',
      image: 'bistro',
      mobile: 'bistro',
      label: 'Serve Bistro',
      action: 'bistro',
      cta: 'Visit the bistro',
    },
  ],
  art,
  plans,
  disciplines,
  alt,
  juniorTitle: 'The first rally.',
  juniorEm: 'The high five.',
  juniorText:
    'Some kids are picking up a racquet for the first time. Others are ready to play a set. Our coaches help families find a group that feels right.',
}
export type ClubContent = Omit<typeof mclean, 'disciplines'> & {
  disciplines: ReadonlyArray<{
    id: Sport
    name: string
    subtitle: string
    heading: string
    intro: string
    options: readonly (readonly [string, string, string])[]
  }>
}
export type Page =
  | 'home'
  | 'programs'
  | Sport
  | 'membership'
  | 'visit'
  | 'schedule'
  | 'shop'
  | 'bistro'
  | 'members'
  | 'book'
  | 'book-squash'
  | 'apply'
  | 'contact'
export const routes: Page[] = [
  'home',
  'programs',
  'tennis',
  'junior',
  'squash',
  'swim',
  'fitness',
  'membership',
  'visit',
  'schedule',
  'shop',
  'bistro',
  'members',
  'book',
  'book-squash',
  'apply',
  'contact',
]
