import type { Vec3 } from '../physics/Physics';

/** Where the player stands once they are up: beside the bed, facing the room. */
export const BEDSIDE = { at: [1.0, 0, 1.1] as Vec3, yaw: -1.75, pitch: -0.12 };

interface Pose { at: Vec3; yaw: number; pitch: number; roll: number; }
const STANDING_EYE = 1.62;
/** Lying on the back, a look at the leg where the phone buzzes, sitting up, standing. */
const KEYS: readonly (Pose & { t: number })[] = [
  { t: 0, at: [0.44, 0.8, 2.0], yaw: -1.45, pitch: 1.12, roll: 0.1 },
  { t: 4.2, at: [0.44, 0.8, 2.0], yaw: -1.3, pitch: 1.02, roll: 0.06 },
  { t: 5.9, at: [0.47, 0.86, 2.0], yaw: -1.5, pitch: -0.22, roll: -0.05 },
  { t: 6.9, at: [0.48, 0.87, 2.0], yaw: -1.52, pitch: -0.26, roll: -0.04 },
  { t: 8.6, at: [0.8, 1.16, 1.8], yaw: -1.1, pitch: -0.34, roll: 0.03 },
  { t: 10.6, at: [1.0, STANDING_EYE, 1.1], yaw: BEDSIDE.yaw, pitch: BEDSIDE.pitch, roll: 0 },
];
export const OPENING_SECONDS = 10.6;
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function openingPose(seconds: number): Pose {
  const t = Math.max(0, Math.min(OPENING_SECONDS, seconds));
  const next = Math.max(1, KEYS.findIndex((key) => key.t >= t));
  const a = KEYS[next - 1]!, b = KEYS[next]!, k = ease((t - a.t) / (b.t - a.t));
  // Breathing, until the player is up.
  const breath = Math.sin(t * 1.7) * 0.004 * Math.max(0, 1 - t / 8);
  return { at: [mix(a.at[0], b.at[0], k), mix(a.at[1], b.at[1], k) + breath, mix(a.at[2], b.at[2], k)], yaw: mix(a.yaw, b.yaw, k), pitch: mix(a.pitch, b.pitch, k), roll: mix(a.roll, b.roll, k) };
}

/** How far the eyes are open, 0 to 1. They close again once before they stay open. */
export function eyelids(seconds: number): number {
  const KEY = [[0, 0], [2.4, 0], [3, 0.42], [3.25, 0.4], [3.55, 0], [3.8, 0], [4.9, 0.85], [5.4, 0.7], [5.55, 0.1], [5.8, 1]] as const;
  const next = KEY.findIndex(([t]) => t >= seconds);
  if (next < 0) return 1;
  if (next === 0) return 0;
  const [t0, a] = KEY[next - 1]!, [t1, b] = KEY[next]!;
  const k = (seconds - t0) / (t1 - t0);
  return mix(a, b, k * k * (3 - 2 * k));
}
