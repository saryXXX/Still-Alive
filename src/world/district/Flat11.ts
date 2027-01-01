import * as THREE from 'three';
import { en } from '../../i18n/en';
import { seeded } from '../../core/random';
import type { Vec3 } from '../../physics/Physics';
import { BESIDE_WALL } from '../apartment/Frame';
import { coat } from '../apartment/shapes';
import { gloss, matte, wood } from '../apartment/Site';
import { Flat4 } from './Flat4';
import type { Room } from './Flat17';
import { FOUR } from './layout';
import type { PlaceParts } from './Place';

const { a: A, flatDoors } = FOUR, [X0, X1] = A.x, [Z0, Z1] = A.z, { living: WL, bedroom: WB, bath: WD } = A.walls;
/** Faces of the inner walls: living room, the two rooms in the middle, bedroom. And between kitchen and darkroom. */
const LIVE = WL + 0.05, MID1 = WL - 0.05, MID0 = WB + 0.05, BED = WB - 0.05, KIT = WD - 0.05, WET = WD + 0.05;
const TO_KITCHEN = [-24.35, -23.5] as const, TO_BED = [-24.35, -23.5] as const, TO_BATH = [-20.98, -20.13] as const;
const WHITE = '#d9d5c9', SMOKE = '#5d6668', CREAM = '#cfc8b2', CLAY = '#b0745a', NO = { touch: false } as const, BLACK = '#232425', BIRCH = '#c8ab7e';

/** One person from the shoulders up, in grey, as on a print. The same seed is always the same person. */
export function portrait(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number): void {
  const random = seeded(seed * 7919 + 13), grey = (v: number) => { const k = Math.round(v); return `rgb(${k} ${k} ${Math.round(k * 0.97)})`; };
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const back = c.createLinearGradient(x, y, x + w, y + h), base = 120 + random() * 70;
  back.addColorStop(0, grey(base + 25)); back.addColorStop(1, grey(base - 45)); c.fillStyle = back; c.fillRect(x, y, w, h);
  // Houses of the square, out of focus.
  for (let i = 0; i < 4; i++) { c.fillStyle = `rgb(40 40 40 / ${0.05 + random() * 0.1})`; c.fillRect(x + w * random() - w * 0.1, y, w * 0.22, h * (0.4 + random() * 0.4)); }
  const m = x + w * (0.44 + random() * 0.12), head = y + h * (0.4 + random() * 0.08), r = w * (0.15 + random() * 0.035), skin = 90 + random() * 110, cloth = 25 + random() * 120, hair = 20 + random() * random() * 190, lit = random() < 0.5 ? -1 : 1;
  c.fillStyle = grey(cloth); c.beginPath(); c.moveTo(m - r * 2.5, y + h); c.bezierCurveTo(m - r * 2.4, head + r * 2, m - r, head + r * 1.75, m, head + r * 1.7); c.bezierCurveTo(m + r, head + r * 1.75, m + r * 2.4, head + r * 2, m + r * 2.5, y + h); c.fill();
  c.fillStyle = grey(skin * 0.72); c.fillRect(m - r * 0.42, head + r * 0.6, r * 0.84, r * 1.35);
  const long = random() < 0.45;
  c.fillStyle = grey(hair); c.beginPath(); c.ellipse(m, head - r * 0.18, r * 1.14, r * 1.26, 0, 0, 7); c.fill(); if (long) { c.beginPath(); c.ellipse(m, head + r * 0.75, r * 1.25, r * 1.4, 0, 0, 7); c.fill(); }
  const face = c.createLinearGradient(m - r * lit, 0, m + r * lit, 0); face.addColorStop(0, grey(Math.min(235, skin * 1.16))); face.addColorStop(1, grey(skin * 0.66));
  c.fillStyle = face; c.beginPath(); c.ellipse(m, head + r * 0.14, r * 0.86, r * 1.14, 0, 0, 7); c.fill();
  if (random() < 0.35) { c.fillStyle = grey(hair); c.beginPath(); c.ellipse(m, head - r * 0.72, r * 0.95, r * 0.5, 0, 0, 7); c.fill(); }
  c.fillStyle = grey(skin * 0.3); for (const s of [-1, 1]) { c.beginPath(); c.ellipse(m + s * r * 0.36, head + r * 0.02, r * 0.13, r * 0.075, 0, 0, 7); c.fill(); c.fillRect(m + s * r * 0.36 - r * 0.17, head - r * 0.2, r * 0.34, r * 0.05); }
  c.fillStyle = grey(skin * 0.6); c.fillRect(m - r * 0.05 + lit * r * 0.05, head + r * 0.1, r * 0.1, r * 0.36);
  c.strokeStyle = grey(skin * 0.4); c.lineWidth = Math.max(1, r * 0.07); c.beginPath(); c.moveTo(m - r * 0.27, head + r * 0.68); c.quadraticCurveTo(m, head + r * (0.66 + random() * 0.16), m + r * 0.27, head + r * 0.68); c.stroke();
  c.restore();
}

/** Flat 11. V. Lux had the photo shop downstairs, and took a picture of everybody who left from the square. */
export class Flat11 extends Flat4 {
  protected readonly bulbs: readonly Room[] = ['kitchen', 'living', 'bedroom', 'bath'];

  constructor(parts: PlaceParts) {
    super(parts, 'flat11', A.floor, A.x, A.z);
    this.floorOf('parquet', '#e0cdb0', A.x, A.z);
    this.outer('south', Z1, X0, X1, WHITE); this.outer('west', X0, LIVE, Z1, WHITE);
    this.outer('west', X0, MID0, MID1, CREAM, 'end', 0.68); this.outer('west', X0, Z0, BED, WHITE); this.outer('north', Z0, X0, X1, WHITE);
    for (const z of [WL, WB]) this.b.box('wall', WHITE, [X0 - 0.15, 0, z - 0.05], [X0, 2.7, z + 0.05], NO);
    // Towards the stairs, with the front door in it, and towards the neighbours behind them.
    this.wall('z', X1, X1 + 0.07, LIVE, Z1, [WHITE, null], [this.doorway(flatDoors)]); this.wall('z', X1, X1 + 0.07, MID0, MID1, [WHITE, null]); this.wall('z', X1, X1 + 0.07, Z0, BED, [WHITE, null]);
    // The wall across from the front door is as dark as the folding screen in the shop, and everything on it stands out.
    this.wall('x', MID1, LIVE, X0, WD, [CREAM, SMOKE], [this.doorway(TO_KITCHEN)]); this.wall('x', MID1, LIVE, WD, X1, [CREAM, SMOKE], [this.doorway(TO_BATH)]);
    this.wall('x', BED, MID0, X0, WD, [WHITE, CREAM], [this.doorway(TO_BED)]); this.wall('x', BED, MID0, WD, X1, [WHITE, CREAM]);
    this.wall('z', KIT, WET, MID0, MID1, [CREAM, CREAM]);
    this.between('flat11-kitchen-door', 'x', WL, TO_KITCHEN, ['living', 'kitchen'], 1, '#dcd8cc');
    this.between('flat11-bedroom-door', 'x', WB, TO_BED, ['kitchen', 'bedroom'], -1, '#dcd8cc');
    this.between('flat11-bath-door', 'x', WL, TO_BATH, ['living', 'bath'], 1, '#dcd8cc');
    this.living(); this.kitchen(); this.bedroom(); this.darkroom();
    this.look('west', X0, Z0, Z1); this.look('south', Z1, X0, X1); this.look('north', Z0, X0, X1);
    this.settled([X0, Z0, X1, Z1]);
  }

  protected override glow(room: Room): [number, number, number] { return room === 'bath' ? [2.1, 0.11, 0.05] : [1.9, 1.45, 0.95]; }

  private living(): void {
    const { b } = this;
    this.track('south', Z1, X0 + 0.1, X1 - 0.1); this.track('west', X0, LIVE + 0.1, Z1 - 0.1);
    this.curtain('south', Z1, X1 - 0.75, X1 - 0.12, '#a9a492'); this.curtain('west', X0, LIVE + 0.12, LIVE + 0.7, '#a9a492');
    this.radiator(this.frame(0, Z1, 'north'), -25.1, -23.8);
    // Everybody who left: thirty faces on the dark wall, and the light of the big window on them.
    this.board([-22.2, 1.62, LIVE + 0.011], 0, 2.2, 1.24, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      const columns = 10, rows = 4, cw = w / columns, ch = h / rows;
      for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
        const seed = j * columns + i;
        // A few were taken down by those who are on them.
        if ([7, 13, 26, 31].includes(seed)) { c.fillStyle = 'rgb(210 205 190 / 0.5)'; for (const k of [0.2, 0.8]) c.fillRect((i + k) * cw - 9, j * ch + ch * 0.07, 18, 8); continue; }
        const pw = cw * 0.8, ph = ch * 0.86, x = (i + 0.1) * cw + Math.sin(seed * 3.3) * 3, y = (j + 0.06) * ch + Math.cos(seed * 5.1) * 3;
        c.save(); c.translate(x + pw / 2, y + ph / 2); c.rotate(Math.sin(seed * 7.7) * 0.022); c.fillStyle = 'rgb(0 0 0 / 0.3)'; c.fillRect(-pw / 2 + 3, -ph / 2 + 4, pw, ph); c.fillStyle = '#e9e6dc'; c.fillRect(-pw / 2, -ph / 2, pw, ph); portrait(c, -pw * 0.43, -ph * 0.45, pw * 0.86, ph * 0.84, seed + 3);
        c.fillStyle = 'rgb(214 200 150 / 0.75)'; c.fillRect(-pw * 0.14, -ph * 0.54, pw * 0.28, ph * 0.08); c.restore();
      }
    }, { pixels: 1536, clear: true });
    const sofa: Vec3 = [-22.2, 0, LIVE + 0.43]; b.model('sofa-old', sofa, 0); b.solid(...b.boxOf('sofa-old', sofa, 0));
    b.box('carpet', '#7c5a48', [-23.3, 0.001, -59.35], [-21.0, 0.012, -57.75], NO); b.box('carpet', '#b59a6d', [-23.2, 0.012, -59.25], [-21.1, 0.0135, -57.85], NO); b.box('carpet', '#4e6168', [-23.1, 0.0135, -59.15], [-21.2, 0.015, -57.95], NO);
    const table: Vec3 = [-22.2, 0.014, -58.65], at = b.boxOf('coffee-table', table, Math.PI / 2, 0.85), top = at[1][1]; b.model('coffee-table', table, Math.PI / 2, { scale: 0.85 }); b.solid(...at);
    this.mug(-22.5, top, -58.6, '#8a5a44'); b.model('old-books', [-21.95, top, -58.68], 0.3, { scale: 0.7 });
    // The camera still looks out of the corner, down at the place where the bus stood.
    this.tripod(-24.55, -56.35, 0.62);
    // A chest with flat drawers for prints, across from the kitchen. The letter lies on it.
    const k = this.frame(X1, -59.25, 'west'), birch = wood(BIRCH);
    k.carcass(birch, [0, 0.08], [1.3, 0.8], 0.5); k.box(matte('#2b2c2b'), [0.03, 0, 0.03], [1.27, 0.08, 0.46]); k.box(birch, [-0.01, 0.8, 0], [1.31, 0.822, 0.53], { round: 0.004 }); k.solid([0, 0, 0], [1.3, 0.82, 0.53]);
    [0.1, 0.33, 0.56].forEach((y, i) => { const slide = k.drawer(`flat11-drawer-${i + 1}`, birch, wood('#ddd2b8'), [0.02, y], [1.28, y + 0.225], 0.5, { handle: matte(BLACK) }); this.storage(slide, 6, 2, [k.shelf([0.08, y + 0.036, 0.09], [1.22, 0.47], 0.14, slide.part)]); });
    this.paper('flat11-letter', 'letter', 'lux', [X1 - 0.27, 0.826, -58.75], [-Math.PI / 2, 0, 1.45], 0.19, 0.26, '#efe9d9');
    this.prints([X1 - 0.27, 0.823, -58.28], 1.5, 0.34, 0.26, 2, 51);
    // A low shelf under the south window, with what was worth keeping from the shop.
    const s = this.frame(-23.55, Z1, 'north'), white = matte('#cfcabc');
    s.carcass(white, [0, 0.04], [1.9, 0.72], 0.34, [0.38]); s.solid([0, 0, 0], [1.9, 0.72, 0.36]);
    this.shelving('flat11-shelf', 'shelf', [-22.6, 0.5, Z1 - 0.2], 9, 2, [s.shelf([0.04, 0.397, 0.03], [1.86, 0.32], 0.29), s.shelf([0.04, 0.059, 0.03], [1.86, 0.32], 0.29)]);
    this.oldCamera([-22.0, 0.72, Z1 - 0.18], 0.4); b.model('photo-stand', [-22.45, 0.72, Z1 - 0.16], 2.6); b.model('vase', [-23.25, 0.72, Z1 - 0.18], 0.4, { scale: 0.8 });
    b.model('plant-large', [-20.55, 0, -55.55], 1.2); b.solid(...b.boxOf('plant-large', [-20.55, 0, -55.55], 1.2, 0.7));
    // An armchair by the west window, where one sees the whole park.
    const chair: Vec3 = [-24.95, 0, -58.3]; b.model('armchair', chair, 1.9, { scale: 0.92 }); b.solid([-25.4, 0, -58.72], [-24.52, 0.9, -57.88]);
    this.fallen(-23.9, -57.2, '#8b8f86', 5, 0.15);
    this.lamp('living', [-22.6, -57.6], 'drum');
  }

  /** Three legs, a head, and a camera for large plates with its bellows. */
  private tripod(x: number, z: number, turn: number): void {
    const { b } = this, high = 1.22, c = Math.cos(turn), s = Math.sin(turn);
    // `turn` is the way the lens looks, from south towards west.
    const at = (ahead: number, y: number, aside: number): Vec3 => [x - s * ahead - c * aside, y, z + c * ahead - s * aside];
    for (let i = 0; i < 3; i++) { const a = turn + 0.5 + (i * Math.PI * 2) / 3, foot = new THREE.Vector3(x + Math.sin(a) * 0.42, 0.01, z + Math.cos(a) * 0.42), head = new THREE.Vector3(x + Math.sin(a) * 0.035, high, z + Math.cos(a) * 0.035); b.shape('wood', '#6a4a30', new THREE.TubeGeometry(new THREE.LineCurve3(foot, head), 1, 0.014, 8), [0, 0, 0]); }
    b.tube('metal', '#8d7a4c', [x, high + 0.02, z], 0.05, 0.045, 0.05, NO);
    const box = (colour: string, material: 'wood' | 'matte' | 'metal', from: number, to: number, y: number, w: number, h: number) => { const p = at((from + to) / 2, high + y, 0); b.box(material, colour, [p[0] - w / 2, p[1] - h / 2, p[2] - (to - from) / 2], [p[0] + w / 2, p[1] + h / 2, p[2] + (to - from) / 2], { ...NO, turn: [0, -turn, 0], round: 0.004 }); };
    box('#7d4f30', 'wood', -0.17, 0.19, 0.06, 0.1, 0.02); box('#7d4f30', 'wood', -0.17, -0.12, 0.2, 0.26, 0.26); box('#1f2021', 'matte', -0.175, -0.168, 0.2, 0.2, 0.2); box('#7d4f30', 'wood', 0.13, 0.16, 0.19, 0.17, 0.19);
    for (let i = 0; i < 9; i++) { const k = i / 8, w = 0.2 - 0.07 * k; box(i % 2 ? '#1b1c1c' : '#2a2b2b', 'matte', -0.12 + i * 0.028, -0.095 + i * 0.028, 0.2 - 0.008 * k, w - (i % 2) * 0.02, w - (i % 2) * 0.02); }
    b.tube('metal', '#b08f4d', at(0.19, high + 0.19, 0), 0.06, 0.036, 0.04, { ...NO, turn: [Math.PI / 2, 0, turn] }); b.tube('gloss', '#10151a', at(0.222, high + 0.19, 0), 0.004, 0.028, 0.028, { ...NO, turn: [Math.PI / 2, 0, turn] });
    b.solid([x - 0.3, 0, z - 0.3], [x + 0.3, 1.4, z + 0.3]); b.touch([x - 0.2, 0, z - 0.2], [x + 0.2, 1.5, z + 0.2]);
  }
  /** A small camera in a leather case. */
  private oldCamera([x, y, z]: Vec3, turn: number): void {
    const { b } = this, t: Vec3 = [0, turn, 0];
    b.box('matte', '#2a211b', [x - 0.07, y, z - 0.03], [x + 0.07, y + 0.075, z + 0.03], { ...NO, round: 0.01, turn: t }); b.box('metal', '#a7a9a6', [x - 0.068, y + 0.075, z - 0.028], [x + 0.068, y + 0.095, z + 0.028], { ...NO, round: 0.006, turn: t });
    const d = [-Math.sin(turn) * 0.05, -Math.cos(turn) * 0.05] as const; b.tube('metal', '#8f918e', [x + d[0], y + 0.045, z + d[1]], 0.045, 0.026, 0.028, { ...NO, turn: [Math.PI / 2, 0, -turn] });
  }
  /** Loose prints on a flat top. */
  private prints([x, y, z]: Vec3, turn: number, w: number, d: number, columns: number, seed: number): void {
    if (!Flat11.canDraw) return;
    const material = this.printed(512, Math.round((512 * d) / w), (c) => {
      const { width, height } = c.canvas, pw = width / columns; c.fillStyle = '#8f8a7c'; c.fillRect(0, 0, width, height);
      for (let i = 0; i < columns; i++) { c.fillStyle = '#ebe7dc'; c.fillRect(i * pw + 3, 3, pw - 6, height - 6); portrait(c, i * pw + 14, 14, pw - 28, height - 46, seed + i); }
    }, 0.45);
    this.b.mesh(new THREE.PlaneGeometry(w, d), material, [x, y + 0.001, z], [-Math.PI / 2, 0, turn]);
  }

  private kitchen(): void {
    const { b } = this, front = matte(CLAY), steel = gloss('#d8d6cd');
    b.box('tile', '#dcd8c9', [KIT - 0.008, 0.9, MID0 + 0.02], [KIT, 1.5, MID1 - 0.1], NO);
    const k = this.frame(KIT, MID0 + 0.02, 'west');
    this.sink(k, front, wood('#a98658'));
    this.cooker([KIT - 0.36, 0, MID0 + 1.84], -Math.PI / 2, en.four.stove);
    b.solid([KIT - 0.05, 0.86, MID0 + 2.1], [KIT, 0.9, MID1]);
    const u = this.frame(KIT, MID0 + 0.02, 'west');
    u.carcass(front, [0, 1.5], [1.46, 2.12], 0.3, [1.8]);
    this.storage(u.door('flat11-wall', 'cupboard', front, [0, 1.5], [0.73, 2.12], 0.3, { hinge: 'start' }), 5, 1, [1.818, 1.519].map((y) => u.shelf([0.03, y, 0.03], [0.7, 0.27], 0.26)));
    this.storage(u.door('flat11-wall-2', 'cupboard', front, [0.73, 1.5], [1.46, 2.12], 0.3, { hinge: 'end' }), 5, 1, [1.818, 1.519].map((y) => u.shelf([0.76, y, 0.03], [1.43, 0.27], 0.26)));
    // The fridge in the corner, with a strip of negatives under a magnet.
    const f = this.frame(X0 + 0.03, MID1 - 0.015, 'north');
    f.carcass(steel, [0, 0.05], [0.58, 1.48], 0.54, [0.4, 0.74, 1.08]); f.solid([0, 0, 0], [0.58, 1.5, 0.6]);
    this.storage(f.door('flat11-fridge', 'fridge', steel, [0, 0.05], [0.58, 1.48], 0.54, { hinge: 'start', thick: 0.05, angle: BESIDE_WALL, pushes: true, round: 0.014 }), 5, 2, [0.758, 0.418, 0.07].map((y) => f.shelf([0.04, y, 0.05], [0.54, 0.46], 0.29)), 'fridge');
    this.board(f.at(0.3, 1.1, 0.5965), Math.PI, 0.16, 0.24, (c, w, h) => { c.fillStyle = '#171513'; c.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { c.fillStyle = '#6d6256'; c.fillRect(w * 0.16, h * (0.03 + i * 0.16), w * 0.68, h * 0.13); portrait(c, w * 0.18, h * (0.035 + i * 0.16), w * 0.64, h * 0.12, i + 80); for (const x of [0.04, 0.9]) for (let j = 0; j < 3; j++) { c.fillStyle = '#c9c4b4'; c.fillRect(w * x, h * (0.04 + i * 0.16 + j * 0.045), w * 0.06, h * 0.022); } } }, { pixels: 192 });
    // A board on two brackets below the window, to eat at and look out.
    b.box('wood', BIRCH, [X0, 0.72, MID0 + 0.02], [X0 + 0.42, 0.748, MID0 + 1.9], { round: 0.004, grain: 2 }); for (const z of [MID0 + 0.3, MID0 + 1.6]) { b.box('metal', BLACK, [X0, 0.5, z], [X0 + 0.02, 0.72, z + 0.025], NO); b.box('metal', BLACK, [X0, 0.69, z], [X0 + 0.34, 0.72, z + 0.025], NO); }
    b.solid([X0, 0.6, MID0], [X0 + 0.42, 0.75, MID0 + 1.92]);
    this.mug(X0 + 0.24, 0.748, MID0 + 0.9, '#d6d0be'); b.shape('gloss', '#c9d0cc', new THREE.LatheGeometry([[0, 0.006], [0.05, 0.004], [0.085, 0.022], [0.1, 0.03], [0.095, 0.032], [0.06, 0.014], [0, 0.012]].map(([a, h]) => new THREE.Vector2(a!, h!)), 26), [X0 + 0.22, 0.748, MID0 + 1.15]);
    b.tube('wood', '#8a6440', [X0 + 0.72, 0.45, MID0 + 1.05], 0.035, 0.165, 0.165, {}); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3; b.shape('metal', BLACK, new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(X0 + 0.72 + Math.sin(a) * 0.1, 0.44, MID0 + 1.05 + Math.cos(a) * 0.1), new THREE.Vector3(X0 + 0.72 + Math.sin(a) * 0.19, 0, MID0 + 1.05 + Math.cos(a) * 0.19)), 1, 0.01, 6), [0, 0, 0]); }
    b.solid([X0 + 0.55, 0, MID0 + 0.88], [X0 + 0.89, 0.46, MID0 + 1.22]);
    this.lamp('kitchen', [-24.1, (MID0 + MID1) / 2], 'globe');
  }

  private bedroom(): void {
    const { b } = this;
    this.track('west', X0, Z0 + 0.1, BED - 0.1); this.track('north', Z0, X0 + 0.1, X1 - 0.1);
    this.curtain('west', X0, BED - 0.85, BED - 0.12, '#6f7d84'); this.curtain('north', Z0, X1 - 1.5, X1 - 0.12, '#6f7d84');
    this.bed([-22.75, -21.35], [BED - 2.04, BED - 0.02], 'south', '#3b3632', '#c9c6ba', '#7b8b8c');
    b.solid([-22.75, 0.4, BED - 0.07], [-21.35, 0.92, BED]);
    const night: Vec3 = [-23.08, 0, BED - 0.23]; b.model('nightstand', night, Math.PI, { scale: 0.8 }); b.solid(...b.boxOf('nightstand', night, Math.PI, 0.8));
    this.wardrobe(this.frame(X1, BED - 1.42, 'west'), ['flat11-wardrobe-1', 'flat11-wardrobe-2'], matte('#c5c0b1'));
    // A table whose top shines, to look at negatives. It needs power, as everything does.
    const x0 = X0 + 0.35, x1 = X0 + 1.75, z0 = Z0 + 0.06, z1 = Z0 + 0.72;
    b.box('matte', '#3c3f40', [x0, 0.66, z0], [x1, 0.755, z1], { round: 0.004 }); for (const x of [x0 + 0.04, x1 - 0.08]) for (const z of [z0 + 0.04, z1 - 0.08]) b.box('metal', BLACK, [x, 0, z], [x + 0.04, 0.66, z + 0.04], NO);
    b.solid([x0, 0, z0], [x1, 0.76, z1]);
    b.mesh(new THREE.BoxGeometry(x1 - x0 - 0.2, 0.004, z1 - z0 - 0.16), this.shining('#dfe8ee', 0.85), [(x0 + x1) / 2, 0.757, (z0 + z1) / 2]);
    for (const [x, z, t] of [[x0 + 0.42, z0 + 0.3, 0.1], [x0 + 0.52, z0 + 0.38, -0.14], [x0 + 0.95, z0 + 0.3, 0.03]] as const) b.box('gloss', '#3a2f26', [x - 0.16, 0.76, z - 0.018], [x + 0.16, 0.7608, z + 0.018], { ...NO, turn: [0, t, 0] });
    b.tube('metal', BLACK, [x0 + 0.78, 0.785, z0 + 0.42], 0.05, 0.026, 0.03, NO);
    this.chair((x0 + x1) / 2, z1 + 0.3, 0.2, '#4a4f50');
    this.luggage('flat11-case', 'suitcase-stickers', [-23.35, 0, Z0 + 0.35], 0.5); b.solid(...b.boxOf('suitcase-stickers', [-23.35, 0, Z0 + 0.35], 0.5));
    this.print([-21.95, 1.72, BED], 'north', 0.9, 0.6, '#2b2a28', (c, w, h) => {
      // The square in winter, years ago, with the tree in the middle.
      const sky = c.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#9c9c98'); sky.addColorStop(1, '#d9d8d2'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 7; i++) { c.fillStyle = `rgb(${90 + (i % 3) * 18} ${90 + (i % 3) * 18} ${88 + (i % 3) * 18})`; const q = h * (0.25 + 0.12 * ((i * 5) % 4) / 3); c.fillRect((i * w) / 7, q, w / 7 + 1, h); c.fillStyle = 'rgb(40 40 40 / 0.5)'; for (let y = q + 14; y < h * 0.66; y += 30) for (let k = 0; k < 3; k++) c.fillRect(((i + 0.16 + k * 0.28) * w) / 7, y, w * 0.022, 17); }
      c.fillStyle = '#dedcd6'; c.fillRect(0, h * 0.7, w, h * 0.3); c.strokeStyle = '#1e1d1c'; c.lineCap = 'round';
      const branch = (x: number, y: number, a: number, l: number, t: number) => { const X = x + Math.sin(a) * l, Y = y - Math.cos(a) * l; c.lineWidth = t; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke(); if (t > 1) { branch(X, Y, a - 0.42, l * 0.74, t * 0.64); branch(X, Y, a + 0.36, l * 0.78, t * 0.64); } };
      branch(w * 0.56, h * 0.86, 0.03, h * 0.2, 13);
      c.fillStyle = '#232221'; for (const [x, s] of [[0.24, 1], [0.27, 0.7], [0.8, 0.85]] as const) { c.beginPath(); c.ellipse(w * x, h * (0.86 - 0.055 * s), w * 0.011 * s, h * 0.055 * s, 0, 0, 7); c.arc(w * x, h * (0.86 - 0.125 * s), w * 0.008 * s, 0, 7); c.fill(); }
    });
    b.box('carpet', '#8c8674', [-21.28, 0.001, BED - 1.9], [-20.75, 0.013, BED - 0.9], { ...NO, round: 0.005 });
    this.fallen(-22.1, Z0 + 0.5, '#8d8674', 15, 0.2);
    this.lamp('bedroom', [-22.9, -64.9], 'drum');
  }

  /** The bathroom has no window, so it became the darkroom. */
  private darkroom(): void {
    const { b } = this, x0 = WET, z0 = MID0, z1 = MID1;
    this.tiled([x0, X1], [z0, z1], '#8f918c', '#cfd0c6', 1.5, [{ side: 's', at: TO_BATH }]);
    this.bathroom([x0, X1], [z0, z1], x0 + 0.14, -62.18, matte('#a9a99d'), null);
    // Three trays on a board across the bath, in the order of the work.
    const t0 = x0 + 0.5, by = z1 - 0.74;
    b.box('wood', '#8b6d4a', [t0 - 0.06, 0.562, by], [x0 + 1.68, 0.585, z1 - 0.1], { round: 0.003, grain: 0 });
    for (const [i, liquid, tray] of [[0, '#4b4436', '#b9b6aa'], [1, '#5e6a62', '#a5483a'], [2, '#4f5f68', '#b9b6aa']] as const) {
      const a = t0 + i * 0.385, c = a + 0.35, p = by + 0.06, q = p + 0.46;
      b.box('gloss', tray, [a, 0.585, p], [c, 0.592, q], NO); for (const [u, v] of [[[a, p], [a + 0.012, q]], [[c - 0.012, p], [c, q]], [[a, p], [c, p + 0.012]], [[a, q - 0.012], [c, q]]] as const) b.box('gloss', tray, [u[0], 0.585, u[1]], [v[0], 0.64, v[1]], { ...NO, round: 0.004 });
      b.box('gloss', liquid, [a + 0.012, 0.592, p + 0.012], [c - 0.012, 0.612, q - 0.012], NO);
    }
    this.prints([t0 + 0.175, 0.612, by + 0.28], 0.08, 0.18, 0.24, 1, 71);
    // The enlarger, on a table beside the basin. It is as tall as it is because pictures grow with distance.
    const ex = x0 + 1.62, ez = z0 + 0.3;
    b.box('wood', BIRCH, [ex - 0.42, 0.74, z0 + 0.012], [ex + 0.42, 0.765, z0 + 0.56], { round: 0.004, grain: 0 }); for (const x of [ex - 0.39, ex + 0.35]) for (const z of [z0 + 0.03, z0 + 0.5]) b.box('wood', '#8f7448', [x, 0, z], [x + 0.04, 0.74, z + 0.04], NO); b.solid([ex - 0.42, 0, z0], [ex + 0.42, 0.765, z0 + 0.56]);
    b.box('matte', '#c9c5b6', [ex - 0.2, 0.765, ez - 0.2], [ex + 0.2, 0.785, ez + 0.2], { round: 0.003 }); b.box('metal', '#8f9697', [ex - 0.02, 0.785, ez - 0.17], [ex + 0.02, 1.55, ez - 0.13], NO);
    b.box('metal', '#4e5556', [ex - 0.035, 1.2, ez - 0.19], [ex + 0.035, 1.3, ez - 0.02], { ...NO, round: 0.006 }); b.tube('gloss', '#3a4143', [ex, 1.36, ez + 0.02], 0.2, 0.06, 0.085, NO); b.ball('gloss', '#3a4143', [ex, 1.46, ez + 0.02], [0.06, 0.05, 0.06]); b.tube('matte', '#191a1a', [ex, 1.22, ez + 0.02], 0.1, 0.05, 0.03, NO); b.tube('metal', '#8d7a4c', [ex, 1.16, ez + 0.02], 0.03, 0.024, 0.024, NO); b.touch([ex - 0.1, 0.78, ez - 0.2], [ex + 0.1, 1.55, ez + 0.12]);
    for (const [dx, h, colour] of [[-0.33, 0.24, '#4a2f1c'], [-0.25, 0.2, '#3c2b1e'], [0.32, 0.22, '#5a3a20']] as const) { b.tube('gloss', colour, [ex + dx, 0.765 + h * 0.42, z0 + 0.12], h * 0.84, 0.036, 0.036, NO); b.tube('gloss', colour, [ex + dx, 0.765 + h * 0.9, z0 + 0.12], h * 0.16, 0.013, 0.03, NO); b.tube('matte', '#1c1c1b', [ex + dx, 0.765 + h, z0 + 0.12], 0.025, 0.016, 0.016, NO); b.box('cloth', '#d3ccb7', [ex + dx - 0.024, 0.765 + h * 0.25, z0 + 0.155], [ex + dx + 0.024, 0.765 + h * 0.55, z0 + 0.158], NO); }
    this.paper('flat11-times', 'list', 'luxTimes', [ex + 0.3, 1.5, z0 + 0.012], [0, 0, -0.03], 0.2, 0.28, '#ded6c0');
    // Prints on a line from wall to wall. The last ones never came down.
    const ly = 1.98, lz = (z0 + z1) / 2 + 0.25;
    b.shape('matte', '#c9c4b4', new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(x0, ly + 0.05, lz), new THREE.Vector3((x0 + X1) / 2, ly - 0.03, lz), new THREE.Vector3(X1, ly + 0.05, lz)), 16, 0.0025, 5), [0, 0, 0]);
    this.board([(x0 + X1) / 2, ly - 0.15, lz + 0.006], 0, 2.1, 0.34, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) { if (i === 3 || i === 7) continue; const pw = w / 9 - 26, x = (i * w) / 9 + 13, y = h * 0.1 + Math.abs(Math.sin(i * 2.1)) * 6; c.fillStyle = '#e6e2d6'; c.fillRect(x, y, pw, h * 0.84); portrait(c, x + 7, y + 7, pw - 14, h * 0.74, i + 90); c.fillStyle = '#7b5f3c'; c.fillRect(x + pw * 0.2, 0, 7, h * 0.16); c.fillRect(x + pw * 0.75, 0, 7, h * 0.16); }
    }, { pixels: 1024, clear: true });
    b.tube('metal', '#8f9697', [X1 - 0.035, 1.71, -61.25], 0.06, 0.006, 0.008, { ...NO, turn: [0, 0, Math.PI / 2], segments: 8 }); b.shape('cloth', '#cfcbbd', coat(1.0, 5), [X1 - 0.012, 1.7, -61.25], [0, -Math.PI / 2, 0]);
    this.lamp('bath', [(x0 + X1) / 2, -62.0], 'globe', this.shining('#ff2412', 1.7));
  }
}
