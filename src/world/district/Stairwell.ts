import { HeavyBench, standingHeavy } from '../items/folding';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../../core/random';
import { en } from '../../i18n/en';
import { LAYER, type Vec3 } from '../../physics/Physics';
import type { DayLight } from '../dayLight';
import type { Colour } from '../apartment/Builder';
import { barred, Letterbox, Locked, Reply, Workbench } from '../apartment/interactables';
import { DOOR_TOP } from '../apartment/Site';
import { Lift, LIFT_GAP } from './Lift';
import { FLOORS, HOME, KERB, STAIRS as S, STOREY, TEO } from './layout';
import { picture } from '../apartment/textures';
import { createPlaceLight, placeLit, setOpening, shineIn, skyLight, throughOpening } from './light';
import { DistrictPlace, letters, weather, type PlaceParts } from './Place';

const HALF = STOREY / 2, STEPS = 10, TREAD = (S.turn - S.landing) / (STEPS - 1), RISE = HALF / STEPS;
const CREAM = '#d8cfb6', GREEN = '#5d7d6e', LINE = '#26352f', FOOT = '#4b463e', CEILING = '#d5d0c2', DADO = 1.25, RAIL = '#23211f', HANDRAIL = '#6d4327';
/** Top of the panes above the house door. */
export const HOUSE_TOP = 2.62;
const [WEST, EAST] = S.x, [NORTH, SOUTH] = S.z, [WELL0, WELL1] = S.well;
/** Middle of both flights: the first goes down from a landing, the second arrives at the next. */
const A = (NORTH + WELL0) / 2, B = (WELL1 + SOUTH) / 2, WIDE = WELL0 - NORTH;
/** Doors on every landing: flats C and A on the west wall, B on the north wall. */
const DOORS = { C: [4.62, 5.54], A: [6.62, 7.5], B: [11.2, 12.1] } as const;
/** The door of the caretaker in the west wall of the lobby. */
const KEEPER = [2.18, 3.06] as const;
const DOOR_COLOURS = ['#6e4d35', '#59614f', '#694a3b'];
const MATS = ['#5b4a36', '#6d3b30', '#3f4d49', '#6b6353', '#4b3d4a'];

/** Height of a floor in apartment coordinates. The flat is on floor 9, the street door on floor 0. */
export const floorHeight = (floor: number): number => (floor - FLOORS) * STOREY;

/** Doors with a cloth on the handle: someone is ill behind them. In apartment coordinates. */
export const SHUT_IN_FLOORS = [7, 3] as const;
export const SHUT_IN_DOORS: readonly Vec3[] = [...SHUT_IN_FLOORS.map((floor): Vec3 => [WEST, floorHeight(floor) + 1.3, (DOORS.C[0] + DOORS.C[1]) / 2]), [WEST, floorHeight(FLOORS) + 1.3, (DOORS.A[0] + DOORS.A[1]) / 2]];

/** The house around the flat: nine floors of stairs, and the lobby with the door to the street. */
export class Stairwell extends DistrictPlace {
  readonly letterbox: Letterbox;
  readonly lift: Lift;
  readonly teoDoor: Locked;
  private readonly bulb = this.shining('#ffd9a4', 3);
  private readonly frosted = this.shining('#dfe8ea', 0);
  private tiled: THREE.MeshStandardMaterial | null = null;

  /** Everything that stands on its own above the ground floor: the doors, and what hangs beside them. */
  landings(each: (mesh: THREE.Mesh) => void): void {
    for (const group of this.root.children) if (group instanceof THREE.Group && group.position.y + HOME[1] > 3) group.traverse((thing) => { if (thing instanceof THREE.Mesh) each(thing); });
  }

  constructor(parts: PlaceParts) {
    super(parts, createPlaceLight([HOME[0] + WEST, KERB, NORTH], [HOME[0] + EAST, HOME[1] + 3, SOUTH], { repeat: STOREY, place: 'stairs' }), HOME);
    const { b } = this;
    this.rib();
    const typical = b.detached(() => this.floor(false)), ninth = b.detached(() => this.floor(true));
    for (let floor = 1; floor <= FLOORS; floor++) {
      const copy = floor === FLOORS ? ninth : floor === 1 ? typical : typical.clone();
      copy.position.y = floorHeight(floor);
      b.root.add(copy);
      this.walkable(floor);
      this.dress(floor);
    }
    this.top();
    this.lobby();
    // Outer walls of the whole shaft, and the open middle nobody can fall into.
    const low = floorHeight(0), high = 3;
    for (const [min, max] of [
      [[S.landing, low, NORTH - 0.2], [EAST, high, NORTH]], [[EAST, low, NORTH], [EAST + 0.2, high, SOUTH]],
      [[S.landing, low, WELL0], [S.turn, high, WELL1]],
    ] as [Vec3, Vec3][]) b.solid(min, max);
    this.lift = this.add(new Lift({ b, add: this.add, sound: (name, at, seconds) => this.onNoise(name, at, seconds), shining: (colour, strength) => this.shining(colour, strength) }));
    b.footprints.length = 0;
    this.letterbox = this.neighbours();
    // Teo's door hangs here, so that the lamp on the landing shines on it.
    this.teoDoor = this.door('teo-door', 'x', TEO.z[1] + 0.05, DOORS.B[0], DOORS.B[1], ['stairs', 'teo'], {
      colour: '#7d8a7a', material: 'wood', name: 'neighbourDoor', make: (...all) => new Locked(() => this.letterbox.taken || this.letterbox.forced, en.teoLocked, () => { this.letterbox.used = this.letterbox.forced = true; }, ...all),
    }) as Locked;
    this.teoDoor.title = en.flatDoor('9B');
    this.teoDoor.unlocked = () => { this.letterbox.used = true; };
    this.plates();
    this.settle([0, 0, 1, 1], 1);
    setOpening(this.light, 0, [HOME[0] + EAST, HOME[1] - HALF + 1.7, (NORTH + SOUTH) / 2], [0, 0.75, 0.7], [-1, 0, 0]);
    this.light.uLampAt.value[2]!.set(HOME[0] + 11.5, HOME[1] + 1.95, 8.66);
    this.light.uLampAt.value[0]!.set(HOME[0] + (WEST + S.landing) / 2, HOME[1] + 2.75, (NORTH + SOUTH) / 2);
  }

  /** What one storey looks like, with its landing at height 0 and the stairs going down from it. */
  private floor(ninth: boolean): void {
    const { b } = this, no = { touch: false } as const;
    const slab = (min: Vec3, max: Vec3) => { b.box('terrazzo', '#8d8678', min, max, { touch: false, grain: 0 }); };
    slab([WEST, -0.2, NORTH], [S.landing, 0, SOUTH]);
    slab([S.turn, -HALF - 0.2, NORTH], [EAST, -HALF, SOUTH]);
    this.tiles(WEST, S.landing - 0.04, NORTH, SOUTH, 0); this.tiles(S.turn + 0.05, EAST, NORTH, SOUTH, -HALF);
    // Painted from below.
    b.box('wall', CEILING, [WEST, -0.215, NORTH], [S.landing, -0.2, SOUTH], no); b.box('wall', CEILING, [S.turn, -HALF - 0.215, NORTH], [EAST, -HALF - 0.2, SOUTH], no);
    // Two flights. Every step has a worn dark edge.
    for (let i = 1; i < STEPS; i++) for (const down of [true, false]) {
      const y = down ? -i * RISE : -HALF - i * RISE;
      const x0 = down ? S.landing + (i - 1) * TREAD : S.turn - i * TREAD, z = down ? NORTH : WELL1;
      b.box('terrazzo', '#978f80', [x0, y - RISE - 0.1, z], [x0 + TREAD, y, z + WIDE], no);
      const edge = down ? x0 + TREAD : x0;
      b.box('matte', '#3b3733', [edge - 0.022, y, z + 0.02], [edge + 0.022, y + 0.002, z + WIDE - 0.02], no);
    }
    // Undersides of the flights, a little narrower than the steps, or both would flicker where they meet.
    for (const [from, to, z] of [[S.landing, S.turn, NORTH], [S.turn, S.landing, WELL1]] as const) {
      const long = Math.hypot(S.turn - S.landing, HALF), lean = Math.atan2(-HALF, to - from), top = z === NORTH ? 0 : -HALF;
      b.box('wall', CEILING, [(from + to) / 2 - long / 2, top - HALF / 2 - 0.36, z + 0.004], [(from + to) / 2 + long / 2, top - HALF / 2 - 0.26, z + WIDE - 0.004],
        { touch: false, turn: [0, 0, lean > -Math.PI / 2 ? lean : lean + Math.PI] });
    }
    // Walls, green below and cream above. The green follows the stairs.
    const wall = (along: 'x' | 'z', at: number, from: number, to: number, y0: number, y1: number, side: 1 | -1, colour: Colour) => {
      if (to - from < 0.005 || y1 - y0 < 0.005) return;
      const t0 = Math.min(at, at + 0.02 * side), t1 = Math.max(at, at + 0.02 * side);
      if (along === 'x') b.box('wall', colour, [from, y0, t0], [to, y1, t1], no); else b.box('wall', colour, [t0, y0, from], [t1, y1, to], no);
    };
    const strip = (along: 'x' | 'z', at: number, from: number, to: number, y0: number, y1: number, side: 1 | -1, material: 'wall' | 'terrazzo', colour: Colour, out: number) => {
      const t0 = Math.min(at, at + out * side), t1 = Math.max(at, at + out * side);
      if (along === 'x') b.box(material, colour, [from, y0, t0], [to, y1, t1], no); else b.box(material, colour, [t0, y0, from], [t1, y1, to], no);
    };
    const flat = (along: 'x' | 'z', at: number, from: number, to: number, floor: number, high: number, side: 1 | -1, doors: readonly (readonly [number, number])[] = []) => {
      let last = from;
      for (const [d0, d1] of [...doors, [to, to] as const]) {
        wall(along, at, last, d0, floor, floor + DADO, side, GREEN);
        wall(along, at, last, d0, floor + DADO, floor + high, side, CREAM);
        if (d0 - last > 0.005) {
          // A foot of dark stone, and a painted line where the colours meet.
          strip(along, at, last, d0, floor, floor + 0.11, side, 'terrazzo', FOOT, 0.034); strip(along, at, last, d0, floor + DADO - 0.018, floor + DADO + 0.018, side, 'wall', LINE, 0.0215);
        }
        if (d1 > d0) wall(along, at, d0, d1, floor + DOOR_TOP, floor + high, side, CREAM);
        last = d1;
      }
    };
    const high = STOREY - 0.2;
    flat('z', WEST, NORTH, SOUTH, 0, high, 1, ninth ? [DOORS.C] : []);
    flat('x', NORTH, WEST, S.landing, 0, high, 1, ninth ? [DOORS.B] : []);
    flat('x', SOUTH, WEST, S.landing, 0, high, -1, [LIFT_GAP]);
    for (const [z, side] of [[NORTH, 1], [SOUTH, -1]] as const) flat('x', z, S.turn, EAST, -HALF, high, side);
    flat('z', EAST, NORTH, SOUTH, -HALF, high, -1, []);
    for (const [z, side, from, to] of [[NORTH + 0.0195, 1, 0, -HALF], [SOUTH - 0.0195, -1, -STOREY, -HALF]] as const) this.slanted(z, side, from, to);
    // A window of thick glass above each turn.
    const m = (NORTH + SOUTH) / 2, y0 = -HALF + 0.95, y1 = y0 + 1.5;
    b.mesh(new THREE.PlaneGeometry(1.4, 1.5), this.frosted, [EAST - 0.024, (y0 + y1) / 2, m], [0, -Math.PI / 2, 0]);
    for (let i = 0; i <= 4; i++) { const z = m - 0.7 + i * 0.35, w = i % 4 ? 0.012 : 0.035; b.box('gloss', '#6f7a70', [EAST - 0.06, y0 - 0.03, z - w], [EAST - 0.02, y1 + 0.03, z + w], no); }
    for (let i = 0; i <= 4; i++) { const y = y0 + i * 0.375, w = i % 4 ? 0.012 : 0.035; b.box('gloss', '#6f7a70', [EAST - 0.058, y - w, m - 0.7], [EAST - 0.02, y + w, m + 0.7], no); }
    b.box('terrazzo', '#8d8678', [EAST - 0.16, y0 - 0.075, m - 0.82], [EAST, y0 - 0.035, m + 0.82], no);
    this.railing(ninth);
    this.radiator(-HALF, m);
    // Lamp on the ceiling, with the pipe that brings its cable.
    b.tube('metal', '#4a4640', [(WEST + S.landing) / 2, high - 0.02, m], 0.04, 0.13, 0.15, no);
    b.tube('metal', '#a59f8e', [(WEST + (WEST + S.landing) / 2) / 2, high - 0.02, m], (S.landing - WEST) / 2, 0.011, 0.011, { touch: false, turn: [0, 0, Math.PI / 2], segments: 8 });
    b.tube('metal', '#a59f8e', [WEST + 0.035, high - 0.35, m], 0.66, 0.011, 0.011, { touch: false, segments: 8 });
    b.box('gloss', '#c9c2ae', [WEST + 0.02, high - 0.78, m - 0.045], [WEST + 0.06, high - 0.67, m + 0.045], { touch: false, round: 0.008 });
    b.mesh(new THREE.SphereGeometry(0.125, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), this.bulb, [(WEST + S.landing) / 2, high - 0.04, m]);
    if (ninth) { this.doorFrame('z', WEST + 0.02, DOORS.C); this.doorFrame('x', NORTH + 0.02, DOORS.B); }
    if (!ninth) { this.closedDoor('z', WEST + 0.02, DOORS.C, 0); this.closedDoor('x', NORTH + 0.02, DOORS.B, 1); }
    this.closedDoor('z', WEST + 0.02, DOORS.A, 2);
    // Pipes in the corner.
    for (const x of [0.07, 0.17]) b.tube('metal', '#7f7a6c', [WEST + x, high / 2, SOUTH - 0.07], high, 0.028, 0.028, { touch: false, segments: 10 });
  }

  /** The wall beside a flight. `from` is the height at the landing, `to` at the turn. */
  private slanted(z: number, side: 1 | -1, from: number, to: number): void {
    const band = (low0: number, low1: number, up0: number, up1: number, colour: Colour, out = 0) => {
      const g = new THREE.BufferGeometry(), x0 = S.landing, x1 = S.turn;
      const p = [[x0, low0], [x1, low1], [x1, up1], [x0, up0]], order = side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => [p[i]![0]!, p[i]![1]!, 0]), 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(order.flatMap(() => [0, 0, side]), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap((i) => [p[i]![0]!, p[i]![1]!]), 2));
      this.b.shape('wall', colour, g, [0, 0, z + out * side]);
    };
    // Down to the underside of the flight below, up to the flight above.
    const above = STOREY;
    band(from - 0.3, to - 0.3, from + DADO, to + DADO, GREEN);
    band(from + DADO, to + DADO, from + above, to + above, CREAM);
    band(from + DADO - 0.021, to + DADO - 0.021, from + DADO + 0.021, to + DADO + 0.021, LINE, 0.002);
    band(from - 0.3, to - 0.3, from + 0.13, to + 0.13, FOOT, 0.006);
  }

  private railing(ninth: boolean): void {
    const { b } = this, no = { touch: false } as const, HIGH = 0.94;
    const slope = (z: number, x0: number, y0: number, x1: number, y1: number) => {
      const long = Math.hypot(x1 - x0, y1 - y0), lean = Math.atan2(y1 - y0, x1 - x0), x = (x0 + x1) / 2, y = (y0 + y1) / 2 + HIGH;
      b.box('wood', HANDRAIL, [x - long / 2 - 0.03, y - 0.022, z - 0.027], [x + long / 2 + 0.03, y + 0.022, z + 0.027], { touch: false, round: 0.014, turn: [0, 0, lean] });
      b.box('metal', RAIL, [x - long / 2, y - HIGH + 0.12, z - 0.008], [x + long / 2, y - HIGH + 0.14, z + 0.008], { touch: false, turn: [0, 0, lean] });
      const n = Math.round(Math.abs(x1 - x0) / 0.14);
      for (let i = 0; i <= n; i++) { const t = i / n, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t; b.box('metal', RAIL, [px - 0.007, py + 0.1, z - 0.007], [px + 0.007, py + HIGH, z + 0.007], no); }
    };
    slope(WELL0 - 0.05, S.landing + 0.02, 0, S.turn, -HALF);
    slope(WELL1 + 0.05, S.turn, -HALF, S.landing + 0.02, -STOREY);
    const level = (x: number, z0: number, z1: number, y: number) => {
      b.box('wood', HANDRAIL, [x - 0.027, y + HIGH - 0.022, z0], [x + 0.027, y + HIGH + 0.022, z1], { touch: false, round: 0.014 });
      const n = Math.max(1, Math.round((z1 - z0) / 0.12));
      for (let i = 0; i <= n; i++) { const z = z0 + ((z1 - z0) * i) / n; b.box('metal', RAIL, [x - 0.007, y, z - 0.007], [x + 0.007, y + HIGH, z + 0.007], no); }
    };
    level(S.landing + 0.02, WELL0 - 0.05, ninth ? SOUTH - 0.04 : WELL1 + 0.05, 0);
    level(S.turn - 0.02, WELL0 - 0.05, WELL1 + 0.05, -HALF);
    // Posts at the corners, each with a brass ball.
    for (const [x, y] of [[S.landing + 0.02, 0], [S.turn - 0.02, -HALF]] as const) for (const z of [WELL0 - 0.05, WELL1 + 0.05]) {
      b.box('metal', RAIL, [x - 0.021, y, z - 0.021], [x + 0.021, y + HIGH + 0.05, z + 0.021], no);
      b.ball('metal', '#b08d4a', [x, y + HIGH + 0.085, z], [0.04, 0.04, 0.04]);
    }
  }

  /** Ribbed glass, one pane a little different from the next, with the dark of the houses behind its lower half. */
  private rib(): void {
    if (!DistrictPlace.canDraw) return;
    const random = seeded(5), N = 256, P = N / 4;
    this.frosted.emissiveMap = picture(N, N, (c) => {
      for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) for (let x = 0; x < P; x++) {
        // Each rib gathers the light in its middle.
        const f = 0.72 + 0.28 * Math.abs(Math.sin((x / P) * Math.PI * 9)) - random() * 0.06, g = c.createLinearGradient(0, k * P, 0, (k + 1) * P);
        const at = (y: number) => { const t = Math.min(1, Math.max(0, (y - 1.7) / 1.6)), v = 255 * f * (1 - 0.42 * t) * (0.94 + 0.06 * Math.sin(i * 5 + k * 3)); return `rgb(${v * (1 - 0.06 * t)} ${v} ${v})`; };
        g.addColorStop(0, at(k)); g.addColorStop(1, at(k + 1));
        c.fillStyle = g; c.fillRect(i * P + x, k * P, 1.5, P);
      }
    });
  }

  /** The moulded frame around a door. */
  private doorFrame(along: 'x' | 'z', face: number, [d0, d1]: readonly [number, number]): void {
    const { b } = this, top = DOOR_TOP;
    for (const [u0, u1, y0, y1, t, round] of [
      [d0 - 0.09, d0, 0, top + 0.09, 0.05, 0.008], [d1, d1 + 0.09, 0, top + 0.09, 0.05, 0.008], [d0, d1, top, top + 0.09, 0.05, 0.008],
      [d0 - 0.105, d0 - 0.075, 0, top + 0.105, 0.062, 0.006], [d1 + 0.075, d1 + 0.105, 0, top + 0.105, 0.062, 0.006], [d0 - 0.105, d1 + 0.105, top + 0.075, top + 0.105, 0.066, 0.006],
    ] as const) {
      if (along === 'x') b.box('gloss', '#b3aa91', [u0, y0, face], [u1, y1, face + t], { touch: false, round }); else b.box('gloss', '#b3aa91', [face, y0, u0], [face + t, y1, u1], { touch: false, round });
    }
  }

  /** Front door of somebody else: a moulded frame, four panels, a spyhole, a bell and a slot for letters. */
  private closedDoor(along: 'x' | 'z', face: number, [d0, d1]: readonly [number, number], i: number): void {
    const { b } = this, colour = DOOR_COLOURS[i]!, dark = '#1c1814', mid = (d0 + d1) / 2;
    const box = (u0: number, y0: number, t0: number, u1: number, y1: number, t1: number, material: 'wood' | 'matte' | 'gloss' | 'metal' | 'terrazzo', c: Colour, round = 0) =>
      (along === 'x' ? b.box(material, c, [u0, y0, face + t0], [u1, y1, face + t1], { touch: false, round, grain: 1 }) : b.box(material, c, [face + t0, y0, u0], [face + t1, y1, u1], { touch: false, round, grain: 1 }));
    this.doorFrame(along, face, [d0, d1]);
    // Dark joint around the leaf, then rails and stiles around sunken panels.
    box(d0, 0, 0, d1, DOOR_TOP, 0.004, 'matte', dark);
    const a0 = d0 + 0.006, a1 = d1 - 0.006, w = 0.105, top = DOOR_TOP - 0.006, rows = [[0.2, 0.84], [1.12, top - w]] as const;
    box(a0, 0.012, 0.004, a1, top, 0.014, 'wood', colour);
    for (const [u0, u1] of [[a0, a0 + w], [mid - 0.045, mid + 0.045], [a1 - w, a1]] as const) box(u0, 0.012, 0.014, u1, top, 0.032, 'wood', colour);
    for (const [y0, y1] of [[0.012, 0.2], [0.84, 1.12], [top - w, top]] as const) box(a0 + w, y0, 0.014, a1 - w, y1, 0.032, 'wood', colour);
    for (const [y0, y1] of rows) for (const [u0, u1] of [[a0 + w, mid - 0.045], [mid + 0.045, a1 - w]] as const) box(u0 + 0.035, y0 + 0.035, 0.014, u1 - 0.035, y1 - 0.035, 0.027, 'wood', colour, 0.008);
    box(d0 - 0.02, 0, 0, d1 + 0.02, 0.012, 0.07, 'terrazzo', FOOT);
    // Brass: plate and handle, slot, spyhole and a second lock.
    const brass = '#a8884a';
    box(a0 + 0.03, 0.9, 0.032, a0 + 0.075, 1.12, 0.039, 'metal', brass, 0.003);
    box(a0 + 0.045, 1.0, 0.039, a0 + 0.06, 1.016, 0.085, 'metal', brass);
    box(a0 + 0.045, 0.998, 0.072, a0 + 0.17, 1.018, 0.09, 'metal', brass, 0.006);
    box(mid - 0.14, 0.965, 0.032, mid + 0.14, 1.035, 0.04, 'metal', brass, 0.004); box(mid - 0.115, 0.985, 0.04, mid + 0.115, 1.015, 0.0415, 'matte', dark);
    box(mid - 0.013, 1.5, 0.032, mid + 0.013, 1.526, 0.042, 'metal', brass, 0.006); box(mid - 0.005, 1.508, 0.042, mid + 0.005, 1.518, 0.0428, 'matte', dark);
    box(a0 + 0.035, 1.24, 0.032, a0 + 0.075, 1.28, 0.042, 'metal', brass, 0.01);
    // The bell beside it.
    box(d0 - 0.2, 1.2, 0, d0 - 0.14, 1.29, 0.012, 'gloss', '#d9d2bd', 0.004); box(d0 - 0.18, 1.235, 0.012, d0 - 0.16, 1.255, 0.017, 'gloss', '#7a4434', 0.003);
  }

  /** Old cement tiles, with a border along the walls. */
  private tiles(x0: number, x1: number, z0: number, z1: number, y: number): void {
    if (!DistrictPlace.canDraw) return;
    this.tiled ??= (() => {
      const N = 512, cell = N / 4, map = picture(N, N, (c) => {
        c.fillStyle = '#b9ad93'; c.fillRect(0, 0, N, N);
        // Cream eight-sided tiles with small dark squares between them.
        const random = seeded(12);
        for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) {
          const v = 0.93 + random() * 0.1, x = i * cell, z = k * cell, q = cell * 0.27;
          c.fillStyle = `rgb(${186 * v} ${173 * v} ${146 * v})`;
          c.beginPath();
          for (const [px, pz] of [[q, 2], [cell - q, 2], [cell - 2, q], [cell - 2, cell - q], [cell - q, cell - 2], [q, cell - 2], [2, cell - q], [2, q]] as const) c.lineTo(x + px, z + pz);
          c.closePath(); c.fill();
        }
        for (let i = 0; i <= 4; i++) for (let k = 0; k <= 4; k++) {
          c.save(); c.translate(i * cell, k * cell); c.rotate(Math.PI / 4);
          const r = cell * 0.172; c.fillStyle = (i + k) % 2 ? '#7b3f31' : '#33423b'; c.fillRect(-r, -r, r * 2, r * 2); c.restore();
        }
        // Years of shoes.
        for (let i = 0; i < 900; i++) { const g = random() * 60; c.fillStyle = `rgb(${g} ${g * 0.9} ${g * 0.75} / ${random() * 0.1})`; c.beginPath(); c.arc(random() * N, random() * N, random() * 9, 0, 7); c.fill(); }
      });
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      return placeLit(new THREE.MeshStandardMaterial({ map, roughness: 0.42 }), this.light);
    })();
    const edge = 0.16, g = new THREE.PlaneGeometry(x1 - x0 - 2 * edge, z1 - z0 - 2 * edge), uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (x1 - x0 - 2 * edge)) / 0.72, (uv.getY(i) * (z1 - z0 - 2 * edge)) / 0.72);
    this.b.mesh(g, this.tiled, [(x0 + x1) / 2, y + 0.0025, (z0 + z1) / 2], [-Math.PI / 2, 0, 0]);
    // The border: a dark stripe between the stone and the tiles.
    const stripe = (a0: number, a1: number, c0: number, c1: number) => this.b.box('terrazzo', '#37443d', [a0, y - 0.002, c0], [a1, y + 0.003, c1], { touch: false });
    const [a, z] = [x1 - edge, z1 - edge], s = 0.035;
    stripe(x0 + edge - s, a + s, z0 + edge - s, z0 + edge); stripe(x0 + edge - s, a + s, z, z + s); stripe(x0 + edge - s, x0 + edge, z0 + edge, z); stripe(a, a + s, z0 + edge, z);
  }

  /** Cast iron below the window of a turn. */
  private radiator(y: number, z: number): void {
    const { b } = this, no = { touch: false } as const, x = EAST - 0.13, n = 13, step = 0.066, z0 = z - ((n - 1) * step) / 2;
    for (let i = 0; i < n; i++) b.box('gloss', '#c4bba3', [x - 0.055, y + 0.13, z0 + i * step - 0.026], [x + 0.055, y + 0.72, z0 + i * step + 0.026], { touch: false, round: 0.024 });
    for (const h of [0.2, 0.65]) b.tube('gloss', '#b7ae96', [x, y + h, z], n * step, 0.022, 0.022, { touch: false, turn: [Math.PI / 2, 0, 0], segments: 10 });
    for (const [px, h, to] of [[x, 0.2, 0], [x, 0.65, 0]] as const) b.tube('metal', '#9b937f', [px, y + h, z0 + n * step + 0.05 + to], 0.12, 0.012, 0.012, { touch: false, turn: [Math.PI / 2, 0, 0], segments: 8 });
    b.tube('metal', '#9b937f', [x, y + 0.33, z0 + n * step + 0.1], 0.66, 0.012, 0.012, { ...no, segments: 8 });
  }

  /** The room under the last flights is walled off, all the way up to the stairs. */
  private underStairs(y: number): void {
    const { b } = this, slope = (z: number, side: 1 | -1, up0: number, up1: number, colour: Colour, from = 0) => {
      const g = new THREE.BufferGeometry(), p = [[S.landing, y + Math.min(from, up0)], [S.turn, y + Math.min(from, up1)], [S.turn, y + up1], [S.landing, y + up0]], order = side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => [p[i]![0]!, p[i]![1]!, 0]), 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(order.flatMap(() => [0, 0, side]), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap((i) => [p[i]![0]!, p[i]![1]!]), 2));
      b.shape('wall', colour, g, [0, 0, z]);
    };
    slope(WELL0 + 0.004, 1, STOREY - 0.2, HALF - 0.2, CREAM); slope(WELL1 + 0.004, -1, 0.02, HALF - 0.1, CREAM);
    b.box('wall', CREAM, [S.turn, y, WELL0], [S.turn + 0.1, y + HALF - 0.15, WELL1], { touch: false });
  }

  /** What can be walked on and pointed at. */
  private walkable(floor: number): void {
    const { b } = this, y = floorHeight(floor), both = LAYER.walk | LAYER.touch;
    const at = ([x, h, z]: Vec3): Vec3 => [x + HOME[0], h + HOME[1], z + HOME[2]];
    b.physics.addBox(at([WEST, y - 0.2, NORTH]), at([S.landing, y, SOUTH]), both);
    b.physics.addBox(at([S.turn, y - HALF - 0.2, NORTH]), at([EAST, y - HALF, SOUTH]), both);
    b.physics.addRamp(at([S.landing, y, A]), at([S.turn + TREAD, y - HALF, A]), WIDE, both);
    b.physics.addRamp(at([S.turn, y - HALF, B]), at([S.landing - TREAD, y - STOREY, B]), WIDE, both);
    // The flat brings its own wall on the ninth floor.
    if (floor < FLOORS) b.solid([WEST - 0.2, y, NORTH], [WEST, y + STOREY, SOUTH]);
    else b.solid([WEST - 0.2, y, 5.98], [WEST, y + 3, SOUTH]);
    const north = floor === FLOORS ? [[WEST, DOORS.B[0]], [DOORS.B[1], S.landing]] : [[WEST, S.landing]];
    for (const [x0, x1] of north) b.solid([x0!, y, NORTH - 0.1], [x1!, y + STOREY, NORTH]);
  }

  /** Doors that answer, the number of the floor, and what people left behind. */
  private dress(floor: number): void {
    const { b } = this, y = floorHeight(floor);
    const knock = (flat: 'A' | 'B' | 'C', text: string, min: Vec3, max: Vec3) => {
      const thing = this.add(new Reply(`door-${floor}${flat.toLowerCase()}`, 'neighbourDoor', text));
      thing.title = en.flatDoor(`${floor}${flat}`);
      thing.at = [(min[0] + max[0]) / 2, y + 1, (min[2] + max[2]) / 2];
      b.owned({ thing }, () => { b.touch(min, max); });
    };
    const say = (i: number) => en.neighbourDoors[(floor * 3 + i) % en.neighbourDoors.length]!;
    if (floor < FLOORS) {
      const cloth = (SHUT_IN_FLOORS as readonly number[]).includes(floor);
      knock('C', cloth ? en.clothDoor : say(0), [WEST, y, DOORS.C[0]], [WEST + 0.07, y + DOOR_TOP, DOORS.C[1]]);
      knock('A', say(1), [WEST, y, DOORS.A[0]], [WEST + 0.07, y + DOOR_TOP, DOORS.A[1]]);
      knock('B', say(2), [DOORS.B[0], y, NORTH], [DOORS.B[1], y + DOOR_TOP, NORTH + 0.07]);
      if (cloth) this.rag([WEST + 0.09, y + 0.98, DOORS.C[0] + 0.14]);
    }
    // The front door of the player's flat hangs in this wall. Hands have to reach it from the landing, or nobody gets back in.
    const wall: [Vec3, Vec3][] = floor < FLOORS ? [[[WEST - 0.02, y, NORTH], [WEST + 0.02, y + 3, SOUTH]]]
      : [[[WEST - 0.02, y, NORTH], [WEST + 0.02, y + 3, DOORS.C[0]]], [[WEST - 0.02, y, DOORS.C[1]], [WEST + 0.02, y + 3, SOUTH]], [[WEST - 0.02, y + DOOR_TOP, DOORS.C[0]], [WEST + 0.02, y + 3, DOORS.C[1]]]];
    for (const [min, max] of wall) b.touch(min, max);
    this.board([WEST + 0.024, y + 1.72, 6.08], Math.PI / 2, 0.3, 0.3, (c, w, h) => { c.clearRect(0, 0, w, h); letters(c, String(floor), w / 2, h / 2, h * 0.95, 'rgb(62 74 66 / 0.85)'); }, { pixels: 128, clear: true });
    // Mats, not all of them straight.
    for (const [k, [x, z, along]] of ([[WEST + 0.33, (DOORS.C[0] + DOORS.C[1]) / 2, true], [WEST + 0.33, (DOORS.A[0] + DOORS.A[1]) / 2, true], [(DOORS.B[0] + DOORS.B[1]) / 2, NORTH + 0.33, false]] as const).entries()) {
      if ((floor * 5 + k) % 7 === 3) continue;
      const [w, d] = along ? [0.2, 0.34] : [0.34, 0.2], colour = MATS[(floor + k * 2) % MATS.length]!, turn: Vec3 = [0, (((floor * 7 + k * 3) % 5) - 2) * 0.03, 0];
      b.box('carpet', colour, [x - w, y + 0.002, z - d], [x + w, y + 0.018, z + d], { touch: false, round: 0.007, turn });
    }
    const left = (name: 'box' | 'trashbag' | 'crate' | 'boots' | 'suitcase' | 'plant-large' | 'wheelchair', at: Vec3, turn: number, scale = 1, solid = true) => {
      const p: Vec3 = [at[0], y + at[1], at[2]];
      if (name === 'box' || name === 'crate' || name === 'suitcase') this.luggage(`luggage-stairs-${floor}${name === 'box' && floor === 4 ? 'b' : ''}`, name, p, turn, scale); else b.model(name, p, turn, { scale });
      if (solid) b.solid(...b.boxOf(name, p, turn, scale));
    };
    if (floor === 9) left('plant-large', [10.92, 0, 6.08], 0.4, 0.7);
    if (floor === 8) { left('trashbag', [10.95, 0, 6.1], 0.5, 0.9); left('trashbag', [11.0, 0, 6.42], 2.1, 0.7, false); }
    if (floor === 7) left('crate', [10.9, 0, 5.95], 0.2);
    if (floor === 6) { left('box', [10.95, 0, 6.0], 0.3); left('boots', [12.2, 0, NORTH + 0.25], 0.8, 0.9, false); }
    if (floor === 5) left('wheelchair', [11.18, 0, 6.08], Math.PI / 2, 0.92);
    if (floor === 4) { left('suitcase', [11.0, 0, 6.08], 1.45); left('box', [11.42, 0, 6.1], 0.15, 0.7); }
    if (floor === 2) { left('trashbag', [10.92, 0, 6.05], 1.2); left('box', [11.4, 0, 6.05], 1.7, 0.75); }
  }

  /** A cloth on a handle: somebody is ill behind this door. */
  private rag([x, y, z]: Vec3): void {
    const g = new THREE.PlaneGeometry(0.16, 0.5, 10, 14), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 0.16, f = 0.5 - p.getY(i) / 0.5; p.setXYZ(i, p.getX(i) * (0.35 + 0.65 * f ** 0.6), p.getY(i), Math.sin(u * 14 + f * 2) * 0.018 * (0.4 + f)); }
    g.computeVertexNormals();
    this.b.shape('cloth', '#c9b9a2', g, [x, y - 0.22, z], [0, Math.PI / 2, 0]);
  }

  /** 9A next door, whose letterbox holds Teo's key. */
  private neighbours(): Letterbox {
    const { b } = this, [z0, z1] = DOORS.A;
    const door = this.add(new Reply('door-9a', 'neighbourDoor', en.clothDoor));
    door.title = en.flatDoor('9A');
    door.at = [WEST, 1, (z0 + z1) / 2];
    b.owned({ thing: door }, () => { b.touch([WEST, 0, z0], [WEST + 0.06, DOOR_TOP, z1]); });
    this.rag([WEST + 0.09, 0.98, z0 + 0.14]);
    const letterbox = this.add(new Letterbox('letterbox-9a'));
    letterbox.at = [WEST + 0.06, 1.01, (z0 + z1) / 2];
    b.owned({ thing: letterbox }, () => { b.touch([WEST, 0.9, (z0 + z1) / 2 - 0.2], [WEST + 0.08, 1.12, (z0 + z1) / 2 + 0.2]); });
    return letterbox;
  }

  /** What there is to do about Teo's flat: look for its key, or use it. Null for someone who does not know about it yet, or was inside. */
  get errand(): 'key' | 'door' | null { return this.letterbox.used ? null : this.letterbox.taken ? 'door' : this.teoDoor.tried ? 'key' : null; }

  /** Brass plates with the numbers of the flats, all in one drawing. */
  private plates(): void {
    if (!DistrictPlace.canDraw) return;
    const flats = Array.from({ length: FLOORS }, (_, i) => ['A', 'B', 'C'].map((flat) => ({ flat, floor: i + 1 }))).flat(), W = 0.17, H = 0.11, CELL = [96, 62] as const;
    const map = picture(CELL[0] * 3, CELL[1] * FLOORS, (c) => flats.forEach(({ flat, floor }, i) => {
      const x = (i % 3) * CELL[0], y = Math.floor(i / 3) * CELL[1];
      c.fillStyle = '#a8905a'; c.fillRect(x, y, ...CELL);
      c.strokeStyle = '#6a5730'; c.lineWidth = 3; c.strokeRect(x + 4, y + 4, CELL[0] - 8, CELL[1] - 8);
      letters(c, `${floor}${flat}`, x + CELL[0] / 2, y + CELL[1] / 2 + 2, 42, '#2b2318');
    }));
    const quads = flats.map(({ flat, floor }, i) => {
      const g = new THREE.PlaneGeometry(W, H), uv = g.getAttribute('uv'), y = floorHeight(floor) + 1.58;
      for (let k = 0; k < 4; k++) uv.setXY(k, ((i % 3) + uv.getX(k)) / 3, 1 - (Math.floor(i / 3) + 1 - uv.getY(k)) / FLOORS);
      return flat === 'B' ? g.translate(DOORS.B[0] - 0.2, y, NORTH + 0.028) : g.rotateY(Math.PI / 2).translate(WEST + 0.028, y, flat === 'A' ? DOORS.A[0] - 0.19 : DOORS.C[1] + 0.19);
    });
    this.b.mesh(mergeGeometries(quads), placeLit(new THREE.MeshStandardMaterial({ map, roughness: 0.42, metalness: 0.35 }), this.light), [0, 0, 0]);
  }

  /** Ceiling above the ninth floor. */
  private top(): void {
    const { b } = this, high = STOREY - 0.2;
    b.box('wall', CEILING, [WEST, high, NORTH], [EAST, high + 0.2, SOUTH], { touch: false });
    // The walls of a storey end below the next turn, and above the last one there is none. They stay inside the wall of 9B, whose rooms are on the other side.
    for (const [z0, z1, y0] of [[NORTH - 0.05, NORTH + 0.018, HALF - 0.3], [SOUTH - 0.018, SOUTH + 0.1, -0.1]] as const) b.box('wall', CREAM, [S.landing, y0, z0], [S.turn, high, z1], { touch: false });
    for (const [z0, z1] of [[NORTH - 0.05, NORTH + 0.02], [SOUTH - 0.02, SOUTH + 0.1]] as const) b.box('wall', CREAM, [S.turn, HALF - 0.2, z0], [EAST, high, z1], { touch: false });
    b.box('wall', CREAM, [EAST - 0.02, HALF - 0.2, NORTH], [EAST + 0.1, high, SOUTH], { touch: false });
    b.solid([S.landing - 0.03, 0, WELL1], [S.landing + 0.05, 1.05, SOUTH]);
  }

  private lobby(): void {
    const { b } = this, y = floorHeight(0), n = -0.25, high = STOREY - 0.2, no = { touch: false } as const;
    const at = (x: number, h: number, z: number): Vec3 => [x, y + h, z];
    b.box('terrazzo', '#8d8678', at(WEST, -0.1, n), at(EAST, 0, SOUTH), { touch: false, grain: 0 });
    b.physics.addBox([WEST + HOME[0], KERB - 0.3, n], [EAST + HOME[0], KERB, SOUTH], LAYER.walk | LAYER.touch);
    b.box('wall', CEILING, at(WEST, high, n), at(S.landing, high + 0.1, NORTH), no);
    this.tiles(WEST, S.landing, n + 0.1, SOUTH, y);
    this.underStairs(y);
    const wall = (min: Vec3, max: Vec3) => {
      const mid: Vec3 = [max[0], y + DADO, max[2]];
      b.box('wall', GREEN, min, mid); b.box('wall', CREAM, [min[0], y + DADO, min[2]], max);
      const wider = (y0: number, y1: number, by: number, material: 'wall' | 'terrazzo', colour: Colour) => b.box(material, colour, [min[0] - by, y + y0, min[2] - by], [max[0] + by, y + y1, max[2] + by], no);
      wider(0, 0.11, 0.014, 'terrazzo', FOOT); wider(DADO - 0.018, DADO + 0.018, 0.0015, 'wall', LINE);
      b.solid(min, max);
    };
    const [k0, k1] = KEEPER;
    wall(at(WEST - 0.1, 0, n), at(WEST + 0.01, high, k0)); wall(at(WEST - 0.1, 0, k1), at(WEST + 0.01, high, SOUTH));
    b.box('wall', CREAM, at(WEST - 0.1, DOOR_TOP, k0), at(WEST + 0.01, high, k1)); b.solid(at(WEST - 0.1, DOOR_TOP, k0), at(WEST + 0.01, high, k1));
    this.caretaker(y, high);
    // It goes on until the last flight, so that nobody looks behind the stairs.
    wall(at(S.landing - 0.004, 0, n), at(S.landing + 0.12, high, WELL1 - 0.02));
    // On both sides of the lift, and above it.
    wall(at(WEST, 0, SOUTH - 0.01), at(LIFT_GAP[0], high, SOUTH + 0.025)); wall(at(LIFT_GAP[1], 0, SOUTH - 0.01), at(S.landing + 0.02, high, SOUTH + 0.025));
    b.box('wall', CREAM, at(LIFT_GAP[0], DOOR_TOP, SOUTH - 0.01), at(LIFT_GAP[1], high, SOUTH + 0.025));
    // The house door, the panes above it, and the wall around them.
    const [d0, d1] = [11.1, 12.08], oak = '#5a2c1a', f0 = n - 0.03, f1 = n + 0.13;
    wall(at(WEST, 0, n), at(d0, high, n + 0.118)); wall(at(d1, 0, n), at(S.landing, high, n + 0.118));
    b.box('wall', CREAM, at(d0, HOUSE_TOP, n), at(d1, high, n + 0.118));
    b.solid(at(d0, DOOR_TOP, n), at(d1, high, n + 0.118));
    for (const x of [d0 - 0.046, d1 - 0.004]) b.box('wood', oak, at(x, 0, f0), at(x + 0.05, HOUSE_TOP + 0.05, f1), { grain: 1 });
    b.box('wood', oak, at(d0 + 0.004, DOOR_TOP - 0.004, f0), at(d1 - 0.004, DOOR_TOP + 0.07, f1), { touch: false, grain: 0, round: 0.006 });
    b.box('wood', oak, at(d0 + 0.004, HOUSE_TOP - 0.01, f0), at(d1 - 0.004, HOUSE_TOP + 0.05, f1), { touch: false, grain: 0 });
    this.fanlight(at((d0 + d1) / 2, DOOR_TOP + 0.07, n + 0.05), (d1 - d0) / 2 - 0.004, HOUSE_TOP - DOOR_TOP - 0.08);
    this.door('house-door', 'x', n + 0.05, d0, d1, ['stairs', 'street'], { floor: y, name: 'houseDoor', leaf: (a0, a1, top) => this.houseDoor(a0, a1, y, y + top, n + 0.05) });
    // Letterboxes, some of them forced open.
    for (let row = 0; row < 4; row++) for (let i = 0; i < 7; i++) {
      const z = 1.3 + i * 0.3, h = 0.75 + row * 0.24, open = (row * 7 + i) % 9 === 4;
      b.box('metal', open ? '#1f1d1b' : '#8d8a80', at(S.landing - 0.17, h, z), at(S.landing - (open ? 0.13 : 0), h + 0.225, z + 0.285), { round: 0.004, touch: false });
      if (open) b.box('metal', '#8d8a80', at(S.landing - 0.33, h + 0.004, z + 0.27), at(S.landing - 0.17, h + 0.22, z + 0.28), { touch: false, turn: [0, 0.3, 0] });
      else { b.box('metal', '#3a3835', at(S.landing - 0.174, h + 0.16, z + 0.05), at(S.landing - 0.17, h + 0.18, z + 0.23), no); b.box('cloth', '#dad4c4', at(S.landing - 0.176, h + 0.08, z + 0.09), at(S.landing - 0.17, h + 0.12, z + 0.2), no); }
    }
    b.touch(at(S.landing - 0.17, 0.75, 1.3), at(S.landing, 1.72, 3.4));
    b.solid(at(S.landing - 0.17, 0.75, 1.3), at(S.landing, 1.72, 3.4));
    for (const [x, z, turn] of [[12.2, 1.6, 0.4], [11.9, 2.2, 1.3], [12.1, 2.7, 2.2], [11.5, 1.2, 0.1], [11.75, 3.1, 2.7]] as const) b.box('cloth', '#d6cfbd', at(x - 0.055, 0.001, z - 0.11), at(x + 0.055, 0.004, z + 0.11), { touch: false, turn: [0, turn, 0] });
    this.paper('lobby-notice', 'notice', 'lobby', at(WEST + 0.016, 1.52, 1.9), [0, Math.PI / 2, 0.02], 0.3, 0.42, '#e8dfc6');
    this.board(at(WEST + 0.016, 1.55, 1.35), Math.PI / 2, 0.3, 0.42, (c, w, h) => {
      c.fillStyle = '#c9b23c'; c.fillRect(0, 0, w, h); c.fillStyle = '#26231f'; c.fillRect(0, 0, w, h * 0.2);
      letters(c, en.signs.stayIn[0]!, w / 2, h * 0.105, h * 0.1, '#c9b23c'); en.signs.stayIn.slice(1).forEach((line, i) => letters(c, line, w / 2, h * (0.36 + i * 0.15), h * 0.115, '#26231f', { fit: w * 0.88 })); weather(c, w, h, 0.6, 4);
    }, { pixels: 256 });
    b.model('trashbag', at(10.95, 0, 3.9), 0.8); b.model('trashbag', at(11.0, 0, 3.4), 2.4, { scale: 0.85 });
    b.solid(at(WEST, 0, 3.15), at(11.25, 0.5, 4.15));
    b.tube('metal', '#4a4640', at((WEST + S.landing) / 2, high - 0.02, 1.9), 0.04, 0.11, 0.13, no);
    b.mesh(new THREE.SphereGeometry(0.1, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), this.bulb, at((WEST + S.landing) / 2, high - 0.04, 1.9));
    this.light.uLampAt.value[1]!.set(HOME[0] + (WEST + S.landing) / 2, KERB + high - 0.2, 1.9);
  }

  /** In front of the vice, for whoever wants to work there. */
  readonly benchAt: [x: number, y: number, z: number] = [WEST - 2.6 + 0.32, 0, 1.2];

  /** The room of the caretaker beside the entrance: a workbench, a shelf, and a door without a key. */
  private caretaker(y: number, high: number): void {
    this.benchAt[1] = y;
    const { b } = this, [k0, k1] = KEEPER, [x0, x1, z0, z1] = [WEST - 2.6, WEST - 0.1, 0.05, 3.15], at = (x: number, h: number, z: number): Vec3 => [x, y + h, z], no = { touch: false } as const, grey = '#a8a290';
    b.box('concrete', '#857f74', at(x0 - 0.1, -0.1, z0 - 0.1), at(x1, 0.0005, z1 + 0.1), { grain: 0 }); b.solid(at(x0 - 0.1, -0.3, z0 - 0.1), at(x1, 0, z1 + 0.1));
    b.box('wall', '#8f8a7c', at(x0 - 0.1, high, z0 - 0.1), at(x1 + 0.1, high + 0.1, z1 + 0.1), no);
    for (const [min, max] of [[at(x0 - 0.1, 0, z0 - 0.1), at(x0, high, z1 + 0.1)], [at(x0, 0, z0 - 0.1), at(x1, high, z0)], [at(x0, 0, z1), at(x1, high, z1 + 0.1)]] as [Vec3, Vec3][]) { b.box('wall', grey, min, max); b.solid(min, max); }
    // The inside of the lobby wall.
    b.box('wall', grey, at(x1 - 0.008, 0, z0), at(x1 - 0.002, high, k0), no); b.box('wall', grey, at(x1 - 0.008, 0, k1), at(x1 - 0.002, high, z1), no); b.box('wall', grey, at(x1 - 0.008, DOOR_TOP, k0), at(x1 - 0.002, high, k1), no);
    for (const z of [k0 - 0.05, k1 - 0.006]) b.box('wood', '#4b3324', at(WEST - 0.115, 0, z), at(WEST + 0.026, DOOR_TOP + 0.05, z + 0.056), { ...no, grain: 1 });
    b.box('wood', '#4b3324', at(WEST - 0.115, DOOR_TOP - 0.006, k0), at(WEST + 0.026, DOOR_TOP + 0.05, k1), { ...no, grain: 0 });
    const door = this.door('caretaker-door', 'z', WEST - 0.045, k0, k1, ['stairs', 'stairs'], { floor: y, name: 'storeDoor', colour: '#5b4a38', material: 'wood', into: -1, make: barred(en.keeperLocked) });
    door.title = en.keeperDoor;
    // A workbench with a vice along the far wall, and a shelf above it. All of it can be packed up.
    const bench = this.add(new Workbench('lobby-store-1', 'workbench')), marks = b.footprints.length;
    bench.at = at(x0 + 0.3, 0.9, 1.2);
    let shape!: THREE.Group;
    const boxes = b.physics.gather(() => {
      shape = b.detached(() => standingHeavy(b));
      b.solid(at(x0 + 0.02, 0, 0.3), at(x0 + 0.62, 0.9, 2.1));
      this.storage(bench, 7, 3, [
        { corner: [x0 + 0.1, y + 0.9, 1.95], across: [0, -1.15], forward: [0.4, 0], clear: 0.5, part: null }, { corner: [x0 + 0.1, y + 0.226, 1.95], across: [0, -1.5], forward: [0.42, 0], clear: 0.5, part: null }]);
    });
    // No shadow is painted on the floor, because it would stay there.
    b.footprints.length = marks;
    b.root.add(shape);
    // Its front is towards the door, and its length along the wall.
    bench.stands = { at: at(x0 + 0.32, 0, 1.2), turn: Math.PI / 2 };
    shape.position.set(...bench.stands.at);
    shape.rotation.y = bench.stands.turn;
    bench.show = (visible) => { shape.visible = visible && !bench.gone; this.disturb(bench.at); };
    bench.folding = () => { const pieces = new HeavyBench((build) => b.detached(() => build(b))); b.root.add(pieces.root); return pieces; };
    bench.clear = () => { shape.visible = false; for (const box of boxes) b.physics.removeBox(box); this.disturb(bench.at); };
    b.box('wood', '#7d6143', at(x0 + 0.01, 1.52, 0.3), at(x0 + 0.27, 1.55, 2.1), { grain: 0 });
    for (const [z, h, r, colour] of [[0.45, 0.16, 0.06, '#8a3b2a'], [0.62, 0.13, 0.05, '#4d6b58'], [0.95, 0.19, 0.055, '#b0a58c'], [1.55, 0.14, 0.065, '#37556b'], [1.82, 0.17, 0.05, '#8f8a7c']] as const) b.tube('gloss', colour, at(x0 + 0.13, 1.55 + h / 2, z), h, r, r, { ...no, segments: 20 });
    // Outlines of tools on a board. Most of the tools are gone.
    b.box('wood', '#9a8159', at(x0 + 0.002, 0.98, 0.4), at(x0 + 0.014, 1.46, 2.0), { ...no, grain: 0 });
    for (const [z, h] of [[0.6, 0.22], [0.85, 0.3], [1.15, 0.18], [1.45, 0.26], [1.75, 0.2]] as const) { b.box('matte', '#3d3226', at(x0 + 0.014, 1.1, z), at(x0 + 0.016, 1.1 + h, z + 0.022), no); b.box('matte', '#3d3226', at(x0 + 0.014, 1.1 + h, z - 0.04), at(x0 + 0.016, 1.13 + h, z + 0.06), no); }
    b.model('box', at(x0 + 0.45, 0, 2.72), 0.3); b.solid(...b.boxOf('box', at(x0 + 0.45, 0, 2.72), 0.3));
    b.tube('metal', '#4a4640', at((x0 + x1) / 2, high - 0.02, 1.6), 0.04, 0.09, 0.1, no);
    b.mesh(new THREE.SphereGeometry(0.075, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), this.bulb, at((x0 + x1) / 2, high - 0.04, 1.6));
  }

  /** Panes in iron rays above the house door, with its number in gold. */
  private fanlight([x, y, z]: Vec3, half: number, high: number): void {
    const { b } = this, no = { touch: false } as const, iron = '#1b1a19';
    b.box('glass', '#c9dad6', [x - half, y, z - 0.004], [x + half, y + high, z + 0.004], no);
    for (let i = 1; i < 8; i++) {
      const t = (i / 8) * Math.PI, c = Math.cos(t), s = Math.sin(t), r0 = 0.15, r1 = Math.min(half / Math.max(0.01, Math.abs(c)), high / Math.max(0.01, s)), m = (r0 + r1) / 2;
      b.box('metal', iron, [x + c * m - (r1 - r0) / 2, y + s * m - 0.006, z - 0.012], [x + c * m + (r1 - r0) / 2, y + s * m + 0.006, z + 0.012], { touch: false, turn: [0, 0, t] });
    }
    for (const [r, t] of [[0.15, 0.009], [0.29, 0.007]] as const) b.shape('metal', iron, new THREE.TorusGeometry(r, t, 8, 36, Math.PI), [x, y, z]);
  }

  /** Varnished oak with a tall pane behind wrought iron, raised panels, and a lot of brass. */
  private houseDoor(a0: number, a1: number, y0: number, y1: number, z: number): void {
    const { b } = this, oak = '#5a2c1a', dark = '#43200f', brass = '#c39a4b', iron = '#1b1a19', w = 0.125, m = (a0 + a1) / 2, g0 = y0 + 0.86, g1 = y1 - w, half = 0.024;
    const box = (material: 'wood' | 'metal' | 'glass', c: Colour, u0: number, v0: number, u1: number, v1: number, d0: number, d1: number, round = 0, grain: 0 | 1 = 1) => b.box(material, c, [u0, v0, z + d0], [u1, v1, z + d1], { round, grain });
    box('wood', oak, a0, y0 + 0.008, a0 + w, y1, -half, half, 0.004); box('wood', oak, a1 - w, y0 + 0.008, a1, y1, -half, half, 0.004);
    for (const [p, q] of [[y0 + 0.008, y0 + 0.25], [g0 - 0.12, g0], [g1, y1]] as const) box('wood', oak, a0 + w, p, a1 - w, q, -half, half, 0.004, 0);
    box('wood', dark, a0 + w, y0 + 0.25, a1 - w, g0 - 0.12, -0.009, 0.009);
    box('glass', '#c9dad6', a0 + w, g0, a1 - w, g1, -0.004, 0.004);
    for (const s of [-1, 1] as const) {
      const face = (d0: number, d1: number): [number, number] => (s > 0 ? [d0, d1] : [-d1, -d0]);
      // Two raised panels below, and mouldings around everything sunken.
      for (const [u0, u1] of [[a0 + w + 0.02, m - 0.012], [m + 0.012, a1 - w - 0.02]] as const) box('wood', oak, u0, y0 + 0.28, u1, g0 - 0.15, ...face(0.009, 0.02), 0.009);
      for (const [u0, v0, u1, v1] of [[a0 + w, g0, a0 + w + 0.018, g1], [a1 - w - 0.018, g0, a1 - w, g1], [a0 + w + 0.018, g0, a1 - w - 0.018, g0 + 0.018], [a0 + w + 0.018, g1 - 0.018, a1 - w - 0.018, g1]] as const) box('metal', brass, u0, v0, u1, v1, ...face(0.004, 0.02), 0.004);
      box('metal', brass, a0 + 0.02, y0 + 0.03, a1 - 0.02, y0 + 0.19, ...face(half, half + 0.003), 0.001);
      // A long handle to pull, on two feet, and a lock with a rose.
      const hx = a0 + 0.062, d = (half + 0.055) * s;
      b.tube('metal', brass, [hx, y0 + 1.12, z + d], 0.62, 0.0135, 0.0135, { touch: false, segments: 14 });
      for (const h of [0.86, 1.38]) { b.tube('metal', brass, [hx, y0 + h, z + (half + 0.028) * s], 0.055, 0.009, 0.013, { touch: false, turn: [Math.PI / 2, 0, 0], segments: 12 }); b.ball('metal', brass, [hx, y0 + h, z + d], [0.021, 0.021, 0.021]); }
      for (const h of [0.8, 1.44]) b.ball('metal', brass, [hx, y0 + h, z + d], [0.017, 0.024, 0.017]);
      b.tube('metal', brass, [hx, y0 + 0.68, z + (half + 0.003) * s], 0.006, 0.026, 0.026, { touch: false, turn: [Math.PI / 2, 0, 0], segments: 18 });
    }
    // The iron stands in the middle of the pane, seen from both sides.
    const ring = (x: number, y: number, r: number, t = 0.0065, arc = Math.PI * 2, turn = 0) => b.shape('metal', iron, new THREE.TorusGeometry(r, t, 7, 26, arc), [x, y, z], [0, 0, turn]);
    const wide = a1 - a0 - 2 * w, gm = (g0 + g1) / 2;
    for (let i = 1; i < 4; i++) box('metal', iron, a0 + w + (wide * i) / 4 - 0.006, g0, a0 + w + (wide * i) / 4 + 0.006, g1, -0.01, 0.01);
    ring(m, gm, 0.17, 0.009); ring(m, gm, 0.115); b.ball('metal', brass, [m, gm, z], [0.034, 0.034, 0.02]);
    for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; ring(m + Math.cos(t) * 0.072, gm + Math.sin(t) * 0.072, 0.033, 0.005); }
    for (const v of [-1, 1]) for (const u of [-1, 1]) {
      ring(m + u * wide * 0.25, gm + v * 0.33, 0.075, 0.0065, Math.PI * 1.6, u * v > 0 ? 0 : Math.PI); ring(m + u * wide * 0.25, gm + v * 0.33 + v * 0.03, 0.034, 0.0055);
      b.ball('metal', brass, [m + u * wide * 0.25, gm + v * 0.24, z], [0.016, 0.016, 0.014]);
    }
  }

  override cutPower(): void { super.cutPower(); this.lift.cutPower(); }

  override relight(day: DayLight): void {
    super.relight(day);
    const sky = skyLight(day);
    this.light.uRoom.value.set(0.035, 0.04, 0.05).addScaledVector(sky, 0.2);
    if (this.power) this.light.uRoom.value.add(new THREE.Vector3(0.3, 0.24, 0.17));
    shineIn(this.light, 0, sky, 0.55);
    this.frosted.emissive.setRGB(sky.x, sky.y, sky.z);
    this.frosted.emissiveIntensity = 0.9;
    for (const i of [0, 1]) this.light.uLampLight.value[i]!.set(2.6, 1.95, 1.25).multiplyScalar(this.power ? 1 : 0);
    this.light.uLampLight.value[2]!.set(1.5, 1.3, 1.02).multiplyScalar(this.lift.lit);
    this.light.bounce!.shine([throughOpening(sky, 0.55), ...this.light.uLampLight.value.slice(0, 2)]);
  }

  /** The nearest place on a level floor, for someone who fell on the stairs. */
  levelNear([x, y, z]: Vec3): Vec3 {
    if (y < floorHeight(0) + 0.3) return [x, floorHeight(0), z];
    const k = Math.round((y - floorHeight(0)) / HALF);
    return k % 2 ? [15.9, floorHeight(0) + k * HALF, 6.1] : [11.6, floorHeight(0) + k * HALF, 6.0];
  }
}
export const TEO_DOOR = DOORS.B;
