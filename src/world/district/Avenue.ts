import * as THREE from 'three';
import { CAR_LOCKS } from '../../balance/weapons';
import { seeded } from '../../core/random';
import { en } from '../../i18n/en';
import type { Vec3 } from '../../physics/Physics';
import { Chained, Reply, type Padlocked, type Walker } from '../apartment/interactables';
import { CAR_TOPS } from './cars';
import { DEPOT, GARAGE, KERB, NORTH, NORTH_HOUSES, TILIA } from './layout';
import { beside, type PlaceLight } from './light';
import { AVENUE_LAMPS, AVENUE_TREES, buildNorth, BUS, farBlocks } from './northShell';
import { OpenPlace } from './OpenPlace';
import { letters, weather, type PlaceParts } from './Place';
import { plantTrees } from './trees';

const S = Math.PI / 2;

/** The avenue behind its barrier, and two side streets to the east. Its plain shapes come from files. */
export class Avenue extends OpenPlace {
  constructor(parts: PlaceParts, street: PlaceLight) {
    super(parts, beside(street, [NORTH.west, KERB, NORTH.back], [48, 40, NORTH.seam]), [0, 0, 0]);
    const { b } = this;
    this.shell(['n:0', 'n:1'], buildNorth);
    plantTrees(b, this.materials.wood, this.light, AVENUE_TREES, 1301);
    this.lastLines();
    this.furniture();
    this.cars();
    this.yardGate = this.gate();
    this.yard();
    this.settle([NORTH.west, NORTH.back, 42, NORTH.seam], 16);
    this.castShadows();
    this.divide(({ z }) => (z < NORTH.edge ? 'n:1' : 'n:0'));
    this.root.add(this.farTilia, this.farDepot, this.farGarage);
    // What the lamps in the supermarket send through the newspaper onto the street.
    const through = Object.assign(this.shining('#f2ead0', 0.02), { color: new THREE.Color(0), roughness: 1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const { x: [west], z: [, south] } = NORTH_HOUSES.market, [y0, y1] = TILIA.glass, y = KERB + (y0 + y1) / 2;
    for (const [from, to] of TILIA.papers) this.b.mesh(new THREE.PlaneGeometry(to - from, y1 - y0), through, [west + 0.095, y, (from + to) / 2], [0, -Math.PI / 2, 0]);
    for (const [from, to] of TILIA.southPapers) this.b.mesh(new THREE.PlaneGeometry(to - from, y1 - y0), through, [(from + to) / 2, y, south - 0.095]);
    for (const [from, to] of GARAGE.windows) this.b.mesh(new THREE.PlaneGeometry(to - from, GARAGE.sill[1] - GARAGE.sill[0]), through, [NORTH_HOUSES.garage.x[0] + 0.082, KERB + (GARAGE.sill[0] + GARAGE.sill[1]) / 2, (from + to) / 2], [0, -Math.PI / 2, 0]);
  }

  /** The dark behind the glass doors and below the steel door, while nobody is close enough to look inside. */
  readonly farTilia = this.b.detached(() => { this.b.box('matte', '#0b0c0c', [TILIA.x[0] - 0.1, KERB, TILIA.gap[0] - 0.9], [TILIA.x[0] - 0.06, KERB + 2.3, TILIA.gap[1] + 0.9], { touch: false }); });
  readonly farDepot = this.b.detached(() => { this.b.box('matte', '#0b0c0c', [DEPOT.ramp[0] - 0.05, KERB, DEPOT.z[1] + 0.04], [DEPOT.ramp[1] + 0.05, KERB + DEPOT.under + 0.1, DEPOT.z[1] + 0.08], { touch: false }); });

  /** The same behind the roller door of the workshop and its door to the yard. */
  readonly farGarage = this.b.detached(() => { const { roller: [r0, r1], tall, door: [d0, d1], x: [, e], z: [, s] } = GARAGE; this.b.box('matte', '#0b0c0c', [r0 - 0.03, KERB, s + 0.17], [r1 + 0.03, KERB + tall, s + 0.2], { touch: false }); this.b.box('matte', '#0b0c0c', [e + 0.15, KERB, d0 - 0.03], [e + 0.17, KERB + 2.08, d1 + 0.03], { touch: false }); });

  /** Two leaves of sheet steel. One is bolted into the ground, and a chain holds the other one to it. */
  readonly yardGate: Padlocked;
  private readonly chain = new THREE.Group();
  private gate(): Padlocked {
    const { b } = this, [g0, g1] = GARAGE.gate, middle = GARAGE.split, z = NORTH_HOUSES.garage.z[1] - 0.12, green = '#3d4a41', no = { touch: false } as const, high = 2.42;
    const sheet = (a0: number, a1: number) => {
      b.box('gloss', green, [a0, KERB + 0.07, z - 0.012], [a1, KERB + high, z + 0.012], no);
      const n = 8; for (let i = 0; i <= n; i++) { const u = a0 + ((a1 - a0) * i) / n; for (const s of [-1, 1]) b.box('gloss', i % 2 ? green : '#425046', [Math.max(a0, u - 0.03), KERB + 0.07, s > 0 ? z + 0.012 : z - 0.03], [Math.min(a1, u + 0.03), KERB + high, s > 0 ? z + 0.03 : z - 0.012], no); }
      for (const s of [-1, 1]) for (const [y0, y1, c] of [[0.05, 0.2, '#33302a'], [1.02, 1.12, green], [high - 0.1, high + 0.01, green]] as const) b.box('gloss', c, [a0, KERB + y0, s > 0 ? z + 0.026 : z - 0.042], [a1, KERB + y1, s > 0 ? z + 0.042 : z - 0.026], { ...no, round: 0.003 });
    };
    for (const x of [g0 - 0.02, g1 - 0.1]) { b.box('metal', '#4b4a45', [x, KERB, z - 0.06], [x + 0.12, KERB + 2.6, z + 0.06], { ...no, round: 0.006 }); b.solid([x, KERB, z - 0.06], [x + 0.12, 3, z + 0.06]); }
    sheet(g0 + 0.1, middle - 0.008); b.solid([g0, KERB, z - 0.045], [middle, 6, z + 0.045]); b.touch([g0, KERB, z - 0.045], [middle - 0.008, KERB + high, z + 0.045]);
    b.tube('metal', '#77756c', [middle - 0.12, KERB + 0.28, z - 0.06], 0.6, 0.012, 0.012, { ...no, segments: 10 }); for (const y of [0.16, 0.48]) b.box('metal', '#5d5b53', [middle - 0.15, KERB + y, z - 0.08], [middle - 0.09, KERB + y + 0.04, z - 0.04], no);
    const door = this.door('garage-gate', 'x', z, middle, g1 - 0.08, ['avenue', 'avenue'], { floor: KERB, into: -1, name: 'gate', make: (...all) => new Chained(en.garage.chained, en.garage.unchained, ...all), leaf: (a0, a1) => {
      sheet(a0, a1); for (const s of [-1, 1]) { b.tube('metal', '#8b8678', [a0 + 0.1, KERB + 1.25, z + s * 0.085], 0.2, 0.01, 0.01, { ...no, segments: 8 }); for (const y of [1.15, 1.35]) b.box('metal', '#8b8678', [a0 + 0.09, KERB + y - 0.007, Math.min(z, z + s * 0.085)], [a0 + 0.11, KERB + y + 0.007, Math.max(z, z + s * 0.085)], no); }
      b.touch([a0, KERB + 0.05, z - 0.045], [a1, KERB + high, z + 0.045]);
    } }) as Padlocked;
    door.title = en.garage.gate;
    b.solid([middle, KERB + 2.05, z - 0.045], [g1, 6, z + 0.045]);
    // The handle of the leaf that stands, and the chain around both on the side of the street.
    for (const s of [-1, 1]) { b.tube('metal', '#8b8678', [middle - 0.1, KERB + 1.25, z + s * 0.085], 0.2, 0.01, 0.01, { ...no, segments: 8 }); for (const y of [1.15, 1.35]) b.box('metal', '#8b8678', [middle - 0.11, KERB + y - 0.007, Math.min(z, z + s * 0.085)], [middle - 0.09, KERB + y + 0.007, Math.max(z, z + s * 0.085)], no); }
    this.chain.add(b.detached(() => {
      const at = (x: number, y: number, d: number) => new THREE.Vector3(middle + x, KERB + y, z + d), ring = new THREE.CatmullRomCurve3([at(-0.12, 1.25, 0.08), at(0, 1.17, 0.11), at(0.13, 1.25, 0.08), at(0.14, 1.28, 0.06), at(0, 1.24, 0.1), at(-0.13, 1.28, 0.06)], true), n = 44, up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < n; i++) { const p = ring.getPointAt(i / n), way = ring.getTangentAt(i / n); b.shape('metal', i % 3 ? '#8f918c' : '#7b6f60', new THREE.TorusGeometry(0.014, 0.0042, 6, 11).scale(0.72, 1.28, 1).rotateY(i % 2 ? Math.PI / 2 : 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, way)), [p.x, p.y, p.z]); }
      b.box('metal', '#8d7a4c', [middle - 0.03, KERB + 1.06, z + 0.095], [middle + 0.03, KERB + 1.12, z + 0.122], { ...no, round: 0.006 }); b.shape('metal', '#a5a7a2', new THREE.TorusGeometry(0.02, 0.005, 6, 14, Math.PI), [middle, KERB + 1.12, z + 0.108]);
    }));
    this.root.add(this.chain);
    return door;
  }
  override update(seconds: number, player: Walker): void { super.update(seconds, player); this.chain.visible = this.yardGate.whole; }

  /** What a workshop puts outside: tyres, drums, a bonnet, and a car that never came back from its test drive. */
  private yard(): void {
    const { b } = this, no = { touch: false } as const, put = (name: 'barrel' | 'barrel-old' | 'wood-crate' | 'utility-box' | 'trashbag', at: Vec3, turn = 0, scale = 1) => { b.model(name, at, turn, { scale }); b.solid(...b.boxOf(name, at, turn, scale)); };
    this.park('estate', [37.3, KERB, -86.4], 0.05, { colour: '#5d6b54', flat: [0, 3] }, true, 'n-garage');
    put('barrel-old', [28.0, KERB, -90.9], 0.3); put('barrel-old', [28.75, KERB, -91.0], 1.9); put('barrel', [28.3, KERB, -90.25], 2.4); put('utility-box', [27.3, KERB, -86.9], S); put('trashbag', [27.35, KERB, -80.5], 1.1); put('trashbag', [27.9, KERB, -80.2], 2.6, 0.9);
    for (const [x, z, n] of [[30.3, -90.9, 6], [30.95, -91.0, 4], [30.55, -90.3, 3], [31.65, -90.9, 2]] as const) {
      for (let i = 0; i < n; i++) b.model('tyre', [x + 0.03 * ((i * 5) % 3) - 0.03, KERB + 0.0825 + i * 0.166, z + 0.3 + 0.02 * ((i * 3) % 4)], 0, { touch: false, tilt: [-S, 0, 0] });
      b.solid([x - 0.3, KERB, z - 0.3], [x + 0.3, KERB + n * 0.166, z + 0.3]); b.touch([x - 0.3, KERB, z - 0.3], [x + 0.3, KERB + n * 0.166, z + 0.3]);
    }
    // Pallets, and the crate on them.
    const [px, pz] = [33.7, -90.75];
    for (let k = 0; k < 2; k++) { const y = KERB + k * 0.147; for (let i = 0; i < 7; i++) b.box('wood', ['#8d7856', '#7f6a49', '#756142'][(i + k) % 3]!, [px - 0.595 + i * 0.18, y + 0.124, pz - 0.4], [px - 0.485 + i * 0.18, y + 0.146, pz + 0.4], { ...no, grain: 2 }); for (const w of [-0.35, 0, 0.35]) { b.box('wood', '#7b6646', [px - 0.6, y, pz + w - 0.05], [px + 0.6, y + 0.022, pz + w + 0.05], { ...no, grain: 0 }); for (const u of [-0.53, 0, 0.53]) b.box('wood', '#6d5939', [px + u - 0.07, y + 0.022, pz + w - 0.05], [px + u + 0.07, y + 0.124, pz + w + 0.05], no); } }
    b.solid([px - 0.6, KERB, pz - 0.4], [px + 0.6, KERB + 0.294, pz + 0.4]); b.touch([px - 0.6, KERB, pz - 0.4], [px + 0.6, KERB + 0.29, pz + 0.4]);
    this.luggage('garage-crate', 'crate', [px - 0.15, KERB + 0.294, pz], 0.12, 1.15); b.solid(...b.boxOf('crate', [px - 0.15, KERB + 0.294, pz], 0.12, 1.15));
    // A bonnet and an exhaust that leaned there for years, and a puddle of oil.
    b.box('gloss', '#7a2f28', [34.95, KERB + 0.02, -91.33], [36.2, KERB + 1.02, -91.3], { round: 0.008, turn: [-0.16, 0, 0.02] }); b.tube('metal', '#6d5644', [36.75, KERB + 0.78, -91.15], 1.55, 0.03, 0.03, { ...no, turn: [-0.16, 0, 0.1], segments: 10 }); b.tube('metal', '#75604c', [36.83, KERB + 0.5, -91.1], 0.5, 0.08, 0.08, { ...no, turn: [-0.16, 0, 0.1], segments: 16 });
    for (const [x, z, s] of [[32.4, -85.2, 0.7], [33.1, -84.6, 0.3], [29.8, -83.4, 0.35]] as const) b.shape('gloss', '#2b2b29', new THREE.CircleGeometry(s, 24).rotateX(-S).scale(1.3, 1, 0.7), [x, KERB + 0.004, z]);
    for (let i = 0; i < 70; i++) { const r = (k: number) => Math.abs(Math.sin((i + 5) * 12.9898 + k * 78.233) * 43758.5453) % 1, x = 27.1 + r(1) * 12.2, high = 0.08 + 0.24 * r(3); b.box('matte', ['#4d5a2c', '#6d6a33', '#3f4c26'][i % 3]!, [x - 0.004, KERB, -91.44 + r(2) * 0.12], [x + 0.004, KERB + high, -91.43 + r(2) * 0.12], { ...no, turn: [(r(4) - 0.5) * 0.7, r(5) * 3, (r(6) - 0.5) * 0.7] }); }
  }

  /** Concrete, wire and orders where the avenue and both side streets end. */
  private lastLines(): void {
    const { b } = this, { end, west, east, first, second } = NORTH;
    b.many('barrier', farBlocks());
    for (const [id, text, at, from, to] of [
      ['barrier-north', en.northBarrier, [-2, 1, end], [west, 0, end - 0.3], [14.9, 2.3, end + 0.4]],
      ['barrier-side-1', en.sideBarrier, [east, 1, -46.4], [east - 0.3, 0, first.z[0] + 2.8], [east + 0.4, 2.3, first.z[1]]],
      ['barrier-side-2', en.sideBarrier, [east, 1, -73.6], [east - 0.3, 0, second.z[0]], [east + 0.4, 2.3, second.z[1]]],
    ] as const) { const thing = this.add(new Reply(id, 'barrier', text)); thing.at = [...at]; b.owned({ thing }, () => { b.touch([...from], [...to]); }); }
    const order = (at: Vec3, turn: number, seed: number) => this.board(at, turn, 1.5, 0.75, (c, w, h) => {
      c.fillStyle = '#c9b23c'; c.fillRect(0, 0, w, h);
      for (let i = -2; i < 16; i++) { c.fillStyle = '#26231f'; c.beginPath(); c.moveTo(i * 44, 0); c.lineTo(i * 44 + 22, 0); c.lineTo(i * 44 - 14, h * 0.14); c.lineTo(i * 44 - 36, h * 0.14); c.fill(); }
      letters(c, en.signs.line[0]!, w / 2, h * 0.42, h * 0.27, '#26231f', { fit: w * 0.9 }); letters(c, en.signs.line[1]!, w / 2, h * 0.72, h * 0.16, '#26231f', { fit: w * 0.9 }); weather(c, w, h, 0.8, seed);
    });
    order([4.4, 1.55, end + 0.42], 0, 21); order([east - 0.36, 1.55, -46.6], -S, 22); order([east - 0.36, 1.55, -73.4], -S, 23);
  }

  private furniture(): void {
    const { b } = this;
    const put = (name: 'trash-can' | 'trash-can-rusted' | 'utility-box' | 'hydrant' | 'tyre' | 'trashbag' | 'park-bench' | 'wheelchair', at: Vec3, turn = 0, scale = 1, solid = true) => { b.model(name, at, turn, { scale }); if (solid) b.solid(...b.boxOf(name, at, turn, scale)); };
    this.lamps(AVENUE_LAMPS);
    // Benches stand between the trees, and nobody waits on them.
    put('park-bench', [-1.25, KERB, -58.2], -S); put('park-bench', [-1.25, KERB, -87.4], S + 0.02);
    put('trash-can', [-0.7, KERB, -61.3], 0.4); put('trash-can', [13.9, KERB, -60.6], 1.3); put('trash-can-rusted', [-13.1, KERB, -61.9], 2.1); put('trash-can', [14.2, KERB, -83.6], 0.2); put('trash-can-rusted', [28.4, KERB, -55.3], 2.6);
    put('trashbag', [13.8, KERB, -61.5], 0.5); put('trashbag', [13.2, KERB, -61.1], 2.1, 0.9); put('trashbag', [-13.0, KERB, -62.8], 1.2); put('trashbag', [29.0, KERB, -54.7], 0.3, 0.9); put('trashbag', [14.1, KERB, -84.5], 3.3); put('trashbag', [25.6, KERB, -78.9], 1.5);
    this.planter([13.95, KERB, -56.1], S); this.planter([13.95, KERB, -64.9], S); this.planter([-13.2, KERB, -85.6], S); this.planter([-13.2, KERB, -89.6], S);
    put('utility-box', [13.0, KERB, -39.5], Math.PI); put('utility-box', [28.0, KERB, -68.3], Math.PI);
    put('hydrant', [-12.6, KERB, -68.8], 0.7); put('hydrant', [10.2, KERB, -53.6], 2.2); put('hydrant', [31.5, KERB, -69.9], 1.4);
    put('tyre', [24.0, KERB + 0.01, -79.1], 0.15); put('tyre', [24.75, KERB + 0.01, -79.0], 1.2); put('wheelchair', [-12.9, KERB, -84.0], 1.9);
    for (const [x, z, turn] of [[5.2, -56.2, 0.3], [-7.6, -66.8, 1.2], [5.6, -92.4, 0.7], [22.4, -46.3, 2.0], [26.6, -73.8, 1.0]] as const) b.model('manhole', [x, -0.05, z], turn);
    for (const [id, name, at, turn, scale] of [
      ['luggage-n-1', 'suitcase', [-2.1, KERB, -57.6], 0.7, 1], ['luggage-n-2', 'box', [13.5, KERB, -52.9], 1.2, 1], ['luggage-n-3', 'suitcase-stickers', [7.2, 0, -69.4], 2.3, 1], ['luggage-n-4', 'crate', [30.3, KERB, -79.05], 0.15, 1], ['luggage-n-5', 'suitcase', [-8.9, 0, -71.1], 1.1, 1],
    ] as const) { this.luggage(id, name, at, turn, scale); b.solid(...b.boxOf(name, at, turn, scale)); }
    const bus = this.add(new Reply('bus', 'car', en.bus));
    bus.title = en.things.bus;
    bus.at = [BUS.at[0], 1.2, BUS.at[2]];
    // Its length lies along X.
    b.block(BUS.at, [BUS.size[2], BUS.size[1], BUS.size[0]], BUS.turn + S, { thing: bus });
  }

  private cars(): void {
    const { park, b } = this;
    park('hatch', [7.9, 0, -48.0], Math.PI + 0.06, { colour: '#4d6a63' }, true, 'n-hatch');
    park('saloon', [-10.6, 0, -58.8], 0.03, { colour: '#8a7a5a', flat: [2] }, true, 'n-saloon');
    park('estate', [6.0, 0, -79.8], 0.42, { colour: '#5b2f33' }, true, 'n-estate');
    park('limousine', [-9.9, 0, -88.2], Math.PI - 0.05, { colour: '#2b3038' }, true, 'n-limousine');
    park('van', [24.6, 0, -71.9], -S + 0.05, { colour: '#b9b4a2', flat: [1] }, true, 'n-van');
    park('coupe', [22.2, 0, -44.0], S + 0.04, { colour: '#6c7f8c' }, true, 'n-coupe');
    for (const [at, turn] of [[[7.9, 0, -97.4], 0.02], [[31.6, 0, -48.9], S - 0.03]] as const) { b.model('covered-car', [...at], turn, { touch: false }); b.block([...at], [1.78, 1.4, 4.36], turn, undefined, CAR_TOPS['covered-car']); }
  }

  /** Decides which cars are locked. One of them never is. */
  lockCars(seed: number): void {
    const random = seeded((seed ^ 0x3b9f6ad1) >>> 0);
    for (const { lock, boot } of this.parked) {
      const [held, shut, armed] = [random(), random(), random()], easy = boot.id === 'boot-n-hatch';
      lock.held = !easy && held < CAR_LOCKS.locked;
      lock.armed = lock.held && armed < CAR_LOCKS.alarm;
      boot.locked = !easy && shut < CAR_LOCKS.bootLocked;
    }
  }
}
