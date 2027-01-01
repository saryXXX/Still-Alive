import * as THREE from 'three';
import { en } from '../../i18n/en';
import type { Vec3 } from '../../physics/Physics';
import { hollow } from '../apartment/Builder';
import type { Frame, Shelf } from '../apartment/Frame';
import { Hinge, Reply } from '../apartment/interactables';
import { gloss, matte, metal } from '../apartment/Site';
import { garment, heap, sleeve } from '../apartment/shapes';
import { KERB, LAUNDRY as L } from './layout';
import { letters, weather, type PlaceParts } from './Place';
import { gilded } from './fronts';
import { Shop } from './Shop';

const WHITE = '#cfd0c9', TEAL = '#3a7280', DARK = '#23282a', STEEL = '#9a9d9b', NO = { touch: false } as const;
const S = Math.PI / 2;
/** Turns something that lies along Y toward the room, and something that looks along Z. */
const AHEAD: Record<'east' | 'north', { axis: Vec3; face: Vec3 }> = { east: { axis: [0, 0, -S], face: [0, S, 0] }, north: { axis: [-S, 0, 0], face: [0, Math.PI, 0] } };
/** Size of a machine: how wide, high and deep, and the middle and radius of its window. */
interface Kind { wide: number; high: number; deep: number; eye: number; r: number; /** Height of the dark strip below the front. */ foot: number; }
const WASHER: Kind = { wide: 0.68, high: 1.16, deep: 0.72, eye: 0.58, r: 0.2, foot: 0.1 }, DRYER: Kind = { wide: 0.8, high: 1.02, deep: 0.76, eye: 0.47, r: 0.27, foot: 0.03 };

/** The launderette in number 15. People waited here until the water went brown. */
export class Launderette extends Shop {
  constructor(parts: PlaceParts) {
    super(parts, { name: 'laundry', x: L.x, z: L.z, high: L.top - KERB, door: L.door, store: { ...L.back, open: true }, windows: L.windows, out: -1, paint: '#b3c2be', floor: '#a9aca6', frame: '#23566b', panes: ['#7fb0bb', '#d8d3b6'] });
    this.b.edges = 3;
    this.windows();
    this.washers();
    this.dryers();
    this.sink();
    this.table();
    this.counter();
    this.walls();
    this.back();
    this.strips([[-43.1, 2.0], [-39.3, 2.0], [-43.1, 4.7], [-39.3, 4.7]], 'x');
    this.litter(34, 23);
    this.settle([L.x[0], L.z[0], L.x[1], L.z[1]], 56);
  }

  private windows(): void {
    const [wide, small] = L.windows;
    this.stage(wide, '#c9d6d2'); this.stage(small, '#c9d6d2');
    this.pile(-44.1, 0.47, [0.16, 0.2, 0.08], 4, ['#2f6f8f', '#e9e2c8']); this.pile(-42.2, 0.47, [0.16, 0.2, 0.08], 3, ['#a5452f', '#ead9a8']); this.pile(-43.5, 0.19, [0.12, 0.07, 0.09], 4, ['#d9d4c2', '#3f7a52']); this.pile(-41.95, 0.19, [0.1, 0.07, 0.09], 3, ['#e6dcc6', '#8a5a7a']);
    for (const [i, x] of [-42.95, -42.82, -42.69].entries()) this.bottle(x, 0.19, ['#3f8296', '#b9912f', '#5f8a4f'][i]!, 0.24, 0.045, '#d8d2c0', '#eee8d6');
    this.pile(-38.2, 0.47, [0.15, 0.19, 0.08], 4, ['#c29a35', '#2f4f6a']); this.basket(-37.98, 0.2, 0.14, ['#b9b6aa', '#8fa0a8', '#b58a78'], 0.045, 1.3); this.card(-38.3, 0.13);
    this.poster(-43.1, 1.22, 0.56, 0.84, (c, w, h) => {
      const sky = c.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#7fb4c4'); sky.addColorStop(0.7, '#d9e4cf'); sky.addColorStop(1, '#8fae6a'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#5a4a3a'; c.lineWidth = w * 0.012; c.beginPath(); c.moveTo(0, h * 0.4); c.quadraticCurveTo(w / 2, h * 0.47, w, h * 0.38); c.stroke();
      for (const [x, wide_, long, colour] of [[0.08, 0.3, 0.32, '#f2efe4'], [0.42, 0.18, 0.24, '#c4543a'], [0.64, 0.28, 0.35, '#e9dfae']] as const) { c.fillStyle = colour; c.beginPath(); c.moveTo(w * x, h * 0.42); c.lineTo(w * (x + wide_), h * 0.43); c.quadraticCurveTo(w * (x + wide_ + 0.05), h * (0.43 + long / 2), w * (x + wide_ - 0.02), h * (0.43 + long)); c.lineTo(w * (x + 0.01), h * (0.42 + long)); c.quadraticCurveTo(w * (x + 0.05), h * (0.42 + long / 2), w * x, h * 0.42); c.fill(); }
      gilded(c, en.signs.wash[0]!, w / 2, h * 0.17, h * 0.1, '#23566b', '"Segoe Script", "Brush Script MT", cursive', w * 0.86);
    });
    this.onGlass(-42.05, 1.78, 1.05, en.signs.glass.laundry as [string, string]);
  }

  /** A box of white steel with a round window. Above it go the knobs, below it the plinth. */
  private machine(f: Frame, facing: 'east' | 'north', u: number, y: number, { wide, high, deep, eye, r, foot }: Kind, panel: string): void {
    const { b } = this, white = gloss(WHITE), m = u + wide / 2, { axis } = AHEAD[facing], g = 0.003, hole = r + 0.035, back = 0.14;
    f.box(white, [u + g, y, 0], [u + g + 0.02, y + high, deep - 0.02]); f.box(white, [u + wide - g - 0.02, y, 0], [u + wide - g, y + high, deep - 0.02]); f.box(white, [u + g, y + high - 0.02, 0], [u + wide - g, y + high, deep - 0.02]);
    // The front, in four pieces around the window.
    const front = (a: number, p: number, c: number, q: number) => f.box(white, [a, p, deep - 0.03], [c, q, deep], { round: 0.005 });
    front(u + g, y + foot, m - hole, y + high - 0.2); front(m + hole, y + foot, u + wide - g, y + high - 0.2); front(m - hole, y + foot, m + hole, y + eye - hole); front(m - hole, y + eye + hole, m + hole, y + high - 0.2);
    f.box(matte(DARK), [u + g, y, deep - 0.05], [u + wide - g, y + foot, deep - 0.03]);
    f.box(gloss(panel), [u + g, y + high - 0.2, deep - 0.03], [u + wide - g, y + high, deep + 0.012], { round: 0.008 });
    // The corners between the square hole and the round one, then the drum.
    b.shape('metal', STEEL, new THREE.RingGeometry(r, hole * 1.42, 40), f.at(m, y + eye, deep - 0.012), AHEAD[facing].face);
    b.shape('metal', '#8b8e8d', hollow(r, r, deep - back - 0.01, 28, 0.004), f.at(m, y + eye, (deep + back) / 2 - 0.01), axis); b.tube('metal', '#6f7271', f.at(m, y + eye, back), 0.01, r, r, { ...NO, turn: axis, segments: 32 });
    for (let k = 0; k < 3; k++) { const a = 0.4 + (k / 3) * Math.PI * 2; b.tube('metal', '#7d807e', f.at(m + Math.cos(a) * (r - 0.02), y + eye + Math.sin(a) * (r - 0.02), (deep + back) / 2), deep - back - 0.06, 0.022, 0.022, { ...NO, turn: axis, segments: 10 }); }
  }

  /** The round door. It swings to the side, and behind it there is room for washing. */
  private porthole(f: Frame, facing: 'east' | 'north', u: number, y: number, { wide, deep, eye, r }: Kind): { ring: () => void; pivot: Vec3; leaf: readonly [number, number]; angle: number } {
    const { b } = this, m = u + wide / 2, { axis, face } = AHEAD[facing], ring = () => {
      b.shape('gloss', '#b9bbb4', new THREE.TorusGeometry(r + 0.012, 0.034, 10, 36), f.at(m, y + eye, deep + 0.02), face); b.shape('metal', STEEL, new THREE.TorusGeometry(r - 0.02, 0.012, 6, 36), f.at(m, y + eye, deep + 0.038), face);
      b.shape('glass', '#8b9a9c', new THREE.SphereGeometry(r - 0.012, 26, 7, 0, Math.PI * 2, 0, S).scale(1, 0.28, 1), f.at(m, y + eye, deep + 0.006), axis);
      f.box(gloss('#d9d8cf'), [m - r - 0.035, y + eye - 0.05, deep + 0.03], [m - r + 0.005, y + eye + 0.05, deep + 0.068], { round: 0.01, touch: false });
      f.box(metal(STEEL), [m + r + 0.02, y + eye - 0.06, deep], [m + r + 0.055, y + eye + 0.06, deep + 0.03], { round: 0.006, touch: false });
      f.touch([m - r - 0.04, y + eye - r - 0.04, deep], [m + r + 0.05, y + eye + r + 0.04, deep + 0.07]);
    };
    const leaf = f.direction(-2 * r - 0.06, 0), out = f.direction(0, 1);
    return { ring, pivot: [m + r + 0.045, y + eye - r, deep + 0.02], leaf, angle: Math.sign(leaf[1] * out[0] - leaf[0] * out[1]) * 1.95 };
  }

  private opening(f: Frame, facing: 'east' | 'north', u: number, y: number, kind: Kind, id: string, name: 'washer' | 'dryer'): void {
    const { ring, pivot, leaf, angle } = this.porthole(f, facing, u, y, kind), { wide, deep, eye, r } = kind, m = u + wide / 2;
    const door = f.mover(pivot, ring, (part) => new Hinge(id, name, { part, origin: this.b.origin, leaf, angle }));
    this.storage(door, 3, 2, [f.shelf([m - r * 0.72, y + eye - r * 0.72, 0.18], [m + r * 0.72, deep - 0.06], r * 1.3)]);
  }

  /** Six of them along the west wall. Two let go of what is in them. */
  private washers(): void {
    const { b } = this, f = this.frame(L.x[0] + 0.03, 1.05, 'east'), { wide, high, deep, eye, r } = WASHER;
    for (let i = 0; i < 6; i++) {
      const u = i * wide, m = u + wide / 2;
      this.machine(f, 'east', u, 0.1, WASHER, TEAL);
      f.box(matte('#6f736f'), [u, 0, 0], [u + wide, 0.1, deep - 0.02]); f.solid([u, 0, 0], [u + wide, 0.1 + high, deep + 0.02]);
      const y = 0.1 + high;
      f.box(gloss(WHITE), [u + 0.05, y - 0.155, deep + 0.012], [u + 0.25, y - 0.045, deep + 0.022], { ...NO, round: 0.004 }); f.box(metal(STEEL), [u + 0.1, y - 0.11, deep + 0.022], [u + 0.2, y - 0.095, deep + 0.034], { ...NO, round: 0.003 });
      b.tube('gloss', '#d9d8cf', f.at(u + 0.36, y - 0.1, deep + 0.026), 0.03, 0.03, 0.034, { ...NO, turn: AHEAD.east.axis }); f.box(matte('#b5392c'), [u + 0.357, y - 0.1, deep + 0.041], [u + 0.363, y - 0.073, deep + 0.043], NO);
      f.box(metal('#7d807e'), [u + 0.47, y - 0.16, deep + 0.012], [u + 0.6, y - 0.04, deep + 0.03], { ...NO, round: 0.005 }); f.box(matte('#0f1011'), [u + 0.525, y - 0.1, deep + 0.03], [u + 0.545, y - 0.06, deep + 0.032], NO);
      this.board(f.at(u + 0.565, y - 0.215, deep + 0.002), S, 0.07, 0.07, (c, w, h) => { c.fillStyle = '#e4dfcf'; c.fillRect(0, 0, w, h); letters(c, String(i + 1), w / 2, h * 0.54, h * 0.8, '#23566b'); }, { pixels: 48 });
      // Left behind: washing that is still wet, or has been for too long.
      if (i !== 2) b.shape('cloth', ['#5d6f7c', '#8d8a80', '', '#7a4a42', '#6f7a66', '#9a927e'][i]!, heap(0.15, 0.1 + 0.03 * (i % 3), 0.15, i + 2), f.at(m, 0.1 + eye - r + 0.005, 0.44));
      if (i === 1 || i === 4) this.opening(f, 'east', u, 0.1, WASHER, `laundry-washer-${i === 1 ? 1 : 2}`, 'washer');
      else { const thing = this.add(new Reply(`laundry-stuck-${i + 1}`, 'washer', en.laundry.stuck)); thing.at = f.at(m, 0.1 + eye, deep); b.owned({ thing }, () => this.porthole(f, 'east', u, 0.1, WASHER).ring()); }
    }
    // A shelf of pipes and hoses above them.
    for (const [h, colour] of [[1.62, '#9a6a45'], [1.7, '#8f9591']] as const) b.tube('metal', colour, f.at(3 * wide, h, 0.05), 6 * wide + 0.3, 0.014, 0.014, { ...NO, turn: [S, 0, 0], segments: 10 });
    for (let i = 0; i < 6; i++) { b.tube('metal', '#9a6a45', f.at(i * wide + 0.3, 1.44, 0.05), 0.36, 0.009, 0.009, { ...NO, segments: 8 }); b.ball('metal', '#a5332a', f.at(i * wide + 0.3, 1.56, 0.075), [0.018, 0.018, 0.022]); }
    // What ran out of number three.
    b.shape('gloss', '#8f9a99', new THREE.CircleGeometry(0.42, 30).rotateX(-S).scale(1.15, 1, 0.8), [L.x[0] + 1.15, 0.003, 1.05 + 2.5 * wide]);
  }

  /** Three columns of two against the back wall. */
  private dryers(): void {
    const { b } = this, f = this.frame(L.x[0] + 0.05, L.z[1] - 0.03, 'north'), { wide, high, deep } = DRYER;
    for (let i = 0; i < 3; i++) {
      const u = i * wide;
      for (let k = 0; k < 2; k++) {
        const y = 0.08 + k * high, n = i * 2 + k + 1;
        this.machine(f, 'north', u, y, DRYER, k ? '#c29a4a' : TEAL);
        for (const [v, colour] of [[0.16, '#d9d8cf'], [0.3, '#d9d8cf'], [0.62, '#b5392c']] as const) b.tube('gloss', colour, f.at(u + v, y + high - 0.1, deep + 0.024), 0.024, v > 0.5 ? 0.018 : 0.03, 0.034, { ...NO, turn: AHEAD.north.axis });
        this.opening(f, 'north', u, y, DRYER, `laundry-dryer-${n}`, 'dryer');
      }
      f.box(matte('#6f736f'), [u, 0, 0], [u + wide, 0.08, deep - 0.04]); f.solid([u, 0, 0], [u + wide, 2.12, deep + 0.02]);
    }
    // Warm air went out through these.
    f.box(matte('#8f948f'), [0, 2.13, 0], [3 * wide, 2.2, deep - 0.1]);
    for (let i = 0; i < 3; i++) b.tube('metal', '#8b8e8b', f.at((i + 0.5) * wide, 2.76, 0.3), 1.14, 0.1, 0.1, { ...NO, segments: 20 });
    b.tube('metal', '#8b8e8b', f.at(1.5 * wide, 3.16, 0.3), 3 * wide, 0.12, 0.12, { ...NO, turn: [0, 0, S], segments: 20 });
  }

  private sink(): void {
    const { b } = this, f = this.frame(-42.15, L.z[1], 'north'), pale = matte('#b9beb6'), [u0, u1, w0, w1] = [0.28, 0.98, 0.1, 0.5];
    f.carcass(pale, [0, 0.08], [1.26, 0.83], 0.54, [], false); f.box(matte('#4a4d49'), [0, 0, 0.03], [1.26, 0.08, 0.48]);
    for (const [p, q] of [[[0, 0], [1.28, w0]], [[0, w1], [1.28, 0.59]], [[0, w0], [u0, w1]], [[u1, w0], [1.28, w1]]] as const) f.box(gloss('#a9aca4'), [p[0], 0.83, p[1]], [q[0], 0.87, q[1]]);
    this.basin(f, [u0, w0], [u1, w1], 0.87, 0.26);
    const doors = [f.door('laundry-sink', 'cupboard', pale, [0.01, 0.09], [0.63, 0.82], 0.54, { angle: 1.6 }), f.door('laundry-sink-2', 'cupboard', pale, [0.63, 0.09], [1.25, 0.82], 0.54, { hinge: 'end', angle: 1.5 })];
    doors.forEach((door, i) => this.storage(door, 4, 2, [f.shelf([0.04 + i * 0.61, 0.1, 0.05], [0.61 + i * 0.61, 0.48], 0.44)]));
    const m = (u0 + u1) / 2, steel = '#a5a8a5';
    b.tube('metal', steel, f.at(m, 1.0, 0.05), 0.26, 0.013, 0.016, { ...NO, segments: 14 }); b.tube('metal', steel, f.at(m, 1.125, 0.15), 0.22, 0.012, 0.012, { ...NO, turn: [S, 0, 0], segments: 14 }); b.tube('metal', steel, f.at(m, 1.1, 0.255), 0.05, 0.013, 0.013, { ...NO, segments: 14 });
    for (const [s, colour] of [[-1, '#2f5f8f'], [1, '#a5332a']] as const) { b.tube('metal', steel, f.at(m + s * 0.09, 0.93, 0.05), 0.12, 0.012, 0.014, { ...NO, segments: 12 }); b.ball('gloss', colour, f.at(m + s * 0.09, 1.0, 0.05), [0.022, 0.014, 0.022]); }
    const [p, q] = [f.at(m - 0.13, 0.88, 0.29), f.at(m + 0.13, 1.16, 0.02)];
    this.tap('laundry-tap', f.at(m, 1.075, 0.255), 0.45, [[Math.min(p[0], q[0]), p[1], Math.min(p[2], q[2])], [Math.max(p[0], q[0]), q[1], Math.max(p[2], q[2])]]);
    f.solid([0, 0, 0], [1.28, 0.87, 0.6]);
    f.box(gloss('#c3cbc6'), [0, 0.87, 0], [1.28, 1.5, 0.012]);
    for (let i = 1; i < 8; i++) f.box(matte('#8d948f'), [i * 0.16 - 0.002, 0.87, 0.012], [i * 0.16 + 0.002, 1.5, 0.013], NO);
    for (const y of [1.03, 1.19, 1.35]) f.box(matte('#8d948f'), [0, y - 0.002, 0.012], [1.28, y + 0.002, 0.013], NO);
    f.box(gloss('#d4c9a2'), [1.08, 0.87, 0.2], [1.17, 0.9, 0.26], { ...NO, round: 0.014 });
  }

  /** A long table to fold things on, and two benches to wait on. */
  private table(): void {
    const { b } = this, [x0, x1, z0, z1] = [-42.75, -41.75, 2.2, 4.5], y = 0.9;
    b.box('gloss', '#b8b6a6', [x0, y - 0.035, z0], [x1, y, z1], { round: 0.006 }); b.box('metal', STEEL, [x0 - 0.006, y - 0.04, z0 - 0.006], [x1 + 0.006, y - 0.03, z1 + 0.006], NO);
    for (const x of [x0 + 0.06, x1 - 0.06]) for (const z of [z0 + 0.08, (z0 + z1) / 2, z1 - 0.08]) b.tube('metal', '#6f7472', [x, (y - 0.04) / 2, z], y - 0.04, 0.02, 0.02, { ...NO, segments: 12 });
    b.box('matte', '#8f938b', [x0 + 0.05, 0.2, z0 + 0.06], [x1 - 0.05, 0.22, z1 - 0.06]); b.solid([x0, 0, z0], [x1, y, z1]);
    b.model('basket', [-42.25, 0.22, 2.75], 0.3, { scale: 2, touch: false }); b.model('basket', [-42.2, 0.22, 3.9], 1.2, { scale: 2, touch: false });
    // Folded and ready. Nobody came for it.
    for (const [x, z, n, turn] of [[-42.45, 2.6, 5, 0.05], [-42.1, 3.15, 3, -0.12], [-42.4, 4.1, 4, 0.2]] as const) for (let i = 0; i < n; i++) b.box('cloth', ['#a9b3b0', '#b8b3a2', '#7f95a0', '#a87862', '#8f9a7c'][(i + n) % 5]!, [x - 0.15, y + i * 0.032, z - 0.2], [x + 0.15, y + 0.031 + i * 0.032, z + 0.2], { ...NO, round: 0.014, turn: [0, turn + 0.03 * (i % 3 - 1), 0] });
    b.shape('cloth', '#8d8a80', heap(0.2, 0.11, 0.17, 7), [-42.05, y, 3.75]);
    for (const [cx, cz, long, along] of [[-42.9, 1.02, 1.9, 'x'], [-40.95, 3.35, 2.1, 'z']] as const) {
      const wide = 0.36, hx = along === 'x' ? long / 2 : wide / 2, hz = along === 'x' ? wide / 2 : long / 2;
      for (let i = 0; i < 3; i++) { const o = (i - 1) * 0.125, at: [Vec3, Vec3] = along === 'x' ? [[cx - hx, 0.43, cz + o - 0.055], [cx + hx, 0.465, cz + o + 0.055]] : [[cx + o - 0.055, 0.43, cz - hz], [cx + o + 0.055, 0.465, cz + hz]]; b.box('wood', ['#8f6d45', '#9b784d', '#87663f'][i]!, ...at, { ...NO, round: 0.007 }); }
      for (const s of [-1, 1]) { const px = along === 'x' ? cx + s * (hx - 0.18) : cx, pz = along === 'z' ? cz + s * (hz - 0.18) : cz; b.box('metal', '#4a5250', along === 'x' ? [px - 0.02, 0, pz - 0.16] : [px - 0.16, 0, pz - 0.02], along === 'x' ? [px + 0.02, 0.43, pz + 0.16] : [px + 0.16, 0.43, pz + 0.02], NO); }
      b.solid([cx - hx, 0, cz - hz], [cx + hx, 0.465, cz + hz]); b.touch([cx - hx, 0.3, cz - hz], [cx + hx, 0.465, cz + hz]);
    }
    for (const [i, [x, z, turn]] of ([[-43.5, 1.0, 0.2], [-42.3, 1.04, -0.4]] as const).entries()) b.box('matte', ['#a5483a', '#3f6f8c'][i]!, [x - 0.1, 0.466, z - 0.14], [x + 0.1, 0.472, z + 0.14], { ...NO, turn: [0, turn, 0] });
  }

  private counter(): void {
    const { b } = this, [x0, x1, z0, z1] = [-38.72, -38.12, 2.35, 4.75];
    b.box('matte', '#3f6f7b', [x0 + 0.03, 0.1, z0], [x0 + 0.09, 0.95, z1]); b.box('matte', DARK, [x0 + 0.06, 0, z0], [x1 - 0.06, 0.1, z1]);
    for (let i = 0; i < 4; i++) b.box('gloss', '#5b8e99', [x0 + 0.018, 0.18, z0 + 0.08 + i * 0.58], [x0 + 0.03, 0.87, z0 + 0.58 + i * 0.58], { ...NO, round: 0.005 });
    b.box('matte', '#8fa09c', [x0 + 0.09, 0.1, z0], [x1, 0.95, z0 + 0.04]); b.box('matte', '#8fa09c', [x0 + 0.09, 0.1, z1 - 0.04], [x1, 0.95, z1]);
    b.box('wood', '#8a6b4a', [x0 - 0.03, 0.95, z0 - 0.04], [x1 + 0.03, 0.99, z1 + 0.04], { round: 0.007 }); b.box('matte', '#b3b6ab', [x0 + 0.09, 0.5, z0 + 0.04], [x1 - 0.02, 0.52, z1 - 0.04]);
    b.solid([x0, 0, z0], [x1 + 0.02, 0.99, z1]);
    const under = (y: number, clear: number): Shelf => ({ corner: [x0 + 0.12, y, z1 - 0.15], across: [0, -2.1], forward: [0.42, 0], clear, part: null });
    this.shelving('laundry-counter', 'counter', [x1, 0.5, (z0 + z1) / 2], 8, 2, [under(0.102, 0.36), under(0.522, 0.4)]);
    b.model('register', [-38.42, 0.99, 2.85], S);
    this.paper('laundry-note', 'letter', 'laundryNote', [-38.5, 0.993, 3.75], [-S, 0, -S + 0.18], 0.16, 0.21, '#e9e0c6');
    b.tube('gloss', '#7a4a3a', [-38.3, 1.035, 4.3], 0.09, 0.036, 0.032, { ...NO, segments: 20 }); b.tube('matte', '#2a1c12', [-38.3, 1.075, 4.3], 0.002, 0.032, 0.032, { ...NO, segments: 20 });
    this.chair(-37.68, 3.3, S + 0.3, '#6a5a44');
    // Cleaned, pressed, and waiting on a rail for people with a ticket.
    const rail = 2.06, x = -37.56;
    b.tube('metal', STEEL, [x, rail, 3.55], 2.3, 0.013, 0.013, { ...NO, turn: [S, 0, 0], segments: 12 }); for (const z of [2.45, 4.65]) b.tube('metal', STEEL, [x + 0.13, rail, z], 0.26, 0.01, 0.01, { ...NO, turn: [0, 0, S], segments: 10 });
    (['#2f3a4a', '#6f6a58', '#8a3f38', '#b3ad9b', '#3f5548', '#54402f'] as const).forEach((colour, i) => {
      const z = 2.66 + i * 0.35;
      b.tube('metal', '#8b8d8b', [x, rail - 0.035, z], 0.08, 0.0025, 0.0025, { ...NO, segments: 6 });
      b.shape(i % 2 ? 'wool' : 'cloth', colour, garment(0.44, i % 3 ? 0.78 : 1.02, 0.12, i + 11), [x, rail - 0.08, z], [0, S + 0.06 * (i % 3 - 1), 0]);
      for (const s of [-1, 1]) b.shape(i % 2 ? 'wool' : 'cloth', colour, sleeve(0.14, 0.56, i + s), [x + s * 0.215, rail - 0.135, z], [0, S, 0]);
      b.box('cloth', '#d9cfae', [x - 0.03, rail - 0.18, z + 0.055], [x + 0.02, rail - 0.11, z + 0.058], NO);
    });
  }

  private walls(): void {
    const { b } = this, [x0, x1] = L.x, west = x0 + 0.012, east = x1;
    this.board([west, 2.24, 3.1], S, 1.7, 0.84, (c, w, h) => {
      c.fillStyle = '#e3ddc8'; c.fillRect(0, 0, w, h); c.fillStyle = '#23566b'; c.fillRect(0, 0, w, h * 0.22); const [head, ...lines] = en.laundry.steps; letters(c, head!, w / 2, h * 0.115, h * 0.14, '#f0e9d2');
      lines.forEach((line, i) => letters(c, line, w * 0.06, h * (0.34 + i * 0.175), h * 0.105, '#2b3a40', { align: 'left', fit: w * 0.88 })); weather(c, w, h, 0.5, 13);
    });
    // Soap for coins, and coins for notes.
    const f = this.frame(x1, 0.82, 'west'), soap = gloss('#a5452f');
    f.carcass(soap, [0, 0.55], [0.66, 1.72], 0.3, [0.92, 1.24]); f.solid([0, 0.55, 0], [0.66, 1.72, 0.34]); b.solid([x1 - 0.34, 0, 0.82], [x1, 0.55, 1.48]);
    f.box(soap, [0, 0.55, 0.3], [0.66, 0.68, 0.33], { round: 0.006 }); f.box(soap, [0, 1.62, 0.3], [0.66, 1.72, 0.33], { round: 0.006 }); f.box(soap, [0, 0.68, 0.3], [0.05, 1.62, 0.33]); f.box(soap, [0.48, 0.68, 0.3], [0.66, 1.62, 0.33], { round: 0.006 });
    for (const y of [1.44, 1.14, 0.84]) { b.tube('metal', STEEL, f.at(0.57, y, 0.345), 0.03, 0.026, 0.03, { ...NO, turn: [0, 0, S], segments: 18 }); f.box(matte('#101112'), [0.53, y + 0.06, 0.33], [0.61, y + 0.068, 0.332], NO); }
    for (const v of [0.08, 0.58]) f.box(metal('#5f6563'), [v - 0.02, 0, 0.08], [v + 0.02, 0.55, 0.12], NO);
    this.shelving('laundry-soap', 'soapMachine', f.at(0.3, 1.1, 0.3), 4, 2, [0.57, 0.938, 1.258].map((y) => f.shelf([0.05, y, 0.04], [0.47, 0.28], 0.28)));
    const coin = this.add(new Reply('laundry-coins', 'coinMachine', en.laundry.coins)); coin.at = f.at(1.02, 1.25, 0.1);
    b.owned({ thing: coin }, () => {
      f.box(gloss('#c0b9a0'), [0.82, 1.0, 0], [1.2, 1.56, 0.17], { round: 0.016 }); f.box(metal(STEEL), [0.9, 1.07, 0.17], [1.12, 1.15, 0.22], { round: 0.008 }); f.box(matte('#121314'), [0.915, 1.085, 0.2], [1.105, 1.15, 0.221], NO);
      f.box(matte('#121314'), [0.91, 1.42, 0.17], [1.11, 1.432, 0.172], NO); f.box(gloss('#3f7a52'), [0.9, 1.45, 0.17], [1.12, 1.52, 0.173], NO);
      for (let i = 0; i < 11; i++) b.tube('metal', i % 3 ? '#b9a25c' : '#a7a9a6', f.at(0.935 + (i * 0.37 % 1) * 0.15, 1.152 + 0.004 * (i % 4), 0.195 + 0.016 * (i % 2)), 0.003, 0.011, 0.011, { ...NO, turn: [0.3 * (i % 3), 0, 0.2], segments: 12 });
    });
    this.board([east - 0.012, 2.6, 1.7], -S, 1.15, 0.62, (c, w, h) => { c.fillStyle = '#23566b'; c.fillRect(0, 0, w, h); en.laundry.prices.forEach(([what, price], i) => { letters(c, what!, w * 0.08, h * (0.22 + i * 0.28), h * 0.19, '#efe6cb', { align: 'left' }); letters(c, price!, w * 0.92, h * (0.22 + i * 0.28), h * 0.19, '#e3b95a', { align: 'right' }); }); weather(c, w, h, 0.4, 4); });
    this.paper('laundry-notice', 'notice', 'laundryNotice', [-40.95, 1.52, 0.004], [0, 0, 0.03], 0.26, 0.35, '#ece5ce');
    // Carts to push the heavy loads around in.
    this.cart(-38.25, 1.95, 0.1, '#8d8a80'); this.cart(-40.5, 5.55, -0.5, '#6f8790', 'laundry-cart');
    b.model('plant-large', [-40.95, 0, 0.42], 1.9, { scale: 0.62 }); b.solid(...b.boxOf('plant-large', [-40.95, 0, 0.42], 1.9, 0.5));
  }

  /** A cage of wire on four wheels. With an id there is something under the sheets. */
  private cart(x: number, z: number, turn: number, colour: string, id?: string): void {
    const { b } = this, c = Math.cos(turn), s = Math.sin(turn), at = (u: number, y: number, w: number): Vec3 => [x + u * c + w * s, y, z - u * s + w * c], [hu, hw] = [0.34, 0.24];
    const draw = () => {
      for (const y of [0.3, 0.5, 0.7, 0.88]) for (const q of [-1, 1]) { b.tube('metal', STEEL, at(0, y, q * hw), hu * 2, y > 0.8 ? 0.011 : 0.005, y > 0.8 ? 0.011 : 0.005, { ...NO, turn: [0, turn, S], segments: 8 }); b.tube('metal', STEEL, at(q * hu, y, 0), hw * 2, y > 0.8 ? 0.011 : 0.005, y > 0.8 ? 0.011 : 0.005, { ...NO, turn: [S, 0, turn], segments: 8 }); }
      for (let i = 0; i <= 8; i++) for (const q of [-1, 1]) b.tube('metal', STEEL, at(-hu + (i * hu) / 4, 0.59, q * hw), 0.58, 0.0035, 0.0035, { ...NO, segments: 6 });
      for (let i = 1; i < 6; i++) for (const q of [-1, 1]) b.tube('metal', STEEL, at(q * hu, 0.59, -hw + (i * hw) / 3), 0.58, 0.0035, 0.0035, { ...NO, segments: 6 });
      for (const p of [-1, 1]) for (const q of [-1, 1]) { b.tube('metal', '#7d807e', at(p * (hu - 0.04), 0.19, q * (hw - 0.04)), 0.22, 0.011, 0.011, { ...NO, segments: 10 }); b.ball('matte', '#1c1d1d', at(p * (hu - 0.04), 0.045, q * (hw - 0.04)), [0.03, 0.045, 0.03]); }
      b.box('cloth', '#7f8f8c', [x - 0.28, 0.3, z - 0.2], [x + 0.28, 0.315, z + 0.2], { ...NO, turn: [0, turn, 0] });
      b.shape('cloth', colour, heap(0.3, 0.3, 0.2, 9), at(0, 0.31, 0), [0, turn, 0]);
      b.touch([x - 0.34, 0, z - 0.3], [x + 0.34, 0.9, z + 0.3]);
    };
    if (id) b.owned({ thing: this.container(id, 'cart', [x, 0.6, z], 4, 3) }, draw); else draw();
    b.solid([x - 0.34, 0, z - 0.28], [x + 0.34, 0.89, z + 0.28]);
  }

  /** The room behind: a boiler, an ironing board, and everything that was ever forgotten here. */
  private back(): void {
    const { b } = this, [x0, x1] = L.back.x, near = L.z[1] + 0.1;
    const [bx, bz] = [x0 + 0.4, near + 1.45];
    b.tube('gloss', '#b9b7aa', [bx, 1.05, bz], 1.5, 0.3, 0.3, { segments: 30 }); b.ball('gloss', '#b9b7aa', [bx, 1.8, bz], [0.3, 0.09, 0.3]); b.ball('gloss', '#a9a79a', [bx, 0.3, bz], [0.3, 0.08, 0.3]);
    for (let k = 0; k < 3; k++) { const a = k * 2.09; b.tube('metal', '#4c504e', [bx + Math.cos(a) * 0.22, 0.14, bz + Math.sin(a) * 0.22], 0.28, 0.018, 0.018, { ...NO, segments: 8 }); }
    b.tube('metal', '#9a6a45', [bx, 2.6, bz - 0.1], 1.5, 0.02, 0.02, { ...NO, segments: 10 }); b.tube('metal', '#8b8e8b', [bx, 2.6, bz + 0.1], 1.5, 0.05, 0.05, { ...NO, segments: 14 });
    b.box('matte', '#4a4f4d', [bx + 0.24, 0.72, bz - 0.11], [bx + 0.35, 1.0, bz + 0.11], { ...NO, round: 0.01 }); b.tube('glass', '#c9d2d0', [bx + 0.3, 1.25, bz], 0.02, 0.055, 0.055, { ...NO, turn: [0, 0, S], segments: 20 });
    b.solid([bx - 0.3, 0, bz - 0.3], [bx + 0.3, 1.85, bz + 0.3]);
    // The ironing board, with the iron still standing on it.
    const ix = x1 - 0.32, iz = near + 1.5, top = 0.88;
    b.box('cloth', '#8fa3a0', [ix - 0.17, top, iz - 0.6], [ix + 0.17, top + 0.03, iz + 0.45], { round: 0.014 }); b.shape('cloth', '#8fa3a0', new THREE.CylinderGeometry(0.17, 0.17, 0.03, 24, 1, false, -S, Math.PI), [ix, top + 0.015, iz + 0.45]);
    for (const s of [-1, 1]) b.tube('metal', '#8b8e8b', [ix, top / 2, iz - 0.05], 1.15, 0.012, 0.012, { ...NO, turn: [s * 0.72, 0, 0], segments: 8 });
    b.box('metal', STEEL, [ix - 0.055, top + 0.03, iz - 0.42], [ix + 0.055, top + 0.22, iz - 0.4], { ...NO, round: 0.006 }); b.box('matte', '#8a2f26', [ix - 0.045, top + 0.04, iz - 0.49], [ix + 0.045, top + 0.2, iz - 0.42], { ...NO, round: 0.02 });
    b.solid([ix - 0.18, 0, iz - 0.6], [ix + 0.18, top + 0.04, iz + 0.62]);
    this.board([(x0 + x1) / 2 - 0.5, 2.42, near + L.back.deep - 0.012], Math.PI, 1.5, 0.3, (c, w, h) => { c.fillStyle = '#d8cfae'; c.fillRect(0, 0, w, h); letters(c, en.laundry.lost, w / 2, h * 0.54, h * 0.56, '#7b2a22', { fit: w * 0.9 }); weather(c, w, h, 0.5, 21); });
    b.model('basket', [x0 + 0.45, 0, near + 0.95], 0.4, { scale: 2, touch: false });
  }
}
