/** Player size in metres and speeds in metres per second. */
export const MOVEMENT = {
  radius: 0.24,
  standHeight: 1.76,
  crouchHeight: 1.05,
  /** Eyes sit this far below the top of the head. */
  eyeDrop: 0.12,
  walk: 1.9,
  run: 3.9,
  crouch: 1,
  /** How quickly speed follows the keys. Higher is snappier. A body gets going more slowly than it stops. */
  start: 7.5,
  stop: 10,
  stepHeight: 0.3,
  reach: 1.9,
  /**
   * How high the feet get, in metres. Anything higher is climbed, see `climb`.
   * `steer` is how much of the control over the legs is left in the air. `early` and `late` are the moments in seconds in which
   * a jump still counts just before landing and just after a ledge. `breath` is what it costs, 0 to 1.
   */
  jump: { height: 0.5, steer: 0.3, early: 0.14, late: 0.1, breath: 0.07 },
  /** Jumping with too much on the back: share of the height. */
  loadedJump: 0.6,
  /**
   * Pulling oneself up onto something: lowest and highest edge above the floor, how far away it may be, and how deep it has to be to stand on.
   * `seconds` is a fixed part and a part for every metre, and `breath` what a metre costs, 0 to 1.
   */
  climb: { least: 0.3, most: 1.5, reach: 0.5, depths: [0.3, 0.22, 0.13], seconds: { base: 0.3, perMetre: 0.42 }, breath: 0.11 },
  /** How deep the knees give when landing: metres for each metre per second, and at most. */
  landing: { give: 0.03, most: 0.16 },
} as const;

/**
 * The legs of somebody who runs, in metres and in shares of a full stride of two steps. The rest of the body comes from recorded walks.
 * `stands` is how long a foot stays on the ground, `ahead` where it comes down in front of the hips, `lift` how high the heel goes behind.
 */
export const RUNNING = { stands: 0.29, ahead: 0.3, lift: 0.4, heel: 0.11, low: 0.06, lean: 0.17, twist: 0.13 } as const;

/** How the head moves with the body: metres and radians at full walking and running speed. */
export const GAIT = {
  /** Length of one step in metres. Also sets the rhythm of the footsteps: 127 a minute walking, 167 running, as real people do. */
  stride: { walk: 0.9, run: 1.4, crouch: 0.66 },
  walk: { up: 0.017, side: 0.013, roll: 0.0036 },
  run: { up: 0.036, side: 0.02, roll: 0.0075 },
  /** Distance in metres of the point the eyes hold on to, and how firmly, 0 to 1. */
  gaze: 2.6,
  hold: 0.8,
  crouched: 0.65,
  lean: 0.016,
  turnLean: 0.011,
  tip: 0.02,
  breath: 0.0022,
  /** No two steps are the same: share by which they differ. */
  uneven: 0.09,
  /** Running, the upper body leans into it: metres the head comes forward and down. */
  into: { forward: 0.05, down: 0.035 },
  /** With too much on the back: how much deeper the knees give and how much further the weight goes from foot to foot. */
  loaded: { up: 0.35, side: 0.8, roll: 0.7 },
  /** Degrees the view widens at full running speed. */
  runView: 4,
} as const;
