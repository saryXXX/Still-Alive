import * as THREE from 'three';
import { CAR_LOCKS } from '../../balance/weapons';
import { seeded } from '../../core/random';
import { en } from '../../i18n/en';
import { LAYER, type Vec3 } from '../../physics/Physics';
import type { DayLight } from '../dayLight';
import { CASTS } from '../sun';
import type { Colour } from '../apartment/Builder';
import { boundsOf } from '../apartment/models';
import { Boot, CarDoor, Reply, type CarLock, UPRIGHT, type Walker } from '../apartment/interactables';
import { Store } from '../../inventory/Store';
import { CARS, CAR_TOPS, carMaterials, hingeOf, lipOf, makeCar, Shards, type CarBody, type CarName, type CarOptions } from './cars';
import { CARGO, piecesFor, type Packed } from './cargo';
import { CORNER, FRONT, GROCERY, HOME, KERB, PHARMACY, STAIRS, STREET, WEST_HOUSE } from './layout';
import { createPlaceLight } from './light';
import { FrontBuilder, type FrontLook } from './fronts';
import { HOUSE_TOP } from './Stairwell';
import { DistrictPlace, letters, weather, type PlaceParts } from './Place';

/** Columns and rows of the boots. */
const BOOT_SIZE: Partial<Record<CarName, [number, number]>> = { estate: [7, 5], van: [8, 6], limousine: [7, 5] };
const LAMPS: readonly Vec3[] = [[-10.5, KERB, -4.9], [8.4, KERB, -4.9], [-15.2, KERB, -25.4], [10.6, KERB, -25.0]];
const CEIL = 3.55;
type Front = { from: number; to: number; kind: 'wall' | 'door' | 'door-painted' | 'window' | 'window-painted' | 'open' };
const PLASTER = '#a79d8a', STONE = '#7f786b';

/** The block below the windows: one street, the mouth of the avenue, and barriers all around. */
export class Street extends DistrictPlace {
  private readonly lantern = this.shining('#ffd6a0', 6);
  private readonly near: THREE.LOD[] = [];

  constructor(parts: PlaceParts) {
    super(parts, createPlaceLight([STREET.west - 9, KERB, STREET.north - 9], [STREET.east + 9, 40, FRONT], { outdoor: true }), [0, 0, 0]);
    this.ground();
    this.houses();
    this.barriers();
    this.furniture();
    this.cars();
    this.settle([STREET.west - 9, STREET.north - 9, STREET.east + 9, FRONT + 0.05], 20);
    this.castShadows();
    LAMPS.forEach(([x, , z], i) => this.light.uLampAt.value[i]!.set(x, 3.45, z));
  }

  private ground(): void {
    const { b } = this, [near, far] = STREET.road, x0 = STREET.west - 9, x1 = STREET.east + 9, back = STREET.north - 9;
    b.box('asphalt', '#ffffff', [x0, -0.3, back], [x1, 0, FRONT + 0.1], { touch: false, grain: 0 });
    b.physics.addBox([x0, -1, back], [x1, 0, FRONT + 0.1], LAYER.walk | LAYER.touch);
    const pavement = (a0: number, c0: number, a1: number, c1: number) => {
      b.box('pavement', '#d8d2c6', [a0, 0, c0], [a1, KERB, c1], { touch: false, grain: 0 });
      b.physics.addBox([a0, -0.5, c0], [a1, KERB, c1], LAYER.walk | LAYER.touch);
    };
    pavement(x0, near, x1, FRONT + 0.1);
    pavement(9.6, back, x1, far);
    pavement(x0, back, -12.1, far - 1.9);
    const kerb = (a0: number, c0: number, a1: number, c1: number) => { b.box('concrete', '#b1aa9c', [a0, 0, c0], [a1, KERB + 0.004, c1], { touch: false, round: 0.02 }); };
    for (let x = x0; x < x1; x += 1.5) { kerb(x, near - 0.14, x + 1.494, near); if (x > 9.5) kerb(x, far, x + 1.494, far + 0.14); else if (x < -13.4) kerb(x, far - 1.9, x + 1.494, far - 1.76); }
    for (let z = back; z < far - 1.5; z += 1.5) { kerb(9.46, z, 9.6, z + 1.494); if (z < far - 3.3) kerb(-12.1, z, -11.96, z + 1.494); }
    // Paint on the road, worn away where wheels went.
    const paint = (a0: number, c0: number, a1: number, c1: number) => {
      const wide = a1 - a0 > c1 - c0, long = wide ? a1 - a0 : c1 - c0, n = Math.max(1, Math.round(long / 0.5));
      for (let i = 0; i < n; i++) {
        const seed = Math.abs(Math.sin((a0 + i) * 12.99 + c0 * 78.2) * 43758.5) % 1;
        if (seed < 0.13) continue;
        const p = (i + 0.02) / n, q = (i + 0.98) / n, c = seed > 0.6 ? '#8f8c82' : '#7c7a72';
        b.box('matte', c, wide ? [a0 + long * p, 0, c0] : [a0, 0, c0 + long * p], wide ? [a0 + long * q, 0.004, c1] : [a1, 0.004, c0 + long * q], { touch: false });
      }
    };
    const middle = (near + far) / 2;
    for (let x = x0; x < x1; x += 4) if (Math.abs(x + 1) > 9) paint(x, middle - 0.07, x + 2, middle + 0.07);
    for (let z = back; z < far - 2; z += 4) paint(-1.32, z, -1.18, z + 2);
    for (let i = 0; i < 7; i++) paint(9.9, near - 1.6 - i * 2.6, 13.1, near - 1.15 - i * 2.6);
    paint(-11.5, far - 0.6, 9.2, far - 0.25);
    b.model('manhole', [-3.4, -0.05, -9.2]); b.model('manhole', [4.6, -0.05, -19.6], 0.8); b.model('manhole', [15.8, -0.05, -11.4], 0.3);
    for (const x of [-16, -4, 6.8, 18]) { b.box('metal', '#3a3935', [x, 0.001, near - 0.55], [x + 0.6, 0.012, near - 0.16], { touch: false }); for (let i = 1; i < 6; i++) b.box('matte', '#0e0e0d', [x + i * 0.1 - 0.02, 0.01, near - 0.5], [x + i * 0.1 + 0.02, 0.014, near - 0.2], { touch: false }); }
    // Leaves and paper in the gutters, where nobody sweeps any more.
    for (let i = 0; i < 150; i++) {
      const r = (k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1, x = x0 + r(1) * (x1 - x0), leaf = i % 4 > 0, s = leaf ? 0.03 + r(2) * 0.03 : 0.07 + r(2) * 0.07;
      const z = i % 2 ? near - 0.16 - r(3) ** 2 * 1.4 : FRONT - 0.2 - r(3) * 3.8, y = i % 2 ? 0 : KERB;
      b.box(leaf ? 'matte' : 'cloth', leaf ? ['#6b4a26', '#7d5f2c', '#54401f'][i % 3]! : '#b9b3a3', [x - s, y + 0.002, z - s * 0.7], [x + s, y + 0.006, z + s * 0.7], { touch: false, turn: [0, r(4) * 6, 0] });
    }
  }

  /** Ground floors that can be walked past closely. `face` is the height of the wall in Z, and `out` the way it looks. */
  private shops(face: number, out: 1 | -1, fronts: readonly Front[], colour: Colour, material: 'concrete' | 'brick'): void {
    const { b } = this, z = (d: number) => face + out * d;
    const box = (m: 'concrete' | 'brick' | 'matte' | 'paint', c: Colour, x0: number, y0: number, d0: number, x1: number, y1: number, d1: number, touch = true) =>
      b.box(m, c, [x0, y0, Math.min(z(d0), z(d1))], [x1, y1, Math.max(z(d0), z(d1))], { touch, grain: 0 });
    for (const { from, to, kind } of fronts) {
      if (kind === 'open') { box(material, colour, from, KERB + 3.02, -0.1, to, CEIL, 0.06); continue; }
      b.solid([from, KERB, Math.min(z(-0.1), z(0.07))], [to, CEIL, Math.max(z(-0.1), z(0.07))]);
      if (kind === 'wall') { box(material, colour, from, KERB, -0.1, to, CEIL, 0.06); continue; }
      const door = kind.startsWith('door'), w = door ? 1.08 : 2.1, h = door ? 2.4 : 1.85, base = door ? KERB : KERB + 0.72, x = (from + to) / 2;
      box(material, colour, from, KERB, -0.1, x - w / 2 + 0.03, CEIL, 0.06); box(material, colour, x + w / 2 - 0.03, KERB, -0.1, to, CEIL, 0.06);
      box(material, colour, x - w / 2, base + h - 0.05, -0.1, x + w / 2, CEIL, 0.06);
      if (!door) box(material, colour, x - w / 2, KERB, -0.1, x + w / 2, base, 0.06);
      b.model(`shutter-${kind}` as 'shutter-door', [x, base, z(0.06)], out > 0 ? 0 : Math.PI);
      box('matte', '#15130f', x - w / 2, base, -0.12, x + w / 2, base + h, -0.09, false);
    }
    const x0 = fronts[0]!.from, x1 = fronts.at(-1)!.to;
    box('concrete', STONE, x0, CEIL - 0.02, -0.05, x1, CEIL + 0.2, 0.2);
    box('concrete', STONE, x0, CEIL + 0.2, -0.05, x1, CEIL + 0.27, 0.27);
    // A stone foot along the walls, except where people walk in.
    for (const { from, to, kind } of fronts) if (kind === 'wall' || kind.startsWith('window')) box('concrete', STONE, from, KERB, 0.05, to, KERB + 0.42, 0.1);
  }

  private houses(): void {
    const { b } = this, [g0, g1] = GROCERY.door, [p0, p1] = PHARMACY.door, door = [HOME[0] + 11.05, HOME[0] + 12.13] as const, [s0, s1] = [HOME[0] + STAIRS.x[0] - 0.1, HOME[0] + STAIRS.landing + 0.1];
    const kit = { b, board: this.board.bind(this), bulb: this.lantern }, south = new FrontBuilder(kit, FRONT, -1), corner = new FrontBuilder(kit, CORNER.front, 1), west = new FrontBuilder(kit, WEST_HOUSE.front, 1);
    this.shops(FRONT, -1, [
      { from: -14, to: -13.2, kind: 'wall' }, { from: -13.2, to: -7.1, kind: 'open' }, { from: -7.1, to: g0, kind: 'wall' }, { from: g0, to: g1, kind: 'open' }, { from: g1, to: -4.3, kind: 'wall' }, { from: -4.3, to: -2.4, kind: 'open' }, { from: -2.4, to: -1.4, kind: 'wall' },
      { from: -1.4, to: 1.6, kind: 'window-painted' }, { from: 1.6, to: 3.4, kind: 'door' }, { from: 3.4, to: s0, kind: 'wall' },
      { from: s0, to: door[0], kind: 'wall' }, { from: door[0], to: door[1], kind: 'open' }, { from: door[1], to: s1, kind: 'wall' }, { from: s1, to: 10.6, kind: 'window' }, { from: 10.6, to: 13, kind: 'wall' },
    ], PLASTER, 'concrete');
    b.box('concrete', PLASTER, [door[0], KERB + HOUSE_TOP + 0.03, FRONT - 0.06], [door[1], KERB + 3.05, FRONT + 0.1]);
    b.box('concrete', STONE, [door[0] - 0.1, KERB, FRONT - 0.14], [door[1] + 0.1, KERB + 0.02, FRONT + 0.1]);
    south.portal(door[0], door[1], '19');
    for (const x of [door[0] - 1.32, door[1] + 0.86]) { b.model('plant-large', [x, KERB, FRONT - 0.5], x, { scale: 0.8 }); b.solid(...b.boxOf('plant-large', [x, KERB, FRONT - 0.5], x, 0.8)); }
    // Neighbours on both sides, closed.
    const row = (x0: number, x1: number, kinds: readonly Front['kind'][]): Front[] => kinds.map((kind, i) => ({ from: x0 + ((x1 - x0) * i) / kinds.length, to: x0 + ((x1 - x0) * (i + 1)) / kinds.length, kind }));
    this.shops(FRONT, -1, row(-31, -14.05, ['window', 'wall', 'door-painted', 'window', 'wall', 'window-painted', 'door']), '#947f78', 'brick');
    this.shops(FRONT, -1, row(13, 32, ['wall', 'door', 'window', 'wall', 'window-painted', 'door-painted', 'wall']), '#b8b09c', 'concrete');
    this.shops(CORNER.front, 1, [
      { from: CORNER.x[0], to: 13.2, kind: 'wall' }, { from: 13.2, to: 15.8, kind: 'open' }, { from: 15.8, to: p0, kind: 'wall' }, { from: p0, to: p1, kind: 'open' }, { from: p1, to: 18.2, kind: 'wall' }, { from: 18.2, to: 20.9, kind: 'open' }, { from: 20.9, to: 21.6, kind: 'wall' },
      { from: 21.6, to: 24.6, kind: 'window-painted' }, { from: 24.6, to: 26.6, kind: 'door' }, { from: 26.6, to: CORNER.x[1], kind: 'window' },
    ], '#8d7f7a', 'brick');
    this.shops(WEST_HOUSE.front, 1, row(WEST_HOUSE.x[0], WEST_HOUSE.x[1], ['window', 'door-painted', 'wall', 'window-painted']), '#a39a8c', 'brick');
    // Side walls along the avenue.
    for (const [x, side] of [[CORNER.x[0], -1], [WEST_HOUSE.x[1], 1]] as const) {
      const front = side < 0 ? CORNER.front : WEST_HOUSE.front, a = Math.min(x, x + 0.07 * side), c = Math.max(x, x + 0.07 * side);
      b.box('brick', side < 0 ? '#8d7f7a' : '#a39a8c', [a, KERB, STREET.north - 9], [c, CEIL, front], { grain: 2 });
      b.solid([a - 0.1, KERB, STREET.north - 9], [c + 0.1, 5, front]);
    }
    this.fronts(south, corner, west);
    this.signs();
  }

  /** Shops with painted timber, gold letters, lamps and awnings. The open ones let you look at what stands behind the glass. */
  private fronts(south: FrontBuilder, corner: FrontBuilder, west: FrontBuilder): void {
    const { names } = en.signs, look = (paint: string, trim: string, stripe: string, [name, small]: readonly [string, string], font?: string): FrontLook => ({ paint, trim, gilt: '#d3a94f', stripes: ['#ded5bf', stripe], name, small, ...(font ? { font } : {}) });
    const market = look('#1d4735', '#2f654c', '#2f5e46', en.signs.market as [string, string]), pharmacy = look('#1c3347', '#31536c', '#2b4d66', en.signs.pharmacy as [string, string]);
    for (const [front, one, posts, windows, whole] of [
      [south, market, [[-13.52, -13.2], [-7.08, -6.42], [-4.78, -4.32], [-2.4, -2.08]], [[-13.2, -7.1], [-4.3, -2.4]], [-13.56, -2.04]],
      [corner, pharmacy, [[12.86, 13.2], [15.82, 16.38], [17.62, 18.18], [20.9, 21.22]], [[13.2, 15.8], [18.2, 20.9]], [12.82, 21.26]],
    ] as const) {
      for (const [x0, x1] of posts) front.pilaster(x0, x1, 2.68, one.paint, one.trim);
      for (const [x0, x1] of windows) { front.riser(x0, x1, 0.38, 0.1, one.paint, one.trim); front.awning(x0 + 0.04, x1 - 0.04, 2.67, 1.0, 0.36, one.stripes); }
      front.fascia(whole[0], whole[1], 2.72, 3.18, one);
      const n = Math.round((whole[1] - whole[0]) / 2.4);
      for (let i = 0; i < n; i++) front.lamp(whole[0] + ((i + 0.5) * (whole[1] - whole[0])) / n, 3.24);
    }
    const slab = 'Bahnschrift, "Arial Narrow", sans-serif', hand = '"Segoe Script", "Brush Script MT", cursive';
    south.closed(-1.4, 1.6, look('#5b2320', '#7a3630', '#7b2f2a', [names.cafe, ''], hand));
    south.closed(7.72, 10.5, look('#23272e', '#3e4550', '#4a4f58', [names.books, '']));
    const at = (from: number, to: number, count: number, i: number) => [from + ((to - from) * i) / count, from + ((to - from) * (i + 1)) / count] as const;
    south.closed(...at(-31, -14.05, 7, 5), look('#3d2a4a', '#5a4169', '#5b4567', [names.tailor, '']));
    south.closed(...at(13.1, 32, 7, 2), look('#4c5b2e', '#6b7c45', '#6f7f49', [names.florist, ''], hand));
    west.closed(...at(WEST_HOUSE.x[0], WEST_HOUSE.x[1], 4, 3), look('#8a4a1c', '#a8642f', '#a25a28', [names.records, ''], slab));
    west.closed(...at(WEST_HOUSE.x[0], WEST_HOUSE.x[1], 4, 0), look('#1f4d55', '#35707a', '#2f6771', [names.barber, ''], slab));
  }

  private signs(): void {
    const { b } = this;
    // A green cross on an arm. It shines for as long as there is electricity.
    const [x, y, z] = [21.62, 3.1, CORNER.front + 0.62], green = this.shining('#28d98a', 1.5);
    b.box('metal', '#3b3a36', [x - 0.02, y - 0.02, CORNER.front], [x + 0.02, y + 0.02, z - 0.3]);
    b.box('gloss', '#1d6a48', [x - 0.05, y - 0.32, z - 0.11], [x + 0.05, y + 0.32, z + 0.11], { round: 0.01 }); b.box('gloss', '#1d6a48', [x - 0.05, y - 0.11, z - 0.32], [x + 0.05, y + 0.11, z + 0.32], { round: 0.01 });
    for (const side of [-1, 1]) for (const [w, h] of [[0.16, 0.58], [0.58, 0.16]] as const) b.mesh(new THREE.PlaneGeometry(w, h), green, [x + side * (w < h ? 0.053 : 0.0525), y, z], [0, (side * Math.PI) / 2, 0]);
    // Sprayed words, and orders of the city.
    this.board([3.84, 1.6, FRONT - 0.064], Math.PI, 1.5, 0.66, (c, w, h) => { c.clearRect(0, 0, w, h); c.save(); c.translate(w / 2, h / 2); c.rotate(-0.05); c.font = `700 ${h * 0.34}px "Segoe Print", "Comic Sans MS", cursive`; c.textAlign = 'center'; c.fillStyle = 'rgb(152 34 26 / 0.86)'; en.signs.sprayed.forEach((line, i) => c.fillText(line, 0, (i - 0.2) * h * 0.4)); c.restore(); }, { clear: true });
    this.paper('street-order', 'sign', 'quarantine', [6.35, 1.6, -4.83], [0, Math.PI, 0], 0.42, 0.56, '#d9c14b');
    b.box('metal', '#5d5b55', [6.12, KERB, -4.8], [6.17, 1.95, -4.75]); b.box('metal', '#5d5b55', [6.53, KERB, -4.8], [6.58, 1.95, -4.75]);
    b.box('wood', '#8b7a60', [6.1, 1.28, -4.822], [6.6, 1.92, -4.8]); b.solid([6.1, KERB, -4.85], [6.6, 1.95, -4.75]);
  }

  private barriers(): void {
    const { b } = this, places: { at: Vec3; turn: number }[] = [], wobble = (i: number, k: number) => Math.sin(i * 7.3 + k) * 0.05;
    const line = (from: Vec3, to: Vec3, turn: number) => {
      const long = Math.hypot(to[0] - from[0], to[2] - from[2]), n = Math.ceil(long / 1.6);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = from[0] + (to[0] - from[0]) * t, z = from[2] + (to[2] - from[2]) * t;
        // Stands on the pavement where there is one.
        const raised = z > STREET.road[0] || (x > 9.6 && z < STREET.road[1]) || (x < -12.1 && z < STREET.road[1] - 1.9);
        places.push({ at: [x + wobble(i, 1), raised ? KERB : 0, z + wobble(i, 2)], turn: turn + wobble(i, 3) });
      }
    };
    line([STREET.west, 0, FRONT - 0.3], [STREET.west, 0, WEST_HOUSE.front], Math.PI / 2);
    line([STREET.east, 0, FRONT - 0.3], [STREET.east, 0, CORNER.front], Math.PI / 2);
    line([WEST_HOUSE.x[1], 0, STREET.north], [CORNER.x[0], 0, STREET.north], 0);
    b.many('barrier', places);
    // Posts and wire above the concrete.
    const thing = this.add(new Reply('barrier', 'barrier', en.barrier));
    thing.at = [0, 1, STREET.north];
    const fence = (along: 'x' | 'z', at: number, from: number, to: number, turn: number) => {
      const place = (u: number, y: number, d: number): Vec3 => (along === 'x' ? [u, y, at + d] : [at + d, y, u]);
      for (let u = from; u <= to + 0.01; u += (to - from) / Math.round((to - from) / 2.4)) b.box('metal', '#5b5a55', place(u - 0.025, 0, 0.32), place(u + 0.025, 2.3, 0.37), { touch: false });
      for (let i = 0; i < 9; i++) b.box('metal', '#6c6a63', place(from, 0.7 + i * 0.19, 0.34), place(to, 0.706 + i * 0.19, 0.346), { touch: false });
      const n = Math.round((to - from) / 0.42);
      const coil = new THREE.CatmullRomCurve3(Array.from({ length: n * 6 + 1 }, (_, i) => new THREE.Vector3(((i / (n * 6)) - 0.5) * (to - from), Math.sin((i * Math.PI) / 3) * 0.2, Math.cos((i * Math.PI) / 3) * 0.2)));
      b.shape('metal', '#8a887f', new THREE.TubeGeometry(coil, n * 12, 0.007, 3), place((from + to) / 2, 2.4, 0.34), [0, turn, 0]);
      b.solid(place(from, 0, -0.3), place(to, 4, 0.4));
      b.owned({ thing }, () => { b.touch(place(from, 0, -0.3), place(to, 2.3, 0.4)); });
    };
    fence('z', STREET.west, WEST_HOUSE.front, FRONT, Math.PI / 2);
    fence('z', STREET.east, CORNER.front, FRONT, Math.PI / 2);
    fence('x', STREET.north, WEST_HOUSE.x[1], CORNER.x[0], 0);
    // Orders hang on the wire, readable from inside.
    const order = (at: Vec3, turn: number) => this.board(at, turn, 1.5, 0.75, (c, w, h) => {
      c.fillStyle = '#c9b23c'; c.fillRect(0, 0, w, h);
      for (let i = -2; i < 16; i++) { c.fillStyle = '#26231f'; c.beginPath(); c.moveTo(i * 44, 0); c.lineTo(i * 44 + 22, 0); c.lineTo(i * 44 - 14, h * 0.14); c.lineTo(i * 44 - 36, h * 0.14); c.fill(); }
      letters(c, en.signs.line[0]!, w / 2, h * 0.42, h * 0.27, '#26231f', { fit: w * 0.9 }); letters(c, en.signs.line[1]!, w / 2, h * 0.72, h * 0.16, '#26231f', { fit: w * 0.9 }); weather(c, w, h, 0.8, 3);
    });
    order([-1.2, 1.55, STREET.north + 0.4], 0); order([STREET.west + 0.42, 1.55, -14], Math.PI / 2); order([STREET.east - 0.36, 1.55, -14], -Math.PI / 2);
  }

  private furniture(): void {
    const { b } = this;
    const put = (name: 'trash-can' | 'trash-can-rusted' | 'utility-box' | 'hydrant' | 'tyre' | 'trashbag' | 'wheelchair', at: Vec3, turn = 0, scale = 1, solid = true) => {
      b.model(name, at, turn, { scale }); if (solid) b.solid(...b.boxOf(name, at, turn, scale));
    };
    LAMPS.forEach((at) => {
      b.model('street-lamp', at, 0, { touch: false });
      b.mesh(new THREE.SphereGeometry(0.05, 12, 8), this.lantern, [at[0], KERB + 3.36, at[2]]);
      b.touch([at[0] - 0.08, at[1], at[2] - 0.08], [at[0] + 0.08, 3, at[2] + 0.08]); b.solid([at[0] - 0.12, at[1], at[2] - 0.12], [at[0] + 0.12, 3, at[2] + 0.12]);
    });
    put('trash-can', [4.1, KERB, FRONT - 0.42], 0.2); put('trash-can-rusted', [-1.75, KERB, FRONT - 0.42], 2.6); put('trash-can', [CORNER.x[1] - 8.7, KERB, CORNER.front + 0.45], 1.1);
    put('trashbag', [4.72, KERB, FRONT - 0.45], 0.4); put('trashbag', [4.45, KERB, FRONT - 0.9], 1.7, 0.9); put('trashbag', [5.05, KERB, FRONT - 0.85], 3.1, 0.8, false); put('trashbag', [-1.2, KERB, FRONT - 0.5], 2.2);
    put('utility-box', [9.6, KERB, FRONT - 0.35], Math.PI); put('utility-box', [-13.6, KERB, -27.8 - 0.6], 0);
    put('hydrant', [11.8, KERB, -4.95], 0.4); put('hydrant', [-13.2, KERB, -26.8], 2);
    put('tyre', [15.2, 0.02, -7.0], 0.4); 
    put('wheelchair', [14.6, KERB, -25.4], 2.4);
    // Somebody meant to leave and did not get far.
    for (const [id, name, at, turn, scale] of [
      ['luggage-1', 'suitcase', [1.9, 0, -13.2], 0.9, 1], ['luggage-2', 'suitcase-stickers', [2.7, 0, -12.7], 2.4, 1],
      ['luggage-3', 'box', [-3.2, KERB, -1.4], 0.6, 1], ['luggage-4', 'box', [-9.1, KERB, -1.0], 2.0, 0.9], ['luggage-5', 'crate', [-7.9, KERB, -0.9], 0.3, 1],
    ] as const) { this.luggage(id, name, at, turn, scale); if (id !== 'luggage-4') b.solid(...b.boxOf(name, at, turn, scale)); }
  }

  /** Chooses how finely each car is drawn, the same for every step of one picture. */
  look(eyes: THREE.Camera): void { for (const car of this.near) car.update(eyes); }

  /** Glass on its way down, and the cars that can be opened. */
  private readonly falling: Shards[] = [];
  readonly parked: { lock: CarLock; boot: Boot; doors: CarDoor[]; at: Vec3 }[] = [];
  /** Which cars somebody locked. The first ones never are, because their seats could always be searched. */
  lockCars(seed: number): void {
    const random = seeded((seed ^ 0x2545f491) >>> 0);
    for (const { lock, boot } of this.parked) {
      const [held, shut, armed] = [random(), random(), random()], easy = ['boot-hatch', 'boot-van', 'boot-saloon'].includes(boot.id);
      lock.held = !easy && held < CAR_LOCKS.locked;
      lock.armed = lock.held && armed < CAR_LOCKS.alarm;
      boot.locked = boot.id === 'boot-estate' || shut < CAR_LOCKS.bootLocked;
    }
  }
  override update(seconds: number, player: Walker): void {
    super.update(seconds, player);
    for (let i = this.falling.length; i--;) if (!this.falling[i]!.update(seconds)) this.falling.splice(i, 1);
    for (const { lock, at } of this.parked) {
      if (!lock.alarm) continue;
      const before = Math.floor(lock.alarm / 0.8);
      lock.alarm = Math.max(0, lock.alarm - seconds);
      if (Math.floor(lock.alarm / 0.8) !== before) this.onNoise('horn', this.toFlat(at));
    }
  }

  /** Boxes and cases tell from outside whether there is anything to find in this place. They go when it is empty. */
  private load(body: CarBody, place: string, packed: readonly Packed[], first = 1): void {
    const { b } = this, pieces = packed.map(({ name, at, turn = 0, scale = 1, flat }) => {
      // Lying down, half its thickness is under its middle, and its handle points to the back of the car.
      const long = (boundsOf(name).max[1]! * scale) / 2, thick = boundsOf(name).max[2]! * scale;
      const piece = b.detached(() => { b.model(name, flat ? [0, thick, long] : [0, 0, 0], 0, { scale, touch: false, tilt: flat ? [-Math.PI / 2, 0, 0] : undefined });
        // An open crate with nothing in it would say the opposite.
        if (name === 'crate') b.model('box', [0, 0.02 * scale, 0], Math.PI / 2 + 0.05, { scale: scale * 0.74, touch: false });
      });
      piece.position.set(...at); piece.rotation.y = turn; piece.name = `cargo-${place}`; piece.visible = false;
      body.carry(piece);
      return piece;
    });
    const show = () => { const n = piecesFor(this.belongings.store(place).stacks.length, pieces.length, first); pieces.forEach((piece, i) => { piece.visible = i < n; }); };
    this.belongings.listen((changed) => { if (!changed || changed === place) show(); });
    show();
  }

  private cars(): void {
    const { b } = this, materials = carMaterials(this.light);
    const park = (name: CarName, at: Vec3, turn: number, options: CarOptions, opens = true) => {
      const { width, height, length } = CARS[name], group = makeCar(name, options, materials), size: Vec3 = [width, height, length], tops = CAR_TOPS[name];
      group.position.set(...at); group.rotation.y = turn; b.root.add(group);
      group.traverse((one) => { if (one instanceof THREE.LOD) { one.autoUpdate = false; this.near.push(one); } });
      if (!opens) return b.block(at, size, turn, undefined, tops);
      const body = group.userData.body as CarBody, lock: CarLock = { held: true, alarm: 0, armed: false }, sin = Math.sin(turn), cos = Math.cos(turn);
      const put = (x: number, y: number, z: number): Vec3 => [at[0] + x * cos + z * sin, y, at[2] - x * sin + z * cos];
      const lip = lipOf(name), boot = this.add(new Boot(`boot-${name}`, (angle) => body.turn('boot', angle), { at, turn, lip }));
      boot.at = put(0, 0.9, lip[2]);
      this.belongings.addStore(new Store(boot.id, ...BOOT_SIZE[name] ?? [7, 4]));
      const seats = `car-${name}`, doors = (['left', 'right'] as const).map((side) => {
        const [x, y, z] = lipOf(name, side), out = side === 'left' ? 1 : -1, hinge = hingeOf(name, side), long = hinge[2] - z;
        // The window lies above the middle of the door, a little further in.
        const shards = new Shards([x * 0.93, y + 0.24, z + long * 0.42], out, long * 0.6, materials.crumbs);
        const door = this.add(new CarDoor(`${seats}-${side}`, seats, lock, (angle) => body.turn(side, angle), (gone, now) => {
          body.shatter(side, gone);
          if (!gone) return void shards.mesh.removeFromParent();
          group.add(shards.mesh);
          if (now) this.falling.push(shards); else shards.settle();
        }, { at, turn: turn - out * (Math.PI / 2), lip: [out * z, y, -out * x], roll: UPRIGHT }));
        door.at = put(x, 0.9, z + long / 2);
        // Wider than the car itself, so that hands meet it first.
        const half = long / 2 + 0.04, [cx, , cz] = b.world(put(out * (width / 2), 0, z + long / 2)), q = { x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) };
        b.physics.addBox([cx - 0.03, 0.3, cz - half], [cx + 0.03, height - 0.06, cz + half], LAYER.touch, { thing: door }, undefined, q);
        return door;
      });
      this.belongings.addStore(new Store(seats, 6, 3));
      this.load(body, boot.id, CARGO[name].boot); this.load(body, seats, CARGO[name].seats, 2);
      this.parked.push({ lock, boot, doors, at: put(0, 0.8, length * 0.4) });
      // Only the back of the car leads into its boot.
      const n = Math.max(1, tops.filter(([, to]) => to! <= hingeOf(name, 'boot')[2] + 0.12).length);
      b.block(at, size, turn, { thing: boot }, tops.slice(0, n)); b.block(at, size, turn, undefined, tops.slice(n), false);
    };
    const S = Math.PI / 2;
    park('estate', [-14.2, 0, -5.9], S + 0.03, { colour: '#6a2c22' });
    park('hatch', [-6.9, 0, -6.6], S - 0.16, { colour: '#a3aaa4', flat: [1] });
    park('van', [6.2, 0, -7.4], -S + 0.24, { colour: '#c9c6ba', flat: [0, 3] });
    park('saloon', [-3.4, 0, -16.6], 2.35, { colour: '#2f4450' });
    park('sport', [0.4, 0, -19.3], 1.72, { colour: '#5d6a4c' });
    park('limousine', [15.6, 0, -22.7], -S - 0.04, { colour: '#1f2223', flat: [2] });
    park('coupe', [5.6, 0, -26.1], 0.12, { colour: '#8d887a' });
    park('hatch', [-8.6, 0, -34.4], 3.3, { colour: '#41515b' }, false); park('van', [27, 0, -12], S + 0.4, { colour: '#59664f' }, false); park('coupe', [-25.6, 0, -10.4], S - 0.3, { colour: '#77675a' }, false);
    for (const [x, z, turn] of [[17.4, -6.0, S], [-16.6, -22.9, S + 0.05]] as const) { b.model('covered-car', [x, 0, z], turn, { touch: false }); b.block([x, 0, z], [1.78, 1.4, 4.36], turn, undefined, CAR_TOPS['covered-car']); }
  }

  /** Everything solid that stands in the street throws a shadow. */
  private castShadows(): void {
    this.root.traverse((object) => {
      if (object instanceof THREE.Mesh && !(object.material as THREE.Material).transparent) object.layers.enable(CASTS);
    });
  }

  override relight(day: DayLight): void {
    super.relight(day);
    const { light } = this, dark = 1 - Math.min(1, day.ambient[1] / 0.12);
    light.uHorizon.value.set(...day.horizon); light.uZenith.value.set(...day.zenith); light.uSun.value.set(...day.sun); light.uAmbient.value.set(...day.ambient);
    const on = this.power && dark > 0.05;
    this.lantern.emissiveIntensity = on ? 5 : 0;
    for (const lamp of light.uLampLight.value) lamp.set(9, 6.4, 3.6).multiplyScalar(on ? 0.4 + 0.6 * dark : 0);
  }
}
