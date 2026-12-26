import type * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import { blend, length3, limb, melt, patches, rgb, sculpt } from './sculpt';

/** Joints of a right hand from knuckle to fingertip, in metres. What it holds is at the origin. */
interface Pose { fingers: readonly (readonly Vec3[])[]; thumb: readonly Vec3[]; wrist: Vec3; }

export interface Hand { geometry: THREE.BufferGeometry; wrist: Vec3; }

/** Fingers around an upright cylinder of this radius. The palm is on its right, the thumb on the near side. */
export function grip(radius: number): Pose {
  const around = (degrees: number, away: number, y: number): Vec3 => {
    const a = (degrees * Math.PI) / 180, r = radius + away;
    return [Math.cos(a) * r, y, -Math.sin(a) * r];
  };
  const curl = Math.min(1, 0.037 / radius);
  return {
    fingers: [0.031, 0.0105, -0.01, -0.029].map((y, i) => [
      around(16, 0.022, y * 1.04), around(16 + 62 * curl, 0.0145, y), around(16 + 107 * curl, 0.0092, y * 0.98), around(16 + (i === 3 ? 134 : 144) * curl, 0.0078, y * 0.96),
    ]),
    thumb: [[radius + 0.028, 0.002, 0.052], [radius + 0.004, 0.027, 0.05], around(-94, 0.0125, 0.041), around(-94 - 34 * curl, 0.0098, 0.047)],
    wrist: [radius + 0.05, -0.014, 0.07],
  };
}

/** Thumb and first finger hold something thin that reaches to the left of the origin. */
export function pinch(thickness: number): Pose {
  const t = thickness / 2 + 0.0078;
  return {
    fingers: [
      [[0.078, -0.004, -0.034], [0.05, 0.022, -0.042], [0.024, 0.016, -0.026], [0.004, 0.003, -t]],
      [[0.083, -0.023, -0.036], [0.05, -0.002, -0.05], [0.027, -0.008, -0.034], [0.012, -0.017, -t - 0.002]],
      [[0.087, -0.042, -0.034], [0.056, -0.026, -0.052], [0.036, -0.03, -0.034], [0.031, -0.037, -0.014]],
      [[0.09, -0.06, -0.028], [0.064, -0.049, -0.044], [0.047, -0.05, -0.029], [0.046, -0.054, -0.012]],
    ],
    thumb: [[0.105, -0.045, 0.024], [0.066, -0.03, 0.033], [0.034, -0.012, 0.026], [0.006, 0, t + 0.0012]],
    wrist: [0.152, -0.062, 0.012],
  };
}

/** A phone that faces the player: fingers behind it and around its left edge, thumb over the right edge. */
export function holdPhone(): Pose {
  return {
    fingers: [0.021, 0.002, -0.0165, -0.034].map((y, i) => [
      [0.05, y * 1.1 - 0.004, -0.027], [0.012, y + 0.004, -0.0225], [-0.027, y + 0.001, -0.0165], [-0.0445 + (i === 3 ? 0.002 : 0), y - 0.003, -0.001],
    ]),
    thumb: [[0.062, -0.062, -0.012], [0.055, -0.03, 0.002], [0.047, 0.001, 0.0125], [0.03, 0.02, 0.0145]],
    wrist: [0.068, -0.112, -0.03],
  };
}

const SKIN = rgb('#b08a73'), WARM = rgb('#a87362'), NAIL = rgb('#cfae9f'), SHADE = rgb('#7d594a');
const FINGER = [0.0104, 0.0092, 0.0083, 0.0072], THICK = [1, 1.03, 0.98, 0.86];

export function buildHand({ fingers, thumb, wrist }: Pose): Hand {
  const finger = (x: number, y: number, z: number, joints: readonly Vec3[], size: number) => {
    let d = 1;
    for (let i = 0; i < 3; i++) d = melt(d, limb(x, y, z, joints[i]!, joints[i + 1]!, FINGER[i]! * size, FINGER[i + 1]! * size), 0.004);
    return d;
  };
  const field = (x: number, y: number, z: number) => {
    let palm = 1, digits = 1;
    fingers.forEach((joints, i) => {
      palm = melt(palm, limb(x, y, z, wrist, joints[0]!, 0.0165, 0.0112 * THICK[i]!), 0.02);
      // Neighbouring fingers touch but keep a line between them.
      digits = melt(digits, finger(x, y, z, joints, THICK[i]!), 0.0022);
    });
    palm = melt(palm, limb(x, y, z, wrist, thumb[0]!, 0.019, 0.0165), 0.018);
    palm = melt(palm, limb(x, y, z, thumb[0]!, fingers[0]![0]!, 0.012, 0.0095), 0.02);
    const thumbs = finger(x, y, z, thumb, 1.22);
    return melt(melt(palm, digits, 0.009), thumbs, 0.011);
  };
  const tips = [...fingers, thumb].map((joints) => {
    const [tip, before] = [joints[3]!, joints[2]!];
    const away = length3(tip[0], tip[2]) || 1;
    // The nail lies on the outside, just behind the fingertip.
    const out = 0.0068;
    return { tip, nail: [tip[0] * 0.86 + before[0] * 0.14 + (tip[0] / away) * out, tip[1] * 0.86 + before[1] * 0.14, tip[2] * 0.86 + before[2] * 0.14 + (tip[2] / away) * out] as Vec3 };
  });
  const knuckles = [...fingers.flatMap((joints) => [joints[0]!, joints[1]!, joints[2]!]), thumb[1]!, thumb[2]!];
  const near = (x: number, y: number, z: number, p: Vec3) => length3(x - p[0], y - p[1], z - p[2]);
  const paint = (x: number, y: number, z: number) => {
    let warm = 0.18 + patches(x, y, z, 0.02) * 0.13, nail = 0;
    for (const p of knuckles) warm = Math.max(warm, 0.62 - Math.max(0, near(x, y, z, p) - 0.007) * 60);
    for (const { tip, nail: at } of tips) {
      warm = Math.max(warm, 0.6 - Math.max(0, near(x, y, z, tip) - 0.007) * 60);
      nail = Math.max(nail, (0.0056 - near(x, y, z, at)) / 0.0009);
    }
    // Darker where fingers meet, because little light gets in there.
    const open = field(x, y, z);
    const fold = Math.min(1, Math.max(0, (field(x + 0.004, y, z) + field(x - 0.004, y, z) + field(x, y + 0.004, z) + field(x, y - 0.004, z) + field(x, y, z + 0.004) + field(x, y, z - 0.004) - 6 * open) * -90));
    return blend(blend(blend(SKIN, WARM, warm), SHADE, fold), NAIL, nail);
  };
  const all = [...fingers.flat(), ...thumb, wrist];
  const min = [0, 1, 2].map((i) => Math.min(...all.map((p) => p[i]!)) - 0.026) as [number, number, number];
  const max = [0, 1, 2].map((i) => Math.max(...all.map((p) => p[i]!)) + 0.026) as [number, number, number];
  return { geometry: sculpt(field, paint, min, max, 0.0021), wrist };
}

const KNIT = rgb('#39464f'), KNIT_DARK = rgb('#222c33');

/** Forearm along positive Z, starting at the wrist. The skin part and the sleeve are separate meshes. */
export function buildForearm(): { skin: THREE.BufferGeometry; sleeve: THREE.BufferGeometry } {
  const skin = sculpt(
    (x, y, z) => limb(x * 0.86, y * 1.08, z, [0, 0, 0], [0, 0, 0.13], 0.0195, 0.027),
    (x, y, z) => blend(SKIN, WARM, 0.18 + patches(x, y, z, 0.03) * 0.13), [-0.035, -0.035, -0.03], [0.035, 0.035, 0.16], 0.0035);
  const wave = (x: number, y: number, z: number) => {
    const turn = Math.atan2(y, x);
    return z < 0.068 ? Math.sin(turn * 26) * 0.0007 : Math.sin(z * 95 + Math.sin(turn + z * 14) * 2.2) * 0.0026 * Math.min(1, (z - 0.068) * 24);
  };
  const sleeve = sculpt((x, y, z) => {
    const cloth = limb(x * 0.92, y, z, [0, 0, 0.05], [0, 0.0, 0.46], 0.033 + (z > 0.068 ? Math.min(0.006, (z - 0.068) * 0.3) : 0), 0.052) - wave(x, y, z);
    // Cut open at the cuff, so the arm goes in.
    const opening = length3(x * 0.92, y) - 0.0285;
    return Math.max(cloth, 0.036 - z, z < 0.062 ? -opening : -1);
  }, (x, y, z) => blend(KNIT, KNIT_DARK, 0.35 - wave(x, y, z) * 160 + patches(x, y, z, 0.012) * 0.15), [-0.075, -0.075, 0.02], [0.075, 0.075, 0.5], 0.0045);
  return { skin, sleeve };
}
