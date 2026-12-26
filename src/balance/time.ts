/** Time settings shared by every difficulty. */
export const TIME = {
  dayLengthMinutes: 60,
  startMinute: 7 * 60,
} as const;

/** Hour of the day at which power and water stop. The days are in difficulty.ts. Power goes first, in the evening. */
export const CUT_HOUR = { power: 20, water: 22 } as const;
