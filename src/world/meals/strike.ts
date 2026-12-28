import { SWINGS, type WeaponClass } from '../../balance/weapons';

/** Where the hand with the weapon is, away from how it is carried: metres right, up and back, and radians around X, Y and Z. */
export type Pose = readonly [x: number, y: number, z: number, rx: number, ry: number, rz: number];
type Moment = readonly [at: number, pose: Pose];

const REST: Pose = [0, 0, 0, 0, 0, 0];
/** At shares of the blow: draw back, land at 0, follow through, and back again. Times before the hit count from -1. */
const PATHS: Record<WeaponClass, readonly Moment[]> = {
  // A stab from the hip: the point turns forward and goes in.
  blade: [[-1, REST], [-0.4, [0.03, -0.02, 0.1, -0.55, 0.05, -0.05]], [0, [-0.13, 0.07, -0.2, -0.85, 0.12, -0.2]], [0.15, [-0.13, 0.07, -0.19, -0.85, 0.12, -0.2]], [1, REST]],
  // From the side, across the body.
  blunt: [[-1, REST], [-0.42, [0.12, 0.12, 0.05, 0.3, -0.6, -0.5]], [0, [-0.17, 0.1, -0.17, -0.55, 0.45, 0.45]], [0.22, [-0.27, 0.04, -0.1, -0.7, 0.8, 0.75]], [1, REST]],
  // Up over the shoulder, and down with the whole weight.
  heavy: [[-1, REST], [-0.36, [0.03, 0.24, 0.12, 0.75, -0.1, -0.25]], [0, [-0.15, 0.1, -0.2, -0.75, 0.15, 0.16]], [0.2, [-0.17, -0.06, -0.14, -1.15, 0.2, 0.24]], [1, REST]],
};

const smooth = (t: number) => t * t * (3 - 2 * t);

/** The pose `time` seconds into a blow. It gathers speed until it lands. */
export function strikeAt(kind: WeaponClass, time: number): Pose {
  const { seconds, hit } = SWINGS[kind], t = time < hit ? time / hit - 1 : Math.min(1, (time - hit) / (seconds - hit)), path = PATHS[kind];
  const next = Math.max(1, path.findIndex(([at]) => at > t)), last = path.at(-1)!;
  if (t >= last[0]) return last[1];
  const [from, a] = path[next - 1]!, [until, b] = path[next]!, k = (t - from) / (until - from), s = until === 0 ? k * k : smooth(k);
  return a.map((v, i) => v + (b[i]! - v) * s) as unknown as Pose;
}

/** How hard the blow is felt in the eyes, 0 to 1. */
export const joltAt = (kind: WeaponClass, time: number): number => { const late = time - SWINGS[kind].hit; return late < 0 ? 0 : Math.exp(-late * 14) * Math.cos(late * 34); };
