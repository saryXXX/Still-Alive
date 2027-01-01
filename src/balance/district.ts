/** How others empty the district. Numbers to tune in playtests. */
export const OTHERS = {
  /** Chance per hour that one of a stack is gone, before the difficulty multiplies it. About half is left after nine days. */
  perHour: 0.0032,
  /** How much each place draws them, compared with the shops. A flat whose door is locked is left alone. */
  draw: { grocery: 1.2, pharmacy: 1.2, car: 0.8, luggage: 0.9, stairs: 0.3, ground: 1.5, teo: 0.3, flat1a: 0.35, flat2b: 0.3, laundry: 1, shed: 0.4, tilia: 1.2, depot: 0.8, garage: 0.6, flat11: 0.35, flat22: 0.5, boot: 0 },
} as const;

/** The lift: seconds that its doors stand open and take to move, and what a ride takes. */
export const LIFT = { open: 6, doors: 1.3, start: 1.6, perFloor: 1.05 } as const;
