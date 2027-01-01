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

/** Metres to the house door at which rooms go to the graphics card, and at which they leave it. */
export const ROOMS_NEAR = { load: 40, leave: 50 } as const;

/** What is left out of the picture of a street seen from the next one: size divided by distance. The gap between both keeps things from coming and going. */
export const FAR_AWAY = { hide: 0.0045, show: 0.0053, perPicture: 60, /** Metres west from where the stairs of the house cannot be made out any more. */ stairs: -45, /** Metres west and north from where one looks into the launderette and into the shed. */ launderette: -12, shed: -14, /** Metres north from where the houses hide the whole west street. */ block: -66, /** Metres north from where the market of the first street is a dot behind its barrier, and east from where the corner house hides that street. */ market: -76, aside: 24, /** Metres west from where only the mouth of the avenue is seen, and nothing of the park. */ avenue: -46, park: -52, /** Metres west and north from where the two shops of the first street are only fronts. */ shops: [-42, -46], /** Metres to the glass doors and to the ramp of the supermarket within which one looks inside. */ tilia: 20, ramp: 15, /** The same for the workshop, through its roller door and from the yard. */ garage: 17, /** Height of the eyes from which one looks down on everything. */ above: 20 } as const;
