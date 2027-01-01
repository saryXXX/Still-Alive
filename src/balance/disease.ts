/**
 * The fictional disease (game.md sections 4 and 31.4): made for play, not a model of a real illness.
 * Exposure, infection, incubation, symptoms, crisis, recovery and death are separate steps. Starting values, to be tuned in playtests.
 */
export const EXPOSURE = {
  /** Chance per hour of catching it in the thickest air, for a healthy person at rest, before everything below. */
  perHour: 0.14,
  /** Breathing: the faster, the more of the air goes in. */
  breath: { asleep: 0.7, awake: 1, walking: 1.25, running: 2.2 },
  /** A worn-out body gives in more easily. Added when every need is used up. */
  weakness: 0.6,
  /** Climate, condition and difficulty together never leave this range, so nothing is certain or impossible. */
  least: 0.4, most: 2.5,
  /** Whoever recovered catches it less easily, but still can. */
  recovered: 0.45,
  season: { autumn: 1, winter: 1.2, spring: 0.95, summer: 0.8 },
} as const;

/** How much of the city is ill. It comes in waves. */
export const CITY = {
  /** Share on the first day, and days until the first peak. */
  start: 0.55, peak: 7,
  /** What is left after the first year, and days in which it falls to that. */
  later: 0.5, fades: 60,
  /** Height of the waves and their length in days. */
  wave: 0.18, days: 9,
  season: { autumn: 1, winter: 1.25, spring: 0.85, summer: 0.65 },
} as const;

/** Air of places indoors, from 0 clean to 1. */
export const AIR = {
  /** Chance per hour that someone ill comes through while the player is away. Bad weather brings more. */
  visits: { stairs: 0.1, grocery: 0.16, pharmacy: 0.2, stairs17: 0.06, laundry: 0.1, tilia: 0.3, depot: 0.05 }, shelter: 0.6,
  /** What one of them leaves behind, at most. */
  leaves: 0.75,
  /** Share of the air that is renewed each hour with everything shut. Frost keeps it in, heat opens windows. */
  renewed: { home: 0.35, stairs: 0.3, grocery: 0.22, pharmacy: 0.22, teo: 0.1, stairs17: 0.3, flat1a: 0.12, flat2b: 0.1, laundry: 0.22, shed: 0.6, tilia: 0.16, depot: 0.16, garage: 0.3, stairs4: 0.3, flat11: 0.14, flat22: 0.08 }, frost: 0.6, heat: 2.2,
  /** Renewed each hour through one open door: to the street, and between two places. */
  door: { street: 3, inside: 1.6 }, wind: 1,
  /** How many times the air of the smallest place fits in each. */
  size: { home: 1.4, stairs: 3, grocery: 2, pharmacy: 1.6, teo: 1, stairs17: 1.7, flat1a: 1.4, flat2b: 1.4, laundry: 1.6, shed: 1, tilia: 4, depot: 2.4, garage: 3.2, stairs4: 1.7, flat11: 1.5, flat22: 1.5 },
  /** The flat next door on the first day: someone coughed there. */
  teo: 0.8,
  /** Number 17 on the first day. The family left before anybody was ill, and the old tenant opened a window every morning. */
  seventeen: { stairs17: 0.1, flat1a: 0.05, flat2b: 0.04 },
  /** The launderette on the first day, where many waited together, and a shed full of gaps. */
  courtyard: { laundry: 0.15, shed: 0.01 },
  /** The supermarket on the first day, after forty people at once, and the store where hardly anybody went. */
  supermarket: { tilia: 0.35, depot: 0.05 },
  /** The workshop on the first day. Its owner locked it before anybody here was ill, and nobody has been inside since. */
  workshop: { garage: 0 },
  /** Number 4 on the first day. The photographer worked alone. In the flat of the doctor somebody lay ill until the end, with the windows shut. */
  four: { stairs4: 0.12, flat11: 0.04, flat22: 0.3 },
  /** Out in the open, at most. Rain and wind clear it further. */
  street: 0.02,
  /** Above this the player may notice how stale it is. */
  stale: 0.28,
} as const;

/** People too ill to leave their homes: a cloth hangs on the handle. They fall silent after a while. */
export const SHUT_IN = {
  /** Air right at their door, and the distance in metres at which half of it is left. */
  strength: 0.5, half: 1.6,
  /** Real seconds between two coughs, and the days on which they stop. */
  every: [16, 50], until: [5, 22],
} as const;

export const ILLNESS = {
  /** Hours without any sign after catching it. */
  incubation: [22, 60],
  /** Hours each stage lasts: first signs, worse, critical, the end. */
  stages: [30, 34, 24, 9],
  /** How differently it goes from person to person. */
  varies: [0.8, 1.25],
  /** At the end of this stage it turns, for better or worse. */
  crisis: 2,
  /** Recovery takes this many times as long as falling ill, and good care shortens it. */
  mending: 0.75,
  /** What good care is worth: with none, this share of the chance is left. */
  neglect: 0.15,
  /** At each whole stage from 0 to 4. */
  thirst: [1, 1.25, 1.6, 1.8, 1.8], fatigue: [1, 1.25, 1.6, 2, 2],
  stamina: [1, 0.85, 0.55, 0.2, 0], pace: [1, 0.98, 0.82, 0.45, 0.06], recovery: [1, 0.85, 0.55, 0.3, 0.2],
  /** Health lost per day. */
  harm: [0, 0, 0.08, 0.6, 9],
  sight: [0, 0, 0.35, 0.75, 1],
  /** Real seconds between two coughs. */
  cough: [Infinity, 100, 42, 26, 30],
  /** Chance per hour of falling down in the critical stage. */
  falls: 0.09, fallen: 1.5,
  /** Nobody can run from here on. */
  noRunning: 2.6,
} as const;

/** Ordinary bad days that feel the same: a dry throat, a sore back, a night of bad sleep. They pass and do little harm. */
export const FALSE_ALARM = {
  /** Chance per day at the highest noise, and hours it lasts. Cold and wet clothes make it more likely. */
  perDay: 0.55, lasts: [7, 20], chilled: 1.6,
  /** As strong as this stage of the real thing. */
  like: 0.8,
} as const;

/** Hours between two remarks about the same body. */
export const REMARKS = { every: 7 } as const;
