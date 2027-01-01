/** People in the district. Ordinary people, some of them ill. Starting values, to be tuned in playtests. */
export const PEOPLE = {
  /** About at the busiest hour of the worst days, before the difficulty multiplies it, and never more than this. */
  busiest: 3.6, most: 6,
  /** About at least, by day and unless the weather is severe. Nobody should find a street without anybody to meet. */
  least: 2,
  /** Behind the west barrier: most and least, and how many for each one here. */
  beyond: { most: 3, least: 2, share: 0.7, /** How often they go inside, compared to here, where there is more than one shop. */ indoors: 0.6 },
  /** North of the avenue's barrier, where there is more room and a park to sit in. */
  north: { most: 5, least: 3, share: 1, /** How often they go into the supermarket, compared to the first street, and the chance that they look through one more shelf before they leave it. */ indoors: 1.3, stays: 0.55 },
  /** How often someone new is a person who asks for medicine, while nobody else about does. The first one of a run always is. */
  sick: 0.6,
  /** Share of them that carry the disease. Healthy people cough as well, and some of the ill do not look it. */
  ill: 0.55,
  /** Strength of what an ill person breathes out, 0 to 1. */
  strength: [0.35, 0.9],
  /** How much closeness adds to the air of the place, and how much more for a moment after a cough. */
  close: 2.4, coughing: { times: 2.5, seconds: 4 },
  /** What they leave in the air of a room: for each game hour, and for each cough. */
  leaves: { perHour: 0.1, cough: 0.012 },
  /** Metres per second, for well people and for the weakest. */
  walk: [1.25, 0.62],
  /** How far away they notice the player: normally, in the thickest fog and at night. */
  sees: 9, fog: 4, night: 5.5,
  /** Metres at which someone wary stops, and at which they back off. */
  wary: 6, tooClose: 2.7,
  /** Where someone who asks stops, how long they wait for an answer in seconds, and how long before they ask anybody again. */
  /** In a doorway: how close the player stands, after how many seconds somebody steps back, and how long they then wait. */ doorway: { near: 0.85, after: 0.8, wait: 2.5 },
  asks: 1.55, waits: 15, again: 150,
  /** Things they do before they leave the district. */
  errands: [3, 7],
  /** Real seconds between two coughs of the healthy and of the weakest. */
  cough: [140, 16],
  /** Never appear or vanish closer than this where the player could see it. */
  unseen: 26,
  /** Bad weather: share of the errands that lead indoors, in clear and in severe weather. */
  indoors: [0.3, 0.75],
} as const;
