/** Seasons, weather, and what cold, wet and heat do to a body (game.md section 31). Starting values, to be tuned in playtests. */
export const SEASONS = ['autumn', 'winter', 'spring', 'summer'] as const;
export type Season = (typeof SEASONS)[number];
export const SKIES = ['clear', 'overcast', 'rain', 'fog', 'wind', 'storm', 'heat'] as const;
export type Sky = (typeof SKIES)[number];

export const CALENDAR = {
  /** Days in a season. A run begins on the first day of autumn. */
  season: 12,
  /** Hours of daylight at the equinoxes, and how many more or fewer on the longest and shortest day. */
  daylight: 13, swing: 4.6,
  /** Middle of the day in hours. */
  noon: 13,
} as const;
export const YEAR = CALENDAR.season * SEASONS.length;

export const TEMPERATURE = {
  /** Average of the year in degrees Celsius, and how far summer and winter are from it. */
  mean: 9, season: 12,
  /** Day of the year with the coldest average, counted from 0. The cold comes later than the short days. */
  coldest: 17,
  /** How much warmer or colder some days are than others, and how long that lasts in days. */
  mood: 4, moodDays: 2.5,
  /** Warmest hour, and how far it is from the average. Clouds halve it. */
  warmest: 15, day: 4,
  sky: { clear: 1, overcast: -1, rain: -2.5, fog: -1.5, wind: -2, storm: -4, heat: 8 } satisfies Record<Sky, number>,
  /** Below this average, what falls is snow. */
  snow: 1.5,
} as const;

/** How likely each kind of weather is in the middle of a season. Severe weather is multiplied by the difficulty. */
export const ODDS: Record<Season, Record<Sky, number>> = {
  autumn: { clear: 17, overcast: 20, rain: 38, fog: 12, wind: 14, storm: 6, heat: 0 },
  winter: { clear: 18, overcast: 21, rain: 38, fog: 6, wind: 10, storm: 9, heat: 0 },
  spring: { clear: 28, overcast: 17, rain: 36, fog: 5, wind: 11, storm: 4, heat: 0 },
  summer: { clear: 45, overcast: 12, rain: 12, fog: 1, wind: 8, storm: 9, heat: 4 },
};
/** Shortest and longest spell in hours. */
export const LASTS: Record<Sky, readonly [number, number]> = {
  clear: [8, 24], overcast: [6, 16], rain: [4, 14], fog: [4, 9], wind: [6, 14], storm: [3, 8], heat: [30, 66],
};
export const WEATHER = {
  /** Hours of the first, dry spell, and hours before the first severe weather. */
  first: 15, calm: 60,
  /** Minutes in which one kind of weather turns into the next. */
  turning: 50,
  /** Of the spells of severe weather, how many come without a sign. Of the others, how many look like severe weather. */
  unseen: 0.12, falseAlarm: 0.1,
  /** Hours ahead that ordinary weather shows. */
  ahead: 6,
} as const;

/** What has fallen, from 0 to 1, for each hour. */
export const GROUND = {
  start: 1, wetting: 0.9, drying: 0.045, dryingWarm: 0.003,
  snowing: 0.1, melting: 0.018, rainMelts: 0.04,
} as const;

export const HOUSE = {
  /** Degrees indoors while there is electricity for heating. */
  heated: 20,
  /** Without it a home stays this much warmer than outside, and never gets colder than this. */
  keeps: 4, least: 5,
  /** Hours until most of the warmth is gone. */
  cools: 18,
  /** Share of a heatwave that comes in, and how much colder stairs and shops are than a home. */
  heat: 0.7, hall: 4,
} as const;

export const BODY = {
  /** Felt temperature that keeps a clothed person warm, and the one that chills to the bone. */
  warm: 13, freezing: -7,
  /** Degrees felt: wet clothes, full wind, walking, running, blankets. */
  wet: -9, wind: -6, walking: 3, running: 8, bed: 14,
  /** Warmth lost for each hour: always, and more the colder it is. And gained back. */
  cooling: 0.08, chill: 0.22, warming: 0.6,
  /** Wetness for each hour in full rain and snow, and drying in a warm room or outside. */
  soak: { rain: 2.4, snow: 0.6 }, dry: { inside: 0.4, outside: 0.14 },
  /** Shivering uses more food. */
  shiver: 0.4,
  /** Heat is felt from here, and is worst at the second number. More thirst, more tiredness, less breath. */
  hot: [27, 36], thirst: 1, fatigue: 0.6, breath: 0.3,
  /** Clothes count as wet, and as soaked, from here. */
  damp: 0.25, soaked: 0.6,
} as const;

/** Share of the normal pace lost in deep snow and in a storm. */
export const TRAVEL = { snow: 0.28, storm: 0.14 } as const;
/** Food spoils twice as fast with each ten degrees more, within these limits. */
export const SPOILING = { at: 20, twice: 10, least: 0.35, most: 2 } as const;
/** Real seconds between two flashes in a full storm. */
export const LIGHTNING = [9, 34] as const;
