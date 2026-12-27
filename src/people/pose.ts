import * as THREE from 'three';
import { ANKLE, HIP, JOINTS, KNEE, PARENTS, PIVOTS } from './figure';

/** What the body is doing, each from 0 to 1 and free to mix. */
export interface Motion {
  /** Metres per second, and metres walked so far. */
  speed: number; walked: number;
  weak: number;
  sit: number; ask: number; search: number; cough: number;
  /** Turn of the head towards something, in radians. */
  look: number; nod: number;
  /** Seconds, for breathing and swaying. */
  time: number;
}

const THIGH = HIP.y - KNEE, SHIN = KNEE - ANKLE;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Share of a full stride during which a foot stands. */
const STANCE = 0.62;

/** Length of a full stride, two steps, at this speed. Weak people take short ones. */
export const strideOf = (speed: number, weak: number): number => mix(1.15, 0.82, weak) * Math.max(0.35, Math.sqrt(speed / 1.2));

/** Where a foot is within a stride: metres in front of the hip, metres above the ground, and its tilt. A standing foot moves back exactly as fast as the body moves on. */
export function footAt(phase: number, stride: number, lift: number): { front: number; up: number; tilt: number } {
  const p = phase - Math.floor(phase), half = (stride * STANCE) / 2;
  if (p < STANCE) { const t = p / STANCE; return { front: half - 2 * half * t, up: 0, tilt: t < 0.12 ? 0.22 * (1 - t / 0.12) : 0 }; }
  const t = (p - STANCE) / (1 - STANCE), e = t * t * (3 - 2 * t);
  return { front: -half + 2 * half * e, up: lift * Math.sin(Math.PI * t), tilt: mix(-0.55, 0.22, e) * Math.sin(Math.PI * Math.min(1, t + 0.25)) };
}

export type Angles = readonly [x: number, y: number, z: number];
/** Turn of every joint, and how far the hips have moved from standing. */
export interface Stance { angles: Angles[]; hips: [number, number, number]; }

export function stanceOf(m: Motion): Stance {
  const go = clamp(m.speed / 0.25, 0, 1) * (1 - m.sit), stride = strideOf(Math.max(m.speed, 0.3), m.weak), phase = m.walked / stride, w = phase * 2 * Math.PI;
  const angles: Angles[] = JOINTS.map(() => [0, 0, 0] as const), breath = Math.sin(m.time * (1.5 + m.weak * 0.9));
  // A cough comes in pushes.
  const push = m.cough * (0.65 + 0.35 * Math.abs(Math.sin(m.time * 9)));
  const drop = m.sit * -0.79 - (1 - m.sit) * (0.004 + 0.012 * m.weak + go * (0.016 + 0.014 * Math.cos(2 * w)) + 0.014 * push);
  const sway = (1 - go) * (1 - m.sit) * 0.012 * Math.sin(m.time * 0.55), hips: Stance['hips'] = [sway + go * 0.016 * Math.sin(w), drop, 0];
  const lean = -(0.03 + 0.17 * m.weak * (1 - m.sit)) - 0.4 * push + m.sit * 0.16 - 0.1 * m.search;
  angles[0] = [m.sit * 0.12 - 0.02 * go, go * 0.07 * Math.cos(w), 0];
  angles[1] = [lean - angles[0][0] + breath * 0.008, -go * 0.12 * Math.cos(w) + 0.08 * m.search * Math.sin(m.time * 0.6), sway * 1.5];
  angles[2] = [-lean * 0.55 - 0.16 * m.weak - 0.25 * push + m.nod - 0.22 * m.search, clamp(m.look, -1.1, 1.1) * 0.85, 0.05 * Math.sin(m.time * 0.37)];
  for (const [side, thigh] of [[-1, 3], [1, 6]] as const) {
    const foot = footAt(phase + (side < 0 ? 0 : 0.5), stride, mix(0.075, 0.035, m.weak));
    const stand = side < 0 ? 0.03 : -0.05;
    // Sitting: feet on the ground in front, knees up.
    const front = mix(mix(stand, foot.front, go), 0.56 + side * 0.05, m.sit), up = foot.up * go;
    const down = HIP.y + drop - ANKLE - up, reach = clamp(Math.hypot(front, down), 0.2, THIGH + SHIN - 0.002);
    const knee = Math.PI - Math.acos(clamp((THIGH ** 2 + SHIN ** 2 - reach ** 2) / (2 * THIGH * SHIN), -1, 1));
    const lift = Math.atan2(front, down) + Math.acos(clamp((THIGH ** 2 + reach ** 2 - SHIN ** 2) / (2 * THIGH * reach), -1, 1));
    const turned = angles[0][0];
    angles[thigh] = [lift - turned, 0, side * (0.02 + 0.09 * m.sit)];
    angles[thigh + 1] = [-knee, 0, 0];
    angles[thigh + 2] = [knee - lift + foot.tilt * go, 0, 0];
  }
  for (const [side, arm] of [[-1, 9], [1, 12]] as const) {
    const swing = -go * mix(0.42, 0.2, m.weak) * Math.cos(w) * -side, right = side > 0;
    let x = swing + 0.04 + 0.05 * m.weak, z = side * 0.06, y = 0, bend = 0.2 + go * 0.16 + 0.1 * m.weak + Math.max(0, swing) * 0.4;
    // Arms on the knees while sitting.
    x = mix(x, 0.72, m.sit); bend = mix(bend, 0.75, m.sit);
    // One open hand held out.
    if (right) { x = mix(x, 0.62, m.ask); bend = mix(bend, 0.95, m.ask); y = mix(y, 0.12, m.ask); }
    else { x = mix(x, 0.3, m.ask); bend = mix(bend, 1.5, m.ask); y = mix(y, -0.7, m.ask); }
    // Both hands among the shelves, one after the other.
    x = mix(x, 1.0 + 0.3 * Math.sin(m.time * 0.9 + side), m.search); bend = mix(bend, 0.75 - 0.3 * Math.sin(m.time * 0.9 + side), m.search);
    // Coughs into the elbow, the other hand on the chest.
    x = mix(x, right ? 1.38 : 0.55, m.cough); bend = mix(bend, right ? 2.0 : 1.75, m.cough); y = mix(y, right ? 0.75 : -0.75, m.cough);
    angles[arm] = [x, y, z];
    angles[arm + 1] = [bend, 0, 0];
    angles[arm + 2] = [right ? mix(0.05, 0.25, m.ask) : 0.05, right ? -1.3 * m.ask : 0, 0];
  }
  return { angles, hips };
}

const local = new THREE.Matrix4(), turn = new THREE.Matrix4(), euler = new THREE.Euler();
/** How every joint has moved from its rest, for the graphics card. `out` holds one matrix for each. */
export function applyStance({ angles, hips }: Stance, out: THREE.Matrix4[]): void {
  for (let i = 0; i < JOINTS.length; i++) {
    const [px, py, pz] = PIVOTS[i]!, [x, y, z] = angles[i]!;
    turn.makeRotationFromEuler(euler.set(x, y, z, 'YXZ'));
    local.makeTranslation(px, py, pz).multiply(turn).multiply(turn.makeTranslation(-px, -py, -pz));
    const parent = PARENTS[i]!;
    if (parent < 0) out[i]!.makeTranslation(...hips).multiply(local); else out[i]!.multiplyMatrices(out[parent]!, local);
  }
}
