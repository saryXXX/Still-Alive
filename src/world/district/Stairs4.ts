import * as THREE from 'three';
import { en } from '../../i18n/en';
import { LAYER, type Vec3 } from '../../physics/Physics';
import type { Colour } from '../apartment/Builder';
import { barred, type Hinge, Reply } from '../apartment/interactables';
import type { MaterialName } from '../apartment/materials';
import { DOOR_TOP } from '../apartment/Site';
import type { DayLight } from '../dayLight';
import { band, OUTER } from './band';
import { BAND, FOUR, HOME, KERB } from './layout';
import { createPlaceLight, setOpening, shineIn, skyLight, throughOpening } from './light';
import { DistrictPlace, letters, weather, type PlaceParts } from './Place';

const { stairs: S, storey: STOREY, high: HIGH, door: DOOR, flatDoors: [D0, D1], front: FRONT, face: FACE } = FOUR;
/** Depths count from the inner face of the front, towards the north. */
const [W, E] = S.x, L = S.landing, T = S.turn, BACK = S.back, [V0, V1] = S.well, Z = (deep: number): number => FRONT - deep;
const HALF = STOREY / 2, STEPS = 10, TREAD = (T - L) / (STEPS - 1), RISE = HALF / STEPS, LID = 3 * STOREY + 0.2, DADO = 1.3;
const TILES = '#8aa69b', EDGE = '#33413d', PALE = '#d8d2bf', PLASTER = '#d6d1c3', STONE = '#b9ad98', DARK = '#3d3833', IRON = '#2b2c2c', STEEL = '#8f9697', TEAK = '#7a4f31';
const NO = { touch: false } as const;
/** Where the house door stands, in the middle of its leaf. */
export const DOOR_4 = FACE - 0.055;

/** The landing that is closest in height, in apartment coordinates. */
export const landingOf4 = ([, y]: Vec3): Vec3 => { const floor = Math.min(2, Math.max(0, Math.round((y + HOME[1] - KERB) / STOREY))); return [(W + E) / 2 - HOME[0], KERB + floor * STOREY - HOME[1], Z(1.75) - HOME[2]]; };

/** The staircase of number 4: stone steps, green tiles and a thin iron rail. Offices begin above the second floor, behind a wall of steel. Heights count from the hall. */
export class Stairs4 extends DistrictPlace {
  private readonly bulb = this.shining('#ffe3bd', 2.3);
  readonly streetDoor: Hinge;
  /** Into the flat that stands open, and into the one that has to be forced. */
  readonly doorA: Hinge;
  readonly doorB: Hinge;

  constructor(parts: PlaceParts) {
    super(parts, createPlaceLight([W, KERB, Z(BACK)], [E, KERB + LID, FACE - 0.1], { place: 'stairs4' }), [0, KERB, 0]);
    this.b.grouped = true;
    this.b.edges = 2;
    this.hall();
    for (let floor = 0; floor < 3; floor++) this.flights(floor * STOREY, floor);
    for (let floor = 1; floor < 3; floor++) this.landing(floor * STOREY);
    this.walls();
    this.offices();
    this.lid();
    this.streetDoor = this.door('house-door-4', 'x', DOOR_4, DOOR[0], DOOR[1], ['park', 'stairs4'], { into: -1, name: 'houseDoor', leaf: (a0, a1, top) => this.houseLeaf(a0, a1, top) });
    this.streetDoor.title = en.four.street;
    const plain = { material: 'wood', name: 'neighbourDoor' } as const;
    this.doorA = this.door('flat11-door', 'z', W - 0.075, D0, D1, ['stairs4', 'flat11'], { ...plain, into: 1, floor: STOREY, leaf: (z0, z1, top) => this.leaf(W - 0.075, z0, z1, STOREY, top, TEAK) });
    this.doorA.title = en.flatDoor('11');
    this.doorB = this.door('flat22-door', 'z', E + 0.075, D0, D1, ['stairs4', 'flat22'], { ...plain, into: -1, floor: 2 * STOREY, leaf: (z0, z1, top) => this.leaf(E + 0.075, z0, z1, 2 * STOREY, top, '#6f4a30'), make: barred(en.four.doctorLocked) });
    this.doorB.title = en.flatDoor('22');
    this.shutDoor(-1, 0, '#6b6f69', '01', en.four.keeper); this.shutDoor(1, 0, '#6b6f69', '02', en.four.cafe);
    this.shutDoor(1, STOREY, TEAK, '12', en.four.twelve); this.shutDoor(-1, 2 * STOREY, '#6a4630', '21', en.four.twentyOne);
    for (const [side, y] of [[-1, STOREY], [1, 2 * STOREY]] as const) this.frameOf(side, y);
    this.leftBehind();
    this.settle([W, Z(BACK), E, FRONT], 48);
    const [y0, y1] = BAND.high;
    for (const floor of [1, 2]) setOpening(this.light, floor - 1, [(W + E) / 2, KERB + floor * STOREY + (y0 + y1) / 2, FRONT + 0.06], [(E - W) / 2, (y1 - y0) / 2, 0], [0, 0, -1]);
    setOpening(this.light, 2, [(DOOR[0] + DOOR[1]) / 2, KERB + 2.35, FRONT - 0.02], [0.8, 0.16, 0], [0, 0, -1]);
    for (let i = 0; i < 3; i++) this.light.uLampAt.value[i]!.set((W + E) / 2, KERB + i * STOREY + HIGH - 0.2, Z(1.3));
  }

  // ---------------------------------------------------------------- shapes

  /** A box whose last number is a depth. */
  private box(material: MaterialName, colour: Colour, [x0, y0, d0]: Vec3, [x1, y1, d1]: Vec3, options: Parameters<typeof this.b.box>[4] = NO): void {
    this.b.box(material, colour, [x0, y0, Z(Math.max(d0, d1))], [x1, y1, Z(Math.min(d0, d1))], options);
  }
  private solid([x0, y0, d0]: Vec3, [x1, y1, d1]: Vec3): void { this.b.solid([x0, y0, Z(Math.max(d0, d1))], [x1, y1, Z(Math.min(d0, d1))]); }
  /** What people stand on, in the world. */
  private ground([x0, y0, d0]: Vec3, [x1, y1, d1]: Vec3): void { this.b.physics.addBox([x0, KERB + y0, Z(Math.max(d0, d1))], [x1, KERB + y1, Z(Math.min(d0, d1))], LAYER.walk | LAYER.touch); }
  /** A long piece that leans, between two depths and their heights. `low` and `high` are measured across it. */
  private slope(material: MaterialName, colour: Colour, x0: number, x1: number, a: readonly [number, number], c: readonly [number, number], low: number, high: number, round = 0): void {
    const [[z0, y0], [z1, y1]] = [[Z(a[0]), a[1]], [Z(c[0]), c[1]]].sort((p, q) => p[0]! - q[0]!) as [[number, number], [number, number]], lean = Math.atan2(y1 - y0, z1 - z0), long = Math.hypot(y1 - y0, z1 - z0), off = (low + high) / 2;
    const y = (y0 + y1) / 2 + Math.cos(lean) * off, z = (z0 + z1) / 2 - Math.sin(lean) * off, h = (high - low) / 2;
    this.b.box(material, colour, [x0, y - h, z - long / 2], [x1, y + h, z + long / 2], { touch: false, turn: [-lean, 0, 0], round, grain: 2 });
  }
  /** A flat piece of wall across X, with any corners in depth and height, that looks to `side`. */
  private plate(x: number, side: 1 | -1, corners: readonly (readonly [number, number])[], colour: Colour, material: MaterialName = 'wall'): void {
    const at = corners.map(([d, y]) => [Z(d), y] as const), g = new THREE.BufferGeometry(), order: number[] = [];
    for (let i = 1; i < at.length - 1; i++) order.push(0, i, i + 1);
    const [a, p, q] = [at[0]!, at[1]!, at[2]!], turned = (p[0] - a[0]) * (q[1] - a[1]) - (p[1] - a[1]) * (q[0] - a[0]) > 0;
    // Seen from +X, Z runs to the left.
    if (turned === side > 0) for (let i = 0; i < order.length; i += 3) [order[i + 1], order[i + 2]] = [order[i + 2]!, order[i + 1]!];
    g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => [0, at[i]![1], at[i]![0]]), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(order.flatMap(() => [side, 0, 0]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap((i) => [at[i]![0], at[i]![1]]), 2));
    this.b.shape(material, colour, g, [x, 0, 0]);
  }
  /** A side wall: tiles with a dark edge below, paint above. `from` and `to` are depths. */
  private tiledWall(side: 1 | -1, from: number, to: number, y: number, top: number, hole?: readonly [number, number]): void {
    const x = side < 0 ? W : E, t = side < 0 ? [x - 0.072, x] as const : [x, x + 0.072] as const, out = -side;
    const piece = (a: number, c: number, p: number, q: number, material: MaterialName, colour: Colour, thick = 0) => { if (c - a > 0.005 && q - p > 0.005) this.box(material, colour, thick ? [Math.min(x, x + out * thick), p, a] : [t[0], p, a], thick ? [Math.max(x, x + out * thick), q, c] : [t[1], q, c], thick ? NO : {}); };
    let last = from;
    for (const [a, c] of [...(hole ? [hole] : []), [to, to] as const]) {
      piece(last, a, y, y + DADO, 'tile', TILES); piece(last, a, y + DADO, top, 'wall', PALE); piece(last, a, y + DADO, y + DADO + 0.03, 'tile', EDGE, 0.006); piece(last, a, y, y + 0.1, 'tile', EDGE, 0.008);
      if (c > a) piece(a, c, y + DOOR_TOP, top, 'wall', PALE);
      last = c;
    }
  }

  // ---------------------------------------------------------------- the house

  private hall(): void {
    const { b } = this, [x0, x1] = [DOOR[0], DOOR[1]];
    this.box('terrazzo', STONE, [W, -0.15, -0.14], [E, 0, L + 0.02], { grain: 0, touch: false });
    this.ground([W - 0.1, -0.3, -0.16], [E + 0.1, 0, BACK]);
    // Strips of brass divide the stone into fields.
    for (const x of [W + 0.75, (W + E) / 2, E - 0.75]) this.box('metal', '#8d7a4c', [x - 0.003, 0, 0], [x + 0.003, 0.0015, L]);
    for (const d of [0.8, 1.6]) this.box('metal', '#8d7a4c', [W, 0, d - 0.003], [E, 0.0015, d + 0.003]);
    this.box('carpet', '#3f403c', [x0 - 0.1, 0.001, 0.12], [x1 + 0.05, 0.014, 0.85], { ...NO, round: 0.006 });
    // The front wall around the entrance, and the closed leaf beside the one that opens, seen from inside.
    const left = x0 - 0.68, head = 2.06, top = 2.55;
    for (const [a, c] of [[W, left], [x1, E]] as const) { this.box('tile', TILES, [a, 0, -0.08], [c, DADO, 0]); this.box('wall', PALE, [a, DADO, -0.08], [c, HIGH, 0]); this.box('tile', EDGE, [a, DADO, 0], [c, DADO + 0.03, 0.006]); this.box('tile', EDGE, [a, 0, 0], [c, 0.1, 0.008]); }
    this.box('wall', PALE, [left, top, -0.08], [x1, HIGH, 0]);
    const oak = '#4a3526';
    for (const [a, c] of [[left - 0.05, left + 0.02], [x0 - 0.035, x0 + 0.006], [x1 - 0.006, x1 + 0.05]] as const) this.box('wood', oak, [a, 0, -0.1], [c, top + 0.03, 0.014], { ...NO, grain: 1, round: 0.004 });
    for (const [p, q] of [[head, head + 0.08], [top - 0.04, top + 0.04]] as const) this.box('wood', oak, [left, p, -0.1], [x1, q, 0.014], { ...NO, grain: 0, round: 0.004 });
    // Milky glass above it, so that some daylight gets in.
    this.box('gloss', '#c4cec8', [left, head + 0.08, -0.055], [x1, top - 0.04, -0.05]);
    this.solid([W, 0, -0.2], [x0, HIGH, 0]); this.solid([x1, 0, -0.2], [E, HIGH, 0]); this.solid([x0, head, -0.2], [x1, HIGH, 0]);
    this.box('wall', PLASTER, [W - 0.07, HIGH, -0.14], [E + 0.07, HIGH + 0.02, 0.02]);
    // Below the second flight: a wall across the hall, and another beside the steps.
    this.box('tile', TILES, [W, 0, L], [V1, DADO, L + 0.08]); this.box('wall', PALE, [W, DADO, L], [V1, HIGH, L + 0.08]); this.box('tile', EDGE, [W, DADO, L - 0.006], [V1, DADO + 0.03, L]); this.box('tile', EDGE, [W, 0, L - 0.008], [V1, 0.1, L]);
    this.solid([W, 0, L], [V1, HIGH, L + 0.2]);
    const line = (d: number) => HALF + ((T - d) / (T - L)) * HALF;
    this.plate(V1 - 0.03, 1, [[L, 0], [T, 0], [T, line(T) - 0.1], [L, line(L) - 0.1]], PALE);
    void b;
  }

  private landing(y: number): void {
    this.box('terrazzo', STONE, [W, y - 0.04, -0.02], [E, y, L], { ...NO, grain: 0 });
    this.box('wall', PLASTER, [W - 0.01, y - 0.3, -0.13], [E + 0.01, y - 0.04, L - 0.01]);
    this.box('terrazzo', '#8d8373', [W, y - 0.3, L - 0.02], [E, y + 0.001, L + 0.015], { ...NO, round: 0.008, grain: 0 });
    this.ground([W - 0.1, y - 0.3, -0.2], [E + 0.1, y, L]);
    // The front wall with the band of glass.
    const { y0, y1 } = band(this.b, 'south', FRONT, W, E, y);
    this.box('tile', TILES, [W, y, -OUTER], [E, y + y0 - 0.02, 0]); this.box('wall', PALE, [W, y + y1, -OUTER], [E, y + HIGH, 0]); this.box('tile', EDGE, [W, y, 0], [E, y + 0.1, 0.008]);
    this.solid([W, y, -0.25], [E, y + HIGH, 0]);
  }

  private flights(y: number, floor: number): void {
    const { b } = this, last = floor === 2;
    // Half way up.
    this.box('terrazzo', STONE, [W, y + HALF - 0.04, T], [E, y + HALF, BACK], { ...NO, grain: 0 });
    this.box('wall', PLASTER, [W - 0.01, y + HALF - 0.2, T + 0.01], [E + 0.01, y + HALF - 0.04, BACK]);
    this.box('terrazzo', '#8d8373', [W, y + HALF - 0.2, T - 0.015], [E, y + HALF + 0.001, T + 0.02], { ...NO, round: 0.008, grain: 0 });
    if (!last) this.ground([W - 0.1, y + HALF - 0.2, T], [E + 0.1, y + HALF, BACK + 0.1]);
    for (const up of [0, 1]) {
      // Nobody sees the first flight behind the steel.
      if (last && !up) continue;
      const [x0, x1] = up ? [W, V0] : [V1, E], base = y + up * HALF, dir = up ? -1 : 1, start = up ? T : L, p = [start - dir * TREAD, base] as const, q = [up ? L : T, base + HALF] as const;
      for (let k = 1; k < STEPS; k++) {
        const d0 = start + dir * (k - 1) * TREAD, d1 = d0 + dir * TREAD, h = base + k * RISE;
        this.box('terrazzo', STONE, [x0, h - 0.045, d0 - dir * 0.02], [x1, h, d1], { ...NO, grain: 0, round: 0.006 });
        // A dark strip against slipping, and the back of the step.
        this.box('matte', '#2f2e2b', [x0 + 0.06, h - 0.001, d0 + dir * 0.02], [x1 - 0.06, h + 0.0016, d0 + dir * 0.055]);
        this.box('terrazzo', '#988d7b', [x0, h - RISE, d0], [x1, h - 0.045, d0 + dir * 0.02], { ...NO, grain: 0 });
      }
      this.box('terrazzo', '#988d7b', [x0, base + HALF - RISE, q[0] - dir * 0.012], [x1, base + HALF - 0.04, q[0]], { ...NO, grain: 0 });
      // The slab that carries the steps.
      if (floor || up) this.slope('wall', PLASTER, x0, x1, [start, base + RISE], q, -0.3, -0.16);
      else this.plate(x0 + 0.001, -1, [[L, 0], [T, 0], [T, HALF - 0.04], [L, RISE - 0.04]], PALE);
      for (const x of up ? [x1] : [x0]) this.slope('terrazzo', '#8d8373', x - 0.012, x + 0.012, [start, base + RISE], q, -0.3, 0.03, 0.004);
      if (!last) { b.physics.addRamp([(x0 + x1) / 2, KERB + p[1], Z(p[0])], [(x0 + x1) / 2, KERB + q[1], Z(q[0])], x1 - x0, LAYER.walk | LAYER.touch); this.rail(up ? V0 - 0.05 : V1 + 0.05, [start, base + RISE * 0.6], q); }
    }
    if (!last) this.level(T + 0.035, y + HALF);
    if (floor) this.level(L - 0.035, y);
    this.post(V1 + 0.05, L - 0.035, y);
    if (!floor) this.solid([V0, 0, L], [V1, LID, T]);
  }

  /** A handrail of dark wood on square iron rods. */
  private rail(x: number, a: readonly [number, number], c: readonly [number, number]): void {
    const high = 0.92, n = 15;
    this.slope('wood', DARK, x - 0.024, x + 0.024, [a[0], a[1] + high], [c[0], c[1] + high], -0.014, 0.022, 0.01);
    this.slope('metal', IRON, x - 0.014, x + 0.014, [a[0], a[1] + high], [c[0], c[1] + high], -0.024, -0.014);
    this.slope('metal', IRON, x - 0.008, x + 0.008, [a[0], a[1] + 0.16], [c[0], c[1] + 0.16], -0.008, 0.008);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; this.rod(x, a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t + 0.02, high - 0.03); }
  }
  private level(deep: number, y: number): void {
    const [x0, x1] = [V0 - 0.05, V1 + 0.05];
    this.box('wood', DARK, [x0 - 0.024, y + 0.9, deep - 0.024], [x1 + 0.024, y + 0.936, deep + 0.024], { ...NO, round: 0.01, grain: 0 });
    for (const x of [x0, x1]) this.post(x, deep, y);
    this.rod((x0 + x1) / 2, deep, y, 0.9);
  }
  private rod(x: number, deep: number, y: number, high: number): void { this.box('metal', IRON, [x - 0.007, y, deep - 0.007], [x + 0.007, y + high, deep + 0.007]); }
  private post(x: number, deep: number, y: number): void { this.box('metal', IRON, [x - 0.018, y, deep - 0.018], [x + 0.018, y + 0.94, deep + 0.018], { ...NO, round: 0.003 }); }

  private walls(): void {
    const { b } = this, hole = [FRONT - D1, FRONT - D0] as const;
    for (let floor = 0; floor < 3; floor++) {
      const y = floor * STOREY;
      this.tiledWall(-1, 0, L, y, y + HIGH, floor === 1 ? hole : undefined); this.tiledWall(1, 0, L, y, y + HIGH, floor === 2 ? hole : undefined);
      for (const side of [-1, 1] as const) this.tiledWall(side, T, BACK, y + HALF, y + HALF + STOREY - 0.2);
      // Beside the flights the tiles climb with the steps.
      for (const side of [1, -1] as const) {
        const [a, c] = side > 0 ? [y, y + HALF] : [y + STOREY, y + HALF], x = side > 0 ? E : W, look = -side as 1 | -1, tilt = (d: number) => a + ((c - a) * (d - L)) / (T - L);
        const strip = (p: number, q: number, colour: Colour, out: number, material: MaterialName) => { this.plate(x + look * out, look, [[L, tilt(L) + p], [T, tilt(T) + p], [T, tilt(T) + q], [L, tilt(L) + q]], colour, material); };
        strip(-0.35, DADO, TILES, 0, 'tile'); strip(DADO, STOREY + 0.1, PALE, 0, 'wall'); strip(DADO, DADO + 0.03, EDGE, 0.006, 'tile');
      }
      // The wall at the turn.
      this.box('tile', TILES, [W, y + HALF, BACK], [E, y + HALF + DADO, BACK + 0.08], {}); this.box('wall', PALE, [W, y + HALF + DADO, BACK], [E, y + HALF + STOREY - 0.2, BACK + 0.08], {});
      this.box('tile', EDGE, [W, y + HALF + DADO, BACK - 0.006], [E, y + HALF + DADO + 0.03, BACK]); this.box('tile', EDGE, [W, y + HALF, BACK - 0.008], [E, y + HALF + 0.1, BACK]);
    }
    // What stops people, with the two doors left open.
    for (const [side, floor] of [[-1, 1], [1, 2]] as const) {
      const [x0, x1] = side < 0 ? [W - 0.1, W] : [E, E + 0.1], y = floor * STOREY, [h0, h1] = hole;
      this.solid([x0, 0, -0.2], [x1, y - 0.01, BACK]); this.solid([x0, y - 0.01, -0.2], [x1, LID, h0]); this.solid([x0, y - 0.01, h1], [x1, LID, BACK]); this.solid([x0, y + DOOR_TOP, h0], [x1, LID, h1]);
      b.touch([x0, 0, Z(T)], [x1, LID, Z(L)]);
    }
    this.solid([W, 0, BACK], [E, LID, BACK + 0.1]);
    // A pipe for the rain of the flat roof runs down the corner of the turn.
    b.tube('metal', '#9aa39f', [W + 0.1, LID / 2 + 0.75, Z(BACK - 0.1)], LID - HALF, 0.045, 0.045, { ...NO, segments: 12 });
    for (const y of [2.2, 4.4, 6.9]) b.tube('metal', '#7f8884', [W + 0.1, y, Z(BACK - 0.1)], 0.05, 0.052, 0.052, { ...NO, segments: 12 });
  }

  /** Steel across the way up. Behind it were offices. */
  private offices(): void {
    const { b } = this, y = 2 * STOREY, d = L + 0.03, thing = this.add(new Reply('stairs4-offices', 'storeDoor', en.four.offices)), grey = '#6f7774', x0 = V0, x1 = E, [p0, p1] = [V1 + 0.14, E - 0.1];
    thing.title = en.four.officeDoor;
    thing.at = [(V1 + E) / 2, y + 1.1, Z(d)];
    b.owned({ thing }, () => {
      this.box('metal', grey, [x0, y, d], [x1, y + HIGH, d + 0.06], { round: 0.004 });
      this.box('metal', '#5f6764', [p0 - 0.05, y, d - 0.02], [p1 + 0.05, y + 2.1, d], { round: 0.006 });
      this.box('metal', '#7c8581', [p0, y + 0.012, d - 0.045], [p1, y + 2.05, d - 0.02], { round: 0.004 });
      // Rivets along the edge of the sheet, hinges, and a plate where a handle was.
      for (let i = 0; i < 10; i++) for (const x of [p0 + 0.05, p1 - 0.05]) b.ball('metal', '#8d9692', [x, y + 0.15 + i * 0.2, Z(d - 0.045)], [0.011, 0.011, 0.006]);
      for (const h of [0.35, 1.05, 1.75]) b.tube('metal', '#4f5653', [p1 + 0.01, y + h, Z(d - 0.05)], 0.13, 0.013, 0.013, { segments: 10 });
      this.box('metal', '#a9aca6', [p0 + 0.09, y + 0.92, d - 0.05], [p0 + 0.2, y + 1.14, d - 0.045], { round: 0.003 });
      for (const h of [0.96, 1.1]) b.tube('metal', '#55584f', [p0 + 0.145, y + h, Z(d - 0.051)], 0.005, 0.009, 0.009, { ...NO, turn: [Math.PI / 2, 0, 0], segments: 8 });
      b.touch([x0, y, Z(d + 0.06)], [x1, y + HIGH, Z(d - 0.05)]);
    });
    this.solid([x0, y, d - 0.05], [x1, y + HIGH, d + 0.2]);
    this.board([(p0 + p1) / 2, y + 1.52, Z(d - 0.0465)], 0, 0.66, 0.4, (c, w, h) => {
      c.fillStyle = '#d5d2c6'; c.fillRect(0, 0, w, h); c.fillStyle = '#8a2f24'; c.fillRect(0, 0, w, h * 0.16);
      en.four.officeSign.forEach((line, i) => letters(c, line, w / 2, h * (0.36 + i * 0.22), h * (i ? 0.1 : 0.16), '#2c2f2e', { fit: w * 0.88, weight: i ? 500 : 700 })); weather(c, w, h, 0.35, 5);
    }, { pixels: 384 });
  }

  private lid(): void {
    const { b } = this, y = 3 * STOREY, x = (W + E) / 2;
    this.box('wall', PLASTER, [W - 0.07, y - 0.3, -0.2], [E + 0.07, y - 0.28, L]); this.box('wall', PLASTER, [W, y - 0.3, L - 0.02], [E, y + 0.02, L]);
    this.box('wall', PLASTER, [W - 0.07, LID, L - 0.02], [E + 0.07, LID + 0.05, BACK + 0.08]);
    // Flat round lamps of milky glass.
    for (let i = 0; i < 3; i++) { const at = i * STOREY + HIGH; b.tube('metal', STEEL, [x, at - 0.02, Z(1.3)], 0.04, 0.15, 0.15, NO); b.mesh(new THREE.SphereGeometry(0.14, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.55, 1), this.bulb, [x, at - 0.04, Z(1.3)]); }
  }

  // ---------------------------------------------------------------- doors

  /** The leaf beside the closed one: oak, with glass behind iron rods. */
  private houseLeaf(a0: number, a1: number, top: number): void {
    const { b } = this, z = DOOR_4, oak = '#4a3526', dark = '#33241a', brass = '#8d7a4c', low = 0.95, w = 0.12, half = 0.024;
    const box = (material: MaterialName, c: Colour, u0: number, y0: number, u1: number, y1: number, d: number, round = 0.004, grain: 0 | 1 = 1) => b.box(material, c, [u0, y0, z - d], [u1, y1, z + d], { round, grain });
    for (const [p, q, u, v] of [[a0, 0.008, a0 + w, top], [a1 - w, 0.008, a1, top]] as const) box('wood', oak, p, q, u, v, half);
    for (const [q, v] of [[0.008, 0.26], [low - 0.1, low + 0.02], [top - 0.13, top]] as const) box('wood', oak, a0 + w, q, a1 - w, v, half, 0.004, 0);
    box('wood', dark, a0 + w, 0.26, a1 - w, low - 0.1, 0.01); box('gloss', '#39423f', a0 + w, low + 0.02, a1 - w, top - 0.13, 0.005, 0);
    for (let i = 0; i < 6; i++) b.tube('metal', IRON, [a0 + w + ((a1 - a0 - 2 * w) * (i + 0.5)) / 6, (low + top - 0.11) / 2, z + 0.016], top - low - 0.15, 0.007, 0.007, { touch: false, segments: 6 });
    for (const s of [-1, 1] as const) {
      const face = (d0: number, d1: number): [number, number] => (s > 0 ? [z + d0, z + d1] : [z - d1, z - d0]), flat = (u0: number, y0: number, u1: number, y1: number, d0: number, d1: number) => { const [p, q] = face(d0, d1); b.box('metal', brass, [u0, y0, p], [u1, y1, q], { round: 0.004 }); };
      flat(a0 + 0.04, 0.98, a0 + 0.076, 1.2, half, half + 0.006);
      b.tube('metal', brass, [a0 + 0.058, 1.09, z + s * 0.055], 0.2, 0.011, 0.011, { segments: 10 }); for (const y of [1.0, 1.18]) b.tube('metal', brass, [a0 + 0.058, y, z + s * 0.04], 0.034, 0.007, 0.007, { touch: false, turn: [Math.PI / 2, 0, 0], segments: 8 });
      flat(a0 + 0.02, 0.03, a1 - 0.02, 0.17, half, half + 0.002);
    }
  }

  /** Front door of a flat: one plain sheet of wood with an eye in it, the same on both sides. */
  private leaf(x: number, z0: number, z1: number, y: number, top: number, colour: Colour): void {
    const { b } = this, half = 0.021, m = (z0 + z1) / 2;
    b.box('wood', colour, [x - half, y + 0.008, z0], [x + half, y + top, z1], { round: 0.003, grain: 1 });
    for (const s of [-1, 1] as const) {
      const box = (c: Colour, u0: number, y0: number, u1: number, y1: number, d0: number, d1: number, round = 0.003) => b.box('metal', c, [Math.min(x + s * d0, x + s * d1), y + y0, u0], [Math.max(x + s * d0, x + s * d1), y + y1, u1], { round });
      box(STEEL, z0 + 0.03, 0.9, z0 + 0.07, 1.12, half, half + 0.006); box(STEEL, z0 + 0.043, 1.01, z0 + 0.057, 1.024, half, half + 0.05); box(STEEL, z0 + 0.043, 1.008, z0 + 0.17, 1.026, half + 0.036, half + 0.053, 0.006);
      b.tube('metal', STEEL, [x + s * (half + 0.002), y + 1.52, m], 0.005, 0.013, 0.013, { ...NO, turn: [0, 0, Math.PI / 2], segments: 12 });
    }
  }

  /** A narrow frame of steel around a doorway, on the side of the stairs. */
  private frameOf(side: 1 | -1, y: number): void {
    const x = side < 0 ? W : E, out = -side, box = (z0: number, y0: number, z1: number, y1: number) => { this.b.box('gloss', '#4f5a56', [Math.min(x, x + out * 0.02), y + y0, z0], [Math.max(x, x + out * 0.02), y + y1, z1], { ...NO, round: 0.004 }); };
    box(D0 - 0.06, 0, D0 + 0.006, DOOR_TOP + 0.06); box(D1 - 0.006, 0, D1 + 0.06, DOOR_TOP + 0.06); box(D0, DOOR_TOP - 0.006, D1, DOOR_TOP + 0.06);
  }

  /** The door of somebody who does not answer, or is not there. */
  private shutDoor(side: 1 | -1, y: number, colour: Colour, flat: string, says: string): void {
    const { b } = this, x = side < 0 ? W : E, out = -side;
    this.frameOf(side, y);
    b.box('matte', '#141311', [Math.min(x, x + out * 0.003), y, D0], [Math.max(x, x + out * 0.003), y + DOOR_TOP, D1], NO);
    const thing = this.add(new Reply(`door-4-${flat}`, 'neighbourDoor', says));
    thing.title = en.flatDoor(flat);
    thing.at = [x, y + 1, (D0 + D1) / 2];
    b.owned({ thing }, () => { this.leaf(x + out * 0.012, D0 + 0.006, D1 - 0.006, y, DOOR_TOP - 0.006, colour); });
  }

  // ---------------------------------------------------------------- what people left

  private leftBehind(): void {
    const { b } = this, { names } = en.four, flats = ['01', '02', '11', '12', '21', '22', '3', '4'];
    // Letterboxes of steel on the wall across from the entrance. Two hang open, and most are full.
    const x0 = W + 0.1, cell = 0.3;
    for (let i = 0; i < 8; i++) {
      const x = x0 + (i % 4) * cell, y = 1.5 - Math.floor(i / 4) * 0.36, open = i === 2 || i === 7, z = Z(L - 0.006);
      if (open) {
        b.box('matte', '#151615', [x + 0.006, y, z], [x + cell - 0.006, y + 0.34, z + 0.01], NO);
        for (const [p, q] of [[[x + 0.006, y], [x + 0.016, y + 0.34]], [[x + cell - 0.016, y], [x + cell - 0.006, y + 0.34]], [[x + 0.006, y], [x + cell - 0.006, y + 0.01]], [[x + 0.006, y + 0.33], [x + cell - 0.006, y + 0.34]]] as const) b.box('metal', '#838a87', [p[0], p[1], z], [q[0], q[1], z + 0.15], NO);
        b.box('metal', '#8f9693', [x + 0.006, y + 0.005, z + 0.15], [x + 0.014, y + 0.335, z + 0.42], { ...NO, turn: [0, 0.3, 0] });
      } else {
        b.box('metal', i % 3 ? '#929996' : '#8b928f', [x + 0.006, y, z], [x + cell - 0.006, y + 0.34, z + 0.15], { ...NO, round: 0.004 });
        b.box('matte', '#202221', [x + 0.04, y + 0.26, z + 0.15], [x + cell - 0.04, y + 0.285, z + 0.1505], NO); b.tube('metal', '#5b5f5c', [x + cell - 0.045, y + 0.09, z + 0.151], 0.005, 0.009, 0.009, { ...NO, turn: [Math.PI / 2, 0, 0], segments: 10 });
        if (i % 3 !== 1) for (const k of [0, 1]) b.box('cloth', k ? '#c9c2b0' : '#d8d2c2', [x + 0.06 + k * 0.02, y + 0.262 + k * 0.006, z + 0.12], [x + cell - 0.07, y + 0.267 + k * 0.006, z + 0.24], { ...NO, turn: [0.3 + k * 0.12, 0, 0] });
      }
      this.board([x + cell / 2 - 0.02, y + 0.19, z + (open ? 0.004 : 0.1515)], 0, 0.17, 0.05, (c, w, h) => { if (open) { c.clearRect(0, 0, w, h); return; } c.fillStyle = '#dcd7c8'; c.fillRect(0, 0, w, h); letters(c, `${flats[i]}  ${names[i]}`, w / 2, h / 2, h * 0.54, '#262826', { fit: w * 0.92 }); }, { pixels: 128, clear: open });
    }
    this.solid([x0, 1.1, L - 0.16], [x0 + cell * 4, 1.86, L]);
    for (const [x, d, t] of [[-19.5, 2.0, 0.4], [-19.2, 1.85, 1.9], [-18.9, 2.12, 2.6], [-19.65, 1.55, 1.1], [-17.6, 0.5, 0.8]] as const) b.box('cloth', '#cdc7b7', [x - 0.055, 0.003, Z(d) - 0.11], [x + 0.055, 0.006, Z(d) + 0.11], { ...NO, turn: [0, t, 0] });
    // The board of the house beside the way in.
    this.box('metal', STEEL, [E - 0.018, 1.36, 0.12], [E, 2.02, 1.02], { ...NO, round: 0.004 }); this.box('carpet', '#4d6a72', [E - 0.021, 1.385, 0.145], [E - 0.016, 1.995, 0.995]);
    this.paper('house4-notice', 'notice', 'house4', [E - 0.026, 1.69, Z(0.38)], [0, -Math.PI / 2, -0.02], 0.3, 0.42, '#e6e1d2');
    this.board([E - 0.024, 1.72, Z(0.77)], -Math.PI / 2, 0.3, 0.4, (c, w, h) => { c.fillStyle = '#e1dccb'; c.fillRect(0, 0, w, h); en.four.board.forEach((line, i) => letters(c, line, w / 2, h * (0.16 + i * 0.19), h * (i ? 0.07 : 0.12), '#30312f', { fit: w * 0.86, weight: i ? 500 : 700 })); weather(c, w, h, 0.25, 9); }, { pixels: 256 });
    // Numbers and names beside the doors.
    for (const [side, y, i] of [[-1, 0, 0], [1, 0, 1], [-1, STOREY, 2], [1, STOREY, 3], [-1, 2 * STOREY, 4], [1, 2 * STOREY, 5]] as const) {
      const x = side < 0 ? W : E;
      this.board([x - side * 0.009, y + 1.55, D1 + 0.2], -side * Math.PI / 2, 0.17, 0.13, (c, w, h) => { c.fillStyle = '#b9bdb9'; c.fillRect(0, 0, w, h); letters(c, flats[i]!, w / 2, h * 0.37, h * 0.44, '#232625'); letters(c, names[i]!, w / 2, h * 0.77, h * 0.22, '#232625', { fit: w * 0.88, weight: 500 }); }, { pixels: 160 });
      b.tube('gloss', '#e4dfd2', [x - side * 0.01, y + 1.28, D1 + 0.2], 0.014, 0.021, 0.021, { ...NO, turn: [0, 0, Math.PI / 2], segments: 14 });
    }
    // The doctor asked people to ring only when it could not wait.
    this.board([E - 0.03, 2 * STOREY + 1.3, D1 + 0.24], -Math.PI / 2, 0.2, 0.15, (c, w, h) => { c.fillStyle = '#e8e3d4'; c.fillRect(0, 0, w, h); en.four.bell.forEach((line, i) => letters(c, line, w / 2, h * (0.24 + i * 0.27), h * 0.17, '#31425a', { fit: w * 0.9 })); }, { pixels: 160 });
    const mat = (x: number, y: number, colour: Colour, turn: number) => { const z = (D0 + D1) / 2; b.box('carpet', colour, [x - 0.2, y + 0.002, z - 0.33], [x + 0.2, y + 0.016, z + 0.33], { ...NO, round: 0.006, turn: [0, turn, 0] }); };
    mat(W + 0.3, STOREY, '#4a5560', -0.08); mat(E - 0.3, STOREY, '#6b5b45', 0.03); mat(W + 0.3, 2 * STOREY, '#5d4a44', 0); mat(E - 0.3, 2 * STOREY, '#47584c', 0.12);
    // Somebody packed for the whole floor, and could not carry it all.
    const put = (id: string, name: 'suitcase' | 'box', at: Vec3, turn: number, scale = 1) => { this.luggage(id, name, at, turn, scale); b.solid(...b.boxOf(name, at, turn, scale)); };
    put('luggage-s4-1', 'box', [E - 0.36, STOREY, Z(0.34)], 0.25); put('luggage-s4-2', 'suitcase', [W + 0.5, HALF, Z(BACK - 0.3)], 0.14);
    for (const [x, y, d, t, s] of [[W + 0.34, 2 * STOREY, 0.34, 0.9, 0.95], [E - 0.34, STOREY + HALF, BACK - 0.34, 2.1, 1]] as const) { b.model('plant-large', [x, y, Z(d)], t, { scale: s * 0.8 }); b.solid(...b.boxOf('plant-large', [x, y, Z(d)], t, s * 0.8)); }
  }

  override relight(day: DayLight): void {
    super.relight(day);
    const sky = skyLight(day), { uRoom, uLampLight, bounce } = this.light, on = this.power ? 1 : 0;
    uRoom.value.set(0.02, 0.024, 0.03).addScaledVector(sky, 0.32);
    if (this.power) uRoom.value.add(new THREE.Vector3(0.08, 0.066, 0.048));
    const shares = [0.6, 0.6, 0.8 + 2.4 * this.streetDoor.openness];
    shares.forEach((share, i) => shineIn(this.light, i, sky, share));
    for (let i = 0; i < 3; i++) uLampLight.value[i]!.set(1.75, 1.35, 0.9).multiplyScalar(on);
    bounce!.shine([throughOpening(sky), throughOpening(sky), throughOpening(sky, shares[2]!), ...[0, 1, 2].map((i) => uLampLight.value[i]!)], () => 1);
  }
}
