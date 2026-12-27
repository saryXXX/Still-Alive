/**
 * What a body needs, shared by every difficulty. `needsRate` in difficulty.ts multiplies all use.
 * Starting values, to be tuned in playtests.
 */
export const NEEDS = {
  /** A full stomach in kcal, and full of water in ml. */
  reserve: { food: 2400, water: 3000 },
  /** Used up over 24 waking hours. `rest` is the share of a full night's rest. */
  perDay: { food: 2000, water: 2400, rest: 0.67 },
  /** Use while asleep, compared with being awake. */
  asleep: { food: 0.65, water: 0.55 },
  /** Use while running, compared with being awake. */
  running: 3,
  /** State on the first morning, 0 to 1. */
  start: { health: 1, food: 0.6, water: 0.5, rest: 0.9, warmth: 1, wet: 0 },
  /** Below these the player is warned, 0 to 1. */
  low: 0.3,
  critical: 0.12,
  /** Health lost per day while this is completely used up. */
  harm: { food: 0.14, water: 0.45, warmth: 2.6 },
  /** Health regained per day while no need is low. */
  healing: { awake: 0.1, asleep: 0.3 },
} as const;

export const SLEEP = {
  /** Rest regained per hour in a bed. */
  perHour: 0.078,
  /** Above this the player is not tired enough. */
  notTired: 0.9,
  longestHours: 12,
  /** Falling asleep on the floor from exhaustion: how long, and how well compared with a bed. */
  collapse: { hours: 5, quality: 0.6 },
  /** Real seconds the screen stays dark: a fixed part and a part for every hour slept. */
  screenSeconds: { base: 2, perHour: 0.35 },
} as const;

/** Breath for running, in real seconds. */
export const STAMINA = {
  runSeconds: 14,
  recoverSeconds: 9,
  /** Out of breath: running works again from here, 0 to 1. */
  again: 0.3,
  /** Seconds of recovery lost right after running. */
  delay: 0.8,
  /** Share of normal stamina and pace left when a need or health is used up. */
  weakest: 0.35,
  slowest: 0.65,
} as const;

/** Least strength after dying and waking up where the player last slept, so no save is a dead end. */
export const SECOND_CHANCE = { health: 0.4, food: 0.2, water: 0.25, rest: 0.4, warmth: 0.6 } as const;

/** Where a death hands the world to someone new: they arrive in the morning, at least this many hours later. */
export const SUCCESSOR = { afterHours: 12, atHour: 7 } as const;
