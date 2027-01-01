import * as THREE from 'three';
import { en } from '../../i18n/en';
import type { Vec3 } from '../../physics/Physics';
import type { Passage } from '../../audio/hearing';
import type { Way } from '../flames';
import { type Hinge, Reply, Roller } from '../apartment/interactables';
import { DOOR_TOP } from '../apartment/Site';
import { LAYER } from '../../physics/Physics';
import type { DayLight } from '../dayLight';
import { carMaterials, makeCar } from './cars';
import { rod } from './Supermarket';
import { GARAGE as G, HOME, KERB } from './layout';
import { createPlaceLight, setOpening, shineIn, skyLight, throughOpening } from './light';
import { BOARDS, DistrictPlace, SHELF_DEEP, type PlaceParts } from './Place';

const NO = { touch: false } as const, S = Math.PI / 2, [X0, X1] = G.x, [Z0, Z1] = G.z, HIGH = G.high, GREY = '#a5a294', GREEN = '#4c605a', DARK = '#4b5154', SLATS = ['#6f7a80', '#687379', '#747f85'] as const;
/** Heights of the car on the lift: the pads below its sills, and the road under its wheels. */
const PADS = 1.56, LIFTED = PADS - 0.182, CAR = { x: 17.5, z: -84.75 } as const;
/** Top of the long bench, and how deep it is. */
const TOP = 0.9, DEEP = 0.7;
/** Lamps of the workshop: over the bench, over the middle, and by the desk. */
const LAMPS: readonly (readonly [x: number, z: number])[] = [[20.4, -90.1], [24.3, -88.2], [21.5, -84.2], [25.2, -81.4]];
const LAMP_LOW = HIGH - 1.02;

/** Durand's workshop: two bays, a car on the lift, and a long bench that works as well as the one at home. */
export class Garage extends DistrictPlace {
  readonly roller: Roller;
  /** The door to the yard. */
  readonly back: Hinge;
  private readonly bulbs = this.shining('#ffdfae', 3.2);
  private readonly panes = new THREE.MeshBasicMaterial({ vertexColors: true });

  constructor(parts: PlaceParts) {
    super(parts, createPlaceLight([X0, KERB, Z0], [X1, KERB + HIGH, Z1], { place: 'garage' }), [0, KERB, 0]);
    this.ceiling = HIGH; this.b.edges = 3;
    this.room();
    this.windows();
    this.roller = this.running();
    this.stuck();
    this.back = this.door('garage-door', 'z', 26.87, G.door[0], G.door[1], ['avenue', 'garage'], { into: 1, name: 'storeDoor', leaf: (a0, a1, top) => this.leaf(a0, a1, top) }); this.back.title = en.garage.door;
    this.lift();
    this.bench();
    this.tools();
    this.corner();
    this.lamps();
    this.settle([X0, Z0, X1, Z1], 44);
  }

  override get passages(): Passage[] { return [...super.passages, { rooms: ['garage', 'avenue'], open: this.roller.openness }]; }
  override get ways(): Way[] { return [...super.ways, { across: 'z', wall: Z1 + 0.25, from: G.roller[0], to: G.roller[1], floor: KERB, open: this.roller.openness }]; }
  /** Somebody at this point, in apartment coordinates, can work at the long bench. */
  besideBench([x, y, z]: Vec3): boolean { const X = x + HOME[0], Z = z + HOME[2]; return Math.abs(y + HOME[1] - KERB) < 1.2 && X > G.bench[0] - 0.4 && X < G.bench[1] + 0.4 && Z < Z0 + DEEP + 1.15; }

  private room(): void {
    const { b } = this, [r0, r1] = G.roller, [d0, d1] = G.door;
    b.box('workFloor', '#ffffff', [X0 - 0.16, -0.12, Z0 - 0.16], [X1 + 0.3, 0.006, Z1 + 0.34], { grain: 0 }); b.solid([X0 - 0.2, -0.3, Z0 - 0.2], [X1 + 0.3, 0, Z1 + 0.34]);
    b.footprints.length = 0;
    b.box('wall', '#8f8c82', [X0 - 0.1, HIGH, Z0 - 0.1], [X1 + 0.1, HIGH + 0.08, Z1 + 0.16]);
    // Steel beams: a broad foot, a thin web.
    for (let z = Z0 + 1.45; z < Z1; z += 2.15) { b.box('metal', '#5f6663', [X0, HIGH - 0.17, z - 0.07], [X1, HIGH - 0.155, z + 0.07], NO); b.box('metal', '#5f6663', [X0, HIGH - 0.155, z - 0.008], [X1, HIGH, z + 0.008], NO); }
    this.wall('x', Z0 - 0.15, Z0, X0, X1, [null, GREY]);
    this.wall('z', X0 - 0.15, X0, Z0, Z1, [null, GREY], G.windows.map(([from, to]) => ({ from, to, y0: G.sill[0], y1: G.sill[1] })));
    this.wall('z', X1, X1 + 0.15, Z0, Z1, [GREY, null], [{ from: d0, to: d1, y0: 0, y1: DOOR_TOP }]);
    this.wall('x', Z1, Z1 + 0.17, X0, X1, [GREY, null], [{ from: r0, to: r1, y0: 0, y1: G.tall }]);
    b.solid([r0, G.tall, Z1], [r1, HIGH, Z1 + 0.17]); b.solid([X1, DOOR_TOP, d0], [X1 + 0.15, HIGH, d1]);
    // Green paint as high as somebody could reach without a ladder, and a darker line above it.
    const dado = (p: Vec3, q: Vec3) => { b.box('matte', GREEN, p, q, NO); b.box('matte', '#37423e', [p[0], q[1], p[2]], [q[0], q[1] + 0.03, q[2]], NO); }, h = 1.18, t = 0.003;
    dado([X0, 0.085, Z0], [X1, h, Z0 + t]); dado([X1 - t, 0.085, Z0], [X1, h, d0 - 0.065]); dado([X1 - t, 0.085, d1 + 0.065], [X1, h, Z1]);
    dado([X0, 0.085, Z0], [X0 + t, h, G.windows[0][0]]); dado([X0, 0.085, G.windows[1][1]], [X0 + t, h, Z1]); dado([X0, 0.085, G.windows[0][1]], [X0 + t, h, G.windows[1][0]]);
    for (const [a, c] of G.windows) b.box('matte', GREEN, [X0, 0.085, a], [X0 + t, G.sill[0], c], NO);
    dado([X0, 0.085, Z1 - t], [r0 - 0.065, h, Z1]); dado([r1 + 0.065, 0.085, Z1 - t], [X1, h, Z1]);
    // Yellow lines around the bays, worn off where wheels and feet went.
    const r = (i: number, k: number) => Math.abs(Math.sin((i + 3) * 12.9898 + k * 78.233) * 43758.5453) % 1;
    for (const x of [19.5, 23.5]) for (let i = 0; i < 26; i++) if (r(i, x) > 0.24) b.box('matte', r(i, 2) > 0.5 ? '#a08d42' : '#8b7b3e', [x - 0.045, 0.0065, -87.2 + i * 0.28], [x + 0.045, 0.0078, -87.2 + i * 0.28 + 0.27], NO);
    for (let i = 0; i < 20; i++) b.box('matte', i % 2 ? '#26231f' : '#a8933a', [r0 + ((r1 - r0) * i) / 20, 0.0065, Z1 - 0.2], [r0 + ((r1 - r0) * (i + 1)) / 20, 0.0078, Z1 - 0.08], NO);
    // Oil that nobody ever got out again, and a drain.
    for (const [x, z, s, k] of [[21.4, -84.6, 0.62, 0.7], [21.9, -83.9, 0.25, 1], [20.9, -86.3, 0.2, 0.8], [24.4, -86.9, 0.34, 0.6], [17.9, -82.0, 0.3, 0.9], [22.6, -81.3, 0.16, 1.2]] as const) for (const [q, c] of [[1, '#4b4b47'], [0.7, '#3b3a36']] as const) b.shape('matte', c, new THREE.CircleGeometry(s * q, 22).rotateX(-S).scale(1, 1, k), [x + 0.05 * q, 0.0068 + 0.0012 * (1 - q), z]);
    b.box('metal', '#3a3935', [21.1, 0.006, -88.5], [21.9, 0.014, -88.1], NO); for (let i = 1; i < 10; i++) b.box('matte', '#0e0e0d', [21.1 + i * 0.08 - 0.02, 0.013, -88.45], [21.1 + i * 0.08 + 0.02, 0.0155, -88.15], NO);
    for (let i = 0; i < 46; i++) { const x = X0 + 0.5 + r(i, 1) * (X1 - X0 - 1), z = Z0 + 1 + r(i, 2) * (Z1 - Z0 - 1.4), s = 0.02 + r(i, 3) * 0.05; b.box(i % 3 ? 'matte' : 'cloth', ['#6b4a26', '#8a662c', '#bdb6a2', '#54401f'][i % 4]!, [x - s, 0.007, z - s * 0.7], [x + s, 0.0095, z + s * 0.7], { ...NO, turn: [0, r(i, 4) * 6, 0] }); }
  }

  /** Small panes in the west that the years have clouded. Light comes through, and nothing else. */
  private windows(): void {
    const { b } = this, [y0, y1] = G.sill, columns = 6, rows = 5, r = (i: number) => Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1;
    for (const [n, [from, to]] of G.windows.entries()) {
      const points: number[] = [], colours: number[] = [], w = (to - from) / columns, h = (y1 - y0) / rows, x = X0 - 0.11;
      for (let i = 0; i < columns; i++) for (let k = 0; k < rows; k++) {
        const q = r(n * 41 + i * 7 + k), tone = q < 0.06 ? 0.08 : q < 0.24 ? 0.34 : 0.55 + 0.45 * r(i * 3 + k * 11 + n), a = from + i * w, c = a + w, p = y0 + k * h, t = p + h;
        for (const [z, y] of [[a, p], [c, t], [c, p], [a, p], [a, t], [c, t]] as const) { points.push(x, y, z); const low = 0.72 + 0.28 * ((y - p) / h); colours.push(tone * low, tone * low * 0.985, tone * low * 0.93); }
      }
      const sheet = new THREE.BufferGeometry(); sheet.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); sheet.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
      this.panes.side = THREE.DoubleSide; b.mesh(sheet, this.panes, [0, 0, 0]);
      for (let i = 0; i <= columns; i++) { const z = from + i * w, t = i % 3 ? 0.012 : 0.026; b.box('gloss', '#3e4a48', [x, y0, z - t], [x + 0.045, y1, z + t], NO); }
      for (let k = 0; k <= rows; k++) { const y = y0 + k * h, t = k % rows ? 0.012 : 0.026; b.box('gloss', '#3e4a48', [x, y - t, from], [x + 0.045, y + t, to], NO); }
      b.box('concrete', '#8c8578', [X0 - 0.13, y0 - 0.05, from - 0.05], [X0 + 0.07, y0, to + 0.05], { ...NO, round: 0.008 }); b.solid([X0 - 0.15, y0, from], [X0 - 0.06, y1, to]); b.touch([X0 - 0.15, y0, from], [X0 - 0.06, y1, to]);
    }
    const a = G.windows[0][0], c = G.windows[1][1];
    setOpening(this.light, 0, [X0 - 0.06, KERB + (y0 + y1) / 2, (a + c) / 2], [0, (y1 - y0) / 2, (c - a) / 2], [1, 0, 0]);
  }

  /** The door that still runs: slats of steel in two rails, and a chain on the inside. */
  private running(): Roller {
    const { b } = this, [r0, r1] = G.roller, wall = Z1 + 0.245, n = 24, tall = G.tall, slat = (tall - 0.1) / n, long = r1 - r0 - 0.16;
    const owner: { thing?: Roller } = {}, middle = (r0 + r1) / 2;
    // One slat seen from its end, bent outward a little, then all of them from the top down, so that those that are up can be left out.
    const profile = new THREE.Shape([[-0.016, 0.004], [0.004, 0.006], [0.021, slat * 0.3], [0.021, slat * 0.68], [0.004, slat - 0.008], [-0.016, slat - 0.006], [-0.003, slat * 0.68], [-0.003, slat * 0.3]].map(([x, y]) => new THREE.Vector2(x, y)));
    const one = new THREE.ExtrudeGeometry(profile, { depth: long, bevelEnabled: false }).rotateY(S).translate(-long / 2, 0, 0).scale(1, 1, -1), shape = one.index ? one.toNonIndexed() : one, each = shape.getAttribute('position').count;
    const points = new Float32Array(each * n * 3), normals = new Float32Array(each * n * 3), colours = new Float32Array(each * n * 3), tone = new THREE.Color();
    // Turned inside out by the mirror above: swap two corners of every triangle.
    const P = shape.getAttribute('position'), order = (i: number) => (i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i);
    for (let k = 0; k < n; k++) { tone.set(SLATS[k % 3]!); const low = 0.1 + (n - 1 - k) * slat; for (let i = 0; i < each; i++) { const q = order(i), at = (k * each + i) * 3; points.set([P.getX(q), P.getY(q) + low, P.getZ(q)], at); colours.set([tone.r, tone.g, tone.b], at); } }
    const sheet = new THREE.BufferGeometry(); sheet.setAttribute('position', new THREE.BufferAttribute(points, 3)); sheet.setAttribute('normal', new THREE.BufferAttribute(normals, 3)); sheet.setAttribute('color', new THREE.BufferAttribute(colours, 3)); sheet.computeVertexNormals();
    const part = b.part([middle, 0, wall], owner, () => {
      const mesh = b.mesh(sheet, this.materials.metal, [middle, 0, wall]); mesh.userData.surface = 'metal'; mesh.frustumCulled = false;
      b.box('matte', '#1c1d1c', [r0 + 0.07, 0.008, wall - 0.022], [r1 - 0.07, 0.03, wall + 0.022], NO); b.box('metal', '#565d60', [r0 + 0.07, 0.028, wall - 0.03], [r1 - 0.07, 0.11, wall + 0.03], { ...NO, round: 0.008 });
      for (const s of [-1, 1]) b.box('metal', '#2b2e2f', [middle - 0.14, 0.055, wall + s * 0.03 - 0.008 + s * 0.02], [middle + 0.14, 0.08, wall + s * 0.03 + 0.008 + s * 0.02], { ...NO, round: 0.006 });
      b.touch([r0 + 0.05, 0, wall - 0.035], [r1 - 0.05, tall, wall + 0.035]);
    });
    b.physics.addBox([-(r1 - r0) / 2, 0.02, -0.035], [(r1 - r0) / 2, tall, 0.035], LAYER.walk, undefined, part.body);
    const thing = new Roller('garage-roller', en.garage.rollerLocked, en.garage.rollerBeside, { part, origin: b.origin, wide: [r0, r1], wall, inside: -1, rise: tall - 0.2, show: (up) => { const gone = Math.max(0, Math.min(n, Math.ceil((up + 0.02) / slat))); sheet.setDrawRange(gone * each, (n - gone) * each); } });
    owner.thing = this.add(thing);
    // Inside: rails, the drum in its box, the bolts, and the chain.
    for (const x of [r0 - 0.11, r1 + 0.01]) b.box('metal', DARK, [x, 0, Z1 - 0.06], [x + 0.1, tall, Z1], { ...NO, round: 0.006 });
    b.box('metal', '#59605f', [r0 - 0.16, tall - 0.03, Z1 - 0.38], [r1 + 0.16, tall + 0.34, Z1], { ...NO, round: 0.05 });
    for (const x of [r0 - 0.06, r1 + 0.06]) { b.box('metal', '#8b8678', [x - 0.03, 0.96, Z1 - 0.1], [x + 0.03, 1.12, Z1 - 0.06], { ...NO, round: 0.006 }); b.tube('metal', '#a9a79d', [x, 1.04, Z1 - 0.095], 0.15, 0.011, 0.011, { ...NO, turn: [0, 0, S], segments: 10 }); }
    b.owned({ thing }, () => {
      b.touch([r1 + 0.14, 0.6, Z1 - 0.34], [r1 + 0.42, 2.3, Z1]);
      b.tube('metal', DARK, [r1 + 0.24, tall + 0.14, Z1 - 0.2], 0.05, 0.13, 0.13, { ...NO, turn: [0, 0, S], segments: 24 });
      for (const s of [-1, 1]) for (let i = 0; i < 66; i++) b.shape('metal', i % 7 ? '#8a877c' : '#9b978a', new THREE.TorusGeometry(0.014, 0.0035, 4, 8).scale(0.75, 1.3, 1), [r1 + 0.24, tall + 0.12 - i * 0.031, Z1 - 0.2 + s * 0.125], [0, i % 2 ? S : 0, 0]);
      for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI; b.shape('metal', '#8a877c', new THREE.TorusGeometry(0.014, 0.0035, 4, 8).scale(0.75, 1.3, 1), [r1 + 0.24, tall + 0.12 - 65 * 0.031 - Math.sin(a) * 0.1, Z1 - 0.2 + Math.cos(a) * 0.125], [S - a, i % 2 ? S : 0, 0]); }
    });
    setOpening(this.light, 1, [middle, KERB + tall / 2, Z1 + 0.1], [(r1 - r0) / 2, tall / 2, 0], [0, 0, -1]);
    return thing;
  }

  /** The other roller door from inside, and the door to the street behind long nails. */
  private stuck(): void {
    const { b } = this, [j0, j1] = G.jammed, tall = G.tall, z = Z1 - 0.02, jammed = this.add(new Reply('garage-jammed', 'rollerDoor', en.garage.jammed)), nailed = this.add(new Reply('garage-nailed', 'door', en.garage.nailed));
    jammed.at = [(j0 + j1) / 2, 1.2, Z1];
    b.owned({ thing: jammed }, () => {
      for (let i = 0; i < 24; i++) { const y = 0.1 + ((tall - 0.1) * i) / 24, lean = i > 15 ? (i - 15) * 0.0022 : 0; b.box('metal', SLATS[i % 3]!, [j0 + 0.06, y, z - 0.03], [j1 - 0.06, y + 0.105, z + 0.015], { round: 0.01, grain: 0, turn: [0, 0, lean] }); }
      b.box('metal', '#565d60', [j0 + 0.06, 0.01, z - 0.05], [j1 - 0.06, 0.1, z + 0.02], { round: 0.008 });
    });
    for (const [x, lean] of [[j0 - 0.05, 0.035], [j1 - 0.03, 0]] as const) b.box('metal', DARK, [x, 0, Z1 - 0.1], [x + 0.1, tall, Z1], { ...NO, round: 0.006, turn: [0, 0, lean] });
    b.box('metal', '#59605f', [j0 - 0.12, tall - 0.03, Z1 - 0.36], [j1 + 0.12, tall + 0.3, Z1], { ...NO, round: 0.05 });
    const [n0, n1] = [23.9, 25.5]; nailed.at = [(n0 + n1) / 2, 1.2, Z1];
    b.owned({ thing: nailed }, () => {
      b.box('wood', '#5c4a38', [n0 - 0.09, 0, Z1 - 0.035], [n1 + 0.09, 2.34, Z1], { grain: 1 });
      for (const [a, c] of [[n0, (n0 + n1) / 2 - 0.006], [(n0 + n1) / 2 + 0.006, n1]] as const) { b.box('wood', '#6b563f', [a, 0.02, Z1 - 0.055], [c, 2.25, Z1 - 0.034], { ...NO, grain: 1, round: 0.004 }); for (const [p, q] of [[0.25, 0.95], [1.1, 2.1]] as const) b.box('wood', '#55432f', [a + 0.12, p, Z1 - 0.058], [c - 0.12, q, Z1 - 0.05], { ...NO, grain: 1 }); }
    });
    for (const [y, lean, tone] of [[0.55, 0.05, '#a58d6b'], [1.15, -0.06, '#97805e'], [1.75, 0.03, '#a08660']] as const) b.box('wood', tone, [n0 - 0.2, y - 0.09, Z1 - 0.085], [n1 + 0.2, y + 0.09, Z1 - 0.06], { ...NO, grain: 0, turn: [0, 0, lean] });
  }

  /** Sheet steel with a lever, painted green. */
  private leaf(a0: number, a1: number, top: number): void {
    const { b } = this, x = 26.87;
    b.box('gloss', '#4a5a53', [x - 0.019, 0.012, a0], [x + 0.019, top, a1], { round: 0.004 });
    for (const s of [-1, 1]) {
      const at = (d0: number, d1: number, y0: number, y1: number, z0: number, z1: number, c: string, round = 0.003) => b.box('metal', c, [Math.min(x + s * d0, x + s * d1), y0, z0], [Math.max(x + s * d0, x + s * d1), y1, z1], { ...NO, round });
      at(0.019, 0.022, 0.03, 0.26, a0 + 0.03, a1 - 0.03, '#77756c'); at(0.019, 0.027, 0.9, 1.12, a0 + 0.035, a0 + 0.085, '#8f8d85'); at(0.02, 0.062, 1.02, 1.036, a0 + 0.052, a0 + 0.068, '#a19a8c'); at(0.05, 0.066, 1.019, 1.037, a0 + 0.052, a0 + 0.18, '#a19a8c', 0.005);
      for (const y of [0.3, 1.02, 1.75]) at(0.019, 0.03, y, y + 0.1, a1 - 0.03, a1 - 0.006, '#77756c');
    }
  }

  /** Two posts, four arms and a car that waits for a sump. */
  private lift(): void {
    const { b } = this, { x, z } = CAR, blue = '#365a78', half = 1.5, car = makeCar('saloon', { colour: '#8b8f92' }, carMaterials(this.light)), low = LIFTED;
    car.position.set(x, low, z); b.root.add(car);
    car.traverse((one) => { if (one instanceof THREE.LOD) one.autoUpdate = true; });
    const thing = this.add(new Reply('garage-lift', 'carLift', en.garage.lift)); thing.at = [x, 1.9, z];
    b.block([x, PADS - 0.02, z], [1.8, 1.25, 4.3], 0, { thing }, undefined, false);
    for (const s of [-1, 1]) {
      const px = x + s * half, box = (m: 'gloss' | 'metal' | 'matte', c: string, a: number, y0: number, d0: number, q: number, y1: number, d1: number, round = 0.006) => b.box(m, c, [Math.min(px + s * a, px + s * q), y0, z + d0], [Math.max(px + s * a, px + s * q), y1, z + d1], { ...NO, round });
      box('gloss', blue, 0, 0, -0.17, 0.05, HIGH - 0.24, 0.17); box('gloss', blue, -0.16, 0, -0.17, 0, HIGH - 0.24, -0.13); box('gloss', blue, -0.16, 0, 0.13, 0, HIGH - 0.24, 0.17); box('metal', '#585d5c', -0.34, 0.006, -0.3, 0.14, 0.03, 0.3);
      for (const [a, d] of [[-0.28, -0.24], [-0.28, 0.24], [0.08, -0.24], [0.08, 0.24]] as const) b.tube('metal', '#8f918b', [px + s * a, 0.045, z + d], 0.03, 0.02, 0.02, { ...NO, segments: 6 });
      // The screw in its post, the sledge on it, and two arms that reach under the sills.
      b.tube('metal', '#a3a59f', [px - s * 0.07, (HIGH - 0.3) / 2 + 0.03, z], HIGH - 0.36, 0.022, 0.022, { ...NO, segments: 10 }); box('gloss', '#b0842e', -0.24, PADS - 0.18, -0.22, -0.02, PADS + 0.42, 0.22);
      for (const e of [-1, 1]) {
        const from = new THREE.Vector3(px - s * 0.2, PADS - 0.11, z + e * 0.16), to = new THREE.Vector3(x + s * 0.72, PADS - 0.11, z + e * 1.0), way = to.clone().sub(from), mid = from.clone().add(to).multiplyScalar(0.5), turn = Math.atan2(way.x, way.z);
        b.shape('gloss', '#b0842e', new THREE.BoxGeometry(0.1, 0.085, way.length() + 0.1), [mid.x, mid.y, mid.z], [0, turn, 0]); b.shape('metal', '#8d8f8a', new THREE.BoxGeometry(0.07, 0.06, 0.34), [to.x - way.x * 0.1, to.y, to.z - way.z * 0.1], [0, turn, 0]);
        b.tube('metal', '#8d8f8a', [to.x, PADS - 0.055, to.z], 0.08, 0.035, 0.035, { ...NO, segments: 16 }); b.tube('matte', '#1b1b1a', [to.x, PADS - 0.006, to.z], 0.022, 0.062, 0.062, { ...NO, segments: 18 });
      }
      b.solid([px - 0.2, 0, z - 0.2], [px + 0.2, HIGH, z + 0.2]); b.touch([px - 0.2, 0, z - 0.2], [px + 0.2, HIGH - 0.24, z + 0.2]);
    }
    b.box('gloss', blue, [x - half, HIGH - 0.34, z - 0.1], [x + half, HIGH - 0.2, z + 0.1], { ...NO, round: 0.01 });
    const panel = x + half - 0.03; b.box('matte', '#8c8f88', [panel - 0.13, 1.25, z + 0.18], [panel + 0.13, 1.62, z + 0.28], { ...NO, round: 0.01 }); for (const [y, c] of [[1.53, '#3e6b43'], [1.44, '#8a2d25'], [1.34, '#26231f']] as const) b.tube('gloss', c, [panel, y, z + 0.287], 0.02, 0.022, 0.022, { ...NO, turn: [S, 0, 0], segments: 16 });
    // What one sees from below: floor, silencer and pipe, axles, tank, and the hole where the sump was.
    const under = (m: 'matte' | 'metal', c: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, round = 0) => b.box(m, c, [x + x0, low + y0, z + z0], [x + x1, low + y1, z + z1], { ...NO, round });
    under('matte', '#2b2b29', -0.68, 0.215, -0.92, 0.68, 0.24, 0.9); under('matte', '#262625', -0.56, 0.3, 0.88, 0.56, 0.325, 1.95); under('matte', '#262625', -0.56, 0.36, -2.0, 0.56, 0.385, -0.9); under('matte', '#232322', -0.56, 0.215, 0.88, 0.56, 0.32, 0.9); under('matte', '#232322', -0.56, 0.215, -0.92, 0.56, 0.38, -0.9);
    under('matte', '#383835', -0.15, 0.19, -0.9, 0.15, 0.22, 0.9, 0.008); for (const s of [-1, 1]) under('matte', '#383835', s * 0.5 - 0.035, 0.195, -0.88, s * 0.5 + 0.035, 0.22, 0.86, 0.006);
    for (const e of [-1.28, 1.3]) { b.tube('metal', '#4b4740', [x, low + 0.285, z + e], 1.3, 0.03, 0.03, { ...NO, turn: [0, 0, S], segments: 12 }); for (const s of [-1, 1]) b.tube('metal', '#55514a', [x + s * 0.5, low + 0.33, z + e + 0.09], 0.22, 0.045, 0.045, { ...NO, segments: 14 }); }
    const pipe = rod([x - 0.28, low + 0.185, z + 1.0], [x - 0.28, low + 0.2, z - 1.5], 0.024, 10); b.shape('metal', '#6a5b4c', pipe.shape, pipe.middle); b.tube('metal', '#75675a', [x - 0.28, low + 0.18, z + 0.2], 0.42, 0.06, 0.06, { ...NO, turn: [S, 0, 0], segments: 16 });
    under('matte', '#3b3a37', 0.02, 0.2, -1.95, 0.52, 0.36, -1.4, 0.03); under('metal', '#6f716c', -0.17, 0.2, 1.02, 0.17, 0.31, 1.5, 0.006); under('matte', '#0f0f0e', -0.13, 0.197, 1.06, 0.13, 0.202, 1.46); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.tube('metal', '#a3a59f', [x + s * 0.15, low + 0.196, z + 1.06 + i * 0.1], 0.012, 0.009, 0.009, { ...NO, segments: 6 });
    // Below it somebody caught the oil.
    b.tube('matte', '#1f2221', [x, 0.075, z + 1.24], 0.14, 0.34, 0.27, { ...NO, segments: 28, open: true }); b.tube('matte', '#1f2221', [x, 0.012, z + 1.24], 0.012, 0.27, 0.27, { ...NO, segments: 28 }); b.tube('matte', '#0c0b0a', [x, 0.07, z + 1.24], 0.004, 0.3, 0.3, { ...NO, segments: 28 });
    b.model('barrel-old', [x + 0.05, 0, z - 1.35], 0.8); b.solid(...b.boxOf('barrel-old', [x + 0.05, 0, z - 1.35], 0.8)); b.tube('metal', '#7c7f7a', [x + 0.05, 0.98, z - 1.35], 0.14, 0.17, 0.03, { ...NO, segments: 20, open: true });
  }

  /** Four metres of oak on steel, bolted to the wall, with a vice and a drill, and everything that hangs above it. */
  private bench(): void {
    const { b } = this, [b0, b1] = G.bench, z = Z0 + DEEP, store: Vec3 = [(b0 + b1) / 2, TOP, Z0 + 0.35];
    for (let i = 0; i < 5; i++) b.box('wood', ['#8f6f48', '#876842', '#98774e', '#82643f', '#8c6c45'][i]!, [b0, TOP - 0.065, Z0 + 0.005 + i * 0.139], [b1, TOP, Z0 + 0.143 + i * 0.139], { round: 0.004, grain: 0 });
    b.box('metal', '#5b615f', [b0, TOP - 0.13, z - 0.03], [b1, TOP - 0.064, z + 0.004], { ...NO, round: 0.004 }); b.box('wood', '#7d6143', [b0 + 0.05, 0.2, Z0 + 0.04], [b1 - 0.05, 0.226, z - 0.06], { grain: 0 });
    for (const x of [b0 + 0.06, 19.75, 21.15, b1 - 0.06]) { for (const c of [Z0 + 0.06, z - 0.07]) b.box('metal', '#4f5654', [x - 0.03, 0, c - 0.03], [x + 0.03, TOP - 0.06, c + 0.03], { ...NO, round: 0.004 }); b.box('metal', '#4f5654', [x - 0.02, 0.15, Z0 + 0.06], [x + 0.02, 0.2, z - 0.07], NO); }
    b.solid([b0, 0, Z0], [b1, TOP, z]);
    const thing = this.container('garage-bench', 'workbench', store, 8, 6) as ReturnType<DistrictPlace['container']>;
    this.items.addShelves(thing.id, [{ corner: [19.15, TOP + 0.001, Z0 + 0.14], across: [1.95, 0], forward: [0, 0.48], clear: 0.5, part: null }, { corner: [b0 + 0.2, 0.227, Z0 + 0.1], across: [2.4, 0], forward: [0, 0.46], clear: 0.5, part: null }]);
    b.owned({ thing }, () => { b.touch([b0, TOP - 0.13, Z0], [b1, TOP + 0.004, z]); b.touch([b0 + 0.05, 0.2, Z0], [b1 - 0.05, 0.23, z - 0.05]); });
    b.model('vice', [18.78, TOP, z - 0.19], 0.06); b.solid(...b.boxOf('vice', [18.78, TOP, z - 0.19], 0.06)); b.model('drill-press', [22.2, TOP, Z0 + 0.34], -0.04); b.solid(...b.boxOf('drill-press', [22.2, TOP, Z0 + 0.34]));
    const box: Vec3 = [21.62, TOP, Z0 + 0.34]; b.owned({ thing: this.container('garage-toolbox', 'toolbox', [box[0], TOP + 0.2, box[2]], 5, 2) }, () => b.touch(...b.boxOf('toolbox', box, 0.14))); b.model('toolbox', box, 0.14, { touch: false });
    // The wall above: spanners from large to small, and outlines of what is missing.
    const y0 = 1.28, y1 = 2.2, face = Z0 + 0.02; b.box('wood', '#9a8159', [b0 + 0.1, y0, Z0 + 0.002], [b1 - 0.1, y1, face], { grain: 0 });
    for (let i = 0; i < 84; i++) b.box('matte', '#4a3d2a', [b0 + 0.2 + (i % 28) * 0.136 - 0.004, y0 + 0.16 + Math.floor(i / 28) * 0.3, face], [b0 + 0.2 + (i % 28) * 0.136 + 0.004, y0 + 0.168 + Math.floor(i / 28) * 0.3, face + 0.001], NO);
    const pin = (x: number, y: number) => b.tube('metal', '#77797a', [x, y, face + 0.02], 0.045, 0.004, 0.004, { ...NO, turn: [S, 0, 0], segments: 6 });
    for (let i = 0; i < 9; i++) { const x = b0 + 0.3 + i * 0.125, s = 1.1 - i * 0.075, y = y1 - 0.12; pin(x, y); if (i === 2 || i === 5) b.box('matte', '#4f4230', [x - 0.011, y - 0.3 * s, face], [x + 0.011, y - 0.02, face + 0.001], NO); else b.model('spanner', [x, y - 0.155 * s, face + 0.012], 0, { scale: s, touch: false, tilt: [S, 0, 0] }); }
    const ink = (x0: number, p: number, x1: number, q: number) => b.box('matte', '#4f4230', [x0, p, face], [x1, q, face + 0.001], NO);
    for (const x of [19.95, 20.3]) { pin(x, 2.06); ink(x - 0.012, 1.74, x + 0.012, 2.02); ink(x - 0.06, 2.0, x + 0.06, 2.05); } ink(20.6, 1.72, 21.05, 1.79); ink(20.52, 1.68, 20.62, 1.83); pin(20.57, 1.84);
    for (const [x, c] of [[21.3, '#b3452f'], [21.42, '#c49a3a'], [21.54, '#3f5f78'], [21.66, '#b3452f']] as const) { b.tube('metal', '#9fa29e', [x, 1.86, face + 0.02], 0.19, 0.0045, 0.0045, { ...NO, segments: 8 }); b.tube('gloss', c, [x, 2.0, face + 0.02], 0.1, 0.014, 0.012, { ...NO, segments: 10 }); }
    for (const [x, y, r, c] of [[22.0, 1.92, 0.15, '#1d1d1c'], [22.03, 1.9, 0.11, '#232322'], [22.24, 1.84, 0.13, '#1b1b1a']] as const) b.shape('matte', c, new THREE.TorusGeometry(r, 0.008, 6, 30).scale(0.72, 1.25, 1), [x, y, face + 0.014]);
    // A rag, a tin with brushes, and a lamp on a joint.
    b.box('cloth', '#8f3a30', [20.9, TOP + 0.001, z - 0.2], [21.16, TOP + 0.014, z - 0.02], { ...NO, round: 0.006, turn: [0, 0.3, 0] }); b.tube('metal', '#7f8a72', [18.58, TOP + 0.06, Z0 + 0.12], 0.12, 0.045, 0.045, { ...NO, segments: 18 }); for (const [dx, dz, l] of [[0, 0, 0.1], [0.02, 0.01, -0.12], [-0.02, 0.015, 0.22]] as const) b.tube('wood', '#b08d5a', [18.58 + dx, TOP + 0.16, Z0 + 0.12 + dz], 0.17, 0.006, 0.006, { ...NO, segments: 6, turn: [0, 0, l] });
    this.paper('garage-list', 'list', 'garageList', [20.72, 1.5, face + 0.003], [0, 0, 0.04], 0.19, 0.26, '#e4dcc0');
  }

  /** Everything else that belongs to the trade. */
  private tools(): void {
    const { b } = this, wall = (name: 'welding-cart' | 'barrel' | 'barrel-old' | 'tool-chest' | 'tool-cart' | 'wood-crate' | 'trashbag', at: Vec3, turn = 0, scale = 1) => { b.model(name, at, turn, { scale }); b.solid(...b.boxOf(name, at, turn, scale)); };
    const chest: Vec3 = [23.05, 0.46, Z0 + 0.27]; b.box('wood', '#7d6143', [chest[0] - 0.4, 0, Z0 + 0.03], [chest[0] + 0.4, 0.46, Z0 + 0.5], { grain: 0, round: 0.006 }); b.solid([chest[0] - 0.4, 0, Z0], [chest[0] + 0.4, 1.1, Z0 + 0.5]);
    b.owned({ thing: this.container('garage-chest', 'toolChest', [chest[0], 0.9, chest[2]], 6, 4) }, () => b.touch(...b.boxOf('tool-chest', chest))); b.model('tool-chest', chest, 0, { touch: false });
    const cart: Vec3 = [18.2, 0, -88.3], turn = 0.12; b.solid(...b.boxOf('tool-cart', cart, turn)); b.owned({ thing: this.container('garage-cart', 'toolCart', [cart[0], 0.8, cart[2]], 6, 4) }, () => b.touch(...b.boxOf('tool-cart', cart, turn))); b.model('tool-cart', cart, turn, { touch: false });
    for (let i = 0; i < 4; i++) this.rack(X1 - SHELF_DEEP / 2 - 0.05, Z0 + 0.62 + i * 1.03, 'west', i < 3 ? `garage-shelf-${i + 1}` : undefined);
    this.stock();
    wall('welding-cart', [15.86, 0, Z0 + 0.5], 0.35); wall('barrel', [16.75, 0, Z0 + 0.36], 0.4); wall('barrel', [17.4, 0, Z0 + 0.38], 2.2);
    b.model('ladder', [X1 - 0.3, 0, -86.25], S, { tilt: [-0.12, 0, 0] }); b.solid([X1 - 0.45, 0, -86.6], [X1, 2.1, -85.9]);
    this.compressor([X1 - 0.34, 0, -84.75]);
    // Tyres, flat on each other, and the better ones on the wall.
    const tyre = (x: number, y: number, z: number, s = 1) => b.model('tyre', [x, y + 0.0825 * s, z + 0.3 * s], 0, { scale: s, touch: false, tilt: [-S, 0, 0] });
    for (const [x, z, n] of [[15.62, -81.9, 5], [15.64, -81.2, 3], [16.32, -80.2, 2]] as const) { for (let i = 0; i < n; i++) tyre(x + 0.02 * ((i * 5) % 3) - 0.02, 0.006 + i * 0.166, z + 0.015 * ((i * 3) % 4)); b.solid([x - 0.3, 0, z - 0.3], [x + 0.3, n * 0.166, z + 0.3]); b.touch([x - 0.3, 0, z - 0.3], [x + 0.3, n * 0.166, z + 0.3]); }
    b.box('metal', '#5d6361', [X0, 2.1, -83.0], [X0 + 0.2, 2.13, -80.4], NO); for (let i = 0; i < 7; i++) b.model('tyre', [X0 + 0.34, 2.13, -82.7 + i * 0.3 + 0.02], i * 0.02, { touch: false, scale: 0.98 }); for (const z of [-82.95, -81.7, -80.45]) { b.box('metal', '#5d6361', [X0, 2.1, z - 0.015], [X0 + 0.66, 2.13, z + 0.015], NO); b.box('metal', '#5d6361', [X0, 1.7, z - 0.012], [X0 + 0.02, 2.1, z + 0.012], NO); } b.box('metal', '#5d6361', [X0 + 0.5, 2.1, -83.0], [X0 + 0.54, 2.13, -80.4], NO);
    // Good boards against the wall between the racks and the ladder end up on two trestles in the middle.
    const [p0, p1, q0, q1] = [23.75, 25.75, -87.1, -86.55], y = 0.5; for (const x of [p0 + 0.3, p1 - 0.3]) { b.box('wood', '#8f7550', [x - 0.04, y - 0.08, q0], [x + 0.04, y, q1], { ...NO, round: 0.004 }); for (const z of [q0 + 0.05, q1 - 0.05]) for (const s of [-1, 1]) b.box('wood', '#86704c', [x - 0.02 + s * 0.08, 0.006, z - 0.02], [x + 0.02 + s * 0.08, y - 0.06, z + 0.02], { ...NO, turn: [0, 0, s * 0.2] }); }
    for (let i = 0; i < 3; i++) b.box('wood', ['#a88d60', '#b2986a', '#9e8358'][i]!, [p0 + 0.03 * i, y, q0 + i * 0.184], [p1 - 0.04 * i, y + 0.03, q0 + 0.178 + i * 0.184], { round: 0.003, grain: 0 }); b.solid([p0, 0, q0], [p1, y + 0.03, q1]);
    this.shelving('garage-planks', 'boards', [(p0 + p1) / 2, y, q1], 6, 3, [{ corner: [p0 + 0.06, y + 0.032, q0 + 0.03], across: [p1 - p0 - 0.15, 0], forward: [0, q1 - q0 - 0.05], clear: 0.5, part: null }]);
    wall('trashbag', [19.95, 0, -80.15], 0.7); b.model('wood-crate', [16.95, 0, -88.9], S + 0.1); b.solid(...b.boxOf('wood-crate', [16.95, 0, -88.9], S + 0.1));
  }

  /** What a workshop keeps and nobody would carry away: filters in cartons, tins of oil, belts, brake discs. All on the last rack, and on top of the others. */
  private stock(): void {
    const { b } = this, z0 = Z0 + 0.62 + 3 * 1.03 - 0.44, x = X1 - SHELF_DEEP - 0.01, r = (i: number, k: number) => Math.abs(Math.sin((i + 9) * 12.9898 + k * 78.233) * 43758.5453) % 1;
    const carton = (i: number, px: number, y: number, z: number, w: number, h: number, d: number) => {
      const c = ['#a98a5f', '#9c7e55', '#3d5d7c', '#b06a2c', '#b39667'][i % 5]!, turn: Vec3 = [0, (r(i, 1) - 0.5) * 0.16, 0];
      b.box('cloth', c, [px, y, z], [px + d, y + h, z + w], { ...NO, round: 0.004, turn }); b.box('cloth', i % 5 === 2 ? '#d8d2c0' : '#e0d8c2', [px - 0.0015, y + h * 0.3, z + w * 0.2], [px + 0.01, y + h * 0.72, z + w * 0.75], { ...NO, turn });
    };
    const tin = (i: number, px: number, y: number, z: number, q: number, h: number) => { const c = ['#7d2c24', '#2f4d63', '#8b7a33', '#4b5154'][i % 4]!; b.tube('metal', c, [px, y + h / 2, z], h, q, q, { ...NO, segments: 18 }); b.tube('metal', '#a3a59f', [px, y + h + 0.002, z], 0.006, q * 1.02, q * 1.02, { ...NO, segments: 18 }); b.tube('cloth', '#d9d0b6', [px, y + h * 0.5, z], h * 0.36, q * 1.006, q * 1.006, { ...NO, segments: 18, open: true }); };
    const [low, second, third] = BOARDS.map(([y]) => y), fourth = 0.13, top = b.boxOf('shelves', [0, 0, 0], 0, 0.093)[1][1];
    for (let i = 0; i < 3; i++) carton(i, x + 0.07, low!, z0 + 0.02 + i * 0.3, 0.25, 0.2 + 0.06 * r(i, 2), 0.3);
    for (let i = 0; i < 6; i++) tin(i, x + 0.14 + (i % 2) * 0.15, second!, z0 + 0.07 + Math.floor(i / 2) * 0.17, 0.055, 0.17); for (let i = 0; i < 3; i++) tin(1, x + 0.16, second!, z0 + 0.62 + i * 0.11, 0.045, 0.12);
    for (let i = 0; i < 8; i++) carton(i + 2, x + 0.06, third! + (i > 4 ? 0.09 : 0), z0 + 0.02 + (i > 4 ? i - 5 : i) * 0.17, 0.14, 0.088, 0.22);
    for (let i = 0; i < 4; i++) for (const [q, h, c] of [[0.13, 0.022, '#77756c'], [0.07, 0.05, '#5f5c55']] as const) b.tube('metal', c, [x + 0.2, fourth! + 0.012 + i * 0.026 + h / 2 - 0.011, z0 + 0.18], h, q, q, { ...NO, segments: 24 }); carton(3, x + 0.07, fourth!, z0 + 0.42, 0.34, 0.16, 0.26);
    for (let n = 0; n < 4; n++) { const z = z0 - n * 1.03; carton(n * 2, x + 0.06, top!, z + 0.05 + 0.1 * r(n, 3), 0.36, 0.24, 0.3); if (n !== 2) carton(n * 2 + 1, x + 0.09, top!, z + 0.55, 0.28, 0.16, 0.26); }
  }

  /** A tank on two wheels with a motor on its back. */
  private compressor([x, y, z]: Vec3): void {
    const { b } = this, red = '#8b2f27', thing = this.add(new Reply('garage-compressor', 'compressor', en.garage.compressor)), along = { ...NO, turn: [S, 0, 0] as Vec3 }; thing.at = [x, 0.6, z];
    b.tube('gloss', red, [x, y + 0.36, z], 0.86, 0.19, 0.19, { ...along, segments: 28 }); for (const s of [-1, 1]) { b.ball('gloss', red, [x, y + 0.36, z + s * 0.43], [0.19, 0.19, 0.08]); b.box('metal', '#3b3d3c', [x - 0.15, y, z + s * 0.3 - 0.02], [x + 0.15, y + 0.2, z + s * 0.3 + 0.02], { ...NO, round: 0.004 }); }
    b.box('metal', '#3b3d3c', [x - 0.15, y + 0.54, z - 0.36], [x + 0.15, y + 0.565, z + 0.36], NO); b.tube('metal', '#5a6262', [x, y + 0.7, z + 0.2], 0.3, 0.115, 0.115, { ...along, segments: 22 }); for (let i = 0; i < 7; i++) b.tube('metal', '#474e4e', [x, y + 0.7, z + 0.09 + i * 0.036], 0.008, 0.124, 0.124, { ...along, segments: 22 });
    b.box('metal', '#70746f', [x - 0.09, y + 0.565, z - 0.3], [x + 0.09, y + 0.74, z - 0.1], { ...NO, round: 0.015 }); for (let i = 0; i < 6; i++) b.box('metal', '#8b8e88', [x - 0.085, y + 0.75 + i * 0.022, z - 0.28], [x + 0.085, y + 0.76 + i * 0.022, z - 0.12], NO); b.tube('matte', '#1d1d1c', [x - 0.15, y + 0.7, z + 0.02], 0.03, 0.15, 0.15, { ...NO, turn: [0, 0, S], segments: 24 });
    b.tube('metal', '#b9b49f', [x - 0.1, y + 0.6, z - 0.42], 0.03, 0.03, 0.03, { ...along, segments: 18 }); for (let i = 0; i < 3; i++) b.shape('matte', '#8a6a2a', new THREE.TorusGeometry(0.13 - i * 0.008, 0.011, 6, 26), [x - 0.21 - i * 0.021, y + 0.44, z + 0.05], [0, S, 0]);
    b.owned({ thing }, () => b.touch([x - 0.22, y, z - 0.5], [x + 0.2, y + 0.9, z + 0.5])); b.solid([x - 0.22, y, z - 0.5], [x + 0.22, y + 0.9, z + 0.5]);
  }

  /** Two lockers, and the desk where the bills were written. */
  private corner(): void {
    const { b } = this, f = this.frame(X1 - 0.006, 0, 'west'), steel = { material: 'matte', colour: '#64756f' } as const, inside = { material: 'matte', colour: '#8a938c' } as const;
    // Seen from the front, u runs along Z.
    const way = f.at(1, 0, 0)[2] - f.at(0, 0, 0)[2], U = (z0: number, z1: number): [number, number] => (way > 0 ? [z0, z1] : [-z1, -z0]);
    for (const [i, z0] of [-82.42, -81.94].entries()) {
      const [u0, u1] = U(z0, z0 + 0.46), high = 1.86, deep = 0.42;
      f.carcass(inside, [u0, 0.06], [u1, high], deep, [1.42]); f.box(steel, [u0, 0, 0.02], [u1, 0.06, deep - 0.02]); f.box(steel, [u0 - 0.002, 0.06, 0], [u0 + 0.004, high, deep], NO); f.box(steel, [u1 - 0.004, 0.06, 0], [u1 + 0.002, high, deep], NO); f.box(steel, [u0 - 0.002, high - 0.01, 0], [u1 + 0.002, high + 0.004, deep], NO);
      const door = f.door(`garage-locker-${i + 1}`, 'locker', steel, [u0 + 0.004, 0.07], [u1 - 0.004, high - 0.006], deep, { hinge: 'start', angle: 1.5, extra: () => { for (let k = 0; k < 5; k++) f.box({ material: 'matte', colour: '#2c3330' }, [u0 + 0.12, 1.55 + k * 0.035, deep + 0.018], [u1 - 0.12, 1.562 + k * 0.035, deep + 0.0215], NO); } });
      this.storage(door, 3, 2, [0.085, 0.75, 1.44].map((y) => f.shelf([u0 + 0.03, y, 0.05], [u1 - 0.03, deep - 0.05], y > 1.4 ? 0.36 : 0.6)));
      f.solid([u0, 0, 0], [u1, high, deep]);
    }
    const [x0, x1, z0, z1] = [X1 - 0.66, X1 - 0.02, -81.3, Z1 - 0.06], y = 0.76;
    b.box('wood', '#80684a', [x0, y - 0.035, z0], [x1, y, z1], { round: 0.006, grain: 2 }); for (const z of [z0 + 0.03, z1 - 0.03]) b.box('wood', '#6d573c', [x0 + 0.04, 0, z - 0.02], [x1 - 0.04, y - 0.035, z + 0.02], { ...NO, round: 0.004, grain: 1 }); b.solid([x0, 0, z0], [x1, y, z1]);
    const [u0, u1] = U(z0 + 0.1, z0 + 0.58), drawer = f.drawer('garage-drawer', { material: 'wood', colour: '#755d40' }, { material: 'wood', colour: '#9a8055' }, [u0, 0.52], [u1, 0.72], 0.6); this.storage(drawer, 4, 3, [f.shelf([u0 + 0.04, 0.557, 0.08], [u1 - 0.04, 0.55], 0.14, drawer.part)]);
    this.paper('garage-note', 'letter', 'garageNote', [x0 + 0.3, y + 0.003, -80.65], [-S, 0, S + 0.14], 0.17, 0.23, '#e6e0cc');
    this.mug(x0 + 0.46, y, -80.25, '#56707c'); this.chair(x0 - 0.35, -80.75, S + 0.3, '#5a4f40');
    // Bills on a spike, a till book, and keys on their board.
    b.box('matte', '#7c2a25', [x1 - 0.28, y, -80.98], [x1 - 0.06, y + 0.028, -80.68], { ...NO, round: 0.004 }); b.box('cloth', '#d9d2be', [x1 - 0.272, y + 0.004, -80.974], [x1 - 0.064, y + 0.024, -80.676], NO);
    b.box('wood', '#8b7350', [X1 - 0.018, 1.45, -81.2], [X1 - 0.002, 1.85, -80.3], { ...NO, grain: 2 }); for (let i = 0; i < 12; i++) { const z = -81.1 + (i % 6) * 0.14, h = 1.77 - Math.floor(i / 6) * 0.17; b.tube('metal', '#a19a8c', [X1 - 0.03, h, z], 0.03, 0.003, 0.003, { ...NO, turn: [0, 0, S], segments: 6 }); if (i % 5 === 1 || i === 8) { b.shape('metal', '#a9a181', new THREE.TorusGeometry(0.012, 0.002, 5, 14), [X1 - 0.034, h - 0.014, z], [0, S, 0]); b.box('metal', '#a9a181', [X1 - 0.036, h - 0.075, z - 0.004], [X1 - 0.032, h - 0.026, z + 0.004], NO); } }
  }

  private lamps(): void {
    const { b } = this;
    for (const [i, [x, z]] of LAMPS.entries()) {
      b.model('work-lamp', [x, LAMP_LOW - 0.04, z], i * 1.1, { scale: 0.8, touch: false });
      b.mesh(new THREE.SphereGeometry(0.055, 14, 10), this.bulbs, [x, LAMP_LOW + 0.07, z]);
      this.light.uLampAt.value[i]!.set(x, KERB + LAMP_LOW - 0.03, z);
    }
    setOpening(this.light, 2, [X1 + 0.1, KERB + DOOR_TOP / 2, (G.door[0] + G.door[1]) / 2], [0, DOOR_TOP / 2, (G.door[1] - G.door[0]) / 2], [-1, 0, 0]);
  }

  override relight(day: DayLight): void {
    super.relight(day);
    const sky = skyLight(day), { uRoom, uLampLight } = this.light, shares = [0.42, 0.85 * this.roller.openness, 0.8 * this.back.openness];
    this.panes.color.setRGB(sky.x, sky.y, sky.z).multiplyScalar(0.62);
    uRoom.value.set(0.016, 0.018, 0.022).addScaledVector(sky, 0.04); if (this.power) uRoom.value.add(new THREE.Vector3(0.11, 0.092, 0.068));
    shares.forEach((share, i) => shineIn(this.light, i, sky, share));
    for (const lamp of uLampLight.value) lamp.set(3.4, 2.7, 1.85).multiplyScalar(this.power ? 1 : 0);
    this.light.bounce!.shine([...shares.map((share) => throughOpening(sky, share)), uLampLight.value[0]!]);
  }

  override dispose(): void { super.dispose(); this.panes.dispose(); }
}
