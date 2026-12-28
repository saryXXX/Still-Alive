import type { Vec3 } from '../../physics/Physics';
import { PHONE } from './phoneSize';

/** Distance in metres from a point to the surface of a held thing, negative inside. */
export type Surface = (x: number, y: number, z: number) => number;
interface Kind {
  surface: Surface;
  /** Where the hand starts from: directions of the fingers and of the palm, and the knuckle of the middle finger. */
  hand: { fingers: Vec3; palm: Vec3; knuckle: Vec3 };
  /** What should touch, and how much that matters. The thumb comes last. */
  touch: { pads: readonly number[]; middles?: readonly number[]; roots?: readonly number[]; palm?: number };
  /** Rough places for the fingertips, with a weight. */
  aims?: readonly (readonly [number, number, number, number?] | null)[];
  thumb?: readonly number[]; side?: readonly number[]; bend?: readonly number[];
  /** Begins from the size before and keeps the hand where it was. */
  follow?: boolean;
  /** Nothing is held: the hand stays where it is and as close to `bend` as it can without its fingers touching each other. */
  free?: boolean;
}
type Maker = ((size: number) => Kind) & { sizes: readonly number[] };
const kind = (sizes: readonly number[], make: (size: number) => Kind): Maker => Object.assign(make, { sizes });

const box = (x: number, y: number, z: number, a: Vec3, b: Vec3, round = 0): number => {
  const d = [Math.abs(x - (a[0] + b[0]) / 2) - (b[0] - a[0]) / 2 + round, Math.abs(y - (a[1] + b[1]) / 2) - (b[1] - a[1]) / 2 + round, Math.abs(z - (a[2] + b[2]) / 2) - (b[2] - a[2]) / 2 + round] as const;
  return Math.hypot(Math.max(d[0], 0), Math.max(d[1], 0), Math.max(d[2], 0)) + Math.min(Math.max(...d), 0) - round;
};

/** Fingers around something upright. The palm is on its right, the thumb on the near side. */
const around = (r: number) => ({ fingers: [-0.32, 0.12, -0.9] as Vec3, palm: [-0.95, -0.05, 0.3] as Vec3, knuckle: [r + 0.019, 0.006, -0.012] as Vec3 });
const NONE: Surface = () => 1;
const nothing = (fingers: Vec3, palm: Vec3, knuckle: Vec3, bend: readonly number[]): Kind => ({ surface: NONE, hand: { fingers, palm, knuckle }, touch: { pads: [0, 0, 0, 0, 0] }, bend, free: true });

export const KINDS = {
  /** Bottles, tins and glasses. */
  round: kind([0.026, 0.031, 0.036, 0.041, 0.046], (r) => ({
    surface: (x, _y, z) => Math.hypot(x, z) - r, hand: around(r),
    touch: { pads: [1, 1, 1, 1, 1], middles: [0.6, 0.6, 0.6, 0.6, 0.2], roots: [0.3, 0.3, 0.3, 0.3], palm: 0.4 },
    aims: [null, null, null, null, [-0.25 * r, 0.03, r, 0.012]], thumb: [0.35, 0.1, 0.1, 0.2, 0.3],
  })),
  /** Handles of tools, closed in the whole hand. The thumb lies over the fingers. */
  haft: kind([0.0095, 0.0135, 0.0165], (r) => ({
    surface: (x, _y, z) => Math.hypot(x, z) - r, hand: around(r),
    touch: { pads: [1, 1, 1, 1, 0.6], middles: [0.8, 0.8, 0.8, 0.8, 0.1], roots: [0.4, 0.4, 0.4, 0.4], palm: 0.5 },
    aims: [null, null, null, null, [-0.6 * r, 0.026, r + 0.008, 0.02]], thumb: [0.4, 0.2, 0.2, 0.4, 0.5],
  })),
  /** Cartons and packets, held by one side. */
  square: kind([0.024, 0.031, 0.037], (r) => ({
    surface: (x, y, z) => box(x, y, z, [-0.2, -0.2, -r], [r, 0.2, r], 0.004), hand: { fingers: [-0.45, 0.1, -0.88], palm: [-0.85, -0.05, 0.5], knuckle: [r + 0.016, 0.006, -r * 0.75] },
    touch: { pads: [1, 1, 1, 1, 1], middles: [0.4, 0.4, 0.4, 0.4, 0.1], palm: 0.2 },
    aims: [null, null, null, null, [-0.012, 0.03, r, 0.012]], thumb: [0.3, 0.1, 0.1, 0.1, 0.2],
  })),
  /** Fruit. */
  ball: kind([0.028, 0.034, 0.04], (r) => ({
    surface: (x, y, z) => Math.hypot(x, y, z) - r, hand: around(r),
    touch: { pads: [1, 1, 1, 0.7, 1], middles: [0.4, 0.5, 0.4, 0.2, 0.1], palm: 0.4 },
    aims: [null, null, null, null, [-0.3 * r, 0.3 * r, r, 0.012]], thumb: [0.35, 0.1, 0.1, 0.2, 0.3],
  })),
  /** Something thin that reaches to the left, between the thumb and the first two fingers. These are the sizes that exist, see MORSELS. */
  pinch: kind([0.005, 0.008, 0.01, 0.014, 0.02], (t) => ({
    surface: (x, y, z) => box(x, y, z, [-0.12, -0.03, -t / 2], [0.014, 0.03, t / 2], Math.min(0.002, t * 0.4)), hand: { fingers: [-0.72, 0.36, -0.42], palm: [-0.45, -0.1, 0.85], knuckle: [0.078, -0.022, -0.042 - t / 2] },
    touch: { pads: [1, 1, 0, 0, 1] }, aims: [[0.002, 0.006, -t / 2, 0.05], [0.004, -0.011, -t / 2, 0.05], [0.024, -0.03, -0.022, 0.012], [0.036, -0.045, -0.016, 0.012], [0.002, 0, t / 2, 0.05]], thumb: [0.45, 0.1, 0.1, 0.15, 0.2],
  })),
  /** A spoon: its handle goes back over the first finger. */
  spoon: kind([0.005], () => ({
    surface: (x, y, z) => box(x, y, z, [-0.12, -0.0033, -0.0022], [0.055, 0.0045, 0.0022], 0.0015), hand: { fingers: [-0.72, 0.36, -0.42], palm: [-0.45, -0.1, 0.85], knuckle: [0.078, -0.026, -0.042] },
    touch: { pads: [1, 1, 0, 0, 1] }, aims: [[-0.002, 0.001, -0.002, 0.05], [0.012, -0.007, -0.002, 0.03], [0.026, -0.03, -0.018, 0.012], [0.038, -0.045, -0.012, 0.012], [0.002, 0, 0.002, 0.05]], thumb: [0.45, 0.1, 0.1, 0.15, 0.2],
  })),
  /** Size 1 is the thumb on the glass. Facing the player: the palm behind its right side, fingertips around the left edge, the thumb along the right one. Nothing covers the screen. */
  phone: kind([0, 1], (tap) => ({
    surface: (x, y, z) => box(x, y, z, [-PHONE.w, -PHONE.h, -PHONE.front], [PHONE.w, PHONE.h, PHONE.front], 0.0035), hand: { fingers: [-0.8, 0.6, -0.02], palm: [0, 0.05, 1], knuckle: [0.043, -0.012, -0.03] },
    touch: { pads: [1, 1, 1, 1, 1], middles: [0.2, 0.2, 0.2, 0.2, 0], palm: 0.2 },
    aims: [[-0.041, 0.034, -0.001, 0.02], [-0.0415, 0.012, -0.001, 0.02], [-0.0415, -0.01, -0.001, 0.02], [-0.041, -0.03, -0.001, 0.02], tap ? [0.012, -0.012, PHONE.front, 0.12] : [0.0425, 0.03, 0.001, 0.05]], thumb: tap ? [0.25, 0.1, 0, 0.3, 0.3] : [0, 0.2, 0, 0.1, 0.1], ...(tap && { follow: true }),
  })),
  /** A flat tin that lies on the fingers, with the thumb on its rim. */
  tray: kind([0.044], () => ({
    surface: (x, y, z) => box(x, y, z, [-0.052, -0.0115, -0.03], [0.052, 0.0115, 0.03], 0.006), hand: { fingers: [-0.85, 0.05, -0.5], palm: [0.15, 0.98, 0], knuckle: [0.05, -0.028, 0.004] },
    touch: { pads: [1, 1, 1, 0.8, 1], middles: [0.6, 0.6, 0.6, 0.4, 0], palm: 0.1 }, aims: [null, null, null, null, [0.05, 0.004, -0.02, 0.02]], thumb: [0.2, 0, 0, 0.2, 0.3],
  })),
  /** Reaching forward with a loose hand. The palm faces down and the fingertips are near the origin. */
  reach: kind([0], () => nothing([0.02, 0.06, -1], [0.05, -1, -0.06], [-0.006, 0.012, 0.086], [-0.05, 0.12, 0.3, 0.16, 0, 0.18, 0.34, 0.2, 0.05, 0.26, 0.4, 0.22, 0.1, 0.3, 0.44, 0.24, 0.12, 0.12, 0, 0.2, 0.22])),
  /** The same hand as it closes around a handle. */
  hook: kind([0], () => nothing([0.02, 0.02, -1], [0.05, -1, -0.02], [-0.004, 0.014, 0.062], [0, 0.5, 1.1, 0.62, 0, 0.55, 1.15, 0.66, 0, 0.6, 1.15, 0.66, 0, 0.62, 1.1, 0.62, 0.35, 0.2, 0.1, 0.4, 0.45])),
  /** The first finger stretched out to press something. */
  point: kind([0], () => nothing([0.02, -0.02, -1], [0.05, -1, 0], [0.012, 0.016, 0.088], [0, 0.2, 0.12, 0.06, 0, 1.05, 1.45, 0.8, 0, 1.15, 1.5, 0.82, 0, 1.2, 1.5, 0.8, 0.45, -0.05, 0.1, 0.55, 0.65])),
  /** Closed while running. */
  fist: kind([0], () => nothing([-0.2, 0.05, -1], [-1, 0, 0.2], [0.03, 0.006, -0.03], [0, 1.15, 1.4, 0.75, 0, 1.2, 1.45, 0.78, 0, 1.25, 1.45, 0.78, 0, 1.3, 1.4, 0.75, 0.3, -0.1, 0.1, 0.55, 0.7])),
} satisfies Record<string, Maker>;
export type GraspName = keyof typeof KINDS;
