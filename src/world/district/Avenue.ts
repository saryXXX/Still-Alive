import * as THREE from 'three';
import { CAR_LOCKS } from '../../balance/weapons';
import { seeded } from '../../core/random';
import { en } from '../../i18n/en';
import type { Vec3 } from '../../physics/Physics';
import { Reply } from '../apartment/interactables';
import { CAR_TOPS } from './cars';
import { DEPOT, KERB, NORTH, NORTH_HOUSES, TILIA } from './layout';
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
    this.settle([NORTH.west, NORTH.back, 42, NORTH.seam], 16);
    this.castShadows();
    this.divide(({ z }) => (z < NORTH.edge ? 'n:1' : 'n:0'));
    this.root.add(this.farTilia, this.farDepot);
    // What the lamps in the supermarket send through the newspaper onto the street.
    const through = Object.assign(this.shining('#f2ead0', 0.02), { color: new THREE.Color(0), roughness: 1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const { x: [west], z: [, south] } = NORTH_HOUSES.market, [y0, y1] = TILIA.glass, y = KERB + (y0 + y1) / 2;
    for (const [from, to] of TILIA.papers) this.b.mesh(new THREE.PlaneGeometry(to - from, y1 - y0), through, [west + 0.095, y, (from + to) / 2], [0, -Math.PI / 2, 0]);
    for (const [from, to] of TILIA.southPapers) this.b.mesh(new THREE.PlaneGeometry(to - from, y1 - y0), through, [(from + to) / 2, y, south - 0.095]);
  }

  /** The dark behind the glass doors and below the steel door, while nobody is close enough to look inside. */
  readonly farTilia = this.b.detached(() => { this.b.box('matte', '#0b0c0c', [TILIA.x[0] - 0.1, KERB, TILIA.gap[0] - 0.9], [TILIA.x[0] - 0.06, KERB + 2.3, TILIA.gap[1] + 0.9], { touch: false }); });
  readonly farDepot = this.b.detached(() => { this.b.box('matte', '#0b0c0c', [DEPOT.ramp[0] - 0.05, KERB, DEPOT.z[1] + 0.04], [DEPOT.ramp[1] + 0.05, KERB + DEPOT.under + 0.1, DEPOT.z[1] + 0.08], { touch: false }); });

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
    put('tyre', [20.6, KERB + 0.01, -79.0], 0.6); put('tyre', [21.1, KERB + 0.01, -78.5], 2.0); put('wheelchair', [-12.9, KERB, -84.0], 1.9);
    for (const [x, z, turn] of [[5.2, -56.2, 0.3], [-7.6, -66.8, 1.2], [5.6, -92.4, 0.7], [22.4, -46.3, 2.0], [26.6, -73.8, 1.0]] as const) b.model('manhole', [x, -0.05, z], turn);
    for (const [id, name, at, turn, scale] of [
      ['luggage-n-1', 'suitcase', [-2.1, KERB, -57.6], 0.7, 1], ['luggage-n-2', 'box', [13.5, KERB, -52.9], 1.2, 1], ['luggage-n-3', 'suitcase-stickers', [7.2, 0, -69.4], 2.3, 1], ['luggage-n-4', 'crate', [32.1, KERB, -79.0], 0.15, 1], ['luggage-n-5', 'suitcase', [-8.9, 0, -71.1], 1.1, 1],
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
