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
