import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../../physics/Physics';
import { seeded } from '../../core/random';
import { en } from '../../i18n/en';
import type { Colour } from '../apartment/Builder';
import { hollow } from '../apartment/Builder';
import { BESIDE_WALL, type Facing, type Finish, type Frame } from '../apartment/Frame';
import { Reply, Hinge } from '../apartment/interactables';
import { cushion, heap } from '../apartment/shapes';
import { gloss, matte, wood, type Opening } from '../apartment/Site';
import { picture } from '../apartment/textures';
import { doorway, ROOM_BOXES } from '../bounce';
import type { DayLight } from '../dayLight';
import { KERB, SEVENTEEN, WINDOW_HIGH } from './layout';
import { createPlaceLight, placeLit, setOpening, shineIn, skyLight, throughOpening } from './light';
import { DistrictPlace, type PlaceParts } from './Place';

export type Room = 'kitchen' | 'living' | 'bedroom' | 'bath';
/** Rooms with a window, and rooms with a lamp, in the order of the light sources. */
const LIT: readonly Room[] = ['kitchen', 'living', 'bedroom'], LAMPS: readonly Room[] = ['kitchen', 'living', 'bedroom', 'bath'];
const CHROME = '#c4c5c2', WHITE = '#e6e2d6', NO = { touch: false } as const;
type Paint = (c: CanvasRenderingContext2D, w: number, h: number, metre: number) => void;

/** A flat in number 17: four rooms, a kitchen and a bath by hand, wallpaper, windows where the painted front shows them. Heights count from its floor. */
export abstract class Flat17 extends DistrictPlace {
  private readonly shade = this.shining('#ffcf96', 1.5);
  protected readonly links: { door: Hinge; rooms: readonly [Room, Room] }[] = [];
  private readonly sheets = new Map<string, { draw: Paint; pieces: THREE.BufferGeometry[] }>();
  private readonly lampAt: Partial<Record<Room, Vec3>> = {};
  /** Lamps that still have a bulb. */
  protected abstract readonly bulbs: readonly Room[];

  constructor(parts: PlaceParts, protected readonly name: 'flat1a' | 'flat2b' | 'flat11' | 'flat22', floor: number, x: readonly [number, number], z: readonly [number, number]) {
    const y = KERB + floor * SEVENTEEN.storey;
    super(parts, createPlaceLight([x[0], y, z[0]], [x[1], y + SEVENTEEN.high, z[1]], { place: name }), [0, y, 0]);
    this.b.grouped = true;
    this.b.edges = 3;
  }

  /** Call after everything stands. `windows` are those of the kitchen, the living room and the bedroom. */
  protected done(area: readonly [number, number, number, number], windows: readonly { x: readonly [number, number]; z?: number }[]): void {
    this.finished(area);
    const [low, high] = WINDOW_HIGH, y = this.origin[1] + (low + high) / 2;
    windows.forEach(({ x: [a, c], z = 0 }, i) => setOpening(this.light, i, [(a + c) / 2, y, z - 0.08], [(c - a) / 2, (high - low) / 2, 0], [0, 0, 1]));
  }
  protected finished(area: readonly [number, number, number, number]): void {
    this.hangPaper();
    this.settle(area, 48);
    LAMPS.forEach((room, i) => { const at = this.lampAt[room]; if (at) this.light.uLampAt.value[i]!.set(at[0], at[1] + this.origin[1], at[2]); });
  }

  // ---------------------------------------------------------------- walls

  protected floorOf(material: 'parquet' | 'oldBoards', colour: Colour, [x0, x1]: readonly [number, number], [z0, z1]: readonly [number, number]): void {
    const { b } = this;
    b.box(material, colour, [x0, -0.2, z0], [x1, 0, z1], { grain: 0 });
    b.solid([x0, -0.3, z0], [x1, 0, z1]);
    b.box('wall', '#d3cdbe', [x0 - 0.1, SEVENTEEN.high, z0 - 0.1], [x1 + 0.1, SEVENTEEN.high + 0.1, z1 + 0.1], NO);
    // It covers the whole floor and would make all of it dark.
    b.footprints.length = 0;
  }
  /** Tiles laid over the boards. */
  protected tiled([x0, x1]: readonly [number, number], [z0, z1]: readonly [number, number], floor: Colour, wall: Colour, high: number, doors: readonly { side: 'n' | 'w' | 's' | 'e'; at: readonly [number, number] }[]): void {
    const { b } = this;
    b.box('tile', floor, [x0, -0.001, z0], [x1, 0.004, z1], NO);
    const strips = (side: 'n' | 'w' | 's' | 'e', from: number, to: number) => { const own = doors.filter((one) => one.side === side).map(({ at }) => at); let last = from; const out: [number, number][] = []; for (const [a, c] of [...own, [to, to] as const]) { if (a - last > 0.01) out.push([last, a - (a < to ? 0.065 : 0)]); last = c + 0.065; } return out; };
    for (const [a, c] of strips('n', x0, x1)) b.box('tile', wall, [a, 0, z0], [c, high, z0 + 0.008], NO);
    for (const [a, c] of strips('w', z0, z1)) b.box('tile', wall, [x0, 0, a], [x0 + 0.008, high, c], NO);
    // A dark row on top of these two.
    for (const [a, c] of strips('s', x0, x1)) { b.box('tile', wall, [a, 0, z1 - 0.008], [c, high, z1], NO); b.box('tile', '#50625c', [a, high, z1 - 0.012], [c, high + 0.05, z1], NO); }
    for (const [a, c] of strips('e', z0, z1)) { b.box('tile', wall, [x1 - 0.008, 0, a], [x1, high, c], NO); b.box('tile', '#50625c', [x1 - 0.012, high, a], [x1, high + 0.05, c], NO); }
  }

  /** Wallpaper on one side of a wall. `at` is its face and `side` the way it looks; it leaves out `holes`. The same `name` is drawn once. */
  protected papered(name: string, draw: Paint, along: 'x' | 'z', at: number, side: 1 | -1, from: number, to: number, holes: readonly Opening[] = [], low = 0.085): void {
    const sheet = this.sheets.get(name) ?? { draw, pieces: [] }, high = SEVENTEEN.high;
    this.sheets.set(name, sheet);
    const piece = (a0: number, a1: number, y0: number, y1: number) => {
      if (a1 - a0 < 0.005 || y1 - y0 < 0.005) return;
      const g = new THREE.PlaneGeometry(a1 - a0, y1 - y0), uv = g.getAttribute('uv');
      for (let i = 0; i < 4; i++) uv.setXY(i, a0 + uv.getX(i) * (a1 - a0), y0 + uv.getY(i) * (y1 - y0));
      const turn = along === 'x' ? (side > 0 ? 0 : Math.PI) : side > 0 ? Math.PI / 2 : -Math.PI / 2, m = (a0 + a1) / 2, off = at + side * 0.0022;
      g.rotateY(turn);
      sheet.pieces.push(along === 'x' ? g.translate(m, (y0 + y1) / 2, off) : g.translate(off, (y0 + y1) / 2, m));
    };
    let last = from;
    for (const { from: a, to: c, y0, y1 } of holes) {
      // The painted frame of a door covers the edge.
      piece(last, a, low, high); piece(a, c, low, y0); piece(a, c, y1, high);
      last = c;
    }
    piece(last, to, low, high);
  }
  private hangPaper(): void {
    if (!DistrictPlace.canDraw) return;
    const base = this.materials.wallpaper as THREE.MeshStandardMaterial, WIDE = 2.12, metre = 480;
    for (const { draw, pieces } of this.sheets.values()) {
      const map = picture(Math.round(WIDE * metre), Math.round(SEVENTEEN.high * metre), (c) => { draw(c, c.canvas.width, c.canvas.height, metre); aged(c, c.canvas.width, c.canvas.height, metre); });
      map.wrapS = THREE.RepeatWrapping;
      map.repeat.set(1 / WIDE, 1 / SEVENTEEN.high);
      map.anisotropy = 8;
      const material = placeLit(new THREE.MeshStandardMaterial({ map, normalMap: base.normalMap, roughnessMap: base.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(0.45, -0.45) }), this.light);
      this.b.mesh(mergeGeometries(pieces), material, [0, 0, 0]);
      pieces.forEach((g) => g.dispose());
    }
  }

  /** A door between two rooms, in a wall along X or Z. */
  protected between(id: string, along: 'x' | 'z', middle: number, [from, to]: readonly [number, number], rooms: readonly [Room, Room], into: 1 | -1, colour: Colour): void {
    this.links.push({ door: this.door(id, along, middle, from, to, [this.name, this.name], { into, colour }), rooms });
  }
  protected window([x0, x1]: readonly [number, number]): Opening { return { from: x0, to: x1, y0: WINDOW_HIGH[0], y1: WINDOW_HIGH[1] }; }

  // ---------------------------------------------------------------- light

  protected lamp(room: Room, [x, z]: readonly [number, number], style: 'drum' | 'bulb' | 'globe', shade = this.shade): void {
    const { b } = this, high = SEVENTEEN.high, bare = !this.bulbs.includes(room);
    b.tube('matte', '#d9d4c7', [x, high - 0.012, z], 0.024, 0.045, 0.05, NO);
    const y = style === 'globe' ? high - 0.03 : high - 0.42;
    if (style !== 'globe') b.tube('matte', '#2c2a28', [x, (high + y) / 2, z], high - y, 0.004, 0.004, { ...NO, segments: 6 });
    if (style === 'drum') b.mesh(new THREE.CylinderGeometry(0.15, 0.21, 0.19, 32, 1, true), shade, [x, y, z]);
    else if (style === 'globe') b.mesh(new THREE.SphereGeometry(0.12, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.65, 1), shade, [x, y, z]);
    else { b.tube('gloss', '#26231f', [x, y, z], 0.06, 0.017, 0.02, NO); if (!bare) b.mesh(new THREE.SphereGeometry(0.03, 16, 12), shade, [x, y - 0.05, z]); }
    if (!bare) this.lampAt[room] = [x, y - 0.06, z];
  }

  /** How much of what shines in one room reaches another, through the doors between them. */
  protected reach(from: Room, to: Room): number {
    const best = new Map<Room, number>([[from, 1]]);
    for (let i = 0; i < 3; i++) for (const { door, rooms: [a, b] } of this.links) for (const [x, y] of [[a, b], [b, a]] as const) { const via = (best.get(x) ?? 0) * doorway(door.openness); if (via > (best.get(y) ?? 0)) best.set(y, via); }
    return best.get(to) ?? 0;
  }

  override relight(day: DayLight): void {
    super.relight(day);
    const sky = skyLight(day), { uRoom, uLampLight, bounce } = this.light, window = throughOpening(sky), dark = new THREE.Vector3();
    uRoom.value.set(0.024, 0.028, 0.037).addScaledVector(sky, 0.4);
    if (this.power) uRoom.value.add(new THREE.Vector3(0.1, 0.08, 0.055));
    LIT.forEach((_, i) => shineIn(this.light, i, sky, this.share(i)));
    const lamps = LAMPS.map((room, i) => (this.power && this.lampAt[room] ? uLampLight.value[i]!.set(...this.glow(room)) : uLampLight.value[i]!.copy(dark)));
    const reach = [...LIT, ...LAMPS].map((from) => Object.fromEntries(ROOM_BOXES[this.name].map(({ room }) => [room, this.reach(from, room as Room)])));
    this.ownWindows(reach);
    bounce!.shine([window, window, window, ...lamps], (source, room) => reach[source]![room]!);
  }

  /** How strongly each of the three openings counts: a very long one lights a room no more than the part of it that is near. */
  protected share(_opening: number): number { return 1; }
  protected glow(_room: Room): [number, number, number] { return [1.9, 1.35, 0.8]; }
  /** For a flat whose windows do not belong to one room each. */
  protected ownWindows(_reach: Record<string, number>[]): void { /* Here they do. */ }

  // ---------------------------------------------------------------- furniture

  /** A worktop with a sink, a tap and two cupboards below. 1.5 m along the wall. */
  protected sink(k: Frame, finish: Finish, top: Finish): void {
    const { b, name } = this, S0 = 0.18, S1 = 0.66, W0 = 0.13, W1 = 0.47;
    k.carcass(finish, [0, 0.1], [1.5, 0.86], 0.52, [0.46], false);
    k.box(matte('#2b2f2d'), [0.02, 0, 0.04], [1.48, 0.1, 0.46]);
    k.box(top, [0, 0.86, 0], [S0, 0.9, 0.58]); k.box(top, [S1, 0.86, 0], [1.52, 0.9, 0.58]);
    k.box(top, [S0, 0.86, 0], [S1, 0.9, W0]); k.box(top, [S0, 0.86, W1], [S1, 0.9, 0.58]);
    this.basin(k, [S0, W0], [S1, W1], 0.9);
    k.solid([0, 0, 0], [1.52, 0.9, 0.58]);
    this.storage(k.door(`${name}-cupboard-1`, 'cupboard', finish, [0, 0.1], [0.748, 0.86], 0.52, { hinge: 'start', angle: BESIDE_WALL }), 5, 2, [k.shelf([0.04, 0.118, 0.05], [0.72, 0.42], 0.33), k.shelf([0.04, 0.476, 0.05], [0.72, 0.42], 0.2)]);
    this.storage(k.door(`${name}-cupboard-2`, 'cupboard', finish, [0.752, 0.1], [1.5, 0.86], 0.52, { hinge: 'end', angle: BESIDE_WALL }), 5, 2, [k.shelf([0.78, 0.118, 0.05], [1.46, 0.42], 0.33), k.shelf([0.78, 0.476, 0.05], [1.46, 0.42], 0.33)]);
    // A tap out of the wall: two handles on a bar, and a spout over the bowl.
    const u = (S0 + S1) / 2, y = 1.12, steel: Finish = { material: 'metal', colour: CHROME };
    k.box(steel, [u - 0.1, y - 0.016, 0.03], [u + 0.1, y + 0.016, 0.062], { ...NO, round: 0.012 });
    for (const side of [-1, 1]) {
      k.box(steel, [u + side * 0.085 - 0.015, y - 0.015, 0], [u + side * 0.085 + 0.015, y + 0.015, 0.034], { ...NO, round: 0.006 });
      k.box(steel, [u + side * 0.1 - 0.02, y - 0.007, 0.06], [u + side * 0.1 + 0.02, y + 0.007, 0.082], { ...NO, round: 0.006 });
      k.box(steel, [u + side * 0.1 - 0.007, y - 0.02, 0.06], [u + side * 0.1 + 0.007, y + 0.02, 0.082], { ...NO, round: 0.006 });
      k.box(gloss(side < 0 ? '#a8362c' : '#2f5f9a'), [u + side * 0.1 - 0.005, y - 0.005, 0.082], [u + side * 0.1 + 0.005, y + 0.005, 0.084], NO);
    }
    const pipe = new THREE.CatmullRomCurve3([[0, 0.05], [0.006, 0.1], [0.012, 0.16], [0.004, 0.22], [-0.03, 0.235]].map(([h, w]) => { const [x, , z] = k.at(u, 0, w!); return new THREE.Vector3(x, y + h!, z); }));
    b.shape('metal', CHROME, new THREE.TubeGeometry(pipe, 28, 0.0095, 12), [0, 0, 0]);
    const spout = k.at(u, y - 0.032, 0.235), p = k.at(u - 0.13, 0, 0), q = k.at(u + 0.13, 0, 0.26);
    this.tap(`${name}-tap`, spout, spout[1] - 0.737, [[Math.min(p[0], q[0]), 1.0, Math.min(p[2], q[2])], [Math.max(p[0], q[0]), 1.2, Math.max(p[2], q[2])]]);
  }

  /** An old gas stove. No gas comes out of the wall any more. */
  protected cooker(at: Vec3, turn: number, says: string = en.seventeen.stove): void {
    const { b } = this, thing = this.add(new Reply(`${this.name}-stove`, 'stove', says));
    thing.at = [at[0], 0.8, at[2]];
    b.owned({ thing }, () => { b.model('stove', at, turn); b.model('stove-door', at, turn, NO); });
    b.solid(...b.boxOf('stove', at, turn));
  }

  /** Bath, toilet, basin and mirror. `x0` to `x1` and `z0` to `z1` are the walls of the room, and `basin` is where its cupboard begins on the north wall. */
  protected bathroom([x0, x1]: readonly [number, number], [z0, z1]: readonly [number, number], basin: number, toilet: number, finish: Finish, water: number | null): void {
    const { b, name } = this, w = WHITE;
    // The bath stands along the south wall.
    const t = this.frame(x0 + 0.01, z1 - 0.01, 'north');
    t.box(gloss(w), [0, 0, 0], [1.7, 0.1, 0.72]);
    t.box(gloss(w), [0, 0.1, 0.66], [1.7, 0.56, 0.72], { round: 0.02 }); t.box(gloss(w), [0, 0.1, 0], [1.7, 0.56, 0.06], { round: 0.02 });
    t.box(gloss(w), [0, 0.1, 0.04], [0.1, 0.56, 0.68], { round: 0.02 }); t.box(gloss(w), [1.6, 0.1, 0.04], [1.7, 0.56, 0.68], { round: 0.02 });
    if (water) t.box(gloss('#7f9a9a'), [0.1, water - 0.005, 0.05], [1.62, water, 0.67], NO);
    // Rust below the tap, where it dripped for years.
    t.box(matte('#a9794c'), [0.1, 0.16, 0.34], [0.102, 0.5, 0.37], NO);
    t.solid([0, 0, 0], [1.7, 0.57, 0.73]);
    const tz = t.at(0, 0, 0.36)[2], tx = x0 + 0.01;
    const steel = (from: Vec3, to: Vec3, round = 0.01) => b.box('metal', CHROME, [tx + from[0], from[1], tz + from[2]], [tx + to[0], to[1], tz + to[2]], { ...NO, round });
    steel([0, 0.7, -0.06], [0.04, 0.74, 0.06]);
    b.tube('metal', CHROME, [tx + 0.11, 0.72, tz], 0.14, 0.012, 0.012, { ...NO, turn: [0, 0, Math.PI / 2] }); b.tube('metal', CHROME, [tx + 0.168, 0.707, tz], 0.036, 0.011, 0.012, NO);
    for (const z of [-0.045, 0.045]) b.tube('metal', CHROME, [tx + 0.055, 0.72, tz + z], 0.03, 0.016, 0.016, { ...NO, turn: [0, 0, Math.PI / 2] });
    this.tap(`${name}-bath-tap`, [tx + 0.168, 0.688, tz], 0.688 - Math.max(0.1, water ?? 0), [[tx, 0.64, tz - 0.09], [tx + 0.2, 0.77, tz + 0.09]]);

    // Toilet on the east wall.
    const s = this.frame(x1 - 0.01, toilet, 'west');
    s.box(gloss(w), [-0.19, 0.4, 0], [0.19, 0.8, 0.18], { round: 0.03 });
    b.tube('gloss', w, s.at(0, 0.2, 0.39), 0.4, 0.17, 0.12);
    b.shape('gloss', '#efece2', new THREE.CylinderGeometry(0.2, 0.19, 0.045, 32).scale(1.18, 1, 0.95), s.at(0, 0.425, 0.41));
    b.tube('metal', CHROME, s.at(0, 0.806, 0.09), 0.012, 0.022, 0.022, NO);
    s.solid([-0.2, 0, 0], [0.2, 0.8, 0.65]);
    b.tube('matte', '#b9a98c', s.at(0.36, 0.76, 0.06), 0.1, 0.02, 0.02, { ...NO, turn: [Math.PI / 2, 0, 0] });

    // Basin with a cupboard, and a cabinet with a mirror.
    const v = this.frame(basin, z0 + 0.008, 'south'), mid = basin + 0.33, face = z0 + 0.008;
    v.carcass(finish, [0, 0.12], [0.66, 0.78], 0.38, [0.44]);
    v.box(matte('#2b2f2d'), [0.02, 0, 0.02], [0.64, 0.12, 0.32]);
    v.box(gloss(w), [-0.01, 0.78, 0], [0.67, 0.82, 0.42], { round: 0.01 });
    b.shape('gloss', w, hollow(0.19, 0.13, 0.1, 36, 0.012).scale(1.2, 1, 0.8), [mid, 0.87, face + 0.23]);
    b.shape('gloss', '#d9d8d0', new THREE.CylinderGeometry(0.14, 0.14, 0.006, 28).scale(1.2, 1, 0.8), [mid, 0.826, face + 0.23]);
    b.tube('metal', CHROME, [mid, 0.91, face + 0.047], 0.18, 0.012, 0.015, NO); b.box('metal', CHROME, [mid - 0.01, 0.985, face + 0.042], [mid + 0.01, 1.0, face + 0.16], { ...NO, round: 0.005 });
    this.tap(`${name}-basin-tap`, [mid, 0.985, face + 0.15], 0.15, [[mid - 0.05, 0.83, face + 0.02], [mid + 0.05, 1.03, face + 0.19]]);
    v.solid([0, 0, 0], [0.66, 0.82, 0.42]);
    this.storage(v.door(`${name}-basin`, 'cupboard', finish, [0.002, 0.12], [0.658, 0.78], 0.38, { hinge: 'start' }), 5, 2, [0.457, 0.139].map((y) => v.shelf([0.03, y, 0.03], [0.63, 0.35], 0.28)));
    v.carcass(matte('#d6d1c3'), [0.05, 1.3], [0.61, 1.88], 0.13, [1.58]);
    this.storage(v.door(`${name}-mirror`, 'cupboard', gloss('#aebcbd'), [0.052, 1.3], [0.608, 1.88], 0.13, { hinge: 'start', thick: 0.012 }), 5, 1, [1.597, 1.319].map((y) => v.shelf([0.08, y, 0.014], [0.58, 0.118], 0.25)));
  }

  /** A tall cupboard for clothes with one or two doors. Every door has its own place inside. */
  protected wardrobe(k: Frame, ids: readonly string[], finish: Finish, wide = 0.62): void {
    const all = wide * ids.length, deep = 0.54, top = 2.06;
    k.box(finish, [-0.02, 0, 0], [all + 0.02, 0.09, deep - 0.02]); k.box(finish, [-0.03, top, -0], [all + 0.03, top + 0.05, deep + 0.05], { round: 0.01 });
    ids.forEach((id, i) => {
      const u = i * wide;
      k.carcass(finish, [u, 0.09], [u + wide, top], deep, [0.42, 1.72]);
      this.b.tube('metal', '#8f8b82', k.at(u + wide / 2, 1.63, deep / 2), wide - 0.05, 0.011, 0.011, { ...NO, turn: Math.abs(k.direction(1, 0)[0]) > 0.5 ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0], segments: 10 });
      this.storage(k.door(id, 'wardrobe', finish, [u + 0.002, 0.09], [u + wide - 0.002, top], deep, { hinge: i ? 'end' : 'start', angle: BESIDE_WALL, handle: { material: 'metal', colour: '#9a8250' } }), 4, 3, [k.shelf([u + 0.04, 0.109, 0.05], [u + wide - 0.04, 0.48], 0.29), k.shelf([u + 0.04, 0.438, 0.05], [u + wide - 0.04, 0.48], 0.5)]);
    });
    k.solid([-0.02, 0, 0], [all + 0.02, top, deep + 0.02]);
  }

  /** A bed whose head stands at `z0` or, turned around, at `z1`. */
  protected bed([x0, x1]: readonly [number, number], [z0, z1]: readonly [number, number], head: 'north' | 'south', frame: Colour, sheet: Colour, cover: Colour | null, y = 0): void {
    const { b } = this, h = head === 'north' ? z0 : z1, dir = head === 'north' ? 1 : -1, w = x1 - x0;
    const span = (a: number, c: number): [number, number] => { const p = h + dir * a, q = h + dir * c; return [Math.min(p, q), Math.max(p, q)]; }, long = z1 - z0;
    const box = (m: 'wood' | 'cloth' | 'wool', colour: Colour, u0: number, y0: number, a: number, u1: number, y1: number, c: number, round: number) => { const [p, q] = span(a, c); b.box(m, colour, [x0 + u0, y + y0, p], [x0 + u1, y + y1, q], { round, touch: m === 'wood' || y1 > 0.4 }); };
    if (!y) { box('wood', frame, 0, 0, 0, w, 0.92, 0.045, 0.012); box('wood', frame, 0, 0, long - 0.045, w, 0.5, long, 0.012); }
    box('wood', frame, 0.01, 0.16, 0.045, w - 0.01, 0.3, long - 0.045, 0.008);
    box('cloth', sheet, 0.035, 0.29, 0.055, w - 0.035, 0.47, long - 0.055, 0.05);
    if (cover) box('wool', cover, 0.012, 0.36, long * 0.34, w - 0.012, 0.505, long - 0.05, 0.05);
    const [p] = span(0.27, 0.27), pillows = w > 1.2 ? [0.27, 0.73] : [0.5];
    for (const u of pillows) b.shape('cloth', sheet, cushion(0.56, 0.13, 0.38, 0.16, Math.round(u * 20 + z0)), [x0 + w * u, y + 0.515, p], [0, (u - 0.5) * 0.3, 0]);
    if (!y) b.solid([x0, 0, z0], [x1, 0.52, z1]);
  }

  /** Curtains that hang at both sides of a window. */
  protected drapes([x0, x1]: readonly [number, number], colour: Colour, drop: number, z = 0.07, cover = 0.2): void {
    const { b } = this, top = WINDOW_HIGH[1] + 0.13, wide = (x1 - x0) * cover + 0.17;
    b.tube('metal', '#6b5b3f', [(x0 + x1) / 2, top + 0.01, z], x1 - x0 + 0.46, 0.011, 0.011, { ...NO, turn: [0, 0, Math.PI / 2], segments: 10 });
    for (const side of [-1, 1]) {
      const sheet = new THREE.PlaneGeometry(wide, top - drop, 44, 5), p = sheet.getAttribute('position');
      for (let i = 0; i < p.count; i++) { const t = p.getX(i) / wide + 0.5, down = 0.5 - p.getY(i) / (top - drop); p.setZ(i, Math.sin(t * Math.PI * 11 + side) * (0.02 + 0.012 * down) + 0.006 * Math.sin(t * 23)); p.setX(i, p.getX(i) * (1 - 0.08 * Math.sin(down * Math.PI))); }
      sheet.computeVertexNormals();
      b.shape('cloth', colour, sheet, [side < 0 ? x0 - 0.17 + wide / 2 : x1 + 0.17 - wide / 2, (top + drop) / 2, z]);
    }
  }

  /** Something soft that fell and stayed there. */
  protected fallen(x: number, z: number, colour: Colour, seed: number, size = 0.2, y = 0): void { this.b.shape('cloth', colour, heap(size, 0.055, size * 0.8, seed), [x, y + 0.012, z], [0, seed * 1.7, 0]); }

  protected radiator(k: Frame, u0: number, u1: number): void {
    const n = Math.round((u1 - u0) / 0.075);
    for (let i = 0; i < n; i++) k.box(gloss('#d2cab6'), [u0 + i * 0.075, 0.12, 0.035], [u0 + i * 0.075 + 0.058, 0.68, 0.125], { round: 0.022 });
    for (const y of [0.17, 0.6]) k.box(gloss('#c7bfa9'), [u0 - 0.03, y, 0.065], [u0 + n * 0.075 + 0.02, y + 0.03, 0.095], NO);
    k.solid([u0, 0, 0], [u1, 0.68, 0.13]);
  }

  /** Clean patches on the wallpaper, and the nails, where pictures hung for years. Each is a middle along the wall, a height and a size. */
  protected ghosts(at: Vec3, facing: Facing, wide: number, high: number, places: readonly (readonly [number, number, number, number])[], colour: string): void {
    const turn = { south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 }[facing];
    this.board(at, turn, wide, high, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      for (const [x, y, pw, ph] of places) {
        const X = (x / wide) * w, Y = (1 - y / high) * h, W = (pw / wide) * w, H = (ph / high) * h;
        c.fillStyle = 'rgb(48 38 24 / 0.28)'; c.filter = 'blur(3px)'; c.fillRect(X - W / 2 - 3, Y - H / 2 - 3, W + 6, H + 6);
        c.filter = 'blur(1px)'; c.globalCompositeOperation = 'destination-out'; c.fillRect(X - W / 2, Y - H / 2, W, H); c.fillStyle = '#000'; c.fillRect(X - W / 2, Y - H / 2, W, H); c.globalCompositeOperation = 'source-over';
        c.fillStyle = colour; c.fillRect(X - W / 2, Y - H / 2, W, H); c.filter = 'none';
        c.fillStyle = '#2b2724'; c.beginPath(); c.arc(X, Y - H * 0.36, 2.6, 0, 7); c.fill(); c.fillStyle = 'rgb(40 30 20 / 0.25)'; c.fillRect(X - 1, Y - H * 0.36, 2, H * 0.2);
      }
    }, { pixels: 768, clear: true });
  }
}

/** Years of smoke below the ceiling, damp in a corner, hands and chairs further down, and the seams between the rolls. */
function aged(c: CanvasRenderingContext2D, w: number, h: number, metre: number): void {
  const random = seeded(41);
  const top = c.createLinearGradient(0, 0, 0, h);
  top.addColorStop(0, 'rgb(94 66 26 / 0.34)'); top.addColorStop(0.18, 'rgb(94 66 26 / 0.1)'); top.addColorStop(0.55, 'rgb(94 66 26 / 0.02)'); top.addColorStop(1, 'rgb(50 38 24 / 0.2)');
  c.fillStyle = top; c.fillRect(0, 0, w, h);
  // Damp that came down from the ceiling and dried again, many soft patches that run into each other.
  for (let i = 0; i < 34; i++) {
    const x = w * (0.62 + 0.13 * Math.sin(i * 1.7)) + (random() - 0.5) * metre * 0.3, y = random() ** 2 * h * 0.2, r = metre * (0.05 + 0.13 * random());
    // Drawn once more a whole width away, so that the edges fit.
    for (const o of [-w, 0, w]) { const g = c.createRadialGradient(x + o, y, r * 0.2, x + o, y, r); g.addColorStop(0, 'rgb(84 58 26 / 0.055)'); g.addColorStop(0.6, 'rgb(84 58 26 / 0.045)'); g.addColorStop(1, 'rgb(84 58 26 / 0)'); c.fillStyle = g; c.fillRect(x + o - r, y - r, r * 2, r * 2); }
  }
  for (let i = 0; i < 260; i++) { c.fillStyle = `rgb(${random() < 0.5 ? '40 30 20' : '230 220 200'} / ${random() * 0.07})`; c.fillRect(random() * w, random() * h, 1 + random() * 3, metre * 0.02 + random() * metre * 0.12); }
  for (let i = 0; i < 4; i++) { const x = (i * w) / 4; c.fillStyle = 'rgb(40 30 18 / 0.3)'; c.fillRect(x, 0, 1.4, h); c.fillStyle = 'rgb(255 250 235 / 0.16)'; c.fillRect(x + 1.4, 0, 1.4, h); }
}

/** Patterns as they were printed on the rolls, each repeating within half a metre. */
export const PAPERS = {
  /** Small sprigs in rows on faded yellow. */
  sprigs: (c, w, h, metre) => {
    c.fillStyle = '#cdbb8e'; c.fillRect(0, 0, w, h);
    const step = w / 16, high = metre * 0.14;
    for (let j = 0; j * high < h + high; j++) for (let i = 0; i < 16; i++) {
      const x = (i + (j % 2 ? 0.75 : 0.25)) * step, y = j * high, s = step * 0.17;
      c.strokeStyle = '#8b8a5a'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y + s * 1.6); c.quadraticCurveTo(x + s * 0.4, y, x, y - s); c.stroke();
      for (const [dx, dy, t] of [[-0.7, 0.5, 0.7], [0.7, 0.2, -0.7]] as const) { c.fillStyle = '#939362'; c.beginPath(); c.ellipse(x + dx * s, y + dy * s, s * 0.6, s * 0.24, t, 0, 7); c.fill(); }
      c.fillStyle = '#b0694c'; for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; c.beginPath(); c.arc(x + Math.cos(a) * s * 0.4, y - s * 1.2 + Math.sin(a) * s * 0.4, s * 0.3, 0, 7); c.fill(); }
      c.fillStyle = '#d9b45c'; c.beginPath(); c.arc(x, y - s * 1.2, s * 0.22, 0, 7); c.fill();
    }
  },
  /** Stars and paper boats for the children. */
  boats: (c, w, h, metre) => {
    c.fillStyle = '#a3b5b6'; c.fillRect(0, 0, w, h);
    const step = w / 8, high = metre * 0.27;
    for (let j = 0; j * high < h + high; j++) for (let i = 0; i < 8; i++) {
      const x = (i + (j % 2 ? 0.75 : 0.25)) * step, y = j * high, s = step * 0.17;
      if ((i + j) % 2) { c.fillStyle = '#d8d3c0'; c.beginPath(); c.moveTo(x - s * 1.3, y); c.lineTo(x + s * 1.3, y); c.lineTo(x + s * 0.8, y + s * 0.6); c.lineTo(x - s * 0.8, y + s * 0.6); c.fill(); c.fillStyle = '#b7634e'; c.beginPath(); c.moveTo(x, y - s * 1.3); c.lineTo(x + s * 0.75, y - s * 0.1); c.lineTo(x, y - s * 0.1); c.fill(); c.fillStyle = '#e3dfcd'; c.beginPath(); c.moveTo(x - 2, y - s * 1.1); c.lineTo(x - s * 0.6, y - s * 0.1); c.lineTo(x - 2, y - s * 0.1); c.fill(); }
      else { c.fillStyle = '#dccf9d'; c.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 - Math.PI / 2, r = k % 2 ? s * 0.25 : s * 0.6; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill(); }
    }
  },
  /** Dark green with a woven ornament, from a time when this was the good room. */
  damask: (c, w, h, metre) => {
    c.fillStyle = '#5c6a55'; c.fillRect(0, 0, w, h);
    const step = w / 8, high = metre * 0.36, leaf = (x: number, y: number, s: number, t: number, colour: string) => { c.save(); c.translate(x, y); c.rotate(t); c.fillStyle = colour; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(s * 0.5, -s * 0.35, s * 0.4, -s * 0.9, 0, -s * 1.2); c.bezierCurveTo(-s * 0.4, -s * 0.9, -s * 0.5, -s * 0.35, 0, 0); c.fill(); c.restore(); };
    for (let j = 0; j * high < h + high; j++) for (let i = 0; i < 8; i++) {
      const x = (i + (j % 2 ? 0.75 : 0.25)) * step, y = j * high, s = step * 0.27, pale = '#7c8a6c';
      for (const t of [0, 0.75, -0.75, 1.5, -1.5]) leaf(x, y, s * (1 - Math.abs(t) * 0.22), t, pale);
      for (const t of [2.5, -2.5, Math.PI]) leaf(x, y, s * 0.7, t, '#717f63');
      c.fillStyle = '#96a07c'; c.beginPath(); c.arc(x, y, s * 0.17, 0, 7); c.fill();
      c.strokeStyle = '#717f63'; c.lineWidth = 2; c.beginPath(); c.arc(x, y - s * 1.35, s * 0.35, 0.3, Math.PI - 0.3, true); c.stroke();
    }
  },
  /** Narrow stripes in old rose. */
  stripes: (c, w, h) => {
    c.fillStyle = '#c4a594'; c.fillRect(0, 0, w, h);
    const step = w / 32;
    for (let i = 0; i < 32; i++) { c.fillStyle = i % 2 ? '#b48f80' : '#cdb3a1'; c.fillRect(i * step, 0, step * 0.52, h); c.fillStyle = '#9b7466'; c.fillRect(i * step + step * 0.6, 0, 1.6, h); }
  },
  /** Rings in rings in brown and orange, as it was in fashion for about three years. */
  rings: (c, w, h) => {
    c.fillStyle = '#c9b48c'; c.fillRect(0, 0, w, h);
    const step = w / 8;
    for (let j = 0; (j - 1) * step < h; j++) for (let i = 0; i < 8; i++) {
      const x = (i + 0.5) * step, y = (j + 0.5) * step;
      for (const [r, colour] of [[0.47, '#8a6038'], [0.38, '#c9b48c'], [0.31, '#b5793f'], [0.2, '#d8c8a4'], [0.11, '#7a5030']] as const) { c.fillStyle = colour; c.beginPath(); c.arc(x, y, step * r, 0, 7); c.fill(); }
      for (const s of [-0.5, 0.5]) { c.fillStyle = '#a98a5c'; c.beginPath(); c.arc(x + step * s, y + step / 2, step * 0.09, 0, 7); c.fill(); }
    }
  },
} as const satisfies Record<string, Paint>;
export { wood };
