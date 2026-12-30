/** Metres, unless something else is said. The first guesses of docs/WORLD_PLAN.md, corrected by measuring. */
export const STREAM = {
  /** Side of a sector. */
  size: 128,
  /** Everything is there up to `near`, and simple shapes up to `mid`. Beyond that only outlines. */
  near: 150, mid: 500,
  /** A sector goes only this much further away than it came, so that a few steps back load nothing again. */
  keep: 40,
  /** Seconds of the way ahead that are already counted as near. */
  ahead: 5,
  /** Milliseconds of one picture that may go into placing things. */
  budget: 2.5,
  /** Solid things that are one for the physics. More at once take too long to put in, fewer make every step slower. */
  solids: 64,
  /** Sectors whose shapes are worked out at the same time. */
  together: 3,
} as const;

/** How the ground is shaped: height of the hills, and how wide and deep the river cuts. */
export const GROUND = { hills: 46, river: 5, bank: 34 } as const;
