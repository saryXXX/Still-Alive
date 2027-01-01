import * as THREE from 'three';
import { en } from '../../i18n/en';
import { LAYER, type Vec3 } from '../../physics/Physics';
import type { Colour } from '../apartment/Builder';
import { barred, type Hinge, Reply } from '../apartment/interactables';
import type { MaterialName } from '../apartment/materials';
import { DOOR_TOP, type Opening } from '../apartment/Site';
import type { DayLight } from '../dayLight';
import { FRONT, HOME, KERB, SEVENTEEN, WINDOW_HIGH, windowOf } from './layout';
import { createPlaceLight, setOpening, shineIn, skyLight, throughOpening } from './light';
import { DistrictPlace, letters, weather, type PlaceParts } from './Place';
import { archPlate } from './shapes';

const { stairs: S, storey: STOREY, high: HIGH, door: DOOR, flatDoors: [D0, D1] } = SEVENTEEN;
const [W, E] = S.x, [N, SOUTH] = S.z, L = S.landing, T = S.turn, [V0, V1] = S.well;
const HALF = STOREY / 2, STEPS = 10, TREAD = (T - L) / (STEPS - 1), RISE = HALF / STEPS;
/** The wall under the stairs on the ground floor, the inner face of the front wall there, and the lid of the shaft. */
const CELLAR = 3.25, INSIDE = FRONT + 0.12, LID = 3 * STOREY + 0.2;
const RED = '#6d3a30', PALE = '#cfc9ae', LINE = '#2c211c', PLASTER = '#d2ccba', STAIN = '#7a5638', DARK = '#3b2a1f', IVORY = '#cdc4ac', DADO = 1.2;
const NO = { touch: false } as const;
/** Radius of the round window above the house door. */
export const ARCH = (DOOR[1] - DOOR[0]) / 2;
export const DOOR_MIDDLE = FRONT + 0.05;

/** The landing that is closest in height, in apartment coordinates. */
export const floorNear = ([, y]: Vec3): Vec3 => { const floor = Math.min(2, Math.max(0, Math.round((y + HOME[1] - KERB) / STOREY))); return [(W + E) / 2 - HOME[0], KERB + floor * STOREY - HOME[1], 1.75]; };

/** The staircase of number 17: wood that creaks, three floors, and boards where the fourth begins. Heights count from the hall. */
export class Stairs17 extends DistrictPlace {
  private readonly bulb = this.shining('#ffd2a0', 2.4);
  readonly streetDoor: Hinge;
  /** Into the flat that stands open, and into the one that has to be forced. */
  readonly doorA: Hinge;
  readonly doorB: Hinge;

  constructor(parts: PlaceParts) {
    super(parts, createPlaceLight([W, KERB, FRONT], [E, KERB + LID, SOUTH], { place: 'stairs17' }), [0, KERB, 0]);
    const { b } = this;
    b.grouped = true;
    b.edges = 2;
    this.hall();
    for (let floor = 0; floor < 3; floor++) this.flights(floor * STOREY, floor === 0);
    for (let floor = 1; floor < 3; floor++) this.landing(floor * STOREY);
    this.walls();
    this.boards();
    this.lid();
    this.streetDoor = this.door('house-door-17', 'x', DOOR_MIDDLE, DOOR[0], DOOR[1], ['block', 'stairs17'], { into: 1, name: 'houseDoor', leaf: (a0, a1, top) => this.houseLeaf(a0, a1, top) });
    this.streetDoor.title = en.seventeen.street;
    const old = { material: 'wood', name: 'neighbourDoor' } as const;
    this.doorA = this.door('flat1a-door', 'z', W - 0.075, D0, D1, ['stairs17', 'flat1a'], { ...old, into: 1, floor: STOREY, leaf: (z0, z1, top) => this.leaf(W - 0.075, z0, z1, STOREY, top, '#5b4431') });
    this.doorA.title = en.flatDoor('1A');
    this.doorB = this.door('flat2b-door', 'z', E + 0.075, D0, D1, ['stairs17', 'flat2b'], { ...old, into: -1, floor: 2 * STOREY, leaf: (z0, z1, top) => this.leaf(E + 0.075, z0, z1, 2 * STOREY, top, '#4e4a37'), make: barred(en.seventeen.oldLocked) });
    this.doorB.title = en.flatDoor('2B');
    this.shutDoor(-1, 0, '#5b4431', '0A', 0); this.shutDoor(1, 0, '#54503c', '0B', 1);
    this.shutDoor(1, STOREY, '#5a3b2c', '1B', 2); this.shutDoor(-1, 2 * STOREY, '#4a4d43', '2A', 3);
    for (const [side, y] of [[-1, STOREY], [1, 2 * STOREY]] as const) this.frameOf(side, y);
    this.leftBehind();
    this.settle([W, FRONT, E, SOUTH], 48);
    const [x0, x1] = windowOf(3), [y0, y1] = WINDOW_HIGH;
    for (const floor of [1, 2]) setOpening(this.light, floor - 1, [(x0 + x1) / 2, KERB + floor * STOREY + (y0 + y1) / 2, N - 0.08], [(x1 - x0) / 2, (y1 - y0) / 2, 0], [0, 0, 1]);
    setOpening(this.light, 2, [(DOOR[0] + DOOR[1]) / 2, KERB + DOOR_TOP + 0.1 + ARCH / 2, INSIDE], [ARCH * 0.8, ARCH * 0.42, 0], [0, 0, 1]);
    for (let i = 0; i < 3; i++) this.light.uLampAt.value[i]!.set((W + E) / 2, KERB + i * STOREY + HIGH - 0.2, 1.3);
  }

  // ---------------------------------------------------------------- shapes

  /** A long piece that leans along Z, from one height to another. `low` and `high` are measured across it. */
  private slope(material: MaterialName, colour: Colour, x0: number, x1: number, a: readonly [number, number], c: readonly [number, number], low: number, high: number, round = 0): void {
    const [[z0, y0], [z1, y1]] = a[0] < c[0] ? [a, c] : [c, a], lean = Math.atan2(y1 - y0, z1 - z0), long = Math.hypot(y1 - y0, z1 - z0), off = (low + high) / 2;
    const y = (y0 + y1) / 2 + Math.cos(lean) * off, z = (z0 + z1) / 2 - Math.sin(lean) * off, h = (high - low) / 2;
    this.b.box(material, colour, [x0, y - h, z - long / 2], [x1, y + h, z + long / 2], { touch: false, turn: [-lean, 0, 0], round, grain: 2 });
  }
  /** A flat piece of wall across X, with any corners in Z and Y, that looks to `side`. */
  private plate(x: number, side: 1 | -1, corners: readonly (readonly [number, number])[], colour: Colour): void {
    const g = new THREE.BufferGeometry(), order: number[] = [];
    for (let i = 1; i < corners.length - 1; i++) order.push(0, i, i + 1);
    const [a, p, q] = [corners[0]!, corners[1]!, corners[2]!], turned = (p[0] - a[0]) * (q[1] - a[1]) - (p[1] - a[1]) * (q[0] - a[0]) > 0;
    // Seen from +X, Z runs to the left.
    if (turned === side > 0) for (let i = 0; i < order.length; i += 3) [order[i + 1], order[i + 2]] = [order[i + 2]!, order[i + 1]!];
    g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => [0, corners[i]![1], corners[i]![0]]), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(order.flatMap(() => [side, 0, 0]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap((i) => [corners[i]![0], corners[i]![1]]), 2));
    this.b.shape('wall', colour, g, [x, 0, 0]);
  }
  /** Painted wall along Z at the east or west side, dark below and pale above. */
  private painted(side: 1 | -1, z0: number, z1: number, y: number, top: number, hole?: Opening): void {
    const { b } = this, x = side < 0 ? W : E, t = side < 0 ? [x - 0.072, x] as const : [x, x + 0.072] as const, out = -side;
    const piece = (a: number, c: number, p: number, q: number, colour: Colour) => { if (c - a > 0.005 && q - p > 0.005) b.box('wall', colour, [t[0], p, a], [t[1], q, c]); };
    const strip = (a: number, c: number, p: number, q: number, thick: number, colour: Colour, m: MaterialName = 'wall') => { if (c - a > 0.005) b.box(m, colour, [Math.min(x, x + out * thick), p, a], [Math.max(x, x + out * thick), q, c], NO); };
    let last = z0;
    for (const { from, to } of [...(hole ? [hole] : []), { from: z1, to: z1 }]) {
      piece(last, from, y, y + DADO, RED); piece(last, from, y + DADO, top, PALE);
      strip(last, from, y, y + 0.13, 0.016, DARK, 'wood'); strip(last, from, y + DADO - 0.016, y + DADO + 0.016, 0.003, LINE);
      if (to > from) piece(from, to, y + DOOR_TOP, top, PALE);
      last = to;
    }
  }

  // ---------------------------------------------------------------- the house

  private hall(): void {
    const { b } = this;
    b.box('terrazzo', '#8c7f6d', [W, -0.15, FRONT - 0.02], [E, 0, CELLAR], { grain: 0, touch: false });
    b.physics.addBox([W - 0.1, KERB - 0.3, FRONT - 0.02], [E + 0.1, KERB, SOUTH], LAYER.walk | LAYER.touch);
    // A border of dark stone.
    for (const [x0, z0, x1, z1] of [[W + 0.14, INSIDE + 0.14, W + 0.2, L], [E - 0.2, INSIDE + 0.14, E - 0.14, L - 0.1], [W + 0.2, INSIDE + 0.14, E - 0.2, INSIDE + 0.2]] as const) b.box('terrazzo', '#3c3029', [x0, 0, z0], [x1, 0.0025, z1], NO);
    b.box('carpet', '#4c4436', [DOOR[0] + 0.06, 0.001, 0.02], [DOOR[1] - 0.06, 0.015, 0.6], { ...NO, round: 0.006 });
    // The front wall around the door and its round window.
    const m = (DOOR[0] + DOOR[1]) / 2, arch = DOOR_TOP + 0.05;
    for (const [x0, x1] of [[W, DOOR[0]], [DOOR[1], E]] as const) {
      b.box('wall', RED, [x0, 0, FRONT + 0.1], [x1, DADO, INSIDE]); b.box('wall', PALE, [x0, DADO, FRONT + 0.1], [x1, arch, INSIDE]);
      b.box('wood', DARK, [x0, 0, INSIDE], [x1, 0.13, INSIDE + 0.016], NO); b.box('wall', LINE, [x0, DADO - 0.016, INSIDE], [x1, DADO + 0.016, INSIDE + 0.003], NO);
    }
    b.shape('wall', PALE, archPlate(W - m, E - m, HIGH - arch, ARCH - 0.04, 0.02), [m, arch, INSIDE - 0.02]);
    b.solid([W, 0, FRONT], [DOOR[0], HIGH, INSIDE]); b.solid([DOOR[1], 0, FRONT], [E, HIGH, INSIDE]); b.solid([DOOR[0], DOOR_TOP, FRONT], [DOOR[1], HIGH, INSIDE]);
    for (const [x0, x1] of [[DOOR[0] - 0.06, DOOR[0] + 0.008], [DOOR[1] - 0.008, DOOR[1] + 0.06]] as const) b.box('wood', STAIN, [x0, 0, FRONT - 0.02], [x1, arch, INSIDE + 0.03], { ...NO, grain: 1, round: 0.006 });
    b.box('wood', STAIN, [DOOR[0] - 0.09, DOOR_TOP - 0.004, FRONT - 0.02], [DOOR[1] + 0.09, arch + 0.02, INSIDE + 0.04], { ...NO, grain: 0, round: 0.008 });
    b.shape('wood', STAIN, new THREE.TorusGeometry(ARCH - 0.01, 0.034, 8, 30, Math.PI), [m, arch, INSIDE + 0.004]);
    this.fan(m, arch, INSIDE - 0.05, ARCH - 0.03);
    b.box('wall', PLASTER, [W - 0.07, HIGH, FRONT], [E + 0.07, HIGH + 0.02, 0], NO);
    // Below the second flight the cellar begins.
    const c0 = W + 0.14, c1 = W + 0.98, line = (z: number) => HALF + ((T - z) / (T - L)) * HALF, top = line(CELLAR) - 0.18;
    b.box('wall', RED, [W, 0, CELLAR], [c0, DADO, CELLAR + 0.08]); b.box('wall', PALE, [W, DADO, CELLAR], [c0, top, CELLAR + 0.08]);
    b.box('wall', RED, [c1, 0, CELLAR], [V1, DADO, CELLAR + 0.08]); b.box('wall', PALE, [c1, DADO, CELLAR], [V1, top - 0.02, CELLAR + 0.08]);
    b.box('wall', PALE, [c0, 1.98, CELLAR], [c1, top, CELLAR + 0.08]);
    b.solid([W, 0, CELLAR], [V1, 2.3, CELLAR + 0.3]);
    this.plate(V0 + 0.004, 1, [[CELLAR, 0], [T, 0], [T, line(T) - 0.12], [CELLAR, line(CELLAR) - 0.12]], PALE);
    const cellar = this.add(new Reply('stairs17-cellar', 'storeDoor', en.seventeen.cellarLocked));
    cellar.title = en.seventeen.cellar;
    cellar.at = [(c0 + c1) / 2, 1, CELLAR];
    b.owned({ thing: cellar }, () => {
      b.box('wood', '#4b4a3c', [c0, 0.012, CELLAR + 0.012], [c1, 1.98, CELLAR + 0.05], { grain: 1 });
      for (let i = 1; i < 6; i++) { const x = c0 + ((c1 - c0) * i) / 6; b.box('matte', '#1c1a15', [x - 0.003, 0.02, CELLAR + 0.008], [x + 0.003, 1.97, CELLAR + 0.013], NO); }
      for (const y of [0.3, 1.55]) b.box('wood', '#434236', [c0 + 0.03, y, CELLAR - 0.012], [c1 - 0.03, y + 0.13, CELLAR + 0.012], { grain: 0, round: 0.004 });
      for (const y of [0.35, 1.6]) b.box('metal', '#4a443c', [c0, y, CELLAR - 0.017], [c0 + 0.42, y + 0.035, CELLAR - 0.011], { round: 0.003 });
      b.box('metal', '#5f584c', [c1 - 0.12, 0.93, CELLAR - 0.002], [c1 - 0.05, 1.1, CELLAR + 0.012], { round: 0.003 });
      b.box('metal', '#8a8172', [c1 - 0.2, 1.03, CELLAR - 0.052], [c1 - 0.08, 1.05, CELLAR - 0.03], { round: 0.007 });
      // Links of a chain through a hole beside the lock.
      for (let i = 0; i < 6; i++) b.shape('metal', '#6e6a62', new THREE.TorusGeometry(0.017, 0.0045, 6, 12).scale(0.75, 1, 1), [c1 - 0.095 + Math.sin(i * 1.3) * 0.008, 1.0 - i * 0.026, CELLAR - 0.02], [0, (i % 2) * 1.5, 0.1]);
    });
    for (const [a, c] of [[c0 - 0.06, c0 + 0.004], [c1 - 0.004, c1 + 0.06]] as const) b.box('wood', DARK, [a, 0, CELLAR - 0.02], [c, 2.04, CELLAR + 0.02], { ...NO, grain: 1, round: 0.004 });
    b.box('wood', DARK, [c0 - 0.06, 1.976, CELLAR - 0.02], [c1 + 0.06, 2.04, CELLAR + 0.02], { ...NO, grain: 0, round: 0.004 });
  }

  /** Glass between iron rays, above the door. */
  private fan(x: number, y: number, z: number, r: number): void {
    const { b } = this;
    // Milky, so that nobody can look in from the street.
    b.shape('gloss', '#c8d2cb', new THREE.CircleGeometry(r, 26, 0, Math.PI), [x, y, z]);
    b.shape('gloss', '#c8d2cb', new THREE.CircleGeometry(r, 26, 0, Math.PI), [x, y, z - 0.004], [0, Math.PI, 0]);
    for (let i = 1; i < 6; i++) { const t = (i / 6) * Math.PI, m = (r + 0.13) / 2, h = (r - 0.13) / 2; b.box('wood', STAIN, [x + Math.cos(t) * m - h, y + Math.sin(t) * m - 0.009, z - 0.012], [x + Math.cos(t) * m + h, y + Math.sin(t) * m + 0.009, z + 0.014], { ...NO, turn: [0, 0, t] }); }
    b.shape('wood', STAIN, new THREE.TorusGeometry(0.13, 0.012, 6, 20, Math.PI), [x, y, z]);
  }

  private landing(y: number): void {
    const { b } = this, both = LAYER.walk | LAYER.touch;
    b.box('oldBoards', '#b49a80', [W, y - 0.03, N - 0.02], [E, y, L], { ...NO, grain: 0 });
    b.box('wall', PLASTER, [W - 0.01, y - 0.3, N - 0.13], [E + 0.01, y - 0.03, L - 0.03], NO);
    b.box('wood', STAIN, [W, y - 0.3, L - 0.03], [E, y - 0.03, L], NO);
    b.box('wood', '#8d6b4c', [W, y - 0.03, L - 0.02], [E, y + 0.002, L + 0.022], { ...NO, round: 0.01 });
    b.physics.addBox([W - 0.1, KERB + y - 0.3, N - 0.2], [E + 0.1, KERB + y, L], both);
    // The front wall with its window.
    const [x0, x1] = windowOf(3), [w0, w1] = WINDOW_HIGH, wall = (a: number, c: number, p: number, q: number) => {
      const cut = Math.min(Math.max(DADO, p), q);
      if (cut > p) b.box('wall', RED, [a, y + p, N - 0.2], [c, y + cut, N]);
      if (q > cut) b.box('wall', PALE, [a, y + cut, N - 0.2], [c, y + q, N]);
    };
    wall(W, x0, 0, HIGH); wall(x1, E, 0, HIGH); wall(x0, x1, 0, w0); wall(x0, x1, w1, HIGH);
    b.solid([W, y, N - 0.25], [E, y + HIGH, N]);
    b.box('wood', DARK, [W, y, N], [E, y + 0.13, N + 0.016], NO);
    for (const [a, c] of [[W, x0 - 0.06], [x1 + 0.06, E]] as const) b.box('wall', LINE, [a, y + DADO - 0.016, N], [c, y + DADO + 0.016, N + 0.003], NO);
    this.pane([x0, x1], [y + w0, y + w1]);
  }

  private flights(y: number, ground: boolean): void {
    const { b } = this, both = LAYER.walk | LAYER.touch, last = y === 2 * STOREY;
    // Half way up.
    b.box('oldBoards', '#b49a80', [W, y + HALF - 0.03, T], [E, y + HALF, SOUTH], { ...NO, grain: 0 });
    b.box('wall', PLASTER, [W - 0.01, y + HALF - 0.2, T + 0.03], [E + 0.01, y + HALF - 0.03, SOUTH], NO);
    b.box('wood', STAIN, [W, y + HALF - 0.2, T], [E, y + HALF - 0.03, T + 0.03], NO);
    b.box('wood', '#8d6b4c', [W, y + HALF - 0.03, T - 0.022], [E, y + HALF + 0.002, T + 0.02], { ...NO, round: 0.01 });
    if (!last) b.physics.addBox([W - 0.1, KERB + y + HALF - 0.2, T], [E + 0.1, KERB + y + HALF, SOUTH + 0.1], both);
    for (const up of [0, 1]) {
      const [x0, x1] = up ? [W, V0] : [V1, E], base = y + up * HALF, dir = up ? -1 : 1, start = up ? T : L;
      const p = [start - dir * TREAD, base] as const, q = [up ? L : T, base + HALF] as const;
      for (let k = 1; k < STEPS; k++) {
        const z0 = start + dir * (k - 1) * TREAD, z1 = z0 + dir * TREAD, h = base + k * RISE, a = Math.min(z0 - dir * 0.025, z1), c = Math.max(z0 - dir * 0.025, z1);
        // Worn pale in the middle, where everybody walks.
        b.box('wood', '#7f6248', [x0 + 0.02, h - 0.034, a], [x1 - 0.02, h, c], { ...NO, grain: 0, round: 0.009 });
        b.box('wood', '#9a7f62', [x0 + 0.38, h - 0.001, a + 0.012], [x1 - 0.42, h + 0.0012, c - 0.006], { ...NO, grain: 0 });
        b.box('matte', IVORY, [x0 + 0.02, h - RISE, Math.min(z0, z0 + dir * 0.02)], [x1 - 0.02, h - 0.034, Math.max(z0, z0 + dir * 0.02)], NO);
      }
      // The last riser below the landing.
      b.box('matte', IVORY, [x0 + 0.02, base + HALF - RISE, Math.min(q[0], q[0] - dir * 0.012)], [x1 - 0.02, base + HALF - 0.03, Math.max(q[0], q[0] - dir * 0.012)], NO);
      // Boards on both sides that carry the steps, and plaster below.
      const inner = up ? [x1 - 0.03, x1 + 0.008] as const : [x0 - 0.008, x0 + 0.03] as const, wall = up ? [x0, x0 + 0.024] as const : [x1 - 0.024, x1] as const;
      for (const [a, c] of [inner, wall]) this.slope('wood', STAIN, a, c, [start, base + RISE], q, -0.26, 0.05, 0.006);
      if (!ground || up) this.slope('wall', PLASTER, x0 + 0.004, x1 - 0.004, [start, base + RISE], [q[0], q[1]], -0.24, -0.2);
      else this.plate(x0 - 0.002, -1, [[L, 0], [CELLAR + 0.02, 0], [CELLAR + 0.02, RISE + ((CELLAR - L) / (T - L)) * (HALF - RISE)], [L, RISE]], PALE);
      if (!last) b.physics.addRamp([(x0 + x1) / 2, KERB + p[1], p[0]], [(x0 + x1) / 2, KERB + q[1], q[0]], x1 - x0, both);
      this.rail(up ? V0 - 0.045 : V1 + 0.045, [start, base + RISE * 0.6], q, last);
    }

    this.level([V0 - 0.045, V1 + 0.045], T + 0.035, y + HALF);
    for (const px of [V0 - 0.045, V1 + 0.045]) this.post(px, T + 0.035, y + HALF);
    if (!ground) { this.level([V0 - 0.045, V1 + 0.045], L - 0.035, y); this.post(V0 - 0.045, L - 0.035, y); }
    this.post(V1 + 0.045, L - 0.035, y);
    if (ground) b.solid([V0, 0, L], [V1, LID, T]);

  }

  /** A handrail on turned rods. */
  private rail(x: number, a: readonly [number, number], c: readonly [number, number], plain: boolean): void {
    const high = 0.92;
    this.slope('wood', DARK, x - 0.028, x + 0.028, [a[0], a[1] + high], [c[0], c[1] + high], -0.022, 0.026, 0.014);
    if (plain) return;
    const n = 18;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; this.rod(x, a[1] + (c[1] - a[1]) * t + 0.03, a[0] + (c[0] - a[0]) * t, high - 0.04); }
  }
  private level([x0, x1]: readonly [number, number], z: number, y: number): void {
    this.b.box('wood', DARK, [x0, y + 0.9, z - 0.028], [x1, y + 0.948, z + 0.028], { ...NO, round: 0.014, grain: 0 });
    this.rod((x0 + x1) / 2, y, z, 0.9);
  }
  private rod(x: number, y: number, z: number, high: number): void {
    const { b } = this;
    b.tube('matte', IVORY, [x, y + high / 2, z], high, 0.0105, 0.0125, { ...NO, segments: 7 });
    b.tube('matte', IVORY, [x, y + high * 0.42, z], 0.09, 0.012, 0.02, { ...NO, segments: 7 });
    b.tube('matte', IVORY, [x, y + 0.05, z], 0.1, 0.017, 0.017, { ...NO, segments: 4 });
  }
  private post(x: number, z: number, y: number): void {
    const { b } = this;
    b.box('wood', STAIN, [x - 0.042, y, z - 0.042], [x + 0.042, y + 1.0, z + 0.042], { ...NO, round: 0.008 });
    b.box('wood', DARK, [x - 0.055, y + 1.0, z - 0.055], [x + 0.055, y + 1.025, z + 0.055], { ...NO, round: 0.006 });
    b.ball('wood', DARK, [x, y + 1.068, z], [0.045, 0.048, 0.045]);
  }

  private walls(): void {
    const { b } = this, hole: Opening = { from: D0, to: D1, y0: 0, y1: DOOR_TOP };
    for (let floor = 0; floor < 3; floor++) {
      const y = floor * STOREY, z0 = floor ? N : INSIDE;
      this.painted(-1, z0, L, y, y + HIGH, floor === 1 ? hole : undefined); this.painted(1, z0, L, y, y + HIGH, floor === 2 ? hole : undefined);
      for (const side of [-1, 1] as const) this.painted(side, T, SOUTH, y + HALF, y + HALF + STOREY - 0.2);
      if (!floor) this.painted(-1, L, CELLAR, 0, HIGH);
      // Beside the flights the colours climb with the steps.
      for (const side of [1, -1] as const) {
        const [a, c] = side > 0 ? [y, y + HALF] : [y + STOREY, y + HALF], x = side > 0 ? E : W, look = -side as 1 | -1, tilt = (z: number) => a + ((c - a) * (z - L)) / (T - L);
        const band = (p: number, q: number, colour: Colour, out: number) => { this.plate(x + look * out, look, [[L, tilt(L) + p], [T, tilt(T) + p], [T, tilt(T) + q], [L, tilt(L) + q]], colour); };
        band(-0.35, DADO, RED, 0); band(DADO, STOREY + 0.1, PALE, 0); band(DADO - 0.016, DADO + 0.016, LINE, 0.003); 
      }
      // The wall at the turn.
      b.box('wall', RED, [W, y + HALF, SOUTH], [E, y + HALF + DADO, SOUTH + 0.08]); b.box('wall', PALE, [W, y + HALF + DADO, SOUTH], [E, y + HALF + STOREY - 0.2, SOUTH + 0.08]);
      b.box('wood', DARK, [W, y + HALF, SOUTH - 0.016], [E, y + HALF + 0.13, SOUTH], NO); b.box('wall', LINE, [W, y + HALF + DADO - 0.016, SOUTH - 0.003], [E, y + HALF + DADO + 0.016, SOUTH], NO);
    }
    // What stops people, with the two doors left open.
    for (const [side, floor] of [[-1, 1], [1, 2]] as const) {
      const [x0, x1] = side < 0 ? [W - 0.1, W] : [E, E + 0.1], y = floor * STOREY;
      b.solid([x0, 0, FRONT], [x1, y - 0.01, SOUTH]); b.solid([x0, y - 0.01, FRONT], [x1, LID, D0]); b.solid([x0, y - 0.01, D1], [x1, LID, SOUTH]); b.solid([x0, y + DOOR_TOP, D0], [x1, LID, D1]);
      b.touch([x0, 0, L], [x1, LID, T]);
    }
    b.solid([W, 0, SOUTH], [E, LID, SOUTH + 0.1]);
    // Pipes and an old cable in the corner of the turn.
    for (const dx of [0.07, 0.15]) b.tube('metal', '#7b7261', [E - dx, LID / 2 + 0.75, SOUTH - 0.06], LID - HALF, 0.024, 0.024, { ...NO, segments: 8 });
  }

  /** Nailed across the way up, from the other side. */
  private boards(): void {
    const { b } = this, y = 2 * STOREY, thing = this.add(new Reply('stairs17-boards', 'barrier', en.seventeen.barricaded)), z = L + 0.03;
    thing.title = en.seventeen.barricade;
    thing.at = [(V1 + E) / 2, y + 1.2, z];
    b.owned({ thing }, () => {
      b.box('wood', '#3a332a', [V0, y, z + 0.1], [E, y + HIGH, z + 0.14], { grain: 0 });
      for (let i = 0; i < 13; i++) {
        const h = i * 0.208, lean = Math.sin(i * 7.3) * 0.022, tone = ['#8f7450', '#a1855f', '#7c6446', '#957d5c', '#6f5a41'][(i * 3) % 5]!, short = Math.abs(Math.sin(i * 3.1)) * 0.05;
        b.box('wood', tone, [V0 - 0.1 + short, y + h + 0.006, z + (i % 2) * 0.02], [E - short * 0.4, y + h + 0.196, z + 0.03 + (i % 2) * 0.02], { ...NO, grain: 0, round: 0.004, turn: [0, 0, lean] });
        for (const x of [V1 + 0.1, V1 + 0.14, E - 0.12, E - 0.17]) b.tube('metal', '#3d3a35', [x, y + h + 0.06 + (i % 3) * 0.03, z - 0.001 + (i % 2) * 0.02], 0.004, 0.005, 0.005, { ...NO, turn: [Math.PI / 2, 0, 0], segments: 6 });
      }
      // Two long boards across all of them, and the back of a wardrobe behind the gaps.
      for (const [x, lean] of [[V1 + 0.36, 0.1], [E - 0.36, -0.07]] as const) b.box('wood', '#84694a', [x - 0.07, y + 0.05, z - 0.028], [x + 0.07, y + 2.6, z - 0.002], { ...NO, grain: 1, round: 0.004, turn: [0, 0, lean] });
      b.touch([V0 - 0.1, y, z - 0.03], [E, y + HIGH, z + 0.1]);
    });
    b.solid([V0, y, z - 0.03], [E, y + HIGH, z + 0.2]);
    this.board([(V1 + E) / 2, y + 1.52, z - 0.031], Math.PI, 0.95, 0.62, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.fillStyle = '#d9d2bd'; c.save(); c.translate(w / 2, h / 2); c.rotate(-0.03); c.fillRect(-w * 0.47, -h * 0.45, w * 0.94, h * 0.9);
      en.seventeen.stay.forEach((line, i) => { c.font = `700 ${h * 0.2}px "Segoe Print", "Comic Sans MS", cursive`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#7b231b'; c.fillText(line, 0, h * (-0.25 + i * 0.26), w * 0.86); });
      c.restore(); weather(c, w, h, 0.12, 3);
    }, { clear: true });
  }

  private lid(): void {
    const { b } = this, y = 3 * STOREY;
    b.box('wall', PLASTER, [W - 0.07, y - 0.3, N - 0.2], [E + 0.07, y - 0.28, L], NO); b.box('wood', STAIN, [W, y - 0.3, L - 0.02], [E, y + 0.02, L], NO);
    b.box('wall', PLASTER, [W - 0.07, LID, L - 0.02], [E + 0.07, LID + 0.05, SOUTH + 0.08], NO);
    for (let i = 0; i < 3; i++) {
      const at = i * STOREY + HIGH, x = (W + E) / 2;
      b.tube('gloss', '#3b3631', [x, at - 0.015, 1.3], 0.03, 0.07, 0.08, NO);
      b.mesh(new THREE.SphereGeometry(0.095, 20, 14).scale(1, 0.86, 1), this.bulb, [x, at - 0.1, 1.3]);
    }
  }

  // ---------------------------------------------------------------- doors

  /** Six painted boards around a heavy frame, seen from the hall and from the street. */
  private houseLeaf(a0: number, a1: number, top: number): void {
    const { b } = this, z = DOOR_MIDDLE, half = 0.026, green = '#24413a', deep = '#1b322c', brass = '#b18f4b', m = (a0 + a1) / 2, w = 0.11;
    const box = (material: MaterialName, c: Colour, u0: number, y0: number, u1: number, y1: number, d0: number, d1: number, round = 0, grain: 0 | 1 = 1) => b.box(material, c, [u0, y0, z + d0], [u1, y1, z + d1], { round, grain });
    box('wood', deep, a0, 0.008, a1, top, -0.011, 0.011);
    for (const [u0, u1] of [[a0, a0 + w], [m - 0.05, m + 0.05], [a1 - w, a1]] as const) box('gloss', green, u0, 0.008, u1, top, -half, half, 0.004);
    const rows = [[0.008, 0.26], [0.86, 1.02], [1.46, 1.57], [top - w, top]] as const;
    for (const [y0, y1] of rows) for (const [u0, u1] of [[a0 + w, m - 0.05], [m + 0.05, a1 - w]] as const) box('gloss', green, u0, y0, u1, y1, -half, half, 0.004, 0);
    for (const s of [-1, 1] as const) {
      const face = (d0: number, d1: number): [number, number] => (s > 0 ? [d0, d1] : [-d1, -d0]);
      for (let i = 0; i < 3; i++) for (const [u0, u1] of [[a0 + w, m - 0.05], [m + 0.05, a1 - w]] as const) box('gloss', green, u0 + 0.03, rows[i]![1] + 0.03, u1 - 0.03, rows[i + 1]![0] - 0.03, ...face(0.011, 0.021), 0.009);
      box('metal', brass, a0 + 0.02, 0.03, a1 - 0.02, 0.2, ...face(half, half + 0.003), 0.001);
      // A round knob in the middle outside, a handle beside the lock inside.
      b.tube('metal', brass, [a0 + 0.055, 0.94, z + s * (half + 0.003)], 0.006, 0.028, 0.028, { ...NO, turn: [Math.PI / 2, 0, 0] });
      b.tube('metal', brass, [a0 + 0.055, 0.94, z + s * (half + 0.03)], 0.05, 0.009, 0.012, { ...NO, turn: [Math.PI / 2, 0, 0], segments: 12 });
      b.ball('metal', brass, [a0 + 0.055, 0.94, z + s * (half + 0.062)], [0.03, 0.03, 0.021]);
      b.tube('metal', brass, [a0 + 0.055, 1.12, z + s * (half + 0.003)], 0.006, 0.019, 0.019, { ...NO, turn: [Math.PI / 2, 0, 0] });
    }
    box('metal', brass, m - 0.042, 1.18, m + 0.042, 1.34, -half - 0.006, -half, 0.004);
    // A knocker in the shape of a ring.
    b.shape('metal', brass, new THREE.TorusGeometry(0.05, 0.009, 8, 24), [m, 1.21, z - half - 0.022]);
    box('metal', brass, m - 0.13, 0.91, m + 0.13, 0.97, -half - 0.005, -half, 0.003); box('matte', '#15130f', m - 0.1, 0.93, m + 0.1, 0.95, -half - 0.0065, -half - 0.004);
  }

  /** Front door of a flat, the same on both sides. */
  private leaf(x: number, z0: number, z1: number, y: number, top: number, colour: Colour): void {
    const { b } = this, half = 0.022, w = 0.1, m = (z0 + z1) / 2, brass = '#a08144';
    const box = (material: MaterialName, c: Colour, u0: number, y0: number, u1: number, y1: number, d0: number, d1: number, round = 0, grain: 1 | 2 = 1) => b.box(material, c, [x + d0, y + y0, u0], [x + d1, y + y1, u1], { round, grain });
    box('wood', colour, z0, 0.008, z1, top, -0.01, 0.01);
    for (const [u0, u1] of [[z0, z0 + w], [m - 0.042, m + 0.042], [z1 - w, z1]] as const) box('wood', colour, u0, 0.008, u1, top, -half, half, 0.003);
    const rows = [[0.008, 0.2], [0.78, 1.0], [top - w, top]] as const;
    for (const [y0, y1] of rows) for (const [u0, u1] of [[z0 + w, m - 0.042], [m + 0.042, z1 - w]] as const) box('wood', colour, u0, y0, u1, y1, -half, half, 0.003, 2);
    for (const s of [-1, 1] as const) {
      const face = (d0: number, d1: number): [number, number] => (s > 0 ? [d0, d1] : [-d1, -d0]);
      for (let i = 0; i < 2; i++) for (const [u0, u1] of [[z0 + w, m - 0.042], [m + 0.042, z1 - w]] as const) box('wood', colour, u0 + 0.03, rows[i]![1] + 0.03, u1 - 0.03, rows[i + 1]![0] - 0.03, ...face(0.01, 0.018), 0.008);
      box('metal', brass, z0 + 0.03, 0.88, z0 + 0.072, 1.1, ...face(half, half + 0.006), 0.003);
      box('metal', brass, z0 + 0.044, 0.985, z0 + 0.058, 1.0, ...face(half, half + 0.05)); box('metal', brass, z0 + 0.044, 0.984, z0 + 0.165, 1.002, ...face(half + 0.036, half + 0.053), 0.006);
      b.tube('metal', brass, [x + s * (half + 0.003), y + 1.5, m], 0.006, 0.014, 0.014, { ...NO, turn: [0, 0, Math.PI / 2], segments: 12 });
    }
  }

  /** Painted boards around a doorway, on the side of the stairs. */
  private frameOf(side: 1 | -1, y: number): void {
    const { b } = this, x = side < 0 ? W : E, out = -side, box = (z0: number, y0: number, z1: number, y1: number, d: number, round = 0.006) => { b.box('gloss', '#a9a089', [Math.min(x, x + out * d), y + y0, z0], [Math.max(x, x + out * d), y + y1, z1], { ...NO, round }); };
    box(D0 - 0.1, 0, D0 + 0.004, DOOR_TOP + 0.1, 0.034); box(D1 - 0.004, 0, D1 + 0.1, DOOR_TOP + 0.1, 0.034); box(D0, DOOR_TOP - 0.004, D1, DOOR_TOP + 0.1, 0.034);
    box(D0 - 0.13, DOOR_TOP + 0.1, D1 + 0.13, DOOR_TOP + 0.15, 0.06, 0.01);
    for (const [a, c] of [[D0 - 0.12, D0 - 0.09], [D1 + 0.09, D1 + 0.12]] as const) box(a, 0, c, DOOR_TOP + 0.1, 0.046);
  }

  /** The door of somebody who does not answer, or is not there. */
  private shutDoor(side: 1 | -1, y: number, colour: Colour, flat: string, i: number): void {
    const { b } = this, x = side < 0 ? W : E, out = -side;
    this.frameOf(side, y);
    b.box('matte', '#17130f', [Math.min(x, x + out * 0.003), y, D0], [Math.max(x, x + out * 0.003), y + DOOR_TOP, D1], NO);
    const thing = this.add(new Reply(`door-17-${flat.toLowerCase()}`, 'neighbourDoor', en.neighbourDoors[i % en.neighbourDoors.length]!));
    thing.title = en.flatDoor(flat);
    thing.at = [x, y + 1, (D0 + D1) / 2];
    b.owned({ thing }, () => { this.leaf(x + out * 0.012, D0 + 0.006, D1 - 0.006, y, DOOR_TOP - 0.006, colour); });
  }

  // ---------------------------------------------------------------- what people left

  private leftBehind(): void {
    const { b } = this, names = en.seventeen.names, flats = ['0A', '0B', '1A', '1B', '2A', '2B', '3A', '3B'];
    // Letterboxes of wood beside the first door.
    const z0 = 0.06, cell = 0.265;
    b.box('wood', DARK, [W, 0.84, z0 - 0.02], [W + 0.03, 1.8, z0 + cell * 4 + 0.02], NO);
    for (let i = 0; i < 8; i++) {
      const row = Math.floor(i / 4), z = z0 + (i % 4) * cell, y = 1.34 - row * 0.44, open = i === 2 || i === 6;
      b.box('wood', open ? '#1a1510' : '#6f4e34', [W + 0.02, y, z + 0.008], [W + (open ? 0.05 : 0.15), y + 0.4, z + cell - 0.008], { ...NO, round: 0.004 });
      if (open) { b.box('wood', '#5f432d', [W + 0.15, y + 0.01, z + 0.012], [W + 0.37, y + 0.39, z + 0.024], { ...NO, turn: [0, 0.35, 0] }); for (const h of [0, 0.385]) b.box('wood', '#6f4e34', [W + 0.02, y + h, z + 0.008], [W + 0.15, y + h + 0.015, z + cell - 0.008], NO); for (const s of [0.008, cell - 0.02]) b.box('wood', '#6f4e34', [W + 0.02, y, z + s], [W + 0.15, y + 0.4, z + s + 0.012], NO); }
      else { b.box('metal', '#8b7543', [W + 0.15, y + 0.3, z + 0.04], [W + 0.154, y + 0.33, z + cell - 0.04], NO); b.tube('metal', '#8b7543', [W + 0.153, y + 0.1, z + cell - 0.05], 0.006, 0.01, 0.01, { ...NO, turn: [0, 0, Math.PI / 2], segments: 10 }); }
      if (!open && i % 3 === 0) b.box('cloth', '#d2ccba', [W + 0.12, y + 0.306, z + 0.06], [W + 0.2, y + 0.312, z + cell - 0.07], { ...NO, turn: [0, 0, -0.35] });
      this.board([W + (open ? 0.153 : 0.152), y + 0.215, z + cell / 2], Math.PI / 2, 0.16, 0.055, (c, w, h) => { if (open) { c.clearRect(0, 0, w, h); return; } c.fillStyle = '#d8d0ba'; c.fillRect(0, 0, w, h); letters(c, `${flats[i]}  ${names[i]}`, w / 2, h / 2, h * 0.56, '#2b2620', { fit: w * 0.9 }); }, { pixels: 128, clear: open });
    }
    b.solid([W, 0.84, z0 - 0.02], [W + 0.15, 1.8, z0 + cell * 4 + 0.02]);
    for (const [x, z, t] of [[-25.7, 0.5, 0.4], [-25.9, 0.95, 1.4], [-25.35, 1.0, 2.3], [-24.2, 0.75, 0.9], [-25.6, 2.0, 2.9]] as const) b.box('cloth', '#cbc4b1', [x - 0.055, 0.003, z - 0.11], [x + 0.055, 0.006, z + 0.11], { ...NO, turn: [0, t, 0] });
    // The board of the house, across from them.
    b.box('wood', DARK, [E - 0.02, 1.12, 0.12], [E, 1.86, 1.08], { ...NO, round: 0.004 }); b.box('carpet', '#7f8a6a', [E - 0.024, 1.15, 0.15], [E - 0.018, 1.83, 1.05], NO);
    this.paper('house17-notice', 'notice', 'house17', [E - 0.028, 1.5, 0.4], [0, -Math.PI / 2, 0.03], 0.3, 0.42, '#e6dcc2');
    this.board([E - 0.027, 1.55, 0.8], -Math.PI / 2, 0.26, 0.36, (c, w, h) => { c.fillStyle = '#d6cfae'; c.fillRect(0, 0, w, h); en.seventeen.board.forEach((line, i) => letters(c, line, w / 2, h * (0.16 + i * 0.2), h * (i ? 0.075 : 0.13), '#2d2a24', { fit: w * 0.86 })); weather(c, w, h, 0.3, 7); }, { pixels: 256 });
    // Small plates on the doors that open.
    for (const [side, y, i] of [[-1, STOREY, 2], [1, STOREY, 3], [-1, 2 * STOREY, 4], [1, 2 * STOREY, 5], [-1, 0, 0], [1, 0, 1]] as const) {
      this.board([(side < 0 ? W : E) - side * 0.006, y + 1.52, D0 - 0.26], -side * Math.PI / 2, 0.19, 0.12, (c, w, h) => { c.fillStyle = '#9d8650'; c.fillRect(0, 0, w, h); c.strokeStyle = '#5d4b27'; c.lineWidth = 4; c.strokeRect(4, 4, w - 8, h - 8); letters(c, flats[i]!, w / 2, h * 0.36, h * 0.42, '#241d13'); letters(c, names[i]!, w / 2, h * 0.75, h * 0.24, '#241d13', { fit: w * 0.84 }); }, { pixels: 160 });
      b.box('gloss', '#d3cab4', [side < 0 ? W : E - 0.014, y + 1.24, D0 - 0.2], [side < 0 ? W + 0.014 : E, y + 1.33, D0 - 0.14], { ...NO, round: 0.004 });
    }
    // Mats, and what stood in the way when they left.
    const mat = (x: number, y: number, z: number, colour: Colour, turn: number) => { b.box('carpet', colour, [x - 0.2, y + 0.002, z - 0.33], [x + 0.2, y + 0.017, z + 0.33], { ...NO, round: 0.006, turn: [0, turn, 0] }); };
    const m = (D0 + D1) / 2;
    mat(W + 0.3, 0, m, '#5c4a37', 0.02); mat(E - 0.3, 0, m, '#3f4b47', -0.04); mat(W + 0.32, STOREY, m + 0.04, '#6d3a2e', 0.16); mat(E - 0.3, STOREY, m, '#5a5340', 0); mat(E - 0.3, 2 * STOREY, m, '#4c5540', 0);
    this.luggage('luggage-17-1', 'suitcase-stickers', [W + 0.32, STOREY, 0.62], 1.9); b.solid(...b.boxOf('suitcase-stickers', [W + 0.32, STOREY, 0.62], 1.9));
    this.luggage('luggage-17-2', 'box', [V1 - 0.36, 0, CELLAR - 0.3], 0.12, 0.85); b.solid(...b.boxOf('box', [V1 - 0.36, 0, CELLAR - 0.3], 0.12, 0.85));
    b.model('boots', [E - 0.2, STOREY, 0.75], -1.3, { scale: 0.9 }); b.model('plant-small', [E - 0.3, 2 * STOREY, 0.35], 0.8); b.model('trashbag', [W + 0.36, HALF, SOUTH - 0.4], 0.7, { scale: 0.85 }); b.model('trashbag', [W + 0.34, STOREY + HALF, SOUTH - 0.36], 2.2, { scale: 0.75 });
    b.solid([W, STOREY + HALF, SOUTH - 0.6], [W + 0.6, STOREY + HALF + 0.5, SOUTH]); b.solid([W, HALF, SOUTH - 0.7], [W + 0.66, HALF + 0.6, SOUTH]);
    for (const [x, z, t] of [[-24.5, 5.3, 0.6], [-24.9, 5.75, 2.1]] as const) b.box('cloth', '#b9b3a0', [x - 0.1, HALF + 0.001, z - 0.14], [x + 0.1, HALF + 0.004, z + 0.14], { ...NO, turn: [0, t, 0] });
  }

  override relight(day: DayLight): void {
    super.relight(day);
    const sky = skyLight(day), { uRoom, uLampLight, bounce } = this.light, on = this.power ? 1 : 0;
    uRoom.value.set(0.02, 0.023, 0.03).addScaledVector(sky, 0.3);
    if (this.power) uRoom.value.add(new THREE.Vector3(0.08, 0.062, 0.042));
    // Milky glass above the door lets less through, and an open door more.
    const door = 0.45 + 0.9 * this.streetDoor.openness, shares = [1, 1, door];
    shares.forEach((share, i) => shineIn(this.light, i, sky, share));
    for (let i = 0; i < 3; i++) uLampLight.value[i]!.set(1.7, 1.2, 0.7).multiplyScalar(on);
    bounce!.shine([...shares.map((share) => throughOpening(sky, share)), ...[0, 1, 2].map((i) => uLampLight.value[i]!)], () => 1);
  }
}
