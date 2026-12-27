import * as THREE from 'three';
import { seeded } from '../core/random';
import type { Voice } from './Person';

/**
 * The body and clothes of a person, made by code: tubes of cloth and skin around a skeleton of fifteen joints.
 * They stand on Y = 0, face negative Z, with their left side at negative X.
 */
export const JOINTS = ['hips', 'chest', 'head', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'] as const;
export const PARENTS = [-1, 0, 1, 0, 3, 4, 0, 6, 7, 1, 9, 10, 1, 12, 13] as const;
export const HIP = { x: 0.093, y: 0.93 }, KNEE = 0.5, ANKLE = 0.085, SHOULDER = { x: 0.185, y: 1.405 };
export const PIVOTS: readonly (readonly [number, number, number])[] = [
  [0, 0.95, 0], [0, 1.1, 0.01], [0, 1.5, 0.012],
  [-HIP.x, HIP.y, 0], [-HIP.x, KNEE, 0], [-HIP.x, ANKLE, 0.01], [HIP.x, HIP.y, 0], [HIP.x, KNEE, 0], [HIP.x, ANKLE, 0.01],
  [-SHOULDER.x, SHOULDER.y, 0.01], [-0.222, 1.13, 0.012], [-0.232, 0.875, -0.005], [SHOULDER.x, SHOULDER.y, 0.01], [0.222, 1.13, 0.012], [0.232, 0.875, -0.005],
];

type Weights = readonly (readonly [joint: number, share: number])[];
interface Ring { at: readonly [number, number, number]; /** Half width and half depth. */ rx: number; rz: number; joints: Weights | ((x: number) => Weights); colour?: THREE.Color; /** Corners: 2 is an ellipse, more is squarer. */ square?: number; }

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };
const bump = (d2: number) => Math.exp(-d2);

class Cloth {
  readonly position: number[] = []; readonly uv: number[] = []; readonly colour: number[] = []; readonly joint: number[] = []; readonly weight: number[] = []; readonly index: number[] = [];
  /** Points that are the same place at a seam. */
  private readonly seams: [number, number][] = [];

  point(p: readonly [number, number, number], uv: readonly [number, number], colour: THREE.Color, joints: Weights): number {
    this.position.push(p[0], p[1], p[2]); this.uv.push(uv[0], uv[1]); this.colour.push(colour.r, colour.g, colour.b);
    const all = joints.length > 4 ? [...joints].sort((a, b) => b[1] - a[1]) : joints;
    let sum = 0;
    for (let i = 0; i < 4 && i < all.length; i++) sum += all[i]![1];
    for (let i = 0; i < 4; i++) { const one = all[i]; this.joint.push(one ? one[0] : 0); this.weight.push(one ? one[1] / sum : 0); }
    return this.position.length / 3 - 1;
  }

  /** A closed grid of points around something, `rows` from one end to the other. */
  wrap(rows: number, round: number, at: (row: number, turn: number) => number, flip = false): void {
    const grid = Array.from({ length: rows }, (_, r) => Array.from({ length: round + 1 }, (_, i) => at(r, i / round)));
    for (const row of grid) this.seams.push([row[0]!, row[round]!]);
    for (let r = 0; r + 1 < rows; r++) for (let i = 0; i < round; i++) {
      const [a, b, c, d] = [grid[r]![i]!, grid[r]![i + 1]!, grid[r + 1]![i]!, grid[r + 1]![i + 1]!];
      this.index.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
    }
  }

  /** Cloth around a limb: rings from one end to the other, with folds. */
  tube(rings: readonly Ring[], colour: THREE.Color, options: { round?: number; folds?: number; seed?: number; axes?: readonly [readonly [number, number, number], readonly [number, number, number]]; between?: number; texture?: number } = {}): void {
    const { round = 18, folds = 0, seed = 1, axes = [[1, 0, 0], [0, 0, 1]], between = 3, texture = 1 } = options, [u, v] = axes, rows = (rings.length - 1) * between + 1;
    let long = 0, last: readonly number[] | null = null;
    const lengths: number[] = [];
    const ring = (r: number) => {
      const i = Math.min(rings.length - 2, Math.floor(r / between)), t = r / between - i, a = rings[i]!, b = rings[i + 1]!, p = rings[Math.max(0, i - 1)]!, n = rings[Math.min(rings.length - 1, i + 2)]!;
      // A soft curve through the rings.
      const curve = (get: (one: Ring) => number) => { const [y0, y1, y2, y3] = [get(p), get(a), get(b), get(n)]; return y1 + 0.5 * t * (y2 - y0 + t * (2 * y0 - 5 * y1 + 4 * y2 - y3 + t * (3 * (y1 - y2) + y3 - y0))); };
      return { a, b, t, at: [0, 1, 2].map((k) => curve((one) => one.at[k]!)) as [number, number, number], rx: Math.max(0.0005, curve((one) => one.rx)), rz: Math.max(0.0005, curve((one) => one.rz)), square: mix(a.square ?? 2.2, b.square ?? 2.2, t) };
    };
    const all = Array.from({ length: rows }, (_, r) => ring(r));
    for (const { at } of all) { if (last) long += Math.hypot(at[0] - last[0]!, at[1] - last[1]!, at[2] - last[2]!); last = at; lengths.push(long); }
    // Outside is outside, whichever way the rings run.
    const from = rings[0]!.at, to = rings.at(-1)!.at, dir = [to[0] - from[0], to[1] - from[1], to[2] - from[2]] as const;
    const inwards = (v[1] * dir[2] - v[2] * dir[1]) * u[0] + (v[2] * dir[0] - v[0] * dir[2]) * u[1] + (v[0] * dir[1] - v[1] * dir[0]) * u[2] < 0;
    this.wrap(rows, round, (r, turn) => {
      const { a, b, t, at, rx, rz, square } = all[r]!, angle = turn * 2 * Math.PI, c = Math.cos(angle), s = Math.sin(angle), e = 2 / square;
      const crease = folds * (Math.sin(lengths[r]! * 46 + Math.sin(angle * 2 + seed) * 2.2 + seed * 3) * 0.6 + Math.sin(angle * 5 + lengths[r]! * 17 + seed) * 0.4);
      const x = Math.sign(c) * Math.abs(c) ** e * (rx + crease), z = Math.sign(s) * Math.abs(s) ** e * (rz + crease);
      const joints = (one: Ring) => (typeof one.joints === 'function' ? one.joints(x * u[0]) : one.joints);
      const share = new Map<number, number>();
      for (const [j, w] of joints(a)) share.set(j, (share.get(j) ?? 0) + w * (1 - t));
      for (const [j, w] of joints(b)) share.set(j, (share.get(j) ?? 0) + w * t);
      const paint = a.colour || b.colour ? (a.colour ?? colour).clone().lerp(b.colour ?? colour, t) : colour;
      return this.point([at[0] + u[0] * x + v[0] * z, at[1] + u[1] * x + v[1] * z, at[2] + u[2] * x + v[2] * z], [turn * 2 * Math.PI * Math.max(rx, rz) * texture * 3.3, lengths[r]! * texture * 3.3], paint, [...share]);
    }, inwards);
  }

  finish(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry(), set = (name: string, data: number[], size: number) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    set('position', this.position, 3); set('uv', this.uv, 2); set('color', this.colour, 3); set('skinIndex', this.joint, 4); set('skinWeight', this.weight, 4);
    geometry.setIndex(this.index);
    geometry.computeVertexNormals();
    const n = geometry.getAttribute('normal') as THREE.BufferAttribute;
    for (const [a, b] of this.seams) {
      const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
    }
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
    return geometry;
  }
}

const HEAD = { y: 1.628, z: -0.012 };
/** Surface of the head in a direction: `a` around from the front, `b` up from the middle. Distances from its middle. */
function headAt(a: number, b: number, woman: boolean): [number, number, number] {
  const cb = Math.cos(b), dx = Math.sin(a) * cb, dy = Math.sin(b), dz = -Math.cos(a) * cb;
  const jaw = smooth(-dy * 1.3), front = Math.max(0, -dz);
  // The skull is long towards the back, and the face narrows to the chin.
  let x = dx * (0.0745 - 0.02 * jaw * (woman ? 1.15 : 0.9)), y = dy * (dy > 0 ? 0.107 : 0.112), z = dz * (dz > 0 ? 0.098 : 0.09 - 0.006 * jaw);
  if (dz > 0) return [x, HEAD.y + y, HEAD.z + z * (1 - 0.35 * jaw)];
  const near = (px: number, py: number, wx: number, wy: number) => bump(((x - px) / wx) ** 2 + ((y - py) / wy) ** 2) * smooth(front * 2.4);
  const nose = near(0, -0.018, 0.0105, 0.014) * 0.019 + near(0, 0.004, 0.0075, 0.018) * 0.01;
  const brow = (near(-0.027, 0.028, 0.02, 0.0075) + near(0.027, 0.028, 0.02, 0.0075)) * (woman ? 0.0035 : 0.006);
  const sockets = (near(-0.031, 0.01, 0.0165, 0.012) + near(0.031, 0.01, 0.0165, 0.012)) * 0.0115;
  const cheeks = (near(-0.041, -0.016, 0.018, 0.016) + near(0.041, -0.016, 0.018, 0.016)) * 0.005;
  const mouth = near(0, -0.052, 0.022, 0.006) * 0.004 - near(0, -0.061, 0.02, 0.005) * 0.002, chin = near(0, -0.092, 0.016, 0.014) * 0.007;
  z -= nose + brow - sockets + cheeks + mouth + chin;
  x += Math.sign(x) * cheeks * 0.6;
  return [x, HEAD.y + y, HEAD.z + z];
}

export interface Figure { cloth: THREE.BufferGeometry; skin: THREE.BufferGeometry; }

const COATS = ['#3d4a55', '#4a4438', '#5a3b34', '#38433a', '#54565a', '#6b5a45', '#2f3644', '#5f5148'], TROUSERS = ['#2d3440', '#3a3631', '#4b4a46', '#2a2c30', '#4d4334'];
const HATS = ['#4b3a34', '#2f3a44', '#56503f', '#3a3a3c', '#5b2f2c'], MASKS = ['#8fb0bb', '#b9bdb8', '#d1cbbd', '#5e7a86'], SKINS = ['#a38674', '#80655a', '#b09788', '#574237', '#b8a294'], HAIRS = ['#1e1713', '#3a271b', '#57412c', '#6e6a64', '#15120f'];

/** Everybody looks a little different. The same number always looks the same. */
export function makeFigure(look: number, voice: Voice): Figure {
  const random = seeded(look), pick = (all: readonly string[]) => new THREE.Color(all[Math.floor(random() * all.length)]!), woman = voice === 'f';
  const coat = pick(COATS), trousers = pick(TROUSERS), hat = pick(HATS), mask = pick(MASKS), hair = pick(HAIRS), scarf = pick(HATS), tone = pick(SKINS);
  const glove = new THREE.Color('#25221f'), shoe = new THREE.Color(random() < 0.5 ? '#2b221c' : '#34363a'), sole = new THREE.Color('#141312');
  const hood = random() < 0.45, wide = (woman ? 0.93 : 1.02) + random() * 0.06, long = random() < 0.5 ? 0 : 0.12, seed = 1 + random() * 9;
  const cloth = new Cloth(), skin = new Cloth(), dark = (c: THREE.Color, k: number) => c.clone().multiplyScalar(k);

  // Trousers, a little too wide and creased at the knees.
  for (const [side, thigh, shin, foot] of [[-1, 3, 4, 5], [1, 6, 7, 8]] as const) {
    const x = side * HIP.x, ring = (y: number, rx: number, rz: number, joints: Weights, z = 0): Ring => ({ at: [x + side * (0.93 - y) * 0.004, y, z], rx, rz, joints });
    cloth.tube([
      ring(0.96, 0.06, 0.07, [[0, 1]]), ring(0.9, 0.072, 0.085, [[0, 0.5], [thigh, 0.5]]), ring(0.78, 0.078, 0.086, [[thigh, 1]]), ring(0.64, 0.078, 0.084, [[thigh, 1]]), ring(0.55, 0.072, 0.077, [[thigh, 0.75], [shin, 0.25]]),
      ring(KNEE, 0.069, 0.075, [[thigh, 0.5], [shin, 0.5]], -0.004), ring(0.45, 0.066, 0.071, [[thigh, 0.25], [shin, 0.75]]), ring(0.34, 0.064, 0.07, [[shin, 1]], 0.008), ring(0.2, 0.06, 0.065, [[shin, 1]], 0.006), ring(0.1, 0.062, 0.067, [[shin, 0.85], [foot, 0.15]]), ring(0.055, 0.061, 0.066, [[shin, 0.7], [foot, 0.3]]),
    ], trousers, { folds: 0.0055, seed: seed + side, between: 4 });
    // Shoes: from the heel to the toe.
    const at = (z: number, y: number, rx: number, rz: number, colour?: THREE.Color): Ring => ({ at: [x + side * 0.004, y, z], rx, rz, joints: [[foot, 1]], square: 3, ...(colour ? { colour } : {}) });
    const forward = { axes: [[1, 0, 0], [0, 1, 0]] as const, round: 16, texture: 0.2 };
    skin.tube([at(0.088, 0.05, 0.004, 0.004), at(0.084, 0.052, 0.03, 0.036), at(0.05, 0.064, 0.038, 0.05), at(0, 0.066, 0.04, 0.052), at(-0.06, 0.052, 0.043, 0.038), at(-0.12, 0.044, 0.046, 0.03), at(-0.165, 0.039, 0.036, 0.022), at(-0.186, 0.035, 0.004, 0.004)], shoe, forward);
    skin.tube([at(0.094, 0.011, 0.004, 0.003), at(0.088, 0.011, 0.034, 0.011), at(0, 0.011, 0.041, 0.011), at(-0.12, 0.011, 0.049, 0.011), at(-0.172, 0.012, 0.036, 0.01), at(-0.194, 0.014, 0.004, 0.003)], sole, forward);
  }

  // The coat. Its skirt follows the legs, so it opens when somebody sits or walks.
  const skirt = (share: number) => (x: number): Weights => { const s = smooth(0.5 + x / 0.16); return [[0, 1 - share], [3, share * (1 - s)], [6, share * s]]; };
  const body = (y: number, rx: number, rz: number, joints: Ring['joints'], z = 0.004, square = 2.6): Ring => ({ at: [0, y, z], rx: rx * wide, rz: rz * wide, joints, square });
  const shoulders = (share: number) => (x: number): Weights => { const s = smooth((Math.abs(x) - 0.1) / 0.09) * share; return [[1, 1 - s], [x < 0 ? 9 : 12, s]]; };
  cloth.tube([
    body(0.64 - long, 0.2, 0.156, skirt(0.95)), body(0.7 - long * 0.6, 0.199, 0.155, skirt(0.86)), body(0.82, 0.19, 0.148, skirt(0.58)), body(0.94, 0.182, 0.138, skirt(0.16)), body(1.04, 0.172, 0.13, [[0, 0.6], [1, 0.4]]), body(1.14, 0.174, 0.13, [[0, 0.2], [1, 0.8]]),
    body(1.26, 0.186, 0.135, [[1, 1]]), body(1.35, 0.196, 0.13, shoulders(0.2), 0.008), body(1.41, 0.197, 0.115, shoulders(0.35), 0.014), body(1.45, 0.156, 0.096, shoulders(0.12), 0.018), body(1.485, 0.088, 0.076, [[1, 0.9], [2, 0.1]], 0.014, 2), body(1.515, 0.074, 0.074, [[1, 0.6], [2, 0.4]], 0.01, 2),
  ], coat, { folds: 0.0075, seed, round: 40, between: 5 });
  // The closed front, a little raised, with a row of buttons.
  const button = dark(coat, 0.45);
  for (let i = 0; i < 6; i++) { const y = 1.36 - i * 0.115; skin.tube([0, 1, 2].map((k) => ({ at: [0.012, y, -0.127 * wide - (y < 1.2 ? 0.004 : 0.006) - k * 0.003] as const, rx: k === 2 ? 0.001 : 0.009, rz: k === 2 ? 0.001 : 0.009, joints: y < 1.05 ? [[0, 0.9], [1, 0.1]] as Weights : [[1, 1]] as Weights })), button, { axes: [[1, 0, 0], [0, 1, 0]], round: 8, between: 1 }); }

  for (const [side, arm, fore, hand] of [[-1, 9, 10, 11], [1, 12, 13, 14]] as const) {
    const ring = (x: number, y: number, r: number, joints: Weights, z = 0.01, colour?: THREE.Color): Ring => ({ at: [side * x * (0.9 + wide * 0.1), y, z], rx: r, rz: r * 1.08, joints, ...(colour ? { colour } : {}) });
    cloth.tube([
      ring(0.15, 1.462, 0.012, [[1, 0.6], [arm, 0.4]]), ring(0.163, 1.438, 0.036, [[1, 0.45], [arm, 0.55]]), ring(0.178, 1.403, 0.053, [[1, 0.2], [arm, 0.8]]), ring(0.194, 1.35, 0.057, [[arm, 1]]), ring(0.21, 1.24, 0.057, [[arm, 1]]), ring(0.219, 1.17, 0.053, [[arm, 0.75], [fore, 0.25]]),
      ring(0.222, 1.13, 0.052, [[arm, 0.5], [fore, 0.5]]), ring(0.225, 1.09, 0.051, [[arm, 0.25], [fore, 0.75]]), ring(0.229, 1.0, 0.049, [[fore, 1]], 0.006), ring(0.232, 0.91, 0.046, [[fore, 1]], 0), ring(0.232, 0.878, 0.047, [[fore, 0.9], [hand, 0.1]], -0.003, dark(coat, 0.8)), ring(0.232, 0.868, 0.034, [[fore, 0.9], [hand, 0.1]], -0.003, dark(coat, 0.3)),
    ], coat, { folds: 0.0055, seed: seed + 4 + side, round: 20, between: 4 });
    // Gloves: the back of the hand looks outwards, the thumb forwards.
    const g = (y: number, x: number, rx: number, rz: number, z = -0.006): Ring => ({ at: [side * x, y, z], rx, rz, joints: [[hand, 1]], square: 2.6 });
    cloth.tube([g(0.9, 0.232, 0.027, 0.032), g(0.86, 0.233, 0.021, 0.034), g(0.82, 0.234, 0.019, 0.042), g(0.785, 0.233, 0.016, 0.041), g(0.77, 0.232, 0.006, 0.03)], glove, { round: 14 });
    for (let f = 0; f < 4; f++) {
      const z = -0.037 + f * 0.0208, reach = [0.066, 0.076, 0.071, 0.056][f]!;
      cloth.tube([0, 0.35, 0.7, 0.93, 1].map((t) => ({ at: [side * (0.232 - 0.024 * t * t), 0.787 - reach * t, z] as const, rx: t === 1 ? 0.002 : 0.0098 - 0.0018 * t, rz: t === 1 ? 0.002 : 0.0102 - 0.0018 * t, joints: [[hand, 1]] as Weights })), glove, { round: 9, between: 2 });
    }
    cloth.tube([[0.852, -0.028, 0.013], [0.825, -0.052, 0.0135], [0.797, -0.064, 0.0115], [0.778, -0.067, 0.009], [0.772, -0.068, 0.002]].map(([y, z, r]) => ({ at: [side * 0.226, y!, z!] as const, rx: r!, rz: r!, joints: [[hand, 1]] as Weights })), glove, { round: 9, between: 2 });
  }

  // Neck, scarf and head.
  const neck = (y: number, r: number, z: number, k: number): Ring => ({ at: [0, y, z], rx: r, rz: r * 1.05, joints: [[1, 1 - k], [2, k]] });
  skin.tube([neck(1.46, 0.056, 0.012, 0.1), neck(1.52, 0.052, 0.008, 0.5), neck(1.575, 0.052, 0.002, 1)], dark(tone, 0.85));
  cloth.tube([neck(1.468, 0.07, 0.01, 0.1), neck(1.476, 0.092, 0.008, 0.15), neck(1.51, 0.093, 0.002, 0.4), neck(1.54, 0.082, -0.002, 0.65), neck(1.55, 0.064, 0, 0.7)], scarf, { folds: 0.005, seed: seed + 7, round: 24 });

  const only: Weights = [[2, 1]], lips = new THREE.Color('#7c4038'), rows = 44, round = 60;
  skin.wrap(rows, round, (r, turn) => {
    const b = -Math.PI / 2 + (Math.PI * r) / (rows - 1), a = turn * 2 * Math.PI - Math.PI, p = headAt(a, b, woman), y = p[1] - HEAD.y, front = p[2] < -0.05;
    // Red around the eyes and the nose of people who sleep badly.
    const red = front ? 0.4 * (bump(((Math.abs(p[0]) - 0.031) / 0.017) ** 2 + ((y - 0.002) / 0.012) ** 2) + bump((p[0] / 0.012) ** 2 + ((y + 0.018) / 0.014) ** 2)) : 0;
    const brows = front ? bump(((Math.abs(p[0]) - 0.031) / 0.014) ** 4 + ((y - 0.029) / 0.0036) ** 2) : 0;
    const colour = tone.clone().lerp(lips, red * 0.6).lerp(hair, Math.min(0.85, brows)).lerp(lips, front ? 0.6 * bump((p[0] / 0.02) ** 4 + ((y + 0.057) / 0.006) ** 2) : 0);
    return skin.point(p, [turn, r / rows], colour, only);
  }, true);
  // Eyes, with lids that hang low.
  const iris = new THREE.Color(random() < 0.6 ? '#3a2417' : '#5a6b70'), white = new THREE.Color('#b9aea2'), pupil = new THREE.Color('#050505'), tired = 0.08 + random() * 0.26;
  for (const side of [-1, 1]) {
    const c = [side * 0.031, HEAD.y + 0.0095, HEAD.z - 0.0715] as const;
    skin.wrap(13, 20, (r, turn) => {
      const t = Math.PI * (r / 12) ** 1.7, a = turn * 2 * Math.PI, d = t, R = 0.0118;
      return skin.point([c[0] + Math.sin(t) * Math.cos(a) * R, c[1] + Math.sin(t) * Math.sin(a) * R, c[2] - Math.cos(t) * R], [0, 0], d < 0.17 ? pupil : d < 0.5 ? iris : white, only);
    });
    for (const [upper, open] of [[true, tired], [false, 0.36]] as const) skin.wrap(7, 20, (r, turn) => {
      // Half shells that leave a slit. They turn around the axis from side to side.
      const a = (upper ? 1 : -1) * mix(open, 2.1, r / 6), h = turn * Math.PI * 2, R = 0.0131 + (r === 0 ? 0.0004 : 0), s = Math.cos(h / 2);
      const x = s * R, k = Math.sqrt(Math.max(0, R * R - x * x));
      return skin.point([c[0] + x, c[1] + Math.sin(a) * k, c[2] - Math.cos(a) * k], [0, 0], tone.clone().lerp(lips, 0.25), only);
    }, !upper);
  }

  // A shell over part of the head: mask, hat, hood or hair.
  const shell = (to: Cloth, colour: THREE.Color, a0: number, a1: number, b0: number, b1: number, out: (a: number, b: number, s: number, t: number) => number, texture = 5) => {
    const n = 12, m = 30, grid = Array.from({ length: n + 1 }, (_, r) => Array.from({ length: m + 1 }, (_, i) => {
      const s = i / m, t = r / n, a = mix(a0, a1, s), b = mix(b0, b1, t), p = headAt(a, b, woman), off = out(a, b, s, t), cy = HEAD.y, dx = p[0], dy = p[1] - cy, dz = p[2] - HEAD.z, d = Math.hypot(dx, dy, dz) || 1;
      return to.point([p[0] + (dx / d) * off, p[1] + (dy / d) * off, p[2] + (dz / d) * off], [a * 0.09 * texture, b * 0.11 * texture], colour, only);
    }));
    for (let r = 0; r < n; r++) for (let i = 0; i < m; i++) { const [a, b, c, d] = [grid[r]![i]!, grid[r]![i + 1]!, grid[r + 1]![i]!, grid[r + 1]![i + 1]!]; to.index.push(a, c, b, b, c, d); }
  };
  const edge = (s: number, t: number) => Math.min(1, 8 * Math.min(s, 1 - s, t, 1 - t));
  // Nose, mouth and chin are covered, as the city asked for.
  shell(cloth, mask, -1.25, 1.25, -1.02, -0.02, (a, b, s, t) => 0.002 + 0.0065 * edge(s, t) + 0.0012 * Math.sin(b * 34) * edge(s, t) + 0.006 * bump((a / 0.3) ** 2 + ((b + 0.62) / 0.25) ** 2));
  if (hood) shell(cloth, dark(coat, 0.92), 0.82, 2 * Math.PI - 0.82, -0.95, 1.56, (_a, b, s) => 0.017 + 0.016 * smooth(1 - 6 * Math.min(s, 1 - s)) * smooth(1.1 - b) + 0.012 * smooth(-b) + 0.003 * Math.sin(b * 9 + s * 20));
  else {
    shell(skin, hair, 0.95, 2 * Math.PI - 0.95, woman ? -1.0 : -0.42, 0.75, (_a, b, s, t) => 0.002 + (woman ? 0.016 : 0.007) * edge(s, t) + 0.0016 * Math.sin(s * 90 + b * 4));
  }
  // A knitted hat, or the top of the hood over the forehead.
  shell(cloth, hood ? coat : hat, -Math.PI, Math.PI, 0.42, 1.57, (a, _b, _s, t) => (hood ? 0.02 + 0.01 * Math.max(0, Math.cos(a)) : 0.011 + (t < 0.22 ? 0.0055 : 0)) + 0.0012 * Math.sin(a * (hood ? 5 : 60)) * (1 - t));
  return { cloth: cloth.finish(), skin: skin.finish() };
}
