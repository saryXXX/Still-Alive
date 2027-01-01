import * as THREE from 'three';
import { en } from '../../i18n/en';
import type { Vec3 } from '../../physics/Physics';
import { Padlocked, type Walker } from '../apartment/interactables';
import { metal, wood } from '../apartment/Site';
import type { DayLight } from '../dayLight';
import { KERB, SHED } from './layout';
import { createPlaceLight, setOpening, shineIn, skyLight, throughOpening } from './light';
import { DistrictPlace, type PlaceParts } from './Place';

const { x: [X0, X1], z: [Z0, Z1], high: HIGH, door: DOOR, window: WIN, sill: SILL } = SHED, NO = { touch: false } as const, S = Math.PI / 2;
const MIDDLE = Z1 + 0.05, FRAME = '#8f7a58', BOARDS = ['#a38a63', '#94795a', '#ad956d', '#9c8259'];

/** The caretaker's shed at the end of the courtyard. Its outside belongs to the yard. */
export class Shed extends DistrictPlace {
  readonly door_: Padlocked;
  readonly padlock = new THREE.Group();
  private readonly bulb = this.shining('#ffd2a0', 2.2);

  constructor(parts: PlaceParts) {
    super(parts, createPlaceLight([X0, KERB, Z0], [X1, KERB + HIGH, Z1], { place: 'shed' }), [0, KERB, 0]);
    this.ceiling = HIGH;
    const { b } = this;
    b.edges = 3;
    b.box('boards', '#7b6a50', [X0 - 0.05, -0.05, Z0 - 0.05], [X1 + 0.05, 0.03, Z1 + 0.02], { grain: 0 });
    b.physics.addBox([X0 - 0.1, KERB - 0.3, Z0 - 0.1], [X1 + 0.1, KERB + 0.03, Z1 + 0.1], 3);
    this.walls();
    this.door_ = this.door('shed-door', 'x', MIDDLE, DOOR[0], DOOR[1], ['block', 'shed'], { into: 1, name: 'shedDoor', leaf: (a0, a1, top) => this.leaf(a0, a1, top), make: (...all) => new Padlocked(en.yard.locked, en.yard.cut, ...all) }) as Padlocked;
    this.door_.title = en.yard.shed;
    this.bench();
    this.boards_();
    this.things_();
    const lamp: Vec3 = [(X0 + X1) / 2, HIGH - 0.28, (Z0 + Z1) / 2];
    b.tube('matte', '#1b1b1a', [lamp[0], HIGH - 0.12, lamp[2]], 0.24, 0.004, 0.004, { ...NO, segments: 6 }); b.tube('matte', '#2a2622', [lamp[0], lamp[1] + 0.045, lamp[2]], 0.05, 0.018, 0.022, { ...NO, segments: 12 });
    b.mesh(new THREE.SphereGeometry(0.032, 14, 10), this.bulb, lamp);
    this.light.uLampAt.value[0]!.set(lamp[0], KERB + lamp[1], lamp[2]);
    setOpening(this.light, 0, [(WIN[0] + WIN[1]) / 2, KERB + (SILL[0] + SILL[1]) / 2, Z1], [(WIN[1] - WIN[0]) / 2, (SILL[1] - SILL[0]) / 2, 0], [0, 0, -1]);
    setOpening(this.light, 1, [(DOOR[0] + DOOR[1]) / 2, KERB + 1, Z1], [(DOOR[1] - DOOR[0]) / 2, 1, 0], [0, 0, -1]);
    this.settle([X0, Z0, X1, Z1], 64);
    b.root.add(this.padlock);
  }

  /** Boards on posts, seen from inside. Light comes through where they do not meet. */
  private walls(): void {
    const { b } = this, tone = (i: number) => BOARDS[(i * 7 + (i >> 1)) % 4]!, wide = 0.152;
    const row = (from: number, to: number, piece: (a: number, c: number, i: number) => void) => { const n = Math.round((to - from) / wide), w = (to - from) / n; for (let i = 0; i < n; i++) piece(from + i * w + 0.0015, from + (i + 1) * w - 0.0015, i); };
    row(X0, X1, (a, c, i) => b.box('boards', tone(i), [a, 0.03, Z0 - 0.05], [c, HIGH, Z0], { grain: 1 }));
    for (const [s, x] of [[-1, X0], [1, X1]] as const) row(Z0, Z1, (a, c, i) => b.box('boards', tone(i + 3), [Math.min(x, x + s * 0.05), 0.03, a], [Math.max(x, x + s * 0.05), HIGH, c], { grain: 1 }));
    row(X0, X1, (a, c, i) => {
      const hole = ([[DOOR[0], DOOR[1], 0, 2.05], [WIN[0], WIN[1], SILL[0], SILL[1]]] as const).find(([p, q]) => c > p && a < q), put = (p: number, q: number, e: number, f: number) => { if (q - p > 0.01 && f - e > 0.006) b.box('boards', tone(i + 5), [e, p, Z1], [f, q, Z1 + 0.05], { grain: 1 }); };
      if (!hole) return put(0.03, HIGH, a, c);
      const [p, q, low, top] = hole;
      put(0.03, HIGH, a, Math.min(c, p)); put(0.03, HIGH, Math.max(a, q), c); put(0.03, low, Math.max(a, p), Math.min(c, q)); put(top, HIGH, Math.max(a, p), Math.min(c, q));
    });
    row(Z0, Z1, (a, c, i) => b.box('boards', ['#7d6a4d', '#877353', '#736145'][i % 3]!, [X0 - 0.05, HIGH, a], [X1 + 0.05, HIGH + 0.03, c], { grain: 0 }));
    // Posts, rails and rafters.
    const beam = (p: Vec3, q: Vec3) => b.box('wood', FRAME, p, q, { ...NO, round: 0.004 });
    for (const x of [X0, (X0 + X1) / 2 - 0.035, X1 - 0.07]) beam([x, 0.03, Z0], [x + 0.07, HIGH, Z0 + 0.06]);
    for (const x of [X0, X1 - 0.06]) { beam([x, 1.15, Z0 + 0.06], [x + 0.06, 1.22, Z1 - 0.06]); beam([x, 0.03, Z1 - 0.06], [x + 0.06, HIGH, Z1]); }
    for (const x of [X0 + 0.2, X0 + 1.25, X0 + 2.35, X1 - 0.3]) beam([x, HIGH - 0.1, Z0], [x + 0.055, HIGH, Z1]);
    for (const x of [DOOR[0] - 0.07, DOOR[1]]) beam([x, 0.03, Z1 - 0.05], [x + 0.07, HIGH - 0.1, Z1]);
    beam([DOOR[0], 2.05, Z1 - 0.05], [DOOR[1], 2.13, Z1]);
    beam([WIN[0] - 0.06, SILL[0] - 0.06, Z1 - 0.07], [WIN[1] + 0.06, SILL[0], Z1]); beam([WIN[0] - 0.06, SILL[1], Z1 - 0.04], [WIN[1] + 0.06, SILL[1] + 0.06, Z1]);
    b.box('glass', '#a9b3a6', [WIN[0], SILL[0], Z1 + 0.05], [WIN[1], SILL[1], Z1 + 0.055]); beam([(WIN[0] + WIN[1]) / 2 - 0.014, SILL[0], Z1 + 0.04], [(WIN[0] + WIN[1]) / 2 + 0.014, SILL[1], Z1 + 0.065]); beam([WIN[0], (SILL[0] + SILL[1]) / 2 - 0.014, Z1 + 0.04], [WIN[1], (SILL[0] + SILL[1]) / 2 + 0.014, Z1 + 0.065]);
    for (const [x0, z0, x1, z1] of [[X0 - 0.1, Z0 - 0.1, X1 + 0.1, Z0], [X0 - 0.1, Z0, X0, Z1 + 0.1], [X1, Z0, X1 + 0.1, Z1 + 0.1], [X0, Z1, DOOR[0], Z1 + 0.1], [DOOR[1], Z1, X1, Z1 + 0.1]] as const) b.solid([x0, 0, z0], [x1, HIGH, z1]);
    b.solid([DOOR[0], 2.05, Z1], [DOOR[1], HIGH, Z1 + 0.1]);
  }

  /** Planks on two rails and a brace, a hasp, and the lock on it. */
  private leaf(a0: number, a1: number, top: number): void {
    const { b } = this, n = 6, w = (a1 - a0) / n, out = MIDDLE + 0.019, iron = '#3b3d3b';
    for (let i = 0; i < n; i++) b.box('wood', ['#5f6f63', '#566559', '#66766a'][i % 3]!, [a0 + i * w + 0.002, 0.045, MIDDLE - 0.013], [a0 + (i + 1) * w - 0.002, top, MIDDLE + 0.013], { round: 0.003, grain: 1 });
    for (const y of [0.3, 1.66]) b.box('wood', '#8f7a58', [a0 + 0.02, y, MIDDLE - 0.036], [a1 - 0.02, y + 0.12, MIDDLE - 0.013], { round: 0.004 });
    b.box('wood', '#8f7a58', [(a0 + a1) / 2 - 0.72, 0.99, MIDDLE - 0.034], [(a0 + a1) / 2 + 0.72, 1.08, MIDDLE - 0.014], { ...NO, turn: [0, 0, 1.02] });
    for (const y of [0.34, 1.7]) { b.box('metal', iron, [a1 - 0.46, y, out - 0.006], [a1, y + 0.045, out], { ...NO, round: 0.002 }); for (const u of [0.1, 0.25, 0.4]) b.ball('metal', '#4a4c49', [a1 - u, y + 0.022, out], [0.008, 0.008, 0.005]); }
    b.box('metal', iron, [a0 + 0.02, 1.0, out - 0.006], [a0 + 0.17, 1.045, out + 0.002], { ...NO, round: 0.002 });
    for (const s of [-1, 1]) b.box('metal', iron, [a0 + 0.055, 0.8, MIDDLE + (s > 0 ? 0.045 : -0.06)], [a0 + 0.072, 0.95, MIDDLE + (s > 0 ? 0.06 : -0.045)], { ...NO, round: 0.005 });
    for (const y of [0.805, 0.93]) b.box('metal', iron, [a0 + 0.056, y, MIDDLE - 0.05], [a0 + 0.071, y + 0.015, MIDDLE + 0.05], NO);
    // It hangs from the staple until somebody gets rid of it.
    const lock = b.detached(() => {
      b.box('metal', '#9c8246', [-0.032, -0.07, -0.014], [0.032, -0.012, 0.014], { ...NO, round: 0.007 }); b.box('metal', '#6a5a34', [-0.006, -0.055, 0.014], [0.006, -0.03, 0.0155], NO);
      b.shape('metal', '#a9aca9', new THREE.TorusGeometry(0.021, 0.0055, 8, 20, Math.PI), [0, 0.006, 0]); for (const s of [-1, 1]) b.tube('metal', '#a9aca9', [s * 0.021, -0.005, 0], 0.024, 0.0055, 0.0055, { ...NO, segments: 8 });
    });
    lock.position.set(a0 + 0.05, 1.012, out + 0.016);
    this.padlock.add(lock);
  }

  private bench(): void {
    const { b } = this, f = this.frame(X1 - 0.005, Z0 + 0.1, 'west'), long = 2.35, top = 0.9, oak = wood('#8c7048');
    for (let i = 0; i < 4; i++) f.box(wood(['#8c7048', '#7f6440', '#967a50', '#866a45'][i]!), [0, top - 0.05, 0.02 + i * 0.145], [long, top, 0.16 + i * 0.145], { round: 0.005, grain: 2 });
    for (const u of [0.06, long - 0.14]) for (const w of [0.06, 0.48]) f.box(oak, [u, 0.03, w], [u + 0.08, top - 0.05, w + 0.08], { grain: 1 });
    f.box(oak, [0.06, 0.24, 0.05], [long - 0.06, 0.27, 0.55]); f.solid([0, 0, 0], [long, top, 0.6]);
    this.shelving('shed-bench', 'shelf', f.at(long / 2, 0.5, 0.5), 6, 2, [f.shelf([0.2, 0.272, 0.08], [long - 0.2, 0.52], 0.5)]);
    // A vice, a tin of brushes, and shavings on the floor.
    const iron = '#3f4a52';
    b.box('metal', iron, [X1 - 0.68, top - 0.02, Z0 + 0.35], [X1 - 0.46, top + 0.05, Z0 + 0.5], { ...NO, round: 0.008 }); for (const x of [-0.62, -0.74]) b.box('metal', iron, [X1 + x - 0.03, top + 0.03, Z0 + 0.34], [X1 + x + 0.03, top + 0.15, Z0 + 0.51], { ...NO, round: 0.008 });
    b.tube('metal', '#8b8e8b', [X1 - 0.8, top + 0.06, Z0 + 0.425], 0.2, 0.011, 0.011, { ...NO, turn: [0, 0, S], segments: 10 }); b.tube('metal', '#8b8e8b', [X1 - 0.88, top + 0.06, Z0 + 0.425], 0.2, 0.006, 0.006, { ...NO, segments: 8 });
    b.tube('metal', '#a8522f', f.at(1.9, top + 0.055, 0.16), 0.11, 0.042, 0.042, { ...NO, open: true, segments: 18 }); for (let i = 0; i < 4; i++) b.tube('wood', ['#9a7a48', '#6b4a2a'][i % 2]!, f.at(1.885 + 0.012 * i, top + 0.13, 0.15 + 0.01 * (i % 2)), 0.2, 0.006, 0.004, { ...NO, turn: [0.12 * (i - 1.5), 0, 0.1 * (i % 2)], segments: 7 });
    for (let i = 0; i < 26; i++) { const r = (k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1, s = 0.012 + 0.02 * r(3); b.box('matte', ['#b59a68', '#a68a58', '#c2a877'][i % 3]!, [X1 - 0.65 - r(1) * 0.75, 0.031, Z0 + 0.2 + r(2) * 1.7], [X1 - 0.65 - r(1) * 0.75 + s * 2, 0.035, Z0 + 0.2 + r(2) * 1.7 + s], { ...NO, turn: [0, r(4) * 6, 0] }); }
    // Tools have outlines on the wall here, and most of them hang no longer.
    f.box(wood('#9b8560'), [0.15, 1.28, 0.002], [2.1, 1.98, 0.018], { grain: 2 });
    const pin = (u: number, y: number) => b.tube('metal', '#77797a', f.at(u, y, 0.035), 0.045, 0.004, 0.004, { ...NO, turn: [0, 0, S], segments: 6 }), ink = { material: 'matte', colour: '#4f4230' } as const;
    for (const [u, y] of [[0.4, 1.85], [0.75, 1.85], [1.1, 1.85], [1.45, 1.85], [1.8, 1.85]] as const) pin(u, y);
    f.box(ink, [0.385, 1.5, 0.018], [0.415, 1.84, 0.019], NO); f.box(ink, [0.33, 1.78, 0.018], [0.47, 1.83, 0.019], NO); f.box(ink, [1.09, 1.45, 0.018], [1.11, 1.84, 0.019], NO); f.box(ink, [1.05, 1.45, 0.018], [1.15, 1.5, 0.019], NO);
    f.box(metal('#8a8d8b'), [0.735, 1.5, 0.03], [0.765, 1.72, 0.036], { ...NO, round: 0.002 }); f.box(wood('#7a4a2a'), [0.73, 1.72, 0.024], [0.77, 1.86, 0.046], { ...NO, round: 0.01 });
    b.shape('metal', '#6a6d6b', new THREE.TorusGeometry(0.11, 0.013, 8, 30), f.at(1.6, 1.68, 0.045), [0, S, 0]); b.shape('matte', '#4c6a4a', new THREE.TorusGeometry(0.12, 0.012, 8, 30), f.at(1.62, 1.66, 0.066), [0.3, S, 0]);
    this.paper('shed-note', 'list', 'shedNote', f.at(1.28, top + 0.004, 0.33), [-S, 0, -S - 0.2], 0.17, 0.23, '#e4d9bb');
  }

  /** Good wood on two trestles along the back wall. */
  private boards_(): void {
    const { b } = this, [x0, x1, z0, z1] = [X0 + 0.15, X0 + 2.05, Z0 + 0.14, Z0 + 0.66], y = 0.56;
    for (const x of [x0 + 0.3, x1 - 0.3]) {
      b.box('wood', '#8f7550', [x - 0.04, y - 0.08, z0], [x + 0.04, y, z1], { ...NO, round: 0.004 });
      for (const z of [z0 + 0.05, z1 - 0.05]) for (const s of [-1, 1]) b.box('wood', '#86704c', [x - 0.02 + s * 0.08, 0.03, z - 0.02], [x + 0.02 + s * 0.08, y - 0.06, z + 0.02], { ...NO, turn: [0, 0, s * 0.2] });
    }
    for (let i = 0; i < 3; i++) b.box('wood', ['#a88d60', '#b2986a', '#9e8358'][i]!, [x0 + 0.02 * i, y, z0 + i * 0.172], [x1 - 0.05 + 0.03 * i, y + 0.03, z0 + 0.166 + i * 0.172], { round: 0.003, grain: 0 });
    b.solid([x0, 0, z0], [x1, y + 0.03, z1]);
    this.shelving('shed-boards', 'boards', [(x0 + x1) / 2, y, z1], 6, 3, [{ corner: [x0 + 0.05, y + 0.032, z0 + 0.02], across: [x1 - x0 - 0.15, 0], forward: [0, z1 - z0 - 0.04], clear: 0.5, part: null }]);
  }

  private things_(): void {
    const { b } = this, f = this.frame(X0 + 0.005, Z1 - 0.16, 'east');
    // A chest with a lid that nobody closes, and a shelf above it.
    const green = '#3f5548', [cx0, cx1, cz0, cz1] = [X0 + 0.12, X0 + 0.58, Z1 - 1.35, Z1 - 0.5], h = 0.46;
    b.box('wood', green, [cx0, 0.04, cz0], [cx1, 0.07, cz1]); b.box('wood', green, [cx0, 0.07, cz0], [cx0 + 0.02, h, cz1]); b.box('wood', green, [cx1 - 0.02, 0.07, cz0], [cx1, h, cz1]); b.box('wood', green, [cx0 + 0.02, 0.07, cz0], [cx1 - 0.02, h, cz0 + 0.02]); b.box('wood', green, [cx0 + 0.02, 0.07, cz1 - 0.02], [cx1 - 0.02, h, cz1]);
    b.box('wood', green, [cx0 - 0.03, h, cz0], [cx0 - 0.01, h + 0.44, cz1]); for (const z of [cz0 + 0.1, cz1 - 0.14]) { b.box('metal', '#3a3c3a', [cx1, 0.06, z], [cx1 + 0.004, h, z + 0.04], NO); b.box('metal', '#3a3c3a', [cx0 - 0.01, h + 0.01, z], [cx0 - 0.006, h + 0.43, z + 0.04], NO); }
    b.solid([cx0 - 0.03, 0, cz0], [cx1, h, cz1]);
    this.shelving('shed-chest', 'toolChest', [(cx0 + cx1) / 2, h, (cz0 + cz1) / 2], 5, 3, [{ corner: [cx0 + 0.04, 0.075, cz1 - 0.05], across: [0, -(cz1 - cz0 - 0.1)], forward: [cx1 - cx0 - 0.08, 0], clear: 0.36, part: null }]);
    const along = this.frame(X0 + 0.005, Z0 + 0.95, 'east');
    for (const y of [1.3, 1.72]) { along.box(wood('#94795a'), [0, y, 0.01], [2.2, y + 0.022, 0.3], { grain: 2 }); for (const u of [0.2, 1.1, 2.0]) along.box(metal('#4a4d4b'), [u - 0.01, y - 0.16, 0.06], [u + 0.01, y, 0.08], NO); }
    this.shelving('shed-shelf', 'shelf', along.at(1.1, 1.5, 0.2), 6, 2, [1.322, 1.742].map((y) => along.shelf([0.1, y, 0.03], [1.5, 0.28], 0.34)));
    for (const [u, y, r, tall, colour] of [[1.66, 1.322, 0.07, 0.16, '#8d8f88'], [1.82, 1.322, 0.07, 0.16, '#4a6a7a'], [2.02, 1.322, 0.055, 0.12, '#a5452f'], [1.72, 1.742, 0.06, 0.2, '#b59a3f'], [1.95, 1.742, 0.08, 0.14, '#6a6d68']] as const) { b.tube('metal', colour, along.at(u, y + tall / 2, 0.16), tall, r, r, { ...NO, segments: 20 }); b.tube('metal', '#9a9d99', along.at(u, y + tall + 0.004, 0.16), 0.01, r * 1.03, r * 1.03, { ...NO, segments: 20 }); }
    // Spade, rake and broom by the door, and the hose on its hook.
    for (const [i, u] of [0.02, -0.1].entries()) { const p = f.at(u - 0.02, 0.8, 0.14 + 0.03 * i); b.tube('wood', '#9c7d4f', p, 1.5, 0.014, 0.016, { ...NO, turn: [0, 0, 0.1], segments: 10 }); if (i) b.box('metal', '#6d706e', [p[0] - 0.0, 0.04, p[2] - 0.09], [p[0] + 0.15, 0.1, p[2] + 0.09], { ...NO, round: 0.01 }); else b.box('metal', '#5f6361', [p[0] + 0.06, 0.04, p[2] - 0.08], [p[0] + 0.075, 0.33, p[2] + 0.08], { ...NO, round: 0.004, turn: [0, 0, 0.1] }); }
    for (let i = 0; i < 4; i++) b.shape('matte', i % 2 ? '#47663c' : '#3f5c35', new THREE.TorusGeometry(0.17 - 0.006 * i, 0.011, 8, 34), [DOOR[1] + 0.33, 1.52 - 0.004 * i, Z1 - 0.035 - 0.021 * i]);
    b.model('crate', [X0 + 2.35, 0.03, Z0 + 0.36], 0.15, { scale: 0.9 }); b.solid(...b.boxOf('crate', [X0 + 2.35, 0.03, Z0 + 0.36], 0.15, 0.9));
  }

  override update(seconds: number, player: Walker): void { super.update(seconds, player); this.padlock.visible = this.door_.whole; }

  override relight(day: DayLight): void {
    super.relight(day);
    const sky = skyLight(day), { uRoom, uLampLight, bounce } = this.light, shares = [0.5, 0.85 * this.door_.openness];
    uRoom.value.set(0.016, 0.018, 0.022).addScaledVector(sky, 0.1);
    if (this.power) uRoom.value.add(new THREE.Vector3(0.05, 0.038, 0.026));
    shares.forEach((share, i) => shineIn(this.light, i, sky, share));
    uLampLight.value[0]!.set(1.2, 0.85, 0.5).multiplyScalar(this.power ? 1 : 0);
    bounce!.shine([...shares.map((share) => throughOpening(sky, share)), uLampLight.value[0]!]);
  }
}
