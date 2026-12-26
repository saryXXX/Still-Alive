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
  /** How quickly speed follows the keys. Higher is snappier. */
  response: 13,
  stepHeight: 0.3,
  reach: 1.9,
} as const;

/** How the head moves with the body: metres and radians at full walking and running speed. */
export const GAIT = {
  /** Length of one step in metres. Also sets the rhythm of the footsteps. */
  stride: { walk: 0.74, run: 1.08, crouch: 0.62 },
  walk: { up: 0.016, side: 0.012, roll: 0.0045, pitch: 0.0028 },
  run: { up: 0.034, side: 0.021, roll: 0.0105, pitch: 0.0062 },
  crouched: 0.65,
  lean: 0.016,
  turnLean: 0.011,
  tip: 0.02,
  breath: 0.0022,
  /** Degrees the view widens at full running speed. */
  runView: 4,
} as const;
