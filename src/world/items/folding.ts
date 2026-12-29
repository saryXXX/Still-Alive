import * as THREE from 'three';
import type { Play } from '../meals/Fingers';
import type { GraspName } from '../meals/grasps';
import type { Vec3 } from '../../physics/Physics';
import type { Builder } from '../apartment/Builder';
import type { SoundName } from '../../audio/synth';

/**
 * Workbenches that are packed up, set up and built before the player's eyes. Everything here is in metres around the middle
 * of the bench on the floor, with its front along positive Z. `p` is how far the packing is: 0 stands, 1 is tied together.
 */
type Shape = (b: Builder) => void;
/** Work that is seen. Everything else is done on the screen for making things. */
const PERFORMED = ['packUp', 'setUp', 'bench', 'unbench', 'fire'] as const;
export type Performed = (typeof PERFORMED)[number];
export const isPerformed = (id: string): id is Performed => (PERFORMED as readonly string[]).includes(id);
const no = { touch: false } as const;
const TONES = ['#b48c5a', '#a88152', '#bb9562', '#ae8757', '#b89060'] as const;
const tone = (i: number) => TONES[((i % 5) + 5) % 5]!;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** Goes gently from 0 to 1 between two moments. */
export const part = (p: number, from: number, to: number) => { const t = clamp((p - from) / (to - from)); return t * t * (3 - 2 * t); };
const HALF = Math.PI / 2;

/** Half the width and depth, and the height, of the bench that is built from boards. Folded, it is exactly 0.2 thick. */
const W = 0.65, D = 0.3, H = 0.86;
const rowOff = (i: number) => Math.sin(i * 2.3) * 0.006;

/** The bench of boards, piece by piece, as it stands. The left half is -1, the right one 1. */
const PIECES = {
  row: (i: number, s: number): Shape => (b) => {
    const z = -D + i * 0.12, off = rowOff(i), end = s * (W - 0.006) + off;
    b.box('wood', tone(i), [Math.min(0, end), H - 0.03, z + 0.0012], [Math.max(0, end), H, z + 0.1188], { ...no, grain: 0, round: 0.003 });
    for (const x of [0.03, W - 0.1]) for (const o of [0.032, 0.088]) b.ball('metal', '#6e6f6c', [s * x + (x > 0.1 ? off : 0), H + 0.0002, z + o], [0.0042, 0.0012, 0.0042]);
  },
  rail: (s: number): Shape => (b) => {
    for (const z of [-1, 1]) b.box('wood', tone(z + 1), [Math.min(0, s * (W - 0.07)), H - 0.1, z * (D - 0.02) - 0.011], [Math.max(0, s * (W - 0.07)), H - 0.03, z * (D - 0.02) + 0.011], { ...no, grain: 0, round: 0.002 });
  },
  /** Holds the legs apart and the bench upright. It hangs on the top and turns up against it. */
  strut: (s: number, [x, y, z]: Vec3 = [0, 0, 0], turn = 0): Shape => (b) => {
    const cx = x + s * 0.27 * Math.cos(turn), cy = y - 0.27 * Math.sin(turn);
    b.box('wood', tone(2 + s), [cx - 0.27, cy - 0.025, z - 0.01], [cx + 0.27, cy + 0.025, z + 0.01], { ...no, grain: 0, round: 0.002, turn: [0, 0, -s * turn] });
  },
  legs: (s: number): Shape => (b) => {
    for (const z of [-1, 1]) b.box('wood', tone(s + z + 2), [s * (W - 0.1) - 0.034, 0.415, z * (D - 0.06) - 0.03], [s * (W - 0.1) + 0.034, H - 0.03, z * (D - 0.06) + 0.03], { ...no, grain: 1, round: 0.003 });
    b.box('wood', tone(s + 3), [s * (W - 0.1) - 0.011, H - 0.13, -D + 0.09], [s * (W - 0.1) + 0.011, H - 0.035, D - 0.09], { ...no, grain: 2, round: 0.002 });
  },
  /** The lower half of the legs slides up beside the upper one. */
  feet: (s: number): Shape => (b) => {
    for (const z of [-1, 1]) b.box('wood', tone(s + z + 2), [s * (W - 0.1) - 0.0325, 0, z * (D - 0.06) - 0.0285], [s * (W - 0.1) + 0.0325, 0.43, z * (D - 0.06) + 0.0285], { ...no, grain: 1, round: 0.003 });
    b.box('wood', tone(s + 3), [s * (W - 0.1) - 0.011, 0.12, -D + 0.09], [s * (W - 0.1) + 0.011, 0.215, D - 0.09], { ...no, grain: 2, round: 0.002 });
  },
  jaws: ([x, y, z]: Vec3): Shape => (b) => {
    for (const from of [0, 0.06]) b.box('wood', '#8f6c43', [x - 0.12, y - 0.085, z + from], [x + 0.12, y + 0.114, z + from + 0.032], { ...no, grain: 0, round: 0.004 });
  },
  screw: ([x, y, z]: Vec3): Shape => (b) => {
    b.tube('wood', '#caa06a', [x, y, z + 0.063], 0.19, 0.014, 0.014, { ...no, turn: [HALF, 0, 0] });
    b.tube('wood', '#7a5a38', [x, y, z + 0.143], 0.17, 0.008, 0.008, { ...no, turn: [0, 0, 0.5] });
  },
} as const;
const VICE: Vec3 = [-0.41, H - 0.115, D - 0.008], STRUT = { x: 0.08, y: H - 0.125, z: -D + 0.02, turn: 0.66 } as const;
const JOINT = H - 0.064;

/** The whole bench as it stands, in one piece. */
export function standing(b: Builder): void {
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) PIECES.row(i, s)(b);
    for (const piece of [PIECES.rail(s), PIECES.legs(s), PIECES.feet(s), PIECES.strut(s, [s * STRUT.x, STRUT.y, STRUT.z], STRUT.turn)]) piece(b);
  }
  PIECES.jaws(VICE)(b);
  PIECES.screw(VICE)(b);
}

const ROPE = '#c8b083', ROPES = [-0.17, 0.17] as const;
function rope(x: number): Shape {
  return (b) => {
    for (const o of [-0.007, 0.007]) {
      for (const y of [-0.0005, 0.1975]) b.box('cloth', ROPE, [x + o - 0.005, y - 0.002, -0.303], [x + o + 0.005, y + 0.004, 0.303], { ...no, round: 0.002 });
      for (const z of [-0.302, 0.302]) b.box('cloth', ROPE, [x + o - 0.005, 0, z - 0.004], [x + o + 0.005, 0.2, z + 0.004], { ...no, round: 0.002 });
    }
    b.ball('cloth', '#bba274', [x, 0.203, 0.06], [0.014, 0.009, 0.011]);
  };
}
/** The bench packed up: its halves shut like a book that lies on its side, with the legs between them. */
export function packed(b: Builder): void {
  for (const s of [-1, 1]) {
    const y = (from: number, to: number): [number, number] => (s < 0 ? [from, to] : [0.2 - to, 0.2 - from]);
    const box = (colour: string, x: readonly [number, number], [y0, y1]: [number, number], z: readonly [number, number], grain: 0 | 2, round: number) => b.box('wood', colour, [x[0], y0, z[0]], [x[1], y1, z[1]], { ...no, grain, round });
    for (let i = 0; i < 5; i++) box(tone(i), [-0.325, 0.319 + rowOff(i) * s], y(0, 0.03), [-D + i * 0.12 + 0.0012, -D + i * 0.12 + 0.1188], 0, 0.003);
    for (const z of [-1, 1]) box(tone(z + 1), [-0.325, 0.255], y(0.03, 0.1), [z * (D - 0.02) - 0.011, z * (D - 0.02) + 0.011], 0, 0.002);
    for (const z of [-1, 1]) box(tone(s + z + 2), [-0.195, 0.259], y(0.03, 0.098), [z * (D - 0.06) - 0.03, z * (D - 0.06) + 0.03], 0, 0.003);
    box(tone(s + 3), [0.03, 0.125], y(0.053, 0.075), [-D + 0.09, D - 0.09], 2, 0.002);
  }
  for (const x of ROPES) rope(x)(b);
}

/** The heavy bench of the caretaker: one thick top with leaves, a shelf, and an iron vice. */
const KH = 0.9;
const HEAVY = {
  slab: (from: number, to: number): Shape => (b) => { for (let i = 0; i < 3; i++) b.box('wood', ['#a88152', '#a17a4c', '#ab8556'][i]!, [from + 0.0008, KH - 0.06, -D + i * 0.2 + 0.0006], [to - 0.0008, KH, -D + i * 0.2 + 0.1994], { ...no, grain: 0, round: 0.004 }); },
  shelf: (from: number, to: number): Shape => (b) => { b.box('wood', '#9a744a', [from, 0.2, -0.26], [to, 0.225, 0.26], { ...no, grain: 0 }); },
  legs: (s: number): Shape => (b) => { for (const z of [-0.225, 0.225]) b.box('wood', '#8f6c43', [s * 0.805 - 0.035, 0.415, z - 0.035], [s * 0.805 + 0.035, KH - 0.06, z + 0.035], { ...no, grain: 1 }); },
  feet: (s: number): Shape => (b) => { for (const z of [-0.225, 0.225]) b.box('wood', '#8f6c43', [s * 0.805 - 0.0335, 0, z - 0.0335], [s * 0.805 + 0.0335, 0.43, z + 0.0335], { ...no, grain: 1 }); },
  vice: ([x, y, z]: Vec3): Shape => (b) => {
    for (const [from, to] of [[-0.17, 0.03], [0.07, 0.13]] as const) b.box('metal', '#3f5a63', [x - 0.06, y, z + from], [x + 0.06, y + 0.13, z + to], { ...no, round: 0.01 });
    b.tube('metal', '#8f918f', [x, y + 0.055, z + 0.09], 0.24, 0.012, 0.012, { ...no, turn: [HALF, 0, 0], segments: 12 });
  },
  handle: ([x, y, z]: Vec3): Shape => (b) => { b.tube('metal', '#8f918f', [x, y, z], 0.16, 0.007, 0.007, { ...no, turn: [0, 0, HALF], segments: 10 }); for (const o of [-0.08, 0.08]) b.ball('metal', '#8f918f', [x + o, y, z], [0.011, 0.011, 0.011]); },
} as const;
const IRON: Vec3 = [0.62, KH, 0.13];
/** The whole bench of the caretaker as it stands, in one piece. */
export function standingHeavy(b: Builder): void {
  for (const [from, to] of [[-0.9, -0.3], [-0.3, 0.3], [0.3, 0.9]] as const) { HEAVY.slab(from, to)(b); HEAVY.shelf(Math.max(-0.84, from), Math.min(0.84, to))(b); }
  for (const s of [-1, 1]) { HEAVY.legs(s)(b); HEAVY.feet(s)(b); }
  HEAVY.vice(IRON)(b);
  HEAVY.handle([IRON[0], IRON[1] + 0.055, IRON[2] + 0.2])(b);
}

/** Thumb on one side of something thin, fingers on the other. `into` points from the hand into it, `thumb` to the side of the thumb. */
export function pinching(left: boolean, into: THREE.Vector3, thumb: THREE.Vector3): THREE.Quaternion {
  const x = into.clone().normalize().multiplyScalar(left ? 1 : -1), z = thumb.clone().addScaledVector(x, -thumb.dot(x)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z));
}

/** Where one hand is: a point of the bench, flat on it or closed around something. */
export interface HandAt {
  at: THREE.Vector3; grip: number; /** The hammer in it: 0 raised, 1 down on the nail. */ blow?: number;
  /** Holds something of a certain shape there, in place of the plain fist that `grip` makes. */
  hold?: Hold;
  /** On the way from one hold to another. */
  mix?: readonly [from: HandAt, to: HandAt, share: number];
}
/** Directions are those of the bench. */
export interface Hold extends Play {
  as: GraspName; size?: number;
  /** Which way something long points, on the side of the thumb. The forearm comes from the body. */
  along?: THREE.Vector3;
  /** Exactly how the held thing is turned: its axes as in grasps.ts. */
  turn?: THREE.Quaternion;
}
export type Hands = readonly [left: HandAt, right: HandAt];
/** Where the eyes are and what they look at. */
export interface Stance { eye: Vec3; look: Vec3 }
/** What is heard when that moment is passed, in either direction. */
export type Heard = readonly [at: number, name: SoundName, gain: number];

export interface Folding {
  readonly root: THREE.Group;
  readonly seconds: number;
  readonly heard: readonly Heard[];
  readonly hammer: boolean;
  pose(p: number): void;
  /** After `pose`. `back` when the player stands behind the bench: no vice is within reach there. */
  hands(p: number, back: boolean): Hands;
  stance(p: number, back: boolean): Stance;
}

type Make = (build: Shape) => THREE.Group;
export type Stage = readonly [from: number, hands: (p: number, back: boolean) => Hands];
export const flat = (x: number, y: number, z: number): HandAt => ({ at: new THREE.Vector3(x, y, z), grip: 0 });
export const grip = (x: number, y: number, z: number): HandAt => ({ at: new THREE.Vector3(x, y, z), grip: 1 });
export const between = (a: HandAt, b: HandAt, k: number): HandAt => ({ ...(a.hold || b.hold || a.mix || b.mix ? { mix: [a, b, k] as const } : {}), at: a.at.clone().lerp(b.at, k), grip: a.grip + (b.grip - a.grip) * k, ...(a.blow !== undefined || b.blow !== undefined ? { blow: (a.blow ?? 0) + ((b.blow ?? 0) - (a.blow ?? 0)) * k } : {}) });
/** The hands go from one task to the next without a jump. */
export function staged(stages: readonly Stage[], p: number, back: boolean, over = 0.045): Hands {
  let i = 0;
  while (i + 1 < stages.length && p >= stages[i + 1]![0]) i++;
  const now = stages[i]![1](p, back), k = i ? part(p, stages[i]![0], stages[i]![0] + over) : 1;
  if (k >= 1) return now;
  const last = stages[i - 1]![1](p, back);
  return [between(last[0], now[0], k), between(last[1], now[1], k)];
}
/** From behind, the left hand is where the right one would be in front, at the other edge. */
const fromBehind = ([left, right]: Hands): Hands => [right, left].map((hand) => ({ ...hand, at: new THREE.Vector3(hand.at.x, hand.at.y, -hand.at.z) })) as unknown as Hands;

/** Two ropes, one after the other: slung around, then pulled tight. */
class Ropes {
  readonly groups: THREE.Group[];
  constructor(make: Make, private readonly from: number, into: THREE.Group) { this.groups = ROPES.map((x) => make(rope(x))); into.add(...this.groups); }
  private at(p: number, i: number): number { const long = (1 - this.from) / 2; return clamp((p - this.from - i * long) / long); }
  pose(p: number): void {
    this.groups.forEach((group, i) => {
      const t = this.at(p, i), loose = 1 - part(t, 0.5, 0.95);
      group.visible = t > 0.12;
      // It comes over from the back, hangs loose, and is drawn tight.
      const over = Math.max(0.05, part(t, 0.12, 0.5));
      group.scale.set(1, 1 + 0.22 * loose, over * (1 + 0.05 * loose));
      group.position.set(0, -0.002 * loose, -0.303 * (1 - over));
    });
  }
  hands(p: number): Hands {
    const second = p >= this.from + (1 - this.from) / 2;
    if (!second) return this.tying(p, 0);
    // From one rope over to the other.
    const [a, b] = this.tying(p, 0), [c, d] = this.tying(p, 1), k = part(this.at(p, 1), 0, 0.3);
    return [between(a, c, k), between(b, d, k)];
  }
  private tying(p: number, i: 0 | 1): Hands {
    const t = this.at(p, i), x = ROPES[i], over = part(t, 0.15, 0.55), pull = Math.sin(Math.PI * part(t, 0.55, 1));
    const z = -0.02 + 0.24 * over, y = 0.24 + 0.08 * Math.sin(Math.PI * over);
    return [grip(x - 0.05 - 0.13 * pull, y + 0.05 * pull, z), grip(x + 0.05 + 0.13 * pull, y + 0.05 * pull, z)];
  }
}

/** The bench of boards: the vice comes off, the legs slide together and fold, and the top shuts like a book. */
export class BoardBench implements Folding {
  readonly root = new THREE.Group();
  readonly seconds: number = 7.5;
  readonly hammer: boolean = false;
  readonly heard: readonly Heard[] = [[0.03, 'wedge', 0.35], [0.09, 'wedge', 0.3], [0.19, 'putDown', 0.5], [0.24, 'drawerOpen', 0.8], [0.4, 'drawerShut', 0.8], [0.5, 'creaking', 0.35], [0.575, 'putDown', 0.7], [0.62, 'creaking', 0.4], [0.75, 'cupboardShut', 0.9], [0.855, 'putDown', 0.9], [0.9, 'cloth', 0.9], [0.915, 'strain', 0.3], [0.965, 'cloth', 0.9], [0.985, 'strain', 0.3]];
  protected readonly book = new THREE.Group();
  protected readonly halves: { s: number; group: THREE.Group; rows: THREE.Group[]; rail: THREE.Group; strut: THREE.Group; joint: THREE.Group; feet: THREE.Group }[];
  protected readonly vice = new THREE.Group();
  private readonly screw: THREE.Group;
  private ropes: Ropes | null = null;

  constructor(private readonly make: Make) {
    this.halves = [-1, 1].map((s) => {
      // Around the hinge, which is on the top in the middle.
      const group = new THREE.Group(), joint = new THREE.Group(), legs = make(PIECES.legs(s)), feet = make(PIECES.feet(s)), rail = make(PIECES.rail(s)), strut = make(PIECES.strut(s));
      const rows = [0, 1, 2, 3, 4].map((i) => make(PIECES.row(i, s)));
      joint.add(legs, feet);
      for (const one of [legs, feet]) one.position.set(-s * (W - 0.1), -JOINT, 0);
      group.add(joint, rail, strut, ...rows);
      this.book.add(group);
      return { s, group, rows, rail, strut, joint, feet };
    });
    this.screw = make(PIECES.screw([0, 0, 0]));
    this.vice.add(make(PIECES.jaws([0, 0, 0])), this.screw);
    this.root.add(this.book, this.vice);
    this.pose(0);
  }

  /** Only what is tied up needs ropes. */
  tie(): this { this.ropes = new Ropes(this.make, 0.87, this.root); this.pose(0); return this; }

  protected rest(): void {
    for (const { s, group, rows, rail, strut, joint, feet } of this.halves) {
      group.position.set(0, 0, 0); group.rotation.set(0, 0, 0);
      for (const one of [rail, ...rows]) { one.position.set(0, -H, 0); one.rotation.set(0, 0, 0); one.visible = true; }
      strut.position.set(s * STRUT.x, STRUT.y - H, STRUT.z); strut.rotation.set(0, 0, -s * STRUT.turn); strut.visible = true;
      joint.position.set(s * (W - 0.1), JOINT - H, 0); joint.rotation.set(0, 0, 0); joint.visible = true;
      feet.position.y = -JOINT;
    }
    this.book.position.set(0, H, 0); this.book.rotation.set(0, 0, 0);
    this.vice.position.set(...VICE); this.vice.rotation.set(0, 0, 0); this.vice.visible = true;
    this.screw.rotation.z = 0;
  }

  /** How high the top, or the hinge, is. */
  protected high(p: number): number {
    const slid = 0.4 * part(p, 0.21, 0.42), theta = HALF * part(p, 0.43, 0.57), phi = HALF * part(p, 0.59, 0.75);
    if (phi > 0) return 0.65 * Math.sin(phi) + 0.1 * Math.cos(phi);
    return Math.max(0.1, 0.064 + (JOINT - slid) * Math.cos(theta) + 0.034 * Math.sin(theta));
  }

  pose(p: number): void {
    this.rest();
    const slid = 0.4 * part(p, 0.21, 0.42), theta = HALF * part(p, 0.43, 0.57), phi = HALF * part(p, 0.59, 0.75), tau = HALF * part(p, 0.77, 0.86), high = this.high(p);
    for (const { s, group, strut, joint, feet } of this.halves) {
      // Turned up, it lies along the rail.
      const up = part(p, 0.14, 0.24);
      strut.rotation.z = -s * STRUT.turn * (1 - up);
      strut.position.y += 0.06 * up;
      feet.position.y = -JOINT + slid;
      joint.rotation.z = -s * theta;
      group.position.x = s * 0.1 * Math.sin(phi);
      group.rotation.z = -s * phi;
    }
    // Shut, it tips over onto its left side and is pulled back to the middle.
    const [x, y] = [0.1, high], c = Math.cos(tau), n = Math.sin(tau);
    this.book.position.set(-0.1 + x * c - y * n + 0.425 * part(p, 0.77, 0.86), x * n + y * c, 0);
    this.book.rotation.z = tau;
    const off = part(p, 0.09, 0.19);
    this.screw.rotation.z = part(p, 0, 0.09) * Math.PI * 5;
    this.vice.position.set(VICE[0] * (1 - off), high - H + VICE[1] - 0.12 * Math.sin(Math.PI * off), VICE[2] - 0.34 * off + 0.16 * Math.sin(Math.PI * off));
    this.vice.visible = p < 0.5;
    this.ropes?.pose(p);
  }

  /** A point of one half, counted from the hinge, where it is now. */
  protected on(half: 0 | 1, x: number, y: number, z: number): THREE.Vector3 {
    const { group } = this.halves[half]!;
    group.updateMatrix(); this.book.updateMatrix();
    return new THREE.Vector3(x, y, z).applyMatrix4(group.matrix).applyMatrix4(this.book.matrix);
  }

  hands(p: number, back: boolean): Hands {
    const top = () => this.high(p) + 0.004, turn = this.screw.rotation.z;
    const stages: Stage[] = [
      [0, (_, behind) => (behind ? [flat(-0.32, top(), 0.24), flat(0.32, top(), 0.24)] : [grip(this.vice.position.x + 0.03 * Math.cos(turn), this.vice.position.y + 0.03 * Math.sin(turn), this.vice.position.z + 0.15), flat(0.12, top(), 0.2)])],
      [0.19, () => [flat(-0.36, top(), 0.27), flat(0.36, top(), 0.27)]],
      [0.58, () => [{ at: this.on(0, -0.07, 0.004, 0.24), grip: 0.3 }, { at: this.on(1, 0.07, 0.004, 0.24), grip: 0.3 }]],
      [0.86, () => this.ropes?.hands(p) ?? [flat(-0.2, 0.2, 0.2), flat(0.2, 0.2, 0.2)]],
    ];
    const all = staged(stages, p, back);
    return back ? fromBehind(all) : all;
  }

  stance(p: number, back: boolean): Stance {
    const high = this.high(p), low = p > 0.77 ? 0.2 + (high - 0.2) * (1 - part(p, 0.77, 0.86)) : high, begin = back ? 0 : 1 - part(p, 0.12, 0.24);
    return { eye: [-0.24 * begin, Math.max(0.92, Math.min(1.5, low + 0.62)), 0.78], look: [-0.2 * begin, low - 0.05, 0.12] };
  }
}

/** The same bench made from its boards: legs up, rails, five boards nailed down one after the other, and the vice. */
export class BoardBuild extends BoardBench {
  override readonly seconds = 14;
  override readonly hammer = true;
  private static readonly ROWS = [0.36, 0.9] as const;
  /** Each board takes the same time: it is laid, then nailed with three blows, as they are heard. */
  private static row(i: number): readonly [from: number, long: number] { const [a, b] = BoardBuild.ROWS, long = (b - a) / 5; return [a + i * long, long]; }
  override readonly heard: readonly Heard[] = [[0.02, 'transfer', 0.8], [0.1, 'putDown', 0.8], [0.12, 'transfer', 0.8], [0.2, 'putDown', 0.8], [0.3, 'putDown', 0.7],
    ...[0, 1, 2, 3, 4].flatMap((i): Heard[] => { const [from, long] = BoardBuild.row(i); return [[from + 0.01, 'transfer', 0.5], [from + long * 0.42, 'hammering', 0.8]]; }), [0.95, 'putDown', 0.5], [0.97, 'wedge', 0.35]];

  /** `q` is how much of it is built. */
  override pose(q: number): void {
    this.rest();
    this.halves.forEach(({ s, rows, rail, strut, joint }, i) => {
      // Around its feet each pair of legs stands up from the floor.
      const up = part(q, 0.01 + i * 0.1, 0.1 + i * 0.1), lie = HALF * (1 - up), foot = s * (W - 0.1);
      joint.rotation.z = s * lie;
      joint.position.set(foot - s * JOINT * Math.sin(lie), JOINT * Math.cos(lie) - H + (0.034 + i * 0.07) * (1 - up), 0);
      const frame = part(q, 0.21, 0.31), arc = Math.sin(Math.PI * frame);
      rail.position.set(0, -H - (H - 0.1) * (1 - frame), 0.34 * arc);
      strut.position.y -= (STRUT.y - 0.03) * (1 - frame); strut.position.z += 0.2 * arc;
      strut.rotation.z *= part(q, 0.28, 0.35);
      rows.forEach((row, r) => {
        const [from, long] = BoardBuild.row(r), laid = part(q, from, from + long * 0.4), rise = Math.sin(Math.PI * laid);
        const z = -0.06 + 0.12 * (r % 2) - (-D + r * 0.12 + 0.06), y = 0.032 * (2 - Math.floor(r / 2)) + 0.03 - H;
        row.position.set(0, -H + y * (1 - laid) + 0.1 * rise, z * (1 - laid) + 0.36 * rise * (1 - 0.5 * laid));
      });
    });
    const on = part(q, 0.9, 0.96);
    this.vice.position.set(VICE[0], 0.12 + (VICE[1] - 0.12) * on, VICE[2] + 0.18 * (1 - on));
    this.vice.children[1]!.rotation.z = -part(q, 0.95, 1) * Math.PI * 4;
  }

  private at(q: number): number { const [a, b] = BoardBuild.ROWS; return Math.max(0, Math.min(4, Math.floor(((q - a) / (b - a)) * 5))); }

  override hands(q: number, back: boolean): Hands {
    const near = back ? -1 : 1;
    const laying = (): Hands => {
      const i = this.at(q), [from, long] = BoardBuild.row(i), k = part((q - from) / long, 0, 0.34);
      if (!i || k >= 1) return board(i);
      // From the board that is down to the next one, which comes up to meet the hand.
      const [a, b] = board(i - 1), [c, d] = board(i);
      return [between(a, c, k), between(b, d, k)];
    };
    const board = (i: number): Hands => {
      const [from, long] = BoardBuild.row(i), t = (q - from) / long, row = this.halves[0]!.rows[i]!.position, z = -D + i * 0.12 + 0.06, top = row.y + 2 * H;
      // Three blows, 0.3 seconds apart, after the board is down.
      const since = (t - 0.42) * long * this.seconds, blow = since < -0.12 || since > 0.75 ? 0 : Math.max(0, 1 - Math.abs(((since + 0.15) % 0.3) - 0.15) / 0.12);
      return [flat(-0.17 * near, Math.max(top, 0.45) + 0.004, z + row.z + 0.02 * near), { at: new THREE.Vector3(0.03 * near + 0.02, Math.max(top, 0.5 + 0.36 * part(q, 0.34, 0.4)), z + row.z * 0.4), grip: 1, blow }];
    };
    const leg = (i: number) => (): Hands => {
      const { joint } = this.halves[i]!, x = joint.position.x, y = joint.position.y + H;
      return [flat(x - 0.09 * near, y + 0.05, 0.2 * near), { ...grip(x + 0.12 * near, y + 0.05, 0.22 * near), blow: 0 }];
    };
    const rail = (): Hands => { const y = this.halves[0]!.rail.position.y + 2 * H - 0.05, z = this.halves[0]!.rail.position.z + 0.28 * near; return [flat(-0.2 * near, y, z), { ...grip(0.24 * near, y, z), blow: 0 }]; };
    const vice = (): Hands => (back ? [flat(0.2, H, -0.24), { ...grip(-0.25, H + 0.05, -0.24), blow: 0 }] : [grip(this.vice.position.x, this.vice.position.y, this.vice.position.z + 0.15), { ...grip(0.1, H + 0.06, 0.22), blow: 0 }]);
    return staged([[0, leg(0)], [0.105, leg(1)], [0.21, rail], [0.355, laying], [0.9, vice]], q, back, 0.05);
  }

  override stance(q: number, back: boolean): Stance {
    const up = part(q, 0.02, 0.32), end = back ? 0 : part(q, 0.9, 0.95), aside = q < 0.21 ? -0.28 + 0.56 * part(q, 0.08, 0.14) : 0.28 * (1 - part(q, 0.21, 0.26));
    return { eye: [aside * 0.6 - 0.24 * end, 1.12 + 0.38 * up, 0.86 - 0.06 * up], look: [aside - 0.2 * end, 0.35 + 0.45 * up, 0.05] };
  }
}

/** The bench of the caretaker: the iron vice is unscrewed, the shelf comes up, the legs fold, and both leaves swing under the middle. */
export class HeavyBench implements Folding {
  readonly root = new THREE.Group();
  readonly seconds = 9;
  readonly hammer = false;
  readonly heard: readonly Heard[] = [[0.02, 'wedge', 0.5], [0.07, 'wedge', 0.45], [0.12, 'clank', 0.3], [0.2, 'putDown', 0.9], [0.24, 'drawerOpen', 0.9], [0.33, 'cupboardShut', 0.7], [0.36, 'drawerOpen', 0.9], [0.47, 'drawerShut', 0.9], [0.53, 'creaking', 0.45], [0.6, 'putDown', 0.9], [0.64, 'creaking', 0.5], [0.75, 'cupboardShut', 0.9], [0.83, 'cupboardShut', 1], [0.87, 'putDown', 1], [0.905, 'cloth', 0.9], [0.925, 'strain', 0.35], [0.965, 'cloth', 0.9], [0.985, 'strain', 0.35]];
  private readonly top = new THREE.Group();
  private readonly middleShelf: THREE.Group;
  private readonly leaves: { s: number; group: THREE.Group; under: THREE.Group; shelf: THREE.Group; joint: THREE.Group; feet: THREE.Group }[];
  private readonly vice = new THREE.Group();
  private readonly handle: THREE.Group;
  private readonly ropes: Ropes;

  constructor(make: Make) {
    const middle = make(HEAVY.slab(-0.3, 0.3));
    middle.position.y = -KH;
    this.middleShelf = make(HEAVY.shelf(-0.3, 0.3));
    this.top.add(middle, this.middleShelf);
    this.leaves = [-1, 1].map((s) => {
      // Around the hinge below the edge of the middle.
      const group = new THREE.Group(), under = new THREE.Group(), joint = new THREE.Group(), [from, to] = s < 0 ? [-0.9, -0.3] : [0.3, 0.9];
      const slab = make(HEAVY.slab(from!, to!)), shelf = make(HEAVY.shelf(s < 0 ? -0.84 : 0.3, s < 0 ? -0.3 : 0.84)), legs = make(HEAVY.legs(s)), feet = make(HEAVY.feet(s));
      slab.position.set(-s * 0.3, -KH + 0.06, 0);
      shelf.position.x = -s * 0.3;
      joint.position.set(s * 0.505, -0.035, 0);
      for (const one of [legs, feet]) one.position.set(-s * 0.805, -KH + 0.095, 0);
      joint.add(legs, feet);
      under.add(shelf, joint);
      group.add(slab, under);
      this.top.add(group);
      return { s, group, under, shelf, joint, feet };
    });
    this.handle = make(HEAVY.handle([0, 0, 0]));
    this.handle.position.set(0, 0.055, 0.2);
    this.vice.add(make(HEAVY.vice([0, 0, 0])), this.handle);
    this.root.add(this.top, this.vice);
    this.ropes = new Ropes(make, 0.88, this.root);
    this.pose(0);
  }

  private high(p: number): number {
    const slid = 0.4 * part(p, 0.34, 0.48), theta = HALF * part(p, 0.48, 0.6), lift = part(p, 0.61, 0.68) * (1 - part(p, 0.8, 0.87));
    const stands = Math.max(0.155, 0.095 + (KH - 0.095 - slid) * Math.cos(theta) + 0.035 * Math.sin(theta));
    return stands + (0.2 - stands) * part(p, 0.61, 0.68) + 0.6 * lift;
  }

  pose(p: number): void {
    const slid = 0.4 * part(p, 0.34, 0.48), theta = HALF * part(p, 0.48, 0.6), raised = part(p, 0.22, 0.33), high = this.high(p);
    this.top.position.y = high;
    this.middleShelf.position.y = -KH + 0.615 * raised;
    this.middleShelf.visible = p < 0.7;
    this.leaves.forEach(({ s, group, under, shelf, joint, feet }, i) => {
      const swung = Math.PI * part(p, i ? 0.67 : 0.62, i ? 0.82 : 0.75), folded = swung / Math.PI;
      group.position.set(s * 0.3, -0.06 - (i ? 0.075 : 0.005) * folded, 0);
      group.rotation.z = -s * swung;
      shelf.position.y = -KH + 0.06 + 0.615 * raised;
      feet.position.y = -KH + 0.095 + slid;
      joint.rotation.z = -s * theta;
      // What lies between the leaves is pressed flat, and no longer seen at the end.
      under.scale.y = 1 - 0.95 * part(folded, 0.45, 0.8);
      under.visible = folded < 0.85;
    });
    const over = part(p, 0.1, 0.2), arc = Math.sin(Math.PI * over);
    this.handle.rotation.z = part(p, 0, 0.1) * Math.PI * 5;
    this.vice.position.set(IRON[0] * (1 - over), IRON[1] - 0.675 * over + 0.16 * arc, IRON[2] - 0.13 * over + 0.42 * arc);
    // On the shelf it goes up with it, and is out of sight behind the front edge.
    this.vice.position.y += 0.45 * raised * over;
    this.vice.visible = p < 0.34;
    this.ropes.pose(p);
  }

  hands(p: number, back: boolean): Hands {
    const top = this.high(p) + 0.004, turn = this.handle.rotation.z, { x, y, z } = this.vice.position;
    const edge = (wide: number, at = 0.27): Hands => [flat(-wide, top, at), flat(wide, top, at)];
    return staged([
      [0, () => [flat(0.22, top, 0.2), grip(x + 0.045 * Math.cos(turn), y + 0.055 + 0.045 * Math.sin(turn), z + 0.22)]],
      [0.1, () => [grip(x - 0.085, y + 0.07, z + 0.05), grip(x + 0.085, y + 0.07, z + 0.05)]],
      [0.21, () => { const shelf = this.top.position.y + this.middleShelf.position.y + 0.2; return [flat(-0.26, shelf, 0.28), flat(0.26, shelf, 0.28)]; }],
      [0.34, () => edge(0.3)],
      [0.6, () => { const [left, right] = edge(0.22, 0.26); return [{ ...left, grip: 0.3 }, { ...right, grip: 0.3 }]; }],
      [0.87, () => this.ropes.hands(p)],
    ], p, back, 0.04);
  }

  stance(p: number): Stance {
    const begin = 1 - part(p, 0.1, 0.22), high = this.high(p), low = Math.min(high, 0.9) - 0.3 * part(p, 0.12, 0.2) * (1 - part(p, 0.24, 0.34));
    return { eye: [0.42 * begin, Math.max(0.94, Math.min(1.52, low + 0.62)), 0.84], look: [0.46 * begin, low - 0.05, 0.1] };
  }
}
