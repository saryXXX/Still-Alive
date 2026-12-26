import type { Vec3 } from '../../physics/Physics';

/** The packed hand: a right hand in metres. Fingers point down (-Y), the palm faces -X, the thumb -Z. */
export interface HandData {
  parents: readonly number[];
  /** Where every joint rests, column by column as in three.js. */
  rest: readonly (readonly number[])[];
  position: Float32Array; joint: Uint8Array; weight: Uint8Array; index: Uint16Array;
}

export function readHand(buffer: ArrayBuffer): HandData {
  const length = new DataView(buffer).getUint32(0, true);
  const { count, triangles, parents, rest } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))) as { count: number; triangles: number; parents: number[]; rest: number[][] };
  let at = 4 + length;
  const take = (bytes: number) => { const start = at; at += bytes; return start; };
  return {
    parents, rest, position: new Float32Array(buffer, take(count * 12), count * 3), joint: new Uint8Array(buffer, take(count * 4), count * 4), weight: new Uint8Array(buffer, take(count * 4), count * 4),
    index: new Uint16Array(buffer.slice(at, at + triangles * 6)),
  };
}

/**
 * How a hand is held. `at` and `turn` (a quaternion) place it beside the held thing, which is at the origin.
 * `bend` has four angles for each finger from the first to the little one (sideways, knuckle, middle joint, outer joint)
 * and five for the thumb (across, sideways, turn, middle joint, outer joint), in radians.
 */
export interface Pose { at: readonly number[]; turn: readonly number[]; bend: readonly number[]; }

export const THUMB = 16;
/** Smallest and largest angle that a healthy hand reaches, in the order of `bend`. */
export const LIMITS: readonly (readonly [number, number])[] = [
  ...[0, 1, 2, 3].flatMap(() => [[-0.26, 0.26], [-0.3, 1.5], [-0.05, 1.8], [-0.1, 1.2]] as const),
  [-0.6, 0.85], [-0.75, 0.75], [-0.7, 0.7], [-0.25, 0.95], [-0.35, 1.25],
];

/** Turn about X, then Y, then Z of a joint, written over the first three columns. */
function turned(m: number[], x: number, y: number, z: number): number[] {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  // Y * X * Z
  const r = [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz, -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz, sy * cx, -sx, cy * cx];
  const out = m.slice();
  for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) out[c * 4 + k] = m[k]! * r[c * 3]! + m[4 + k]! * r[c * 3 + 1]! + m[8 + k]! * r[c * 3 + 2]!;
  return out;
}
export function times(a: readonly number[], b: readonly number[]): number[] {
  const out = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) out[c * 4 + k] = a[k]! * b[c * 4]! + a[4 + k]! * b[c * 4 + 1]! + a[8 + k]! * b[c * 4 + 2]! + a[12 + k]! * b[c * 4 + 3]!;
  return out;
}
/** Undoes a turn and a shift. */
export function undo(m: readonly number[]): number[] {
  const out = [m[0]!, m[4]!, m[8]!, 0, m[1]!, m[5]!, m[9]!, 0, m[2]!, m[6]!, m[10]!, 0, 0, 0, 0, 1];
  for (let k = 0; k < 3; k++) out[12 + k] = -(out[k]! * m[12]! + out[4 + k]! * m[13]! + out[8 + k]! * m[14]!);
  return out;
}

/** Works out where every joint is for a set of angles. */
export class Skeleton {
  readonly undone: number[][];
  private readonly local: number[][];

  constructor(readonly data: HandData) {
    this.undone = data.rest.map(undo);
    this.local = data.rest.map((m, i) => (data.parents[i]! < 0 ? [...m] : times(this.undone[data.parents[i]!]!, m)));
  }

  /** Every joint in the space of the hand. The forearm (the last one) follows the hand straight. */
  joints(bend: readonly number[]): number[][] {
    const out: number[][] = [];
    for (let j = 0; j < this.local.length; j++) {
      const parent = this.data.parents[j]!, turn = this.turn(j, bend);
      const local = turn ? turned(this.local[j]!, ...turn) : this.local[j]!;
      out.push(parent < 0 ? local : times(out[parent]!, local));
    }
    return out;
  }

  /** How a joint is turned from its rest. */
  turn(j: number, bend: readonly number[]): Vec3 | null {
    if (j >= 1 && j <= 3) return j === 1 ? [-bend[THUMB]!, bend[THUMB + 1]!, bend[THUMB + 2]!] : [-bend[THUMB + 1 + j]!, 0, 0];
    if (j < 5 || j > 24) return null;
    const finger = Math.floor((j - 5) / 5), part = (j - 5) % 5;
    if (part === 0 || part === 4) return null;
    return part === 1 ? [-bend[finger * 4 + 1]!, bend[finger * 4]!, 0] : [-bend[finger * 4 + part]!, 0, 0];
  }
}

const mixTurn = (a: readonly number[], b: readonly number[], t: number): number[] => {
  const sign = a.reduce((sum, v, i) => sum + v * b[i]!, 0) < 0 ? -1 : 1, mixed = a.map((v, i) => v * (1 - t) + b[i]! * sign * t), long = Math.hypot(...mixed);
  return mixed.map((v) => v / long);
};
/** Between two poses. Fingers move along their joints, so nothing is stretched on the way. */
export function mix(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0 || a === b) return a;
  if (t >= 1) return b;
  const between = (x: readonly number[], y: readonly number[]) => x.map((v, i) => v + (y[i]! - v) * t);
  return { at: between(a.at, b.at), turn: mixTurn(a.turn, b.turn, t), bend: between(a.bend, b.bend) };
}
