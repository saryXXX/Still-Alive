import type * as THREE from 'three';
import type { ItemKind } from '../../balance/items';
import type { Vec3 } from '../../physics/Physics';
import { blend, length3, limb, melt, patches, rgb, sculpt, type Field, type Paint } from './sculpt';

/** Food eaten from the hand. The origin is where the fingers hold it. */
export interface Morsel {
  /** Round food fills the hand, thin food is held between thumb and finger. */
  hold: { grip: number } | { pinch: number };
  whole: Field;
  outside: Paint;
  inside: Paint;
  /** Where each bite is taken, and how wide it is. */
  bites: readonly (readonly [x: number, y: number, z: number, radius: number])[];
  min: Vec3;
  max: Vec3;
  cell?: number;
}

const slab = (x: number, y: number, z: number, [cx, cy]: readonly [number, number], [w, h, d]: Vec3, round: number) => {
  const qx = Math.abs(x - cx) - w / 2 + round, qy = Math.abs(y - cy) - h / 2 + round, qz = Math.abs(z) - d / 2 + round;
  return length3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
};
const ball = (x: number, y: number, z: number, r: Vec3) => (length3(x / r[0], y / r[1], z / r[2]) - 1) * Math.min(...r);
const tone = (a: string, b: string, size: number, strength = 0.5): Paint => {
  const [from, to] = [rgb(a), rgb(b)];
  return (x, y, z) => blend(from, to, 0.5 + patches(x, y, z, size) * strength);
};

const FRUIT_BITES = [[-0.006, 0.041, 0.024, 0.0185], [-0.03, 0.034, 0.016, 0.017], [0.016, 0.036, 0.02, 0.017]] as const;
const round = (whole: Field, outside: Paint, inside: Paint, size = 0.036): Morsel => ({
  hold: { grip: size }, whole: (x, y, z) => whole(x, y - 0.014, z), outside: (x, y, z) => outside(x, y - 0.014, z), inside, bites: FRUIT_BITES,
  min: [-0.05, -0.04, -0.05], max: [0.05, 0.1, 0.05],
});
const STALK = rgb('#4b3a26'), LEAF = rgb('#4f7a35');

export const MORSELS = {
  apple: round(
    (x, y, z) => Math.min(melt(ball(x, y, z, [0.037, 0.034, 0.037]), 1, 0.01) + Math.exp(-(x * x + z * z) / 0.00012) * (y > 0 ? 0.007 : 0.003), limb(x, y, z, [0, 0.026, 0], [0.003, 0.044, 0.001], 0.0016, 0.0014)),
    (x, y, z) => (y > 0.031 && length3(x, z) < 0.004 ? STALK : blend(rgb('#96291f'), rgb('#c08a3a'), 0.25 + patches(x * 2.2, y * 0.4, z * 2.2, 0.03) * 0.4)), tone('#efe0b0', '#e2cb8c', 0.012)),
  pear: round(
    (x, y, z) => Math.min(melt(ball(x, y + 0.004, z, [0.036, 0.035, 0.036]), ball(x, y - 0.034, z, [0.019, 0.026, 0.019]), 0.03), limb(x, y, z, [0, 0.056, 0], [0.004, 0.074, 0], 0.0018, 0.0014)),
    (x, y, z) => (y > 0.0605 ? STALK : blend(rgb('#94993c'), rgb('#b0a052'), 0.4 + patches(x, y, z, 0.016) * 0.6)), tone('#efe8c8', '#dfd3a0', 0.01)),
  orange: round(
    (x, y, z) => ball(x, y, z, [0.038, 0.037, 0.038]) + Math.sin(x * 1500) * Math.sin(y * 1500) * Math.sin(z * 1500) * 0.0003,
    tone('#cc6f17', '#dd8a2c', 0.01), (x, y, z) => {
      const slice = Math.abs(Math.sin(Math.atan2(z, x) * 5));
      return blend(rgb('#f3dcae'), blend(rgb('#e58a1f'), rgb('#f0a63c'), patches(x, y, z, 0.006)), slice * 5);
    }),
  tomato: round(
    (x, y, z) => Math.min(ball(x, y, z, [0.036, 0.029, 0.036]) + Math.cos(Math.atan2(z, x) * 5) * 0.0009 + Math.exp(-(x * x + z * z) / 0.0001) * (y > 0 ? 0.004 : 0), limb(x, y, z, [0, 0.024, 0], [0.004, 0.034, 0], 0.0018, 0.0016)),
    (x, y, z) => (y > 0.0235 && length3(x, z) < 0.008 + 0.007 * Math.cos(Math.atan2(z, x) * 5) ? LEAF : blend(rgb('#b02a1a'), rgb('#c8472a'), patches(x, y, z, 0.03))), tone('#d2553c', '#e39a62', 0.008, 0.8)),
  pepper: round(
    (x, y, z) => {
      const lobes = Math.cos(Math.atan2(z, x) * 4) * 0.0026;
      return Math.min(ball(x, y - 0.004, z, [0.035, 0.042, 0.035]) - lobes + Math.exp(-(x * x + z * z) / 0.00014) * (y > 0 ? 0.009 : 0), limb(x, y, z, [0, 0.03, 0], [0.005, 0.056, 0.002], 0.0036, 0.003));
    },
    (x, y, z) => (y > 0.036 && length3(x, z) < 0.008 ? LEAF : blend(rgb('#c29a1c'), rgb('#d6b23c'), patches(x, y, z, 0.03))), tone('#ead27a', '#f0e2a8', 0.01)),
  carrot: {
    hold: { pinch: 0.02 },
    whole: (x, y, z) => limb(x, y, z, [0.012, -0.004, 0], [-0.125, 0.006, 0], 0.0135, 0.005) + Math.sin(x * 420 + Math.sin(y * 200)) * 0.0004,
    outside: tone('#c8641c', '#db7d30', 0.012), inside: (_x, y, z) => (length3(y, z) < 0.005 ? rgb('#eda24e') : rgb('#d97a2c')),
    bites: [[-0.122, 0.006, 0.004, 0.021], [-0.094, 0.004, 0.004, 0.0195], [-0.068, 0.002, 0.004, 0.0195]], min: [-0.14, -0.025, -0.02], max: [0.032, 0.02, 0.02],
  },
  bread: {
    hold: { pinch: 0.014 },
    whole: (x, y, z) => melt(slab(x, y, z, [-0.036, 0.022], [0.092, 0.072, 0.013], 0.006), slab(x, y, z, [-0.036, 0.052], [0.102, 0.034, 0.013], 0.006), 0.012) + patches(x, y, z, 0.006) * 0.0008,
    outside: (x, y, z) => {
      const edge = Math.max(Math.abs(x + 0.036) - (y > 0.036 ? 0.044 : 0.0395), y - 0.0625, -0.0075 - y);
      return blend(blend(rgb('#e3cb9a'), rgb('#cdae77'), 0.4 + patches(x, y, z, 0.007) * 0.7), rgb('#8a5427'), edge / 0.0025 + 0.6);
    },
    inside: tone('#e8d4a8', '#d2b680', 0.006, 0.7),
    bites: [[-0.09, 0.05, 0, 0.026], [-0.082, 0.02, 0, 0.026], [-0.056, 0.063, 0, 0.03]], min: [-0.098, -0.022, -0.014], max: [0.024, 0.078, 0.014], cell: 0.0018,
  },
  crackers: {
    hold: { pinch: 0.005 },
    whole: (x, y, z) => {
      const holes = length3(((x + 0.1) % 0.012) - 0.006, ((y + 0.1) % 0.012) - 0.006) - 0.0011;
      return Math.max(slab(x, y, z, [-0.02, 0.016], [0.056, 0.056, 0.0055], 0.0022), -holes) + patches(x, y, z, 0.01) * 0.0004;
    },
    outside: (x, y, z) => blend(rgb('#d9b272'), rgb('#a86f34'), (Math.max(Math.abs(x + 0.02), Math.abs(y - 0.016)) - 0.02) / 0.009 + patches(x, y, z, 0.008) * 0.3),
    inside: tone('#ecd6a4', '#d8b878', 0.005), bites: [[-0.05, 0.04, 0, 0.019], [-0.049, 0.012, 0, 0.018], [-0.018, 0.044, 0, 0.019]],
    min: [-0.053, -0.018, -0.008], max: [0.013, 0.05, 0.008], cell: 0.0012,
  },
  cheese: {
    hold: { pinch: 0.02 },
    whole: (x, y, z) => slab(x, y, z, [-0.026, 0.008], [0.072, 0.034, 0.02], 0.003) + patches(x, y, z, 0.02) * 0.0008,
    outside: tone('#d5a838', '#e2bd58', 0.02), inside: tone('#ebcb70', '#e0b84c', 0.006),
    bites: [[-0.066, 0.008, 0, 0.024], [-0.049, 0.009, 0, 0.024], [-0.033, 0.008, 0, 0.024]], min: [-0.068, -0.015, -0.016], max: [0.016, 0.031, 0.016],
  },
  chocolate: {
    hold: { pinch: 0.008 },
    whole: (x, y, z) => slab(x, y, z, [-0.024, 0.01], [0.066, 0.042, 0.008], 0.002) + (z > 0 ? Math.max(0, 0.0016 - Math.min(Math.abs(((x + 0.1) % 0.022) - 0.011), Math.abs(((y + 0.1) % 0.021) - 0.0105))) : 0),
    outside: tone('#2e1710', '#3d2218', 0.02), inside: tone('#4b2c1f', '#3a2017', 0.004),
    bites: [[-0.058, 0.022, 0, 0.018], [-0.05, 0.002, 0, 0.018], [-0.028, 0.028, 0, 0.018]], min: [-0.062, -0.016, -0.009], max: [0.014, 0.036, 0.009], cell: 0.0013,
  },
  jerky: {
    hold: { pinch: 0.005 },
    whole: (x, y, z) => slab(x, y + Math.sin(x * 60) * 0.004 - 0.004, z + Math.sin(x * 85 + y * 60) * 0.0028, [-0.05, 0], [0.13, 0.024 + Math.sin(x * 130) * 0.004, 0.0052], 0.002) + patches(x * 0.4, y, z, 0.006) * 0.0008,
    outside: (x, y, z) => blend(rgb('#431a12'), rgb('#6e3423'), 0.4 + patches(x * 0.25, y * 1.6, z, 0.008) * 0.8), inside: tone('#7e4030', '#5c281c', 0.004),
    bites: [[-0.114, 0.002, 0, 0.022], [-0.088, 0.002, 0, 0.02], [-0.062, 0.002, 0, 0.02]], min: [-0.122, -0.026, -0.012], max: [0.022, 0.03, 0.012], cell: 0.0014,
  },
  apricots: {
    hold: { pinch: 0.01 },
    whole: (x, y, z) => ball(x + 0.012, y - 0.006, z, [0.022, 0.019, 0.0075]) + patches(x, y, z, 0.01) * 0.0008,
    outside: tone('#b8581a', '#cf7a2a', 0.01), inside: tone('#d98a34', '#c26a20', 0.004),
    bites: [[-0.034, 0.012, 0, 0.014], [-0.022, 0.018, 0, 0.013]], min: [-0.038, -0.018, -0.013], max: [0.014, 0.03, 0.013], cell: 0.0012,
  },
} satisfies Partial<Record<ItemKind, Morsel>>;

export type HandFood = keyof typeof MORSELS;

/** The food after this many bites. */
export function buildMorsel({ whole, outside, inside, bites, min, max, cell = 0.0017 }: Morsel, taken: number): THREE.BufferGeometry {
  const gone = (x: number, y: number, z: number) => {
    let d = 1;
    for (let i = 0; i < taken; i++) {
      const [bx, by, bz, r] = bites[i]!;
      // Small ridges, as teeth leave them.
      d = Math.min(d, length3(x - bx, y - by, z - bz) - r - Math.sin(Math.atan2(y - by, x - bx) * 11) * 0.0007);
    }
    return d;
  };
  return sculpt((x, y, z) => Math.max(whole(x, y, z), -gone(x, y, z)), (x, y, z) => (whole(x, y, z) < -0.0011 && gone(x, y, z) < 0.0012 ? inside(x, y, z) : outside(x, y, z)), min, max, cell);
}
