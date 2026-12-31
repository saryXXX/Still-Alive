/** The way through the west barrier: cut at night, or wait until nobody guards it any more. */
export const CHECKPOINT = {
  /** Hours between which nobody watches the line. */
  empty: [22, 5],
  /** The day on which it is given up, on every difficulty. */
  leaves: 7,
} as const;
/** Straight wires and the coil on top, seconds for each, and what one takes out of the bolt cutters. */
export const CUTTING = { strands: 10, seconds: 2, snap: 1.5, wear: 1 } as const;
/** Hour of the day, 0 to 24. */
export const unwatched = (hours: number): boolean => hours >= CHECKPOINT.empty[0] || hours < CHECKPOINT.empty[1];
