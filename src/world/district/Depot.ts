import * as THREE from 'three';
import { en } from '../../i18n/en';
import type { Vec3 } from '../../physics/Physics';
import type { Passage } from '../../audio/hearing';
import type { Way } from '../flames';
import { barred, Reply } from '../apartment/interactables';
import { DOOR_TOP } from '../apartment/Site';
import type { DayLight } from '../dayLight';
import { DEPOT as D, KERB, TILIA } from './layout';
import { createPlaceLight, setOpening, shineIn, skyLight, throughOpening } from './light';
import { DistrictPlace, letters, SHELF_DEEP, weather, type PlaceParts } from './Place';
import { rod } from './Supermarket';

const NO = { touch: false } as const, S = Math.PI / 2, [X0, X1] = D.x, [Z0, Z1] = D.z, HIGH = D.high, GREY = '#a3a196', STEEL = '#8d918f';

/** The store behind the supermarket. Its steel door to the ramp stopped halfway up, so whoever crouches gets in. */
export class Depot extends DistrictPlace {
  private readonly tubes = this.shining('#eef4ea', 2);

  constructor(parts: PlaceParts) {
    super(parts, createPlaceLight([X0, KERB, Z0], [X1, KERB + HIGH, Z1], { place: 'depot' }), [0, KERB, 0]);
    this.ceiling = HIGH; this.b.edges = 3;
    this.room();
    this.racks();
    this.cage();
    this.coldRoom();
    this.goods();
    this.desk();
    this.settle([X0, Z0, X1, Z1], 44);
  }

  override get passages(): Passage[] { return [...super.passages, { rooms: ['depot', 'avenue'], open: 0.5 }]; }
  override get ways(): Way[] { return [...super.ways, { across: 'z', wall: Z1 + 0.25, from: D.ramp[0], to: D.ramp[1], floor: KERB, open: 0.6 }]; }

  private room(): void {
    const { b } = this, [r0, r1] = D.ramp;
    b.box('concrete', '#8b877d', [X0 - 0.08, -0.12, Z0 - 0.1], [X1 + 0.1, 0.006, Z1 + 0.36], { grain: 0 }); b.solid([X0 - 0.1, -0.3, Z0 - 0.1], [X1 + 0.1, 0, Z1 + 0.36]);
    b.footprints.length = 0;
    b.box('wall', '#8f8c82', [X0 - 0.08, HIGH, Z0 - 0.1], [X1 + 0.1, HIGH + 0.08, Z1 + 0.16]);
    for (let x = X0 + 1.6; x < X1; x += 1.9) b.box('metal', '#6f7370', [x - 0.06, HIGH - 0.2, Z0], [x + 0.06, HIGH, Z1], { ...NO, round: 0.006 });
    const inner = { from: TILIA.inner[0], to: TILIA.inner[1], y0: 0, y1: DOOR_TOP };
    this.wall('z', X0 - 0.07, X0, Z0, Z1, [null, GREY], [inner]); this.wall('z', X1, X1 + 0.1, Z0, Z1, [GREY, null]); this.wall('x', Z0 - 0.1, Z0, X0, X1, [null, GREY]);
    this.wall('x', Z1, Z1 + 0.16, X0, X1, [GREY, null], [{ from: r0, to: r1, y0: 0, y1: D.under }]);
    // The door from inside: slats, rails, and the chain that jumped off.
    const shutter = this.add(new Reply('depot-shutter', 'shutter', en.tilia.shutter)); shutter.at = [(r0 + r1) / 2, 1.6, Z1];
    b.owned({ thing: shutter }, () => { for (let i = 0; i < 12; i++) b.box('metal', ['#6f7a80', '#687379', '#747f85'][i % 3]!, [r0 - 0.04, D.under + 0.04 + i * 0.115, Z1 - 0.045], [r1 + 0.04, D.under + 0.145 + i * 0.115, Z1 - 0.01], { round: 0.01, grain: 0 }); b.box('metal', '#4b5154', [r0 - 0.12, D.under - 0.03, Z1 - 0.06], [r1 + 0.12, D.under + 0.05, Z1 - 0.005], { round: 0.006 }); });
    for (const x of [r0 - 0.1, r1]) b.box('metal', '#4b5154', [x, 0, Z1 - 0.09], [x + 0.1, 2.85, Z1], { ...NO, round: 0.006 }); b.box('metal', '#4b5154', [r0 - 0.16, 2.72, Z1 - 0.34], [r1 + 0.16, 3.04, Z1], { ...NO, round: 0.03 });
    for (let i = 0; i < 30; i++) b.shape('metal', '#8a877c', new THREE.TorusGeometry(0.016, 0.004, 5, 9).scale(0.75, 1.3, 1), [r1 + 0.24, 2.8 - i * 0.032, Z1 - 0.12], [0, i % 2 ? S : 0, 0]);
    b.shape('metal', '#8a877c', new THREE.TorusGeometry(0.11, 0.012, 6, 20).rotateX(S), [r1 + 0.3, 0.02, Z1 - 0.3]);
    for (let i = 0; i < 16; i++) b.box('matte', i % 2 ? '#26231f' : '#a8933a', [r0 + ((r1 - r0) * i) / 16, 0.0065, Z1 - 0.22], [r0 + ((r1 - r0) * (i + 1)) / 16, 0.0075, Z1 - 0.1], NO);
    setOpening(this.light, 0, [(r0 + r1) / 2, KERB + D.under / 2, Z1 + 0.1], [(r1 - r0) / 2, D.under / 2, 0], [0, 0, -1]);
    for (const [i, [x, z]] of ([[32.4, -60.0], [36.4, -60.0], [33.9, -64.6], [37.8, -65.6]] as const).entries()) { b.box('matte', '#b7b4aa', [x - 0.64, HIGH - 0.27, z - 0.1], [x + 0.64, HIGH - 0.2, z + 0.1], NO); b.mesh(new THREE.PlaneGeometry(1.2, 0.07), this.tubes, [x, HIGH - 0.272, z], [S, 0, 0]); this.light.uLampAt.value[i]!.set(x, KERB + HIGH - 0.36, z); }
  }

  /** Steel shelves along two walls and back to back in the middle. */
  private racks(): void {
    for (let i = 0; i < 6; i++) this.rack(X1 - SHELF_DEEP / 2 - 0.04, -62.95 + i * 1.03, 'west', i === 1 ? 'depot-shelf-1' : i === 4 ? 'depot-shelf-2' : undefined);
    for (let i = 0; i < 3; i++) { const x = 34.0 + i * 1.03; this.rack(x, -60.9 - SHELF_DEEP / 2 - 0.01, 'north', i === 1 ? 'depot-shelf-3' : undefined); this.rack(x, -60.9 + SHELF_DEEP / 2 + 0.01, 'south', i === 2 ? 'depot-shelf-4' : undefined); }
  }

  /** Wire around what people steal. */
  private cage(): void {
    const { b } = this, { x, z, door: [d0, d1] } = D.cage, top = 2.5, wire = (p: Vec3, q: Vec3, r = 0.003) => { const { shape, middle } = rod(p, q, r, 5); b.shape('metal', '#7d8280', shape, middle); };
    const post = (a: number, c: number) => b.box('metal', '#5d6361', [a - 0.025, 0, c - 0.025], [a + 0.025, top, c + 0.025], { ...NO, round: 0.004 });
    for (const [a, c] of [[x, z], [x, Z0 + 0.03], [d0 - 0.03, z], [d1 + 0.03, z], [X1 - 0.03, z]] as const) post(a, c);
    for (const y of [0.04, 1.2, top]) { b.box('metal', '#5d6361', [x - 0.02, y - 0.02, Z0], [x + 0.02, y + 0.02, z], NO); if (y > 2) b.box('metal', '#5d6361', [x, y - 0.02, z - 0.02], [X1, y + 0.02, z + 0.02], NO); else b.box('metal', '#5d6361', [d1 + 0.03, y - 0.02, z - 0.02], [X1, y + 0.02, z + 0.02], NO); }
    for (let c = Z0 + 0.08; c < z; c += 0.085) wire([x, 0.04, c], [x, top, c]); for (let y = 0.17; y < top; y += 0.13) wire([x, y, Z0], [x, y, z]);
    for (let a = d1 + 0.1; a < X1; a += 0.085) wire([a, 0.04, z], [a, top, z]); for (let y = 0.17; y < top; y += 0.13) wire([d1 + 0.03, y, z], [X1, y, z]);
    for (let a = d0; a < d1; a += 0.085) wire([a, DOOR_TOP, z], [a, top, z]);
    b.solid([x - 0.03, 0, Z0], [x + 0.03, top, z]); b.solid([x, 0, z - 0.03], [d0, top, z + 0.03]); b.solid([d1, 0, z - 0.03], [X1, top, z + 0.03]); b.solid([d0, DOOR_TOP, z - 0.03], [d1, top, z + 0.03]);
    const gate = this.door('depot-cage', 'x', z, d0, d1, ['depot', 'depot'], { name: 'cage', into: 1, make: barred(en.tilia.cage), leaf: (a0, a1, high) => {
      for (const [p, q, e, f] of [[a0, 0.02, a0 + 0.04, high], [a1 - 0.04, 0.02, a1, high], [a0 + 0.04, 0.02, a1 - 0.04, 0.06], [a0 + 0.04, high - 0.04, a1 - 0.04, high], [a0 + 0.04, 1.0, a1 - 0.04, 1.04]] as const) b.box('metal', '#5d6361', [p, q, z - 0.018], [e, f, z + 0.018], { ...NO, round: 0.003 });
      for (let a = a0 + 0.1; a < a1 - 0.05; a += 0.085) wire([a, 0.05, z], [a, high - 0.02, z]); for (let y = 0.17; y < high; y += 0.13) wire([a0 + 0.02, y, z], [a1 - 0.02, y, z]);
      b.box('metal', '#8f8d85', [a0 + 0.02, 0.9, z - 0.035], [a0 + 0.14, 1.14, z + 0.035], { ...NO, round: 0.006 }); for (const s of [-1, 1]) b.box('metal', '#a19a8c', [a0 + 0.05, 1.06, z + s * 0.055 - 0.008], [a0 + 0.17, 1.078, z + s * 0.055 + 0.008], { ...NO, round: 0.005 });
      b.touch([a0, 0.02, z - 0.03], [a1, high, z + 0.03]);
    } });
    gate.title = en.tilia.cageDoor;
    for (const [i, c] of [-66.2, -65.15].entries()) this.rack(X1 - SHELF_DEEP / 2 - 0.03, c, 'west', `depot-store-${i + 1}`);
    b.model('wood-crate', [37.0, 0, -66.9], 0.05); b.solid(...b.boxOf('wood-crate', [37.0, 0, -66.9], 0.05));
  }

  /** White panels and a door with a lever. Nobody should open it any more. */
  private coldRoom(): void {
    const { b } = this, [x0, x1, z1] = [X0, 33.1, -64.9], high = 2.55, white = '#c2c5bd';
    b.box('gloss', white, [x0, 0, Z0], [x1, high, z1], { round: 0.012 }); b.solid([x0, 0, Z0], [x1, high, z1]);
    for (let x = x0 + 0.9; x < x1; x += 0.9) b.box('matte', '#8f948e', [x - 0.004, 0.02, z1], [x + 0.004, high - 0.02, z1 + 0.002], NO); for (let z = Z0 + 0.8; z < z1; z += 0.8) b.box('matte', '#8f948e', [x1, 0.02, z - 0.004], [x1 + 0.002, high - 0.02, z + 0.004], NO);
    const [d0, d1] = [30.55, 31.75], thing = this.add(new Reply('depot-cold-room', 'coldRoom', en.tilia.coldRoom)); thing.at = [d1, 1.1, z1 + 0.1];
    b.owned({ thing }, () => {
      b.box('matte', '#1f2222', [d0 - 0.03, 0.05, z1], [d1 + 0.03, 2.13, z1 + 0.03], { round: 0.008 }); b.box('gloss', '#cfd1ca', [d0, 0.08, z1 + 0.03], [d1, 2.1, z1 + 0.11], { round: 0.016 });
      for (const y of [0.4, 1.75]) b.box('metal', STEEL, [d0 - 0.09, y, z1 + 0.06], [d0 + 0.3, y + 0.09, z1 + 0.13], { ...NO, round: 0.01 });
      b.box('metal', STEEL, [d1 - 0.1, 1.0, z1 + 0.11], [d1 + 0.06, 1.2, z1 + 0.15], { ...NO, round: 0.01 }); b.box('metal', '#a7aba9', [d1 - 0.28, 1.09, z1 + 0.15], [d1 - 0.02, 1.12, z1 + 0.18], { ...NO, round: 0.01 });
    });
    b.shape('gloss', '#4a4436', new THREE.CircleGeometry(0.5, 26).rotateX(-S).scale(1.2, 1, 0.6), [31.2, 0.0085, z1 + 0.35]);
    b.box('metal', '#8b8f8c', [x0 + 0.5, high, -67.1], [x0 + 1.5, high + 0.42, -66.3], { ...NO, round: 0.02 });
  }

  private pallet(x: number, z: number, y = 0, turn = 0): void {
    const { b } = this, c = Math.cos(turn), s = Math.sin(turn), part = (u: number, h: number, w: number, hu: number, hh: number, hw: number, tone: string) => { const px = x + u * c + w * s, pz = z - u * s + w * c; b.box('wood', tone, [px - hu, y + h - hh, pz - hw], [px + hu, y + h + hh, pz + hw], { ...NO, turn: [0, turn, 0] }); };
    for (let i = 0; i < 7; i++) part(-0.54 + i * 0.18, 0.135, 0, 0.055, 0.011, 0.4, ['#a58a60', '#97794f', '#8b6f48'][i % 3]!);
    for (const w of [-0.35, 0, 0.35]) { part(0, 0.112, w, 0.6, 0.011, 0.05, '#8f7550'); part(0, 0.011, w, 0.6, 0.011, 0.05, '#85693f'); for (const u of [-0.53, 0, 0.53]) part(u, 0.062, w, 0.07, 0.04, 0.05, '#7f6540'); }
  }

  /** The last delivery, empty pallets, a cart. */
  private goods(): void {
    const { b } = this, lie = (x: number, z: number, h: number) => { b.solid([x - 0.62, 0, z - 0.42], [x + 0.62, h, z + 0.42]); b.touch([x - 0.6, 0, z - 0.4], [x + 0.6, h, z + 0.4]); };
    for (let i = 0; i < 6; i++) this.pallet(30.3, -62.8, i * 0.147, 0.02 * ((i * 5) % 3)); lie(30.3, -62.8, 0.88);
    this.pallet(36.9, -57.6, 0, 0.04); b.solid([36.3, 0, -58.0], [37.5, 0.62, -57.2]);
    for (const [x, z, y, turn] of [[36.62, -57.8, 0.147, 0.03], [37.15, -57.78, 0.147, -0.05], [36.64, -57.4, 0.147, 0.02], [36.7, -57.66, 0.49, 0.2]] as const) b.model('box', [x, y, z], S + turn, { scale: 0.98 });
    this.luggage('depot-carton-1', 'box', [37.16, 0.147, -57.38], S + 0.08, 0.98);
    b.model('store-cart', [34.9, 0, -63.62], 0.07); b.solid(...b.boxOf('store-cart', [34.9, 0, -63.62], 0.07)); b.owned({ thing: this.container('depot-cart', 'storeCart', [34.9, 0.8, -63.62], 6, 3) }, () => b.touch(...b.boxOf('store-cart', [34.9, 0, -63.62], 0.07)));
    for (const [x, y, z, turn] of [[35.55, 0, -66.95, 0.02], [35.5, 0.35, -66.93, 0.1], [34.55, 0, -66.98, -0.06]] as const) b.model('wood-crate', [x, y, z], turn); b.solid([34.1, 0, -67.25], [35.98, 0.7, -66.7]);
    this.luggage('depot-crate-1', 'crate', [33.75, 0, -66.95], 0.1, 1.1); b.solid(...b.boxOf('crate', [33.75, 0, -66.95], 0.1, 1.1));
    b.model('trashbag', [35.2, 0, -57.0], 1.2); b.model('trashbag', [35.75, 0, -56.8], 2.6, { scale: 0.9 }); b.solid(...b.boxOf('trashbag', [35.2, 0, -57.0], 1.2)); b.solid(...b.boxOf('trashbag', [35.75, 0, -56.8], 2.6, 0.9));
    // Flattened cartons, tied up and never collected.
    for (let i = 0; i < 9; i++) b.box('cloth', ['#a98f63', '#9b8054', '#b39a70'][i % 3]!, [X0 + 0.03 + i * 0.026, 0.02, -60.9 + 0.03 * (i % 4)], [X0 + 0.05 + i * 0.026, 0.95 + 0.06 * (i % 3), -60.0 - 0.02 * (i % 3)], { ...NO, turn: [0, 0, -0.09] }); b.solid([X0, 0, -60.95], [X0 + 0.36, 1, -59.95]);
    const r = (i: number, k: number) => Math.abs(Math.sin((i + 7) * 12.9898 + k * 78.233) * 43758.5453) % 1;
    for (let i = 0; i < 60; i++) { const x = X0 + 0.5 + r(i, 1) * (X1 - X0 - 1.4), z = -64.4 + r(i, 2) * 7.6, s = 0.03 + r(i, 3) * 0.07; b.box('cloth', ['#b9a27c', '#c4c0b2', '#a98f63', '#d6cfbd'][i % 4]!, [x - s, 0.007, z - s * 0.6], [x + s, 0.009, z + s * 0.6], { ...NO, turn: [0, r(i, 4) * 6, 0] }); }
  }

  /** Where the lorries were written down. */
  private desk(): void {
    const { b } = this, [x0, x1, z0, z1] = [X0 + 0.03, X0 + 0.65, -58.1, -56.75], y = 0.76;
    b.box('matte', '#8b8e84', [x0, y - 0.03, z0], [x1, y, z1], { round: 0.005 }); for (const z of [z0 + 0.03, z1 - 0.03]) b.box('metal', '#5d6361', [x0 + 0.04, 0, z - 0.02], [x1 - 0.04, y - 0.03, z + 0.02], { ...NO, round: 0.004 }); b.solid([x0, 0, z0], [x1, y, z1]);
    const f = this.frame(X0 + 0.03, 0, 'east'), drawer = f.drawer('depot-drawer', { material: 'matte', colour: '#7c8077' }, { material: 'matte', colour: '#9a9d93' }, [-57.3, 0.5], [-56.82, 0.72], 0.58); this.storage(drawer, 4, 3, [f.shelf([-57.26, 0.537, 0.08], [-56.86, 0.54], 0.15, drawer.part)]);
    this.paper('depot-note', 'letter', 'depotNote', [X0 + 0.38, y + 0.003, -57.6], [-S, 0, -S + 0.12], 0.17, 0.23, '#e6e0cc');
    this.chair(X0 + 1.0, -57.5, S + 0.35, '#5a4f40');
    this.board([X0 + 0.012, 1.62, -57.4], S, 0.9, 0.62, (c, w, h) => { c.fillStyle = '#8d7350'; c.fillRect(0, 0, w, h); for (let i = 0; i < 7; i++) { const q = Math.abs(Math.sin(i * 37.7) * 991) % 1; c.fillStyle = ['#ded8c6', '#d9c98a', '#c7d0cc'][i % 3]!; c.save(); c.translate(w * (0.16 + (i % 4) * 0.23), h * (0.3 + Math.floor(i / 4) * 0.42)); c.rotate((q - 0.5) * 0.2); c.fillRect(-w * 0.08, -h * 0.15, w * 0.16, h * 0.3); c.fillStyle = 'rgb(50 44 38 / 0.5)'; for (let k = 0; k < 6; k++) c.fillRect(-w * 0.065, -h * 0.11 + k * h * 0.04, w * (0.06 + 0.07 * q), h * 0.012); c.restore(); } weather(c, w, h, 0.4, 7); });
    this.board([X0 + 0.012, 2.3, (TILIA.inner[0] + TILIA.inner[1]) / 2], S, 0.8, 0.2, (c, w, h) => { c.fillStyle = '#7c1f1d'; c.fillRect(0, 0, w, h); letters(c, en.signs.tilia[0]!, w / 2, h * 0.55, h * 0.7, '#eadfbf'); weather(c, w, h, 0.5, 11); }, { pixels: 256 });
  }

  override relight(day: DayLight): void {
    super.relight(day);
    const sky = skyLight(day), { uRoom, uLampLight } = this.light, ramp = 0.5;
    uRoom.value.set(0.016, 0.018, 0.022).addScaledVector(sky, 0.03); if (this.power) uRoom.value.add(new THREE.Vector3(0.1, 0.104, 0.094));
    shineIn(this.light, 0, sky, ramp);
    for (let i = 0; i < 4; i++) uLampLight.value[i]!.set(1.7, 1.8, 1.6).multiplyScalar(this.power ? 1 : 0);
    this.light.bounce!.shine([throughOpening(sky, ramp), uLampLight.value[0]!]);
  }
}
