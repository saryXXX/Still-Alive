import * as THREE from 'three';
import { CUTTING } from '../../balance/barrier';
import { CAR_LOCKS } from '../../balance/weapons';
import { seeded } from '../../core/random';
import { en } from '../../i18n/en';
import { LAYER, type Vec3 } from '../../physics/Physics';
import { Fence, Wire, type Walker } from '../apartment/interactables';
import { CAR_TOPS } from './cars';
import { BLOCK, CORNER, FRONT, GAP, GROCERY, HOME, KERB, NORTH, NORTH_GAP, PHARMACY, SEVENTEEN, STAIRS, STREET, WEST_HOUSE } from './layout';
import { createPlaceLight } from './light';
import { COIL, WIRES, across, blocksOf, coil, wires } from './barrier';
import { CEIL, FrontBuilder, groundFloors, row, type FrontLook } from './fronts';
import { HOUSE_TOP } from './Stairwell';
import { OpenPlace } from './OpenPlace';
import { letters, weather, type PlaceParts } from './Place';

const LAMPS: readonly Vec3[] = [[-10.5, KERB, -4.9], [8.4, KERB, -4.9], [-15.2, KERB, -25.4], [10.6, KERB, -25.0]];
const PLASTER = '#a79d8a', STONE = '#7f786b';

/** The block below the windows: one street, the mouth of the avenue, and barriers all around. */
export class Street extends OpenPlace {
  constructor(parts: PlaceParts) {
    super(parts, createPlaceLight([STREET.west - 9, KERB, STREET.north - 9], [STREET.east + 9, 40, FRONT], { outdoor: true }), [0, 0, 0]);
    this.ground();
    this.houses();
    this.barriers();
    this.furniture();
    this.cars();
    this.settle([STREET.west - 9, STREET.north - 9, STREET.east + 9, FRONT + 0.05], 20);
    this.castShadows();
    for (const front of [this.farGrocery, this.farPharmacy]) { front.visible = false; this.root.add(front); }
  }

  /** What stands in the fronts of both shops while nobody is close enough to look inside. */
  readonly farGrocery = this.farFront([[-13.1, -7.2], [-4.2, -2.5]], GROCERY.door, GROCERY.z[0] - 0.08, -1, '#1d4735');
  readonly farPharmacy = this.farFront([[13.3, 15.7], [18.3, 20.8]], PHARMACY.door, PHARMACY.z[1] + 0.08, 1, '#1c3347');
  private farFront(windows: readonly (readonly [number, number])[], door: readonly [number, number], z: number, out: 1 | -1, paint: string): THREE.Group {
    const { b } = this, quiet = { touch: false } as const, glass = this.shining('#dfe6d2', 0.14);
    glass.color.set('#171d1b'); glass.roughness = 0.35;
    return b.detached(() => {
      const box = (c: string, x0: number, y0: number, x1: number, y1: number) => b.box('gloss', c, [x0, KERB + y0, Math.min(z, z + out * 0.03)], [x1, KERB + y1, Math.max(z, z + out * 0.03)], quiet);
      for (const [x0, x1] of [...windows, door]) {
        const low = x0 === door[0] ? 0 : 0.38;
        b.mesh(new THREE.PlaneGeometry(x1 - x0, 2.95 - low), glass, [(x0 + x1) / 2, KERB + (2.95 + low) / 2, z], [0, out > 0 ? 0 : Math.PI, 0]);
        box(paint, x0, low, x1, low + 0.06); box(paint, x0, 2.38, x1, 2.45); box(paint, x0, 2.89, x1, 2.95);
        const n = Math.max(1, Math.round((x1 - x0) / 1.6)); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0 - 0.06) * i) / n; box(paint, x, low, x + 0.06, 2.95); }
      }
    });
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

  private houses(): void {
    const { b } = this, [g0, g1] = GROCERY.door, [p0, p1] = PHARMACY.door, door = [HOME[0] + 11.05, HOME[0] + 12.13] as const, [s0, s1] = [HOME[0] + STAIRS.x[0] - 0.1, HOME[0] + STAIRS.landing + 0.1];
    const kit = { b, board: this.board.bind(this), bulb: this.lantern }, south = new FrontBuilder(kit, FRONT, -1), corner = new FrontBuilder(kit, CORNER.front, 1), west = new FrontBuilder(kit, WEST_HOUSE.front, 1);
    groundFloors(b, FRONT, -1, [
      { from: -14, to: -13.2, kind: 'wall' }, { from: -13.2, to: -7.1, kind: 'open' }, { from: -7.1, to: g0, kind: 'wall' }, { from: g0, to: g1, kind: 'open' }, { from: g1, to: -4.3, kind: 'wall' }, { from: -4.3, to: -2.4, kind: 'open' }, { from: -2.4, to: -1.4, kind: 'wall' },
      { from: -1.4, to: 1.6, kind: 'window-painted' }, { from: 1.6, to: 3.4, kind: 'door' }, { from: 3.4, to: s0, kind: 'wall' },
      { from: s0, to: door[0], kind: 'wall' }, { from: door[0], to: door[1], kind: 'open' }, { from: door[1], to: s1, kind: 'wall' }, { from: s1, to: 10.6, kind: 'window' }, { from: 10.6, to: 13, kind: 'wall' },
    ], PLASTER, 'concrete');
    b.box('concrete', PLASTER, [door[0], KERB + HOUSE_TOP + 0.03, FRONT - 0.06], [door[1], KERB + 3.05, FRONT + 0.1]);
    b.box('concrete', STONE, [door[0] - 0.1, KERB, FRONT - 0.14], [door[1] + 0.1, KERB + 0.02, FRONT + 0.1]);
    south.portal(door[0], door[1], '19');
    for (const x of [door[0] - 1.32, door[1] + 0.86]) { b.model('plant-large', [x, KERB, FRONT - 0.5], x, { scale: 0.8 }); b.solid(...b.boxOf('plant-large', [x, KERB, FRONT - 0.5], x, 0.8)); }
    // Neighbours on both sides, closed.
    // Number 17 can be entered through its third part.
    const { door: [w0, w1] } = SEVENTEEN, seventeen = row(-31, -14.05, ['window', 'wall', 'open', 'window', 'wall', 'window-painted', 'door']), { from, to } = seventeen[2]!;
    groundFloors(b, FRONT, -1, [...seventeen.slice(0, 2), { from, to: w0, kind: 'wall' }, { from: w0, to: w1, kind: 'open' }, { from: w1, to, kind: 'wall' }, ...seventeen.slice(3)], '#947f78', 'brick');
    south.arch(w0, w1, '17');
    groundFloors(b, FRONT, -1, row(13, 32, ['wall', 'door', 'window', 'wall', 'window-painted', 'door-painted', 'wall']), '#b8b09c', 'concrete');
    groundFloors(b, CORNER.front, 1, [
      { from: CORNER.x[0], to: 13.2, kind: 'wall' }, { from: 13.2, to: 15.8, kind: 'open' }, { from: 15.8, to: p0, kind: 'wall' }, { from: p0, to: p1, kind: 'open' }, { from: p1, to: 18.2, kind: 'wall' }, { from: 18.2, to: 20.9, kind: 'open' }, { from: 20.9, to: 21.6, kind: 'wall' },
      { from: 21.6, to: 24.6, kind: 'window-painted' }, { from: 24.6, to: 26.6, kind: 'door' }, { from: 26.6, to: CORNER.x[1], kind: 'window' },
    ], '#8d7f7a', 'brick');
    groundFloors(b, WEST_HOUSE.front, 1, row(WEST_HOUSE.x[0], WEST_HOUSE.x[1], ['window', 'door-painted', 'wall', 'window-painted']), '#a39a8c', 'brick');
    // Side walls along the avenue.
    for (const [x, side] of [[CORNER.x[0], -1], [WEST_HOUSE.x[1], 1]] as const) {
      const front = side < 0 ? CORNER.front : WEST_HOUSE.front, a = Math.min(x, x + 0.07 * side), c = Math.max(x, x + 0.07 * side);
      // The corner house ends a metre before its ground does.
      const end = side < 0 ? CORNER.front - 12 : NORTH.seam;
      b.box('brick', side < 0 ? '#8d7f7a' : '#a39a8c', [a, KERB, end], [c, CEIL, front], { grain: 2 });
      b.solid([a - 0.1, KERB, end], [c + 0.1, 5, front]);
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

  /** The part of the west barrier that somebody can get through. */
  wire!: Wire;
  /** All the rest of the three lines. */
  fenced!: Fence;
  private barriers(): void {
    const { b } = this, height = (x: number, z: number) => (z > STREET.road[0] || (x > 9.6 && z < STREET.road[1]) || (x < -12.1 && z < STREET.road[1] - 1.9) ? KERB : 0);
    const west = blocksOf([STREET.west, 0, FRONT - 0.3], [STREET.west, 0, WEST_HOUSE.front], Math.PI / 2, height), inGap = ({ at }: { at: Vec3 }) => at[2] > GAP.z[0] - 0.8 && at[2] < GAP.z[1] + 0.8;
    const north = blocksOf([WEST_HOUSE.x[1], 0, STREET.north], [CORNER.x[0], 0, STREET.north], 0, height), inNorth = ({ at }: { at: Vec3 }) => at[0] > NORTH_GAP.x[0] - 0.8 && at[0] < NORTH_GAP.x[1] + 0.8;
    b.many('barrier', [...west.filter((one) => !inGap(one)), ...north.filter((one) => !inNorth(one)),
      ...blocksOf([STREET.east, 0, FRONT - 0.3], [STREET.east, 0, CORNER.front], Math.PI / 2, height)]);
    // Posts and wire above the concrete.
    const thing = this.fenced = this.add(new Fence('barrier'));
    thing.at = [0, 1, STREET.north];
    const fence = (along: 'x' | 'z', at: number, from: number, to: number, gap?: readonly [number, number]) => {
      const place = across(along, at);
      wires(b, along, at, from, to, gap);
      for (const [a, c] of gap ? [[from, gap[0]], [gap[1], to]] as const : [[from, to]] as const) {
        b.solid(place(a, 0, -0.3), place(c, 4, 0.4));
        b.owned({ thing }, () => { b.touch(place(a, 0, -0.3), place(c, 2.3, 0.4)); });
      }
    };
    fence('z', STREET.west, WEST_HOUSE.front, FRONT, GAP.z);
    fence('z', STREET.east, CORNER.front, FRONT);
    fence('x', STREET.north, WEST_HOUSE.x[1], CORNER.x[0], NORTH_GAP.x);
    this.gap(west.filter(inGap), this.opening(north.filter(inNorth), thing));
    // Orders hang on the wire, readable from inside.
    const order = (at: Vec3, turn: number) => this.board(at, turn, 1.5, 0.75, (c, w, h) => {
      c.fillStyle = '#c9b23c'; c.fillRect(0, 0, w, h);
      for (let i = -2; i < 16; i++) { c.fillStyle = '#26231f'; c.beginPath(); c.moveTo(i * 44, 0); c.lineTo(i * 44 + 22, 0); c.lineTo(i * 44 - 14, h * 0.14); c.lineTo(i * 44 - 36, h * 0.14); c.fill(); }
      letters(c, en.signs.line[0]!, w / 2, h * 0.42, h * 0.27, '#26231f', { fit: w * 0.9 }); letters(c, en.signs.line[1]!, w / 2, h * 0.72, h * 0.16, '#26231f', { fit: w * 0.9 }); weather(c, w, h, 0.8, 3);
    });
    order([-1.2, 1.55, STREET.north + 0.4], 0); order([STREET.west + 0.42, 1.55, -14], Math.PI / 2); order([STREET.east - 0.36, 1.55, -14], -Math.PI / 2);
  }

  /** Wire that can be cut, concrete that one day stands aside, and the notice about it. */
  private gap(blocks: readonly { at: Vec3; turn: number }[], north: (left: boolean) => void): void {
    const { b } = this, [z0, z1] = GAP.z, long = z1 - z0, x = GAP.wire, still = new THREE.Group(), aside = new THREE.Group(), { physics } = b, both = LAYER.walk | LAYER.touch;
    const whole: THREE.Object3D[] = [], halves: [THREE.Group, THREE.Group][] = [], swings: { group: THREE.Group; to: number; low: number; time: number }[] = [];
    for (let i = 0; i < CUTTING.strands; i++) {
      const top = i === WIRES.length, y = top ? COIL : WIRES[i]! + 0.003;
      whole.push(b.detached(() => { if (top) coil(b, 'z', [x, y, (z0 + z1) / 2], long); else b.box('metal', '#6c6a63', [x - 0.003, y - 0.003, z0], [x + 0.003, y + 0.003, z1], { touch: false }); }));
      // What is left on each side: cut a little past the middle, bent back, and hanging.
      halves.push(([1, -1] as const).map((side) => {
        const share = 0.5 + 0.06 * Math.sin(i * 5.1) * side, reach = long * share, group = b.detached(() => {
          if (top) return coil(b, 'z', [0, 0, side * reach * 0.42], reach * 0.8);
          const line = new THREE.CatmullRomCurve3([0, 0.3, 0.6, 0.85, 1].map((t) => new THREE.Vector3(0.1 * t * t * Math.sin(i * 3.3), -0.1 * t * t * (1 + Math.sin(i * 2.1)), side * reach * (t - 0.12 * t ** 4))));
          b.shape('metal', '#6c6a63', new THREE.TubeGeometry(line, 14, 0.0035, 4), [0, 0, 0]);
        });
        group.position.set(x, y, side > 0 ? z0 : z1);
        group.visible = false;
        return group;
      }) as [THREE.Group, THREE.Group]);
    }
    this.root.add(...whole, ...halves.flat(), still, aside);
    const put = (into: THREE.Group, places: readonly { at: Vec3; turn: number }[]) => into.add(b.detached(() => b.many('barrier', places)));
    const shoved = blocks.map(({ turn }, i) => ({ at: [STREET.west - 0.9 - 0.35 * (i % 2), 0, i * 2 < blocks.length ? z0 - 0.7 - 0.4 * i : z1 + 0.75 + 0.35 * (blocks.length - 1 - i)] as Vec3, turn: turn + (i * 2 < blocks.length ? 0.45 : -0.5) + 0.2 * i }));
    put(still, blocks); put(aside, shoved);
    const [high] = physics.gather(() => physics.addBox([STREET.west - 0.3, 0, z0], [STREET.west + 0.4, 4, z1], LAYER.walk)), [low] = physics.gather(() => physics.addBox([STREET.west - 0.3, 0, z0], [STREET.west + 0.3, GAP.high, z1], both));
    const away = physics.gather(() => { for (const { at, turn } of shoved) b.block(at, [1.54, GAP.high, 0.6], turn, undefined, undefined, false); });
    // Nobody walks onto ground that is not there yet.
    const guard = physics.gather(() => physics.addBox([BLOCK.seam - 0.4, 0, STREET.north - 9], [BLOCK.seam, 5, FRONT], LAYER.walk));
    for (const one of guard) one.setEnabled(false);
    const ahead = physics.gather(() => { physics.addBox([WEST_HOUSE.x[1], 0, NORTH.seam], [CORNER.x[0], 5, NORTH.seam + 0.4], LAYER.walk); });
    for (const one of ahead) one.setEnabled(false);
    this.groundBeyond = (west, north) => { for (const one of guard) one.setEnabled(!west); for (const one of ahead) one.setEnabled(!north); };
    const wire = this.wire = this.add(new Wire('wire-west', (cut, left, now) => {
      whole.forEach((one, i) => { one.visible = !left && i >= cut; });
      halves.forEach((pair, i) => pair.forEach((half, k) => {
        half.visible = left || i < cut;
        const swing = swings[i * 2 + k]!, last = now && i === cut - 1;
        swing.time = last ? 0 : 9;
        pose(swing);
      }));
      still.visible = !left; aside.visible = left;
      north(left);
      const open = left || cut >= CUTTING.strands;
      high!.setEnabled(!open); low!.setEnabled(!left); area.setEnabled(!open);
      for (const one of away) one.setEnabled(left);
      sheet.group.visible = left;
      sheet.body.setTranslation({ x: b.origin[0] + sheet.pivot[0], y: b.origin[1] + sheet.pivot[1] - (left ? 0 : 60), z: b.origin[2] + sheet.pivot[2] }, true);
    }));
    wire.at = [x, 1.3, (z0 + z1) / 2];
    // Two warning lamps with batteries of their own, so that the gap is found in the dark.
    const amber = new THREE.MeshBasicMaterial({ color: '#ffb040', toneMapped: false });
    for (const z of [z0, z1]) {
      b.box('gloss', '#c9a227', [x - 0.05, 1.5, z - 0.055], [x + 0.05, 1.66, z + 0.055], { touch: false, round: 0.012 }); b.box('metal', '#4b4a46', [x - 0.03, 1.44, z - 0.035], [x + 0.03, 1.5, z + 0.035], { touch: false });
      b.mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.076, 32).rotateZ(Math.PI / 2), amber, [x, 1.73, z]);
      b.shape('matte', '#2b2a28', new THREE.CylinderGeometry(0.066, 0.066, 0.066, 32).rotateZ(Math.PI / 2), [x, 1.73, z]);
      b.shape('matte', '#2b2a28', new THREE.TorusGeometry(0.062, 0.008, 8, 24).rotateY(Math.PI / 2), [x + 0.036, 1.73, z]); b.shape('matte', '#2b2a28', new THREE.TorusGeometry(0.062, 0.008, 8, 24).rotateY(Math.PI / 2), [x - 0.036, 1.73, z]);
    }
    let area!: ReturnType<typeof b.touch>;
    b.owned({ thing: wire }, () => { area = b.touch([STREET.west - 0.3, GAP.high, z0], [STREET.west + 0.4, 2.6, z1]); });
    halves.forEach((pair, i) => pair.forEach((group, k) => swings.push({ group, to: (k ? -1 : 1) * (1.05 + 0.35 * Math.sin(i * 4.7 + k)), low: 0.12 + 0.1 * Math.sin(i * 2.9), time: 9 })));
    // It whips back, and swings until it hangs still.
    const pose = ({ group, to, low: down, time }: (typeof swings)[number]) => { const k = 1 - Math.exp(-time * 7) * Math.cos(time * 24); group.rotation.set((to > 0 ? 1 : -1) * down * k, -to * k, 0); };
    this.whips = (seconds) => { for (const swing of swings) if (swing.time < 1.5) { swing.time += seconds; pose(swing); } };
    const sheet = b.part([x + 0.07, 1.5, z0 - 0.95], undefined, () => this.paper('withdrawn', 'sign', 'withdrawn', [x + 0.07, 1.5, z0 - 0.95], [0, Math.PI / 2, 0], 0.42, 0.56, '#e4dfcf'));
    wire.state = 0;
  }
  private whips: (seconds: number) => void = () => {};
  /** The ground of the next street has come, or gone. */
  groundBeyond: (west: boolean, north: boolean) => void = () => {};

  /** The same line across the avenue. Nobody can cut it, but on the same day it is given up as well. */
  private opening(blocks: readonly { at: Vec3; turn: number }[], owner: Fence): (left: boolean) => void {
    const { b } = this, { physics } = b, [x0, x1] = NORTH_GAP.x, z = STREET.north, long = x1 - x0, still = new THREE.Group(), aside = new THREE.Group();
    const shoved = blocks.map(({ turn }, i) => ({ at: [i * 2 < blocks.length ? x0 - 0.75 - 0.4 * i : x1 + 0.75 + 0.35 * (blocks.length - 1 - i), 0, z - 0.95 - 0.35 * (i % 2)] as Vec3, turn: turn + (i * 2 < blocks.length ? 0.5 : -0.4) - 0.2 * i }));
    still.add(b.detached(() => {
      b.many('barrier', blocks);
      for (const y of WIRES) b.box('metal', '#6c6a63', [x0, y, z + 0.34], [x1, y + 0.006, z + 0.346], { touch: false });
      coil(b, 'x', [(x0 + x1) / 2, COIL, z + 0.34], long);
    }));
    // The wire was cut at one post and dragged back to the other, where it lies in a heap.
    aside.add(b.detached(() => {
      b.many('barrier', shoved);
      for (let i = 0; i < 3; i++) coil(b, 'x', [x0 - 0.55 + 0.25 * i, 0.22 + 0.1 * i, z + 0.66 + 0.14 * (i % 2)], 1.1);
      for (const [i, y] of WIRES.entries()) {
        const down = 0.35 + 0.1 * (i % 3), line = new THREE.CatmullRomCurve3([new THREE.Vector3(x0, y, z + 0.343), new THREE.Vector3(x0 + 0.12, y - down * 0.5 * y, z + 0.42 + 0.03 * i), new THREE.Vector3(x0 + 0.06 - 0.05 * i, Math.max(0.03, y * (0.5 - down)), z + 0.56 + 0.02 * i), new THREE.Vector3(x0 - 0.5 - 0.06 * i, 0.04 + 0.02 * i, z + 0.7)]);
        b.shape('metal', '#6c6a63', new THREE.TubeGeometry(line, 14, 0.0035, 4), [0, 0, 0]);
      }
    }));
    this.root.add(still, aside);
    const shut = physics.gather(() => { physics.addBox([x0, 0, z - 0.3], [x1, 4, z + 0.4], LAYER.walk); });
    let area!: ReturnType<typeof b.touch>;
    b.owned({ thing: owner }, () => { area = b.touch([x0, 0, z - 0.3], [x1, 2.3, z + 0.4]); });
    const away = physics.gather(() => { for (const { at, turn } of shoved) b.block(at, [1.54, GAP.high, 0.6], turn, undefined, undefined, false); physics.addBox([x0 - 1.2, 0, z + 0.4], [x0 - 0.05, 0.6, z + 0.95], LAYER.walk); });
    const [px, py, pz]: Vec3 = [x1 + 0.95, 1.5, z + 0.41], sheet = b.part([px, py, pz], undefined, () => this.paper('withdrawn-north', 'sign', 'withdrawnNorth', [px, py, pz], [0, 0, 0], 0.42, 0.56, '#e4dfcf'));
    return (left) => {
      still.visible = !left; aside.visible = left;
      for (const one of shut) one.setEnabled(!left);
      area.setEnabled(!left);
      for (const one of away) one.setEnabled(left);
      sheet.group.visible = left;
      sheet.body.setTranslation({ x: b.origin[0] + px, y: b.origin[1] + py - (left ? 0 : 60), z: b.origin[2] + pz }, true);
    };
  }

  private furniture(): void {
    const { b } = this;
    const put = (name: 'trash-can' | 'trash-can-rusted' | 'utility-box' | 'hydrant' | 'tyre' | 'trashbag' | 'wheelchair', at: Vec3, turn = 0, scale = 1, solid = true) => {
      b.model(name, at, turn, { scale }); if (solid) b.solid(...b.boxOf(name, at, turn, scale));
    };
    this.lamps(LAMPS);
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

  private cars(): void {
    const { b } = this, park = this.park;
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
  override update(seconds: number, player: Walker): void { super.update(seconds, player); this.whips(seconds); }
}
