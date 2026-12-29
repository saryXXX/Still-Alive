import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import type { Builder } from '../apartment/Builder';
import { between, part, staged, type Folding, type HandAt, type Hands, type Heard, type Stance } from './folding';

/** Metres: the pieces that two boards are split into, laid crosswise in layers of two. A pot stands on top. */
const PIECE = { long: 0.3, high: 0.04, thick: 0.028, apart: 0.076 } as const;
const LAYERS = 4, PIECES = LAYERS * 2;
export const FIREWOOD: Vec3 = [0.3, LAYERS * PIECE.high, 0.3];
/** Where the pot of the small stove stands, and its knob from the middle of its foot. */
export const CAMP = { size: [0.16, 0.14, 0.16] as Vec3, knob: [0, 0.099, 0.062] as Vec3, burner: 0.121 } as const;

/** Layers lie across each other. Those of the left hand run from the left front to the right back, those of the right hand the other way. */
const layer = (i: number) => Math.floor(i / 2);
const leftOne = (i: number) => layer(i) % 2 === 0;
const along = (i: number) => new THREE.Vector3(Math.SQRT1_2, 0, leftOne(i) ? Math.SQRT1_2 : -Math.SQRT1_2);
/** The middle of the underside of a piece where it belongs. */
function laid(i: number): THREE.Vector3 {
  const { x, z } = along(i), side = i % 2 ? 1 : -1;
  return new THREE.Vector3(-z * side * PIECE.apart, layer(i) * PIECE.high, x * side * PIECE.apart);
}
const yaw = (i: number) => (leftOne(i) ? -Math.PI / 4 : Math.PI / 4);
const TONES = ['#b08a5a', '#a67f50', '#b89162', '#ab8455'] as const;

function piece(b: Builder, i: number, burnt: boolean): void {
  const { long, high, thick } = PIECE, l = long / 2 - 0.004 * (i % 3);
  b.box(burnt ? 'matte' : 'wood', burnt ? (i % 2 ? '#1d1916' : '#26211d') : TONES[i % 4]!, [-l, 0.0004, -thick / 2], [l, high - 0.0004, thick / 2], { touch: false, grain: 0, round: burnt ? 0.006 : 0.002 });
}
/** The whole pile. `burnt` when nothing is left in it that could burn. */
export function firewood(b: Builder, burnt = false): void {
  const { long, high, thick } = PIECE;
  for (let i = 0; i < PIECES; i++) {
    const at = laid(i), l = long / 2 - 0.004 * (i % 3);
    b.box(burnt ? 'matte' : 'wood', burnt ? (i % 2 ? '#1d1916' : '#26211d') : TONES[i % 4]!, [at.x - l, at.y + 0.0004, at.z - thick / 2], [at.x + l, at.y + high - 0.0004, at.z + thick / 2], { touch: false, grain: 0, round: burnt ? 0.006 : 0.002, turn: [0, yaw(i), 0] });
  }
  if (burnt) for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.14 * Math.sqrt((i + 0.5) / 14); b.ball('matte', i % 3 ? '#5d5954' : '#3a3632', [Math.cos(a) * r, 0.001, Math.sin(a) * r], [0.034, 0.006 + (i % 3) * 0.002, 0.028], [0, a, 0]); }
}

/** A cartridge of gas with a burner on it, and three arms for a pot. The knob points to positive Z. */
export function campStoveShape(b: Builder): void {
  const no = { touch: false } as const;
  cartridge(b);
  b.tube('metal', '#8d9092', [0, 0.083, 0], 0.03, 0.011, 0.013, { ...no, segments: 20 });
  b.tube('metal', '#6f7274', [0, 0.112, 0], 0.012, 0.03, 0.022, { ...no, segments: 28 });
  b.tube('metal', '#3c3e40', [0, 0.119, 0], 0.003, 0.027, 0.027, { ...no, segments: 28 });
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
    const arm = new THREE.CatmullRomCurve3([[0.012, 0.094], [0.045, 0.1], [0.068, 0.12], [0.074, 0.1385], [0.052, 0.1385]].map(([r, y]) => new THREE.Vector3(c * r!, y!, s * r!)));
    b.shape('metal', '#a4a7a8', new THREE.TubeGeometry(arm, 24, 0.0021, 8), [0, 0, 0]);
  }
  b.tube('metal', '#8d9092', [0, CAMP.knob[1], 0.03], 0.044, 0.0032, 0.0032, { ...no, turn: [Math.PI / 2, 0, 0], segments: 10 });
  b.tube('matte', '#1f2124', [CAMP.knob[0], CAMP.knob[1], CAMP.knob[2]], 0.014, 0.0105, 0.0105, { ...no, turn: [Math.PI / 2, 0, 0], segments: 12 });
}
export function cartridge(b: Builder): void {
  const no = { touch: false } as const, side = [[0, 0.002], [0.046, 0.002], [0.052, 0.005], [0.0535, 0.012], [0.0535, 0.046], [0.05, 0.056], [0.036, 0.065], [0.016, 0.069], [0.012, 0.069], [0.012, 0.074], [0, 0.074]].map(([r, y]) => new THREE.Vector2(r, y));
  b.shape('gloss', '#2d5f86', new THREE.LatheGeometry(side, 48), [0, 0, 0]);
  b.tube('gloss', '#e8e2d2', [0, 0.029, 0], 0.017, 0.0538, 0.0538, { ...no, segments: 48 });
  b.tube('gloss', '#c4532d', [0, 0.0175, 0], 0.003, 0.0539, 0.0539, { ...no, segments: 48 });
}

/** Seconds of the whole work, and the share in which the pieces are laid one after the other. */
const SECONDS = 8, LAID = 0.94, EACH = LAID / PIECES;
/** The pieces wait on both sides, those for the left hand on the left. */
const waits = (i: number): THREE.Vector3 => {
  const left = leftOne(i), n = Math.floor(i / 4) * 2 + (i % 2), side = left ? -1 : 1, { x, z } = along(i);
  return new THREE.Vector3(side * 0.3 - z * 0.034 * ((n % 2) - 0.5) * 2, n < 2 ? PIECE.high : 0, 0.02 + x * 0.034 * ((n % 2) - 0.5) * 2);
};

/** A fire is laid: one hand after the other takes a piece and puts it across the last ones. */
export class FireLay implements Folding {
  readonly root = new THREE.Group();
  readonly seconds = SECONDS;
  readonly hammer = false;
  readonly heard: readonly Heard[] = Array.from({ length: PIECES }, (_, i): Heard => [(i + 0.8) * EACH, 'putDown', 0.35]);
  private readonly pieces: THREE.Group[];

  constructor(make: (build: (b: Builder) => void) => THREE.Group) {
    this.pieces = Array.from({ length: PIECES }, (_, i) => { const one = new THREE.Group(); one.add(make((b) => piece(b, i, false))); one.rotation.y = yaw(i); this.root.add(one); return one; });
    this.pose(0);
  }

  private place(i: number, p: number): THREE.Vector3 {
    const t = p / EACH - i, k = part(t, 0.22, 0.8), at = waits(i).lerp(laid(i), k);
    at.y += 0.11 * Math.sin(Math.PI * k);
    return at;
  }
  pose(p: number): void { this.pieces.forEach((one, i) => one.position.copy(this.place(i, p))); }

  hands(p: number): Hands {
    /** On this piece, from above. The fingers open before and after. */
    const on = (i: number): HandAt => {
      const t = p / EACH - i, left = leftOne(i), at = this.place(i, p), dir = along(i).multiplyScalar(left ? 1 : -1), off = 0.07 * (1 - part(t, 0, 0.2)) + 0.09 * part(t, 0.84, 1.1);
      at.y += PIECE.high - 0.006 + off;
      return { at, grip: 1, hold: { as: 'round', size: 0.024, along: dir, slack: Math.max(1 - part(t, 0.1, 0.2), part(t, 0.8, 0.9)) } };
    };
    const mine = (left: boolean) => Array.from({ length: PIECES }, (_, i) => i).filter((i) => leftOne(i) === left);
    const hand = (left: boolean): HandAt => {
      const all = mine(left), now = [...all].reverse().find((i) => p >= i * EACH) ?? all[0]!, next = all[all.indexOf(now) + 1], t = p / EACH - now;
      // Back to the next piece, while the other hand is busy.
      return next === undefined || t < 1 ? on(now) : between(on(now), on(next), part(t, 1, next - now));
    };
    return staged([[0, () => [hand(true), hand(false)]]], p, false);
  }

  stance(): Stance { return { eye: [0, 0.68, 0.46], look: [0, 0.06, 0.02] }; }
}
