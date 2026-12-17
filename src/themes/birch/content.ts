export type ProgramPathId = "adult" | "junior" | "lessons";

export type Page =
  | "home"
  | "book"
  | "programs"
  | "adult"
  | "junior"
  | "lessons"
  | "contracts"
  | "coaches"
  | "shop"
  | "contact";

export const nav: Record<Page, string> = {
  home: "Home",
  book: "Court time",
  programs: "Programs",
  adult: "Adult tennis",
  junior: "Junior tennis",
  lessons: "Private lessons",
  contracts: "Contracts",
  coaches: "Coaches",
  shop: "Pro shop",
  contact: "Visit us"
};

export type ProgramPath = {
  id: ProgramPathId;
  name: string;
  image: string;
  label: string;
  desc: string;
  options: Array<[string, string]>;
};

export type Coach = {
  name: string;
  role?: string;
  bio?: string;
};

export type Club = {
  name: string;
  logo: string;
  hero: string;
  place: string;
  year: string;
  address: string;
  phone: string;
  email: string;
  title: [string, string];
  intro: string;
  paths: ProgramPath[];
  coaches: Coach[];
  contracts: Array<[string, string]>;
  products: Array<[string, string]>;
};

export const littleSilver: Club = {
  name: "Little Silver Tennis Club",
  logo: "LSTC_PrimaryLogo.png",
  hero: "lstc-hero.webp",
  place: "Little Silver, NJ",
  year: "1969",
  address: "100 Birch Avenue, Little Silver, NJ 07739",
  phone: "(732) 741-0200",
  email: "littlesilvertennisclub@gmail.com",
  title: ["Little Silver", "Tennis Club"],
  intro: "Nine indoor courts, two outdoor Har-Tru courts and a place for every generation to play.",
  paths: [
    {
      id: "adult",
      name: "Adult tennis",
      image: "lstc-adult.webp",
      label: "Clinics & leagues",
      desc: "Take a first lesson, find a doubles partner or play a set that counts.",
      options: [
        [
          "Women's beginner clinics",
          "One-hour weekly beginner groups cover the first serve, return and rally. Two consecutive 16-week sessions run during the indoor season."
        ],
        [
          "Women's clinics & supervised play",
          "Instructional leagues for intermediate and advanced players combine an hour of drilling and instruction with supervised doubles play. Spaces are limited; call for placement."
        ],
        [
          "Men's singles leagues",
          "Intermediate players compete Tuesday evenings and advanced players compete Wednesday evenings in 90-minute singles leagues."
        ],
        [
          "Mixed doubles & cardio tennis",
          "Mixed doubles returns seasonally, and cardio tennis pairs a tennis workout with continuous movement led by Coach Nicole Melch."
        ]
      ]
    },
    {
      id: "junior",
      name: "Junior tennis",
      image: "lstc-junior.webp",
      label: "Ages 4–17",
      desc: "From foam balls to tournament play, find a group that fits your child.",
      options: [
        [
          "Pee Wee · Ages 4–6",
          "Soft foam balls give young players time to track the bounce. More than 100 young students learn through after-school and weekend groups."
        ],
        [
          "Junior development · Ages 7–17",
          "Players train by age and ability after school or on weekends, with a 4:1 student-to-pro ratio across a 350+ player youth program."
        ],
        [
          "Summer junior development",
          "The 10-week summer program meets Saturdays from 9–11 am, with age- and ability-based groups throughout the season."
        ],
        [
          "Summer Pee Wee & camp",
          "Summer Pee Wee runs for 10 weeks on Wednesday, Thursday and Saturday. Ask the desk for current camp dates, age groups and what to bring."
        ]
      ]
    },
    {
      id: "lessons",
      name: "Private lessons",
      image: "lstc-lessons.webp",
      label: "One or two players",
      desc: "Work one-on-one with a pro or bring a hitting partner.",
      options: [
        [
          "Private coaching",
          "Work one-on-one with any of the club's pros. Tell the desk which part of your game you want to improve."
        ],
        [
          "Semi-private lessons",
          "Bring a hitting partner and work on your games together. Call for current pricing, coach availability and times."
        ]
      ]
    }
  ],
  coaches: [
    { name: "Jeff Miller", role: "Co-owner" },
    { name: "David Braka", role: "Co-owner" },
    { name: "Tom Cumming", role: "Tennis Professional" },
    { name: "Isaac Quaye", role: "Tennis Professional" },
    { name: "Nicole Melch", role: "Tennis Professional" },
    { name: "Tim Shay", role: "Tennis Professional" },
    { name: "Edgar Arzamasov", role: "Tennis Professional" },
    { name: "Todd Peyton", role: "Director of Junior Development" },
    { name: "Vaughan Hill", role: "Tennis Professional" },
    { name: "Jerry Bouton", role: "Tennis Professional" },
    { name: "Laurie Lerner", role: "Office Manager" },
    { name: "Justin Barrett", role: "Tennis Professional" },
    { name: "Mo Kharbouch", role: "Tennis Professional" }
  ],
  contracts: [
    [
      "Indoor season",
      "The 35-week indoor contract season runs September 3, 2026 through May 20, 2027, excluding the winter holiday break from December 21 through January 1. Seasonal court time is $2,200 per court hour."
    ],
    [
      "Early Birds",
      "Play from 6:30–8:00 am, with play until 9:00 am when courts are available. Weekday access is $80 per month; seven-day access is $125 per month. Guest fee: $25."
    ],
    [
      "Summer outdoors",
      "Bring your group to one of two outdoor Har-Tru courts. Ask the desk for seasonal dates, allocations and weather updates."
    ],
    [
      "Contract policies",
      "A non-refundable $500 deposit per court is required with the application. The court captain is responsible for group payments; late fees apply and allocations remain at management's discretion."
    ]
  ],
  products: [
    [
      "Racquet stringing",
      "Next-day stringing is available through the pro shop. Confirm string choice and preferred tension at drop-off."
    ],
    [
      "Racquets",
      "Ask the shop about current models, grip sizes and recommendations before you visit."
    ],
    [
      "Accessories",
      "Check availability of grips, balls and other essentials for your next match."
    ]
  ]
};
