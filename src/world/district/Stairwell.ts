import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { en } from '../../i18n/en';
import { LAYER, type Vec3 } from '../../physics/Physics';
import type { DayLight } from '../dayLight';
import type { Colour } from '../apartment/Builder';
import { Letterbox, Locked, Reply } from '../apartment/interactables';
import { DOOR_TOP } from '../apartment/Site';
import { FLOORS, HOME, KERB, STAIRS as S, STOREY, TEO } from './layout';
import { picture } from '../apartment/textures';
import { createPlaceLight, placeLit, setOpening, shineIn, skyLight } from './light';
import { DistrictPlace, letters, weather, type PlaceParts } from './Place';

const HALF = STOREY / 2, STEPS = 10, TREAD = (S.turn - S.landing) / (STEPS - 1), RISE = HALF / STEPS;
const CREAM = '#c9c1a9', GREEN = '#6f877a', DADO = 1.25, RAIL = '#2d2a27';
const [WEST, EAST] = S.x, [NORTH, SOUTH] = S.z, [WELL0, WELL1] = S.well;
/** Middle of both flights: the first goes down from a landing, the second arrives at the next. */
const A = (NORTH + WELL0) / 2, B = (WELL1 + SOUTH) / 2, WIDE = WELL0 - NORTH;
/** Doors on every landing: flats C and A on the west wall, B on the north wall. */
const DOORS = { C: [4.62, 5.54], A: [6.62, 7.5], B: [11.2, 12.1] } as const;
const DOOR_COLOURS = ['#5d4636', '#4a5148', '#6b3f33', '#54483a', '#3f4a55'];

/** Height of a floor in apartment coordinates. The flat is on floor 9, the street door on floor 0. */
export const floorHeight = (floor: number): number => (floor - FLOORS) * STOREY;

/** Doors with a cloth on the handle: someone is ill behind them. In apartment coordinates. */
export const SHUT_IN_FLOORS = [7, 3] as const;
export const SHUT_IN_DOORS: readonly Vec3[] = [...SHUT_IN_FLOORS.map((floor): Vec3 => [WEST, floorHeight(floor) + 1.3, (DOORS.C[0] + DOORS.C[1]) / 2]), [WEST, floorHeight(FLOORS) + 1.3, (DOORS.A[0] + DOORS.A[1]) / 2]];

/** The house around the flat: nine floors of stairs, and the lobby with the door to the street. */
export class Stairwell extends DistrictPlace {
  readonly letterbox: Letterbox;
  private readonly teoDoor: Locked;
  private readonly bulb = this.shining('#ffd9a4', 3);
  private readonly frosted = this.shining('#dfe8ea', 0);

  constructor(parts: PlaceParts) {
    super(parts, createPlaceLight([HOME[0] + WEST, KERB, NORTH], [HOME[0] + EAST, HOME[1] + 3, SOUTH], { repeat: STOREY }), HOME);
    const { b } = this;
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
      [[S.landing, low, NORTH - 0.2], [EAST, high, NORTH]], [[WEST, low, SOUTH], [EAST, high, SOUTH + 0.2]], [[EAST, low, NORTH], [EAST + 0.2, high, SOUTH]],
      [[S.landing, low, WELL0], [S.turn, high, WELL1]],
    ] as [Vec3, Vec3][]) b.solid(min, max);
    b.footprints.length = 0;
    this.letterbox = this.neighbours();
    // Teo's door hangs here, so that the lamp on the landing shines on it.
    this.teoDoor = this.door('teo-door', 'x', TEO.z[1] + 0.05, DOORS.B[0], DOORS.B[1], ['stairs', 'teo'], {
      colour: '#7d8a7a', material: 'wood', name: 'neighbourDoor', make: (...all) => new Locked(() => this.letterbox.taken, en.teoLocked, ...all),
    }) as Locked;
    this.teoDoor.title = en.flatDoor('9B');
    this.teoDoor.unlocked = () => { this.letterbox.used = true; };
    this.plates();
    this.settle([0, 0, 1, 1], 1);
    setOpening(this.light, 0, [HOME[0] + EAST, HOME[1] - HALF + 1.55, (NORTH + SOUTH) / 2], [0, 0.6, 0.55], [-1, 0, 0]);
    this.light.uLampAt.value[0]!.set(HOME[0] + (WEST + S.landing) / 2, HOME[1] + 2.75, (NORTH + SOUTH) / 2);
  }

  /** What one storey looks like, with its landing at height 0 and the stairs going down from it. */
  private floor(ninth: boolean): void {
    const { b } = this, no = { touch: false } as const;
    const slab = (min: Vec3, max: Vec3) => { b.box('terrazzo', '#8d8678', min, max, { touch: false, grain: 0 }); };
    slab([WEST, -0.2, NORTH], [S.landing, 0, SOUTH]);
    slab([S.turn, -HALF - 0.2, NORTH], [EAST, -HALF, SOUTH]);
    // Two flights. Every step has a worn dark edge.
    for (let i = 1; i < STEPS; i++) for (const down of [true, false]) {
      const y = down ? -i * RISE : -HALF - i * RISE;
      const x0 = down ? S.landing + (i - 1) * TREAD : S.turn - i * TREAD, z = down ? NORTH : WELL1;
      b.box('terrazzo', '#978f80', [x0, y - RISE - 0.1, z], [x0 + TREAD, y, z + WIDE], no);
      const edge = down ? x0 + TREAD : x0;
      b.box('matte', '#3b3733', [edge - 0.022, y, z + 0.02], [edge + 0.022, y + 0.002, z + WIDE - 0.02], no);
    }
    // Undersides of the flights.
    for (const [from, to, z] of [[S.landing, S.turn, NORTH], [S.turn, S.landing, WELL1]] as const) {
      const long = Math.hypot(S.turn - S.landing, HALF), lean = Math.atan2(-HALF, to - from), top = z === NORTH ? 0 : -HALF;
      b.box('concrete', '#a9a292', [(from + to) / 2 - long / 2, top - HALF / 2 - 0.36, z], [(from + to) / 2 + long / 2, top - HALF / 2 - 0.26, z + WIDE],
        { touch: false, turn: [0, 0, lean > -Math.PI / 2 ? lean : lean + Math.PI] });
    }
    // Walls, green below and cream above. The green follows the stairs.
    const wall = (along: 'x' | 'z', at: number, from: number, to: number, y0: number, y1: number, side: 1 | -1, colour: Colour) => {
      if (to - from < 0.005 || y1 - y0 < 0.005) return;
      const t0 = Math.min(at, at + 0.02 * side), t1 = Math.max(at, at + 0.02 * side);
      if (along === 'x') b.box('concrete', colour, [from, y0, t0], [to, y1, t1], no); else b.box('concrete', colour, [t0, y0, from], [t1, y1, to], no);
    };
    const flat = (along: 'x' | 'z', at: number, from: number, to: number, floor: number, high: number, side: 1 | -1, doors: readonly (readonly [number, number])[] = []) => {
      let last = from;
      for (const [d0, d1] of [...doors, [to, to] as const]) {
        wall(along, at, last, d0, floor, floor + DADO, side, GREEN);
        wall(along, at, last, d0, floor + DADO, floor + high, side, CREAM);
        if (d1 > d0) wall(along, at, d0, d1, floor + DOOR_TOP, floor + high, side, CREAM);
        last = d1;
      }
    };
    const high = STOREY - 0.2;
    flat('z', WEST, NORTH, SOUTH, 0, high, 1, ninth ? [DOORS.C] : []);
    flat('x', NORTH, WEST, S.landing, 0, high, 1, ninth ? [DOORS.B] : []);
    flat('x', SOUTH, WEST, S.landing, 0, high, -1);
    for (const [z, side] of [[NORTH, 1], [SOUTH, -1]] as const) flat('x', z, S.turn, EAST, -HALF, high, side);
    flat('z', EAST, NORTH, SOUTH, -HALF, high, -1, []);
    for (const [z, side, from, to] of [[NORTH + 0.001, 1, 0, -HALF], [SOUTH - 0.001, -1, -STOREY, -HALF]] as const) this.slanted(z, side, from, to);
    // A window of thick glass above each turn.
    const m = (NORTH + SOUTH) / 2, y0 = -HALF + 0.95, y1 = y0 + 1.2;
    b.mesh(new THREE.PlaneGeometry(1.1, 1.2), this.frosted, [EAST - 0.024, (y0 + y1) / 2, m], [0, -Math.PI / 2, 0]);
    for (let i = 0; i <= 5; i++) { const z = m - 0.55 + i * 0.22; b.box('matte', '#8d8775', [EAST - 0.036, y0, z - 0.008], [EAST - 0.02, y1, z + 0.008], no); }
    for (let i = 0; i <= 5; i++) { const y = y0 + i * 0.24; b.box('matte', '#8d8775', [EAST - 0.035, y - 0.008, m - 0.55], [EAST - 0.02, y + 0.008, m + 0.55], no); }
    b.box('terrazzo', '#8d8678', [EAST - 0.14, y0 - 0.05, m - 0.65], [EAST, y0 - 0.01, m + 0.65], no);
    this.railing(ninth);
    // Lamp on the ceiling.
    b.tube('metal', '#4a4640', [(WEST + S.landing) / 2, high - 0.02, m], 0.04, 0.11, 0.13, no);
    b.mesh(new THREE.SphereGeometry(0.1, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), this.bulb, [(WEST + S.landing) / 2, high - 0.04, m]);
    // The lift, stopped for good.
    const [l0, l1] = [10.95, 12.05];
    b.box('metal', '#77756d', [l0 - 0.09, 0, SOUTH - 0.05], [l1 + 0.09, 2.2, SOUTH - 0.02], no);
    for (const x of [l0, (l0 + l1) / 2 + 0.004]) b.box('metal', '#9a988f', [x, 0.01, SOUTH - 0.062], [x + (l1 - l0) / 2 - 0.004, 2.1, SOUTH - 0.05], { touch: false, grain: 1 });
    b.box('metal', '#b9b5a8', [l1 + 0.17, 1.02, SOUTH - 0.035], [l1 + 0.27, 1.2, SOUTH - 0.02], { touch: false, round: 0.004 });
    b.tube('gloss', '#5d2b26', [l1 + 0.22, 1.12, SOUTH - 0.037], 0.01, 0.018, 0.018, { touch: false, turn: [Math.PI / 2, 0, 0] });
    if (!ninth) { this.closedDoor('z', WEST + 0.02, DOORS.C, 0); this.closedDoor('x', NORTH + 0.02, DOORS.B, 1); }
    this.closedDoor('z', WEST + 0.02, DOORS.A, 2);
    // Pipes in the corner.
    for (const x of [0.07, 0.17]) b.tube('metal', '#7f7a6c', [WEST + x, high / 2, SOUTH - 0.07], high, 0.028, 0.028, { touch: false, segments: 10 });
  }

  /** The wall beside a flight. `from` is the height at the landing, `to` at the turn. */
  private slanted(z: number, side: 1 | -1, from: number, to: number): void {
    const band = (low0: number, low1: number, up0: number, up1: number, colour: Colour) => {
      const g = new THREE.BufferGeometry(), x0 = S.landing, x1 = S.turn;
      const p = [[x0, low0], [x1, low1], [x1, up1], [x0, up0]], order = side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => [p[i]![0]!, p[i]![1]!, 0]), 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(order.flatMap(() => [0, 0, side]), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap((i) => [p[i]![0]!, p[i]![1]!]), 2));
      this.b.shape('concrete', colour, g, [0, 0, z]);
    };
    // Down to the underside of the flight below, up to the flight above.
    const above = STOREY;
    band(from - 0.3, to - 0.3, from + DADO, to + DADO, GREEN);
    band(from + DADO, to + DADO, from + above, to + above, CREAM);
  }

  private railing(ninth: boolean): void {
    const { b } = this, no = { touch: false } as const, HIGH = 0.94;
    const slope = (z: number, x0: number, y0: number, x1: number, y1: number) => {
      const long = Math.hypot(x1 - x0, y1 - y0), lean = Math.atan2(y1 - y0, x1 - x0), x = (x0 + x1) / 2, y = (y0 + y1) / 2 + HIGH;
      b.box('wood', '#5b3f2c', [x - long / 2 - 0.03, y - 0.022, z - 0.027], [x + long / 2 + 0.03, y + 0.022, z + 0.027], { touch: false, round: 0.014, turn: [0, 0, lean] });
      b.box('metal', RAIL, [x - long / 2, y - HIGH + 0.12, z - 0.008], [x + long / 2, y - HIGH + 0.14, z + 0.008], { touch: false, turn: [0, 0, lean] });
      const n = Math.round(Math.abs(x1 - x0) / 0.14);
      for (let i = 0; i <= n; i++) { const t = i / n, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t; b.box('metal', RAIL, [px - 0.007, py + 0.1, z - 0.007], [px + 0.007, py + HIGH, z + 0.007], no); }
    };
    slope(WELL0 - 0.05, S.landing + 0.02, 0, S.turn, -HALF);
    slope(WELL1 + 0.05, S.turn, -HALF, S.landing + 0.02, -STOREY);
    const level = (x: number, z0: number, z1: number, y: number) => {
      b.box('wood', '#5b3f2c', [x - 0.027, y + HIGH - 0.022, z0], [x + 0.027, y + HIGH + 0.022, z1], { touch: false, round: 0.014 });
      const n = Math.max(1, Math.round((z1 - z0) / 0.12));
      for (let i = 0; i <= n; i++) { const z = z0 + ((z1 - z0) * i) / n; b.box('metal', RAIL, [x - 0.007, y, z - 0.007], [x + 0.007, y + HIGH, z + 0.007], no); }
    };
    level(S.landing + 0.02, WELL0 - 0.05, ninth ? SOUTH - 0.04 : WELL1 + 0.05, 0);
    level(S.turn - 0.02, WELL0 - 0.05, WELL1 + 0.05, -HALF);
  }

  /** Front door of somebody else. */
  private closedDoor(along: 'x' | 'z', face: number, [d0, d1]: readonly [number, number], i: number): void {
    const { b } = this, colour = DOOR_COLOURS[i]!;
    const box = (u0: number, y0: number, t0: number, u1: number, y1: number, t1: number, material: 'wood' | 'matte' | 'metal', c: Colour, round = 0.004) =>
      (along === 'x' ? b.box(material, c, [u0, y0, face + t0], [u1, y1, face + t1], { touch: false, round }) : b.box(material, c, [face + t0, y0, u0], [face + t1, y1, u1], { touch: false, round }));
    box(d0 - 0.07, 0, 0, d1 + 0.07, DOOR_TOP + 0.07, 0.02, 'matte', '#8f8975');
    box(d0, 0.01, 0.02, d1, DOOR_TOP, 0.032, 'wood', colour);
    for (const [y0, y1] of [[0.16, 0.86], [1.12, 1.88]] as const) box(d0 + 0.12, y0, 0.032, d1 - 0.12, y1, 0.044, 'wood', colour);
    box(d0 + 0.06, 0.94, 0.032, d0 + 0.11, 1.12, 0.045, 'metal', '#a19a8c');
    box(d0 + 0.07, 1.01, 0.045, d0 + 0.19, 1.028, 0.075, 'metal', '#a19a8c');
    box((d0 + d1) / 2 - 0.13, 0.98, 0.032, (d0 + d1) / 2 + 0.13, 1.04, 0.042, 'metal', '#a08d58');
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
    const lift = this.add(new Reply(`lift-${floor}`, 'lift', en.lift));
    lift.at = [11.5, y + 1.1, SOUTH];
    b.owned({ thing: lift }, () => { b.touch([10.9, y, SOUTH - 0.06], [12.35, y + 2.2, SOUTH]); });
    b.touch([WEST - 0.02, y, NORTH], [WEST + 0.02, y + 3, SOUTH]);
    this.board([WEST + 0.024, y + 1.72, 6.08], Math.PI / 2, 0.3, 0.3, (c, w, h) => { c.clearRect(0, 0, w, h); letters(c, String(floor), w / 2, h / 2, h * 0.95, 'rgb(62 74 66 / 0.85)'); }, { pixels: 128, clear: true });
    const left = (name: 'box' | 'trashbag' | 'crate' | 'boots' | 'suitcase' | 'plant-large' | 'wheelchair', at: Vec3, turn: number, scale = 1, solid = true) => {
      const p: Vec3 = [at[0], y + at[1], at[2]];
      b.model(name, p, turn, { scale });
      if (solid) b.solid(...b.boxOf(name, p, turn, scale));
    };
    if (floor === 9) left('plant-large', [10.92, 0, 6.08], 0.4, 0.7);
    if (floor === 8) { left('trashbag', [10.95, 0, 6.1], 0.5, 0.9); left('trashbag', [11.0, 0, 6.42], 2.1, 0.7, false); }
    if (floor === 7) left('crate', [10.9, 0, 5.95], 0.2);
    if (floor === 6) { left('box', [10.95, 0, 6.0], 0.3); left('boots', [12.2, 0, NORTH + 0.25], 0.8, 0.9, false); }
    if (floor === 5) left('wheelchair', [11.18, 0, 6.08], Math.PI / 2, 0.92);
    if (floor === 4) { left('suitcase', [11.0, 0, 6.08], 1.45); left('box', [11.3, 0, SOUTH - 0.36], 0.15, 0.85); }
    if (floor === 2) { left('trashbag', [10.92, 0, 6.05], 1.2); left('box', [11.4, 0, SOUTH - 0.34], 1.7, 0.9); }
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
    b.box('concrete', '#b9b3a2', [WEST, high, NORTH], [EAST, high + 0.2, SOUTH], { touch: false });
    // The walls of a storey end below the next turn, and above the last one there is none.
    for (const [z0, z1, y0] of [[NORTH - 0.1, NORTH - 0.004, HALF - 0.3], [SOUTH + 0.004, SOUTH + 0.1, -0.1]] as const) b.box('concrete', CREAM, [S.landing, y0, z0], [S.turn, high, z1], { touch: false });
    for (const [z0, z1] of [[NORTH - 0.1, NORTH + 0.02], [SOUTH - 0.02, SOUTH + 0.1]] as const) b.box('concrete', CREAM, [S.turn, HALF - 0.2, z0], [EAST, high, z1], { touch: false });
    b.box('concrete', CREAM, [EAST - 0.02, HALF - 0.2, NORTH], [EAST + 0.1, high, SOUTH], { touch: false });
    b.solid([S.landing - 0.03, 0, WELL1], [S.landing + 0.05, 1.05, SOUTH]);
  }

  private lobby(): void {
    const { b } = this, y = floorHeight(0), n = -0.25, high = STOREY - 0.2, no = { touch: false } as const;
    const at = (x: number, h: number, z: number): Vec3 => [x, y + h, z];
    b.box('terrazzo', '#8d8678', at(WEST, -0.1, n), at(EAST, 0, SOUTH), { touch: false, grain: 0 });
    b.physics.addBox([WEST + HOME[0], KERB - 0.3, n], [EAST + HOME[0], KERB, SOUTH], LAYER.walk | LAYER.touch);
    b.box('concrete', '#b9b3a2', at(WEST, high, n), at(S.landing, high + 0.1, NORTH), no);
    const wall = (min: Vec3, max: Vec3) => {
      const mid: Vec3 = [max[0], y + DADO, max[2]];
      b.box('concrete', GREEN, min, mid); b.box('concrete', CREAM, [min[0], y + DADO, min[2]], max);
      b.solid(min, max);
    };
    wall(at(WEST - 0.1, 0, n), at(WEST + 0.01, high, SOUTH));
    wall(at(S.landing, 0, n), at(S.landing + 0.12, high, WELL0));
    wall(at(WEST, 0, SOUTH - 0.01), at(S.landing, high, SOUTH + 0.1));
    // House door with a pane of glass, and the wall around it.
    const [d0, d1] = [11.1, 12.08];
    wall(at(WEST, 0, n), at(d0, high, n + 0.1)); wall(at(d1, 0, n), at(S.landing, high, n + 0.1));
    b.box('concrete', CREAM, at(d0, DOOR_TOP, n), at(d1, high, n + 0.1));
    b.solid(at(d0, DOOR_TOP, n), at(d1, high, n + 0.1));
    for (const x of [d0 - 0.05, d1]) b.box('wood', '#7f9a8b', at(x, 0, n - 0.03), at(x + 0.05, DOOR_TOP + 0.05, n + 0.13));
    this.door('house-door', 'x', n + 0.05, d0, d1, ['stairs', 'street'], { floor: y, colour: '#7f9a8b', material: 'wood', name: 'houseDoor', glass: true });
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

  override relight(day: DayLight): void {
    super.relight(day);
    const sky = skyLight(day);
    this.light.uRoom.value.set(0.035, 0.04, 0.05).addScaledVector(sky, 0.2);
    if (this.power) this.light.uRoom.value.add(new THREE.Vector3(0.3, 0.24, 0.17));
    shineIn(this.light, 0, sky, 0.55);
    this.frosted.emissive.setRGB(sky.x, sky.y, sky.z);
    this.frosted.emissiveIntensity = 0.9;
    for (const i of [0, 1]) this.light.uLampLight.value[i]!.set(2.6, 1.95, 1.25).multiplyScalar(this.power ? 1 : 0);
  }

  /** The nearest place on a level floor, for someone who fell on the stairs. */
  levelNear([x, y, z]: Vec3): Vec3 {
    if (y < floorHeight(0) + 0.3) return [x, floorHeight(0), z];
    const k = Math.round((y - floorHeight(0)) / HALF);
    return k % 2 ? [15.9, floorHeight(0) + k * HALF, 6.1] : [11.6, floorHeight(0) + k * HALF, 6.0];
  }
}
export const TEO_DOOR = DOORS.B;
