/** How others empty the district. Numbers to tune in playtests. */
export const OTHERS = {
  /** Chance per hour that one of a stack is gone, before the difficulty multiplies it. About half is left after nine days. */
  perHour: 0.0032,
  /** How much each place draws them, compared with the shops. A locked flat is left alone. */
  draw: { grocery: 1.2, pharmacy: 1.2, car: 0.8, ground: 1.5, teo: 0.3, teoLocked: 0 },
} as const;
