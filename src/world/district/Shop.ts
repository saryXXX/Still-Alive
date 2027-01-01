import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import type { DayLight } from '../dayLight';
import type { Shelf } from '../apartment/Frame';
import { en } from '../../i18n/en';
import { barred, Reply } from '../apartment/interactables';
import { gilded } from './fronts';
import { DOOR_TOP, type Opening } from '../apartment/Site';
import { KERB } from './layout';
import { createPlaceLight, setOpening, shineIn, skyLight, throughOpening } from './light';
import { DistrictPlace, type PlaceParts } from './Place';

export interface ShopPlan { name: 'grocery' | 'pharmacy' | 'laundry'; x: readonly [number, number]; z: readonly [number, number]; /** Height of the room. */ high: number; door: readonly [number, number]; /** A locked room behind the shop: its door, how far it reaches along the back wall, and how deep it is. An open one holds what people forgot, and anybody can take it. */ store: { door: readonly [number, number]; x: readonly [number, number]; deep: number; open?: boolean }; windows: readonly (readonly [number, number])[]; /** The street lies north (-1) or south (1) of the shop. */ out: 1 | -1; paint: string; floor: string; /** Painted timber of the windows and the door, and the small panes above them. */ frame: string; panes: readonly [string, string]; }

/** Boards of the steel shelves, by height, with the free space above each. */
const BOARDS = [[0.59, 0.44], [1.06, 0.45], [1.54, 0.4]] as const;
export const SHELF_WIDE = 1.02, SHELF_DEEP = 0.467;
/** Right behind the glass daylight is strong. Paler things would lose their colours there. */
const dim = (colour: string): string => `#${new THREE.Color(colour).multiplyScalar(0.42).getHexString()}`;
/** Height of the boards in the shop windows, and of the step at their back. */
const STAGE = 0.42, STEP = 0.16;
const SCALE = 0.093, GLASS_TOP = 2.95, SILL = 0.38;
export type Side = 'north' | 'south' | 'east' | 'west';
const TOWARD: Record<Side, readonly [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };

/** A shop on the ground floor: one room with a glass front. Its floor is at height 0. */
export abstract class Shop extends DistrictPlace {
  protected readonly tubes = this.shining('#eef4ea', 2.4);
  protected readonly face: number;

  constructor(parts: PlaceParts, protected readonly plan: ShopPlan) {
    super(parts, createPlaceLight([plan.x[0], KERB, plan.z[0]], [plan.x[1], KERB + plan.high, plan.z[1]], { place: plan.name }), [0, KERB, 0]);
    this.ceiling = plan.high;
    const { b } = this, [x0, x1] = plan.x, [z0, z1] = plan.z, { out, high } = plan;
    this.face = out < 0 ? z0 : z1;
    b.box('terrazzo', plan.floor, [x0 - 0.1, -0.12, z0 - 0.3], [x1 + 0.1, 0.001, z1 + 0.3], { grain: 0 });
    b.solid([x0 - 0.1, -0.3, z0 - 0.3], [x1 + 0.1, 0, z1 + 0.3]);
    b.footprints.length = 0;
    b.box('wall', '#c9c5b8', [x0 - 0.1, high, z0 - 0.15], [x1 + 0.1, high + 0.1, z1 + 0.15]);
    this.wall('z', x0 - 0.1, x0, z0, z1, [null, plan.paint]);
    this.wall('z', x1, x1 + 0.1, z0, z1, [plan.paint, null]);
    const back = out < 0 ? z1 : z0;
    this.wall('x', out < 0 ? back : back - 0.1, out < 0 ? back + 0.1 : back, x0, x1, out < 0 ? [plan.paint, '#a3a196'] : ['#a3a196', plan.paint], [{ from: plan.store.door[0], to: plan.store.door[1], y0: 0, y1: DOOR_TOP }]);
    this.storeroom(back);
    const holes: Opening[] = [...plan.windows.map(([from, to]) => ({ from, to, y0: SILL, y1: GLASS_TOP })), { from: plan.door[0], to: plan.door[1], y0: 0, y1: GLASS_TOP }].sort((a, c) => a.from - c.from);
    this.wall('x', out < 0 ? z0 - 0.14 : z1, out < 0 ? z0 : z1 + 0.14, x0, x1, out < 0 ? [null, plan.paint] : [plan.paint, null], holes);
    for (const w of plan.windows) this.shopWindow(w);
    this.entrance();
    const open = plan.windows.reduce((s, [a, c]) => s + c - a, plan.door[1] - plan.door[0]);
    const wide = [...plan.windows].sort((a, c) => c[1] - c[0] - (a[1] - a[0]))[0]!, rest = plan.windows.find((w) => w !== wide);
    const y = KERB + (SILL + GLASS_TOP) / 2, tall = (GLASS_TOP - SILL) / 2;
    setOpening(this.light, 0, [(wide[0] + wide[1]) / 2, y, this.face], [(wide[1] - wide[0]) / 2, tall, 0], [0, 0, -out]);
    setOpening(this.light, 1, [(plan.door[0] + plan.door[1]) / 2, KERB + 1.45, this.face], [(plan.door[1] - plan.door[0]) / 2, 1.45, 0], [0, 0, -out]);
    if (rest) setOpening(this.light, 2, [(rest[0] + rest[1]) / 2, y, this.face], [(rest[1] - rest[0]) / 2, tall, 0], [0, 0, -out]);
    this.share = (open * 2.5) / ((x1 - x0) * (z1 - z0));
  }
  private readonly share: number;

  /** Behind the shop: bare walls, a steel door, and shelves that the crowd never reached. */
  private storeroom(back: number): void {
    const { b, plan: { store: { door: [d0, d1], x: [x0, x1], deep, open }, name, out, high } } = this, way = -out, near = back + way * 0.1, far = near + way * deep, z0 = Math.min(near, far), z1 = Math.max(near, far), grey = '#a3a196';
    b.box('concrete', '#8b877d', [x0 - 0.1, -0.12, z0 - 0.1], [x1 + 0.1, 0.0005, z1 + 0.1], { grain: 0 });
    b.solid([x0 - 0.1, -0.3, z0 - 0.1], [x1 + 0.1, 0, z1 + 0.1]);
    b.box('wall', '#8f8c82', [x0 - 0.1, high, z0 - 0.1], [x1 + 0.1, high + 0.1, z1 + 0.1]);
    this.wall('z', x0 - 0.1, x0, z0, z1, [null, grey]); this.wall('z', x1, x1 + 0.1, z0, z1, [grey, null]);
    this.wall('x', way > 0 ? far : far - 0.1, way > 0 ? far + 0.1 : far, x0 - 0.1, x1 + 0.1, way > 0 ? [grey, null] : [null, grey]);
    const middle = back + way * 0.05;
    this.casing('x', Math.min(back, near), Math.max(back, near), { from: d0, to: d1, y0: 0, y1: DOOR_TOP });
    const leaf = this.door(`${name}-store-door`, 'x', middle, d0, d1, [name, name], {
      name: 'storeDoor', into: way as 1 | -1, ...(open ? {} : { make: barred(en.storeLocked) }),
      leaf: (a0, a1, top) => {
        b.box('metal', '#6d736b', [a0, 0.008, middle - 0.021], [a1, top, middle + 0.021], { grain: 1, round: 0.004 });
        for (const side of [-1, 1]) {
          const face = (d: number, e: number): [number, number] => (side > 0 ? [middle + d, middle + e] : [middle - e, middle - d]);
          for (const [y0, y1] of [[0.16, 0.92], [1.1, top - 0.14]] as const) { const [p, q] = face(0.021, 0.025); b.box('metal', '#757b73', [a0 + 0.1, y0, p], [a1 - 0.1, y1, q], { round: 0.003 }); }
          { const [p, q] = face(0.021, 0.029); b.box('metal', '#8f8d85', [a0 + 0.028, 0.92, p], [a0 + 0.078, 1.1, q], { round: 0.004 }); }
          { const [p, q] = face(0.029, 0.066); b.box('metal', '#a19a8c', [a0 + 0.045, 1.0, p], [a0 + 0.062, 1.017, q], { round: 0.004 }); }
          { const [p, q] = face(0.055, 0.07); b.box('metal', '#a19a8c', [a0 + 0.045, 0.999, p], [a0 + 0.17, 1.018, q], { round: 0.005 }); }
        }
      },
    });
    leaf.title = en.storeDoor;
    // Shelves along the far wall, and boxes that nobody unpacked.
    const side: Side = way > 0 ? 'north' : 'south', count = Math.floor((x1 - x0 - 0.1) / 1.03);
    for (let i = 0; i < count; i++) this.rack(x0 + 0.56 + i * 1.03, far - way * (SHELF_DEEP / 2 + 0.03), side, i < 2 ? `${name}-${open ? 'lost' : 'store'}-${i + 1}` : undefined);
    const corner = d0 - x0 > x1 - d1 ? x0 + 0.4 : x1 - 0.4;
    for (const [dx, dy, turn, scale] of [[0, 0, 0.2, 1], [0.05, 0.34, 0.5, 0.85]] as const) b.model('box', [corner + dx, dy, near + way * 0.42], turn, { scale });
    b.solid(...b.boxOf('box', [corner, 0, near + way * 0.42], 0.2));
    b.mesh(new THREE.PlaneGeometry(0.14, 1.1), this.tubes, [(x0 + x1) / 2, high - 0.03, (z0 + z1) / 2], [Math.PI / 2, 0, 0]);
  }

  private at(x: number, y: number, d: number): Vec3 { return [x, y, this.face + d * this.plan.out]; }
  private span(x0: number, y0: number, d0: number, x1: number, y1: number, d1: number): [Vec3, Vec3] {
    const p = this.at(x0, y0, d0), q = this.at(x1, y1, d1);
    return [[x0, y0, Math.min(p[2], q[2])], [x1, y1, Math.max(p[2], q[2])]];
  }

  private shopWindow([x0, x1]: readonly [number, number]): void {
    const { b, plan: { frame, panes: tints } } = this, t = 0.055, high = 2.4;
    const bar = (a: number, c: number, p: number, q: number, d0 = 0.045, d1 = 0.115) => b.box('gloss', frame, ...this.span(a, c, d0, p, q, d1), { round: 0.007 });
    bar(x0, SILL, x1, SILL + t); bar(x0, GLASS_TOP - t, x1, GLASS_TOP); bar(x0, high, x1, high + 0.05);
    const panes = Math.max(1, Math.round((x1 - x0) / 1.6)), wide = (x1 - x0 - t) / panes;
    for (let i = 0; i <= panes; i++) { const x = x0 + t / 2 + wide * i; bar(x - t / 2, SILL + t, x + t / 2, GLASS_TOP - t); }
    // A bead of brass around every large pane, and small tinted ones in lead above.
    for (let i = 0; i < panes; i++) {
      const p = x0 + t + wide * i, q = p + wide - t, bead = (a: number, c: number, e: number, f: number) => b.box('metal', '#b58d45', ...this.span(a, c, 0.078, e, f, 0.092), { touch: false, round: 0.003 });
      bead(p, SILL + t, q, SILL + t + 0.012); bead(p, high - 0.012, q, high); bead(p, SILL + t + 0.012, p + 0.012, high - 0.012); bead(q - 0.012, SILL + t + 0.012, q, high - 0.012);
      const n = Math.max(2, Math.round((q - p) / 0.36)), w = (q - p) / n;
      for (let k = 0; k < n; k++) {
        b.box('glass', tints[(i * n + k) % 2]!, ...this.span(p + k * w, high + 0.05, 0.078, p + (k + 1) * w, GLASS_TOP - t, 0.082));
        if (k) bar(p + k * w - 0.007, high + 0.05, p + k * w + 0.007, GLASS_TOP - t, 0.07, 0.09);
      }
    }
    b.box('glass', '#b9ccd2', ...this.span(x0 + t, SILL + t, 0.078, x1 - t, high, 0.082));
  }

  /** A painted door with a tall pane and brass, beside a fixed pane. */
  private entrance(): void {
    const { b, plan: { door: [x0, x1], name, frame, panes } } = this, split = x1 - 0.98;
    const bar = (a: number, c: number, p: number, q: number) => b.box('gloss', frame, ...this.span(a, c, 0.03, p, q, 0.12), { round: 0.007 });
    bar(x0, 0, x0 + 0.045, GLASS_TOP); bar(x1 - 0.02, 0, x1, GLASS_TOP); bar(split - 0.045, 0, split, DOOR_TOP); bar(x0 + 0.045, DOOR_TOP, x1 - 0.02, DOOR_TOP + 0.07); bar(x0 + 0.045, GLASS_TOP - 0.05, x1 - 0.02, GLASS_TOP);
    const n = 4, w = (x1 - x0 - 0.065) / n;
    for (let k = 0; k < n; k++) { const x = x0 + 0.045 + k * w; b.box('glass', panes[k % 2]!, ...this.span(x, DOOR_TOP + 0.07, 0.068, x + w, GLASS_TOP - 0.05, 0.072)); if (k) bar(x - 0.008, DOOR_TOP + 0.07, x + 0.008, GLASS_TOP - 0.05); }
    if (split - x0 > 0.15) { b.box('glass', '#b9ccd2', ...this.span(x0 + 0.045, 0.3, 0.068, split - 0.045, DOOR_TOP, 0.072)); bar(x0 + 0.045, 0, split - 0.045, 0.3); b.solid(...this.span(x0, 0, 0.02, split - 0.01, DOOR_TOP, 0.12)); }
    const middle = this.at(0, 0, 0.07)[2];
    this.door(`${name}-door`, 'x', middle, split, x1 - 0.02, [name, 'street'], { name: 'shopDoor', into: -this.plan.out as 1 | -1, leaf: (a0, a1, top) => {
      const t = 0.1, brass = '#c39a4b', half = 0.022, m = (a0 + a1) / 2;
      const box = (material: 'gloss' | 'metal' | 'glass', c: string, u0: number, y0: number, u1: number, y1: number, d0: number, d1: number, round = 0) => b.box(material, c, [u0, y0, middle + d0], [u1, y1, middle + d1], { round, grain: 1 });
      box('gloss', frame, a0, 0.008, a0 + t, top, -half, half, 0.004); box('gloss', frame, a1 - t, 0.008, a1, top, -half, half, 0.004);
      box('gloss', frame, a0 + t, 0.008, a1 - t, 0.62, -half, half, 0.004); box('gloss', frame, a0 + t, top - t, a1 - t, top, -half, half, 0.004);
      box('glass', '#c4d4d6', a0 + t, 0.62, a1 - t, top - t, -0.004, 0.004);
      for (const s of [-1, 1]) {
        const face = (d0: number, d1: number): [number, number] => (s > 0 ? [d0, d1] : [-d1, -d0]);
        box('metal', brass, a0 + 0.02, 0.03, a1 - 0.02, 0.2, ...face(half, half + 0.003), 0.001);
        box('gloss', frame, a0 + t + 0.02, 0.26, a1 - t - 0.02, 0.56, ...face(half, half + 0.012), 0.008);
        for (const [u0, v0, u1, v1] of [[a0 + t, 0.62, a0 + t + 0.014, top - t], [a1 - t - 0.014, 0.62, a1 - t, top - t], [a0 + t + 0.014, 0.62, a1 - t - 0.014, 0.634], [a0 + t + 0.014, top - t - 0.014, a1 - t - 0.014, top - t]] as const) box('metal', brass, u0, v0, u1, v1, ...face(0.004, 0.018), 0.003);
        // A twisted bar across the pane to push, on two brackets.
        for (const u of [a0 + 0.05, a1 - 0.05]) b.tube('metal', brass, [u, 1.05, middle + s * (half + 0.024)], 0.05, 0.012, 0.016, { touch: false, turn: [Math.PI / 2, 0, 0], segments: 12 });
        b.tube('metal', brass, [m, 1.05, middle + s * (half + 0.05)], a1 - a0 - 0.06, 0.0125, 0.0125, { touch: false, turn: [0, 0, Math.PI / 2], segments: 12 });
        for (const u of [a0 + 0.03, a1 - 0.03]) b.ball('metal', brass, [u, 1.05, middle + s * (half + 0.05)], [0.019, 0.019, 0.019]);
      }
    } });
  }

  /** Writing in gold on the glass, read from the street. */
  protected onGlass(x: number, y: number, w: number, [large, small]: readonly [string, string]): void {
    this.board(this.at(x, y, 0.0835), this.plan.out > 0 ? 0 : Math.PI, w, w * 0.24, (c, cw, ch) => {
      c.clearRect(0, 0, cw, ch); gilded(c, large, cw / 2, ch * 0.36, ch * 0.5, '#d3a94f', '"Segoe Script", "Brush Script MT", cursive', cw * 0.96); gilded(c, small, cw / 2, ch * 0.8, ch * 0.24, '#d3a94f', undefined, cw * 0.8);
    }, { clear: true, pixels: 768, glow: 0.75 });
  }

  // ---------------------------------------------------------------- what stands in the windows
  /** Two steps of polished wood behind the glass, with a rail toward the shop. `d` counts from the glass into the room. */
  protected stage([x0, x1]: readonly [number, number], cloth: string): void {
    const { b } = this, a = x0 + 0.04, c = x1 - 0.04, thing = this.things.find((one) => one.id === `${this.plan.name}-display`) ?? this.add(new Reply(`${this.plan.name}-display`, 'display', en.displays[this.plan.name]));
    thing.at = this.at((x0 + x1) / 2, 0.9, -0.3);
    b.owned({ thing }, () => {
      b.box('wood', '#5d3b24', ...this.span(a, 0, -0.64, c, STAGE, -0.03)); b.box('wood', '#6f4a2e', ...this.span(a, STAGE, -0.62, c, STAGE + STEP, -0.34), { round: 0.004 });
      b.touch(...this.span(a, STAGE, -0.62, c, STAGE + 0.75, -0.05));
    });
    b.box('cloth', dim(cloth), ...this.span(a + 0.02, STAGE, -0.34, c - 0.02, STAGE + 0.004, -0.045), { touch: false });
    b.box('cloth', dim(cloth), ...this.span(a + 0.02, STAGE + STEP, -0.6, c - 0.02, STAGE + STEP + 0.004, -0.345), { touch: false });
    b.box('cloth', dim(cloth), ...this.span(a + 0.02, STAGE, -0.34, c - 0.02, STAGE + STEP + 0.004, -0.336), { touch: false });
    b.solid(...this.span(a, 0, -0.64, c, 1.1, -0.02));
    b.tube('metal', '#b58d45', this.at((a + c) / 2, 1.16, -0.63), c - a, 0.011, 0.011, { touch: false, turn: [0, 0, Math.PI / 2], segments: 10 });
    for (let i = 0, n = Math.max(2, Math.round((c - a) / 1.2)); i <= n; i++) b.tube('metal', '#b58d45', this.at(a + 0.02 + ((c - a - 0.04) * i) / n, (STAGE + STEP + 1.16) / 2, -0.63), 1.16 - STAGE - STEP, 0.009, 0.009, { touch: false, segments: 10 });
  }
  /** On the lower step in front, or on the higher one behind. */
  private standAt(x: number, d: number, up = 0): Vec3 { return this.at(x, STAGE + 0.004 + (d > 0.34 ? STEP : 0) + up, -d); }

  protected bottle(x: number, d: number, colour: string, h = 0.3, r = 0.038, cork = '#3b2418', label = '#d9cfb4'): void {
    const { b } = this, p = this.standAt(x, d), points = [[0, 0], [r, 0.004], [r, h * 0.55], [r * 0.9, h * 0.63], [r * 0.36, h * 0.76], [r * 0.33, h * 0.95], [0, h * 0.95]].map(([a, y]) => new THREE.Vector2(a!, y!));
    b.shape('gloss', dim(colour), new THREE.LatheGeometry(points, 16), p);
    b.tube('matte', cork, [p[0], p[1] + h * 0.95, p[2]], h * 0.09, r * 0.4, r * 0.38, { touch: false, segments: 12 });
    b.tube('cloth', dim(label), [p[0], p[1] + h * 0.3, p[2]], h * 0.24, r * 1.015, r * 1.015, { touch: false, open: true, segments: 16 });
  }
  /** Packets piled up, one less in every row. */
  protected pile(x: number, d: number, [w, h, t]: Vec3, row: number, colours: readonly [string, string]): void {
    const { b } = this;
    for (let k = 0; k < row; k++) for (let i = 0; i < row - k; i++) {
      const [px, py, pz] = this.standAt(x + (i - (row - k - 1) / 2) * (w + 0.006), d, k * h);
      b.box('matte', dim(colours[0]), [px - w / 2, py, pz - t / 2], [px + w / 2, py + h - 0.001, pz + t / 2], { touch: false, round: 0.002 });
      for (const s of [-1, 1]) b.box('matte', dim(colours[1]), [px - w / 2 + 0.008, py + h * 0.25, pz + s * (t / 2 + 0.0006) - 0.0005], [px + w / 2 - 0.008, py + h * 0.62, pz + s * (t / 2 + 0.0006) + 0.0005], { touch: false });
    }
  }
  /** A round basket with something in it. */
  protected basket(x: number, d: number, r: number, what: readonly string[], size: number, long = 1): void {
    const { b } = this, [px, py, pz] = this.standAt(x, d), h = r * 0.55;
    b.tube('wood', '#8f6a3c', [px, py + h / 2, pz], h, r, r * 0.8, { touch: false, open: true, segments: 26 }); b.tube('wood', '#6d4d2a', [px, py + h * 0.62, pz], 0.01, r * 0.92, r * 0.92, { touch: false, segments: 26 });
    for (const [y, k] of [[0.18, 0.835], [0.5, 0.905], [0.98, 1]] as const) b.shape('wood', '#a67c49', new THREE.TorusGeometry(r * k, 0.0085, 7, 30).rotateX(Math.PI / 2), [px, py + h * y, pz]);
    for (let i = 0, n = Math.round((r / size) ** 2 * 1.25 / long); i < n; i++) { const a = i * 2.39996, q = Math.sqrt((i + 0.5) / n) * (r - size * 1.1); b.ball('gloss', dim(what[i % what.length]!), [px + Math.cos(a) * q, py + h * 0.72 + size * 0.7 + (1 - q / r) * size * 1.1, pz + Math.sin(a) * q], [size * long, size * 0.93, size], [0, a * 1.7, 0]); }
  }
  /** Small card with a price that no longer matters. */
  protected card(x: number, d: number, colour = '#efe6cd'): void {
    const p = this.standAt(x, d);
    this.b.box('cloth', dim(colour), [p[0] - 0.05, p[1], p[2] - 0.002], [p[0] + 0.05, p[1] + 0.07, p[2] + 0.002], { touch: false, turn: [-0.2 * this.plan.out, 0, 0] });
    for (const y of [0.026, 0.044]) this.b.box('matte', '#7b2a22', [p[0] - 0.032, p[1] + y, p[2] + this.plan.out * 0.008 - 0.001], [p[0] + 0.03, p[1] + y + 0.008, p[2] + this.plan.out * 0.008 + 0.001], { touch: false, turn: [-0.2 * this.plan.out, 0, 0] });
  }
  /** Framed picture on an easel at the back of a window. */
  protected poster(x: number, y: number, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void): void {
    this.b.box('wood', '#c39a4b', ...this.span(x - w / 2 - 0.025, y - h / 2 - 0.025, -0.605, x + w / 2 + 0.025, y + h / 2 + 0.025, -0.58), { touch: false, round: 0.006 });
    this.board(this.at(x, y, -0.578), this.plan.out > 0 ? 0 : Math.PI, w, h, (c, cw, ch) => { draw(c, cw, ch); c.fillStyle = 'rgb(14 10 8 / 0.5)'; c.fillRect(0, 0, cw, ch); }, { pixels: 384 });
  }

  /** Steel shelves against (x, z), looking toward `side`. With an id they can be searched. */
  protected rack(x: number, z: number, side: Side, id?: string): void {
    const { b } = this, [fx, fz] = TOWARD[side], along = [fz, -fx] as const, wide = SHELF_WIDE - 0.08, deep = SHELF_DEEP - 0.06;
    const turn = fx ? Math.PI / 2 : 0, box = b.boxOf('shelves', [x, 0, z], turn, SCALE);
    b.model('shelves', [x, 0, z], turn, { scale: SCALE, touch: false });
    b.solid(box[0], box[1]);
    if (!id) { b.touch(box[0], box[1]); return; }
    const shelf = ([y, clear]: readonly [number, number]): Shelf => ({
      corner: [x - (along[0] * wide) / 2 - (fx * deep) / 2, y, z - (along[1] * wide) / 2 - (fz * deep) / 2], across: [along[0] * wide, along[1] * wide], forward: [fx * deep, fz * deep], clear, part: null,
    });
    this.shelving(id, id.includes('-lost-') ? 'lostShelf' : 'shelf', [x, 1, z], 6, 2, BOARDS.map(shelf));
    // Prices along the edges, for things that are long gone.
    for (const [y] of BOARDS) for (const u of [-0.34, -0.1, 0.17, 0.36]) {
      const px = x + along[0] * u + fx * (SHELF_DEEP / 2 + 0.004), pz = z + along[1] * u + fz * (SHELF_DEEP / 2 + 0.004), hx = Math.abs(along[0]) * 0.03 + 0.002, hz = Math.abs(along[1]) * 0.03 + 0.002;
      b.box('cloth', u > 0.3 ? '#c9b23c' : '#e2dccb', [px - hx, y - 0.032, pz - hz], [px + hx, y - 0.006, pz + hz], { touch: false });
    }
  }

  /** Lights on the ceiling. The first four also shine. */
  protected strips(places: readonly (readonly [number, number])[], along: 'x' | 'z'): void {
    const { b, plan: { high } } = this;
    places.forEach(([x, z], i) => {
      const hx = along === 'x' ? 0.62 : 0.07, hz = along === 'x' ? 0.07 : 0.62;
      b.box('matte', '#b7b4aa', [x - hx - 0.03, high - 0.05, z - hz - 0.03], [x + hx + 0.03, high, z + hz + 0.03], { touch: false });
      b.mesh(new THREE.PlaneGeometry(hx * 2, hz * 2), this.tubes, [x, high - 0.052, z], [Math.PI / 2, 0, 0]);
      if (i < 4) this.light.uLampAt.value[i]!.set(x, KERB + high - 0.12, z);
    });
    this.lampCount = Math.min(4, places.length);
  }
  private lampCount = 0;

  /** Papers and packaging that nobody picks up. */
  protected litter(count: number, seed: number): void {
    const { b, plan: { x: [x0, x1], z: [z0, z1] } } = this, r = (i: number, k: number) => Math.abs(Math.sin((i + seed) * 12.9898 + k * 78.233) * 43758.5453) % 1;
    for (let i = 0; i < count; i++) {
      const x = x0 + 0.3 + r(i, 1) * (x1 - x0 - 0.6), z = z0 + 0.3 + r(i, 2) * (z1 - z0 - 0.6), s = 0.04 + r(i, 3) * 0.08;
      b.box(i % 3 ? 'cloth' : 'matte', ['#d6cfbd', '#b9a27c', '#c4c0b2', '#8f3b2c', '#5f7a86'][i % 5]!, [x - s, 0.002, z - s * 0.7], [x + s, 0.005, z + s * 0.7], { touch: false, turn: [0, r(i, 4) * 6, 0] });
    }
  }

  override relight(day: DayLight): void {
    super.relight(day);
    const sky = skyLight(day), { uRoom, uLampLight } = this.light;
    uRoom.value.set(0.02, 0.023, 0.03).addScaledVector(sky, 0.55 * this.share);
    if (this.power) uRoom.value.add(new THREE.Vector3(0.12, 0.125, 0.112));
    // Houses across the road take away part of the sky.
    for (const i of [0, 1, 2]) shineIn(this.light, i, sky, 0.42);
    for (let i = 0; i < this.lampCount; i++) uLampLight.value[i]!.set(1.5, 1.6, 1.45).multiplyScalar(this.power ? 1 : 0);
    this.light.bounce!.shine([throughOpening(sky, 0.42), uLampLight.value[0]!]);
  }
}
