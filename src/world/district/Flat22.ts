import * as THREE from 'three';
import { en } from '../../i18n/en';
import type { Vec3 } from '../../physics/Physics';
import { BESIDE_WALL } from '../apartment/Frame';
import { coat, heap } from '../apartment/shapes';
import { gloss, matte, wood } from '../apartment/Site';
import { Flat4 } from './Flat4';
import { PAPERS, type Room } from './Flat17';
import { FOUR } from './layout';
import { letters, type PlaceParts } from './Place';

const { b: P, flatDoors } = FOUR, [X0, X1] = P.x, X2 = P.back, [Z0, Z1] = P.z, { living: [KS, LIVE], bedroom: WB, bath: WW } = P.walls;
/** Faces of the inner walls behind the stairs: kitchen and bath in the middle, the bedroom north of them. */
const KN = WB + 0.05, BED = WB - 0.05, KW = WW + 0.05, WE = WW - 0.05;
const TO_KITCHEN = [-16.05, -15.2] as const, TO_BED = [-17.1, -16.25] as const, TO_BATH = [-63.1, -62.25] as const;
const SAGE = '#aebba6', CREAM = '#d6cfb8', PALE = '#cfd3c6', NO = { touch: false } as const, WALNUT = '#5f412b', STEEL = '#b4b9b7', ENAMEL = '#dfe0d8';

/** Flat 22. Doctor Weiss saw people at home when the practice was full, and then went where more of them were. */
export class Flat22 extends Flat4 {
  protected readonly bulbs: readonly Room[] = ['kitchen', 'living', 'bedroom', 'bath'];

  constructor(parts: PlaceParts) {
    super(parts, 'flat22', P.floor, [P.back, P.x[1]], P.z);
    const { b } = this;
    this.floorOf('parquet', '#b98f66', P.x, [LIVE, Z1]); this.floorOf('parquet', '#b98f66', [X2, X1], [Z0, KS]);
    b.box('parquet', '#b98f66', [X0, -0.1, KS], [X1, 0, LIVE], { grain: 0 }); b.solid([X0, -0.3, KS], [X1, 0, LIVE]);
    this.outer('south', Z1, X0, X1, SAGE); this.outer('east', X1, LIVE, Z1, SAGE); this.outer('east', X1, KN, KS, CREAM); this.outer('east', X1, Z0, BED, PALE); this.outer('north', Z0, X2, X1, PALE);
    for (const [z0, z1] of [[KS, LIVE], [BED, KN]] as const) b.box('wall', SAGE, [X1, 0, z0], [X1 + 0.15, 2.7, z1], NO);
    this.wall('z', X0 - 0.07, X0, LIVE, Z1, [null, SAGE], [this.doorway(flatDoors)]);
    this.wall('x', KS, LIVE, X0 - 0.07, X1, [CREAM, SAGE], [this.doorway(TO_KITCHEN)]); this.wall('x', KS, KS + 0.05, X2 - 0.1, X0 - 0.07, [CREAM, null]);
    this.wall('z', X2 - 0.1, X2, Z0, BED, [null, PALE]); this.wall('z', X2 - 0.1, X2, BED, KS, [null, CREAM]);
    this.wall('x', BED, KN, X2, X1, [PALE, CREAM], [this.doorway(TO_BED)]);
    this.wall('z', WE, KW, KN, KS, [CREAM, CREAM], [this.doorway(TO_BATH)]);
    const { rings } = PAPERS;
    this.papered('rings', rings, 'x', BED, -1, X2, X1, [this.doorway(TO_BED)]); this.papered('rings', rings, 'z', X2, 1, Z0, BED);
    this.between('flat22-kitchen-door', 'x', (KS + LIVE) / 2, TO_KITCHEN, ['living', 'kitchen'], 1, '#d9d3bf');
    this.between('flat22-bedroom-door', 'x', WB, TO_BED, ['kitchen', 'bedroom'], -1, '#d9d3bf');
    this.between('flat22-bath-door', 'z', WW, TO_BATH, ['kitchen', 'bath'], -1, '#d9d3bf');
    this.study(); this.kitchen(); this.bedroom(); this.wet();
    this.look('east', X1, Z0, Z1); this.look('south', Z1, X0, X1); this.look('north', Z0, X2, X1);
    this.settled([X2, Z0, X1, Z1]);
  }

  /** Where people sat and waited, and where the doctor wrote everything down. */
  private study(): void {
    const { b } = this, walnut = wood(WALNUT);
    this.track('south', Z1, X0 + 0.1, X1 - 0.1); this.track('east', X1, LIVE + 0.1, Z1 - 0.1);
    this.curtain('south', Z1, X0 + 0.12, X0 + 0.62, '#8e9a86'); this.curtain('east', X1, LIVE + 0.12, LIVE + 1.0, '#8e9a86');
    b.box('carpet', '#5b6b5e', [-16.25, 0.001, -60.4], [-15.0, 0.012, -56.7], NO); b.box('carpet', '#8d8f6c', [-16.15, 0.012, -60.3], [-15.1, 0.0135, -56.8], NO); b.box('carpet', '#53645b', [-16.1, 0.0135, -60.25], [-15.15, 0.015, -56.85], NO);
    // The desk at the south window.
    const d = this.frame(-15.72, Z1 - 0.06, 'north');
    d.box(walnut, [0, 0.715, 0], [1.62, 0.748, 0.68], { round: 0.005 }); d.carcass(walnut, [1.08, 0.06], [1.6, 0.715], 0.62); d.box(walnut, [0.02, 0, 0.03], [0.06, 0.715, 0.64]); d.box(walnut, [0.06, 0.35, 0.03], [1.08, 0.715, 0.05]);
    d.solid([0, 0, 0], [1.62, 0.75, 0.68]);
    [0.08, 0.29, 0.5].forEach((y, i) => { const slide = d.drawer(`flat22-desk-${i + 1}`, walnut, wood('#cdb994'), [1.1, y], [1.58, y + 0.2], 0.62, { handle: { material: 'metal', colour: '#9a8250' } }); this.storage(slide, 3, 2, [d.shelf([1.14, y + 0.036, 0.09], [1.54, 0.56], 0.13, slide.part)]); });
    this.paper('flat22-log', 'letter', 'weissLog', [-15.1, 0.751, Z1 - 0.42], [-Math.PI / 2, 0, 3.0], 0.2, 0.28, '#ece5d1');
    // A lamp with a green shade, a stack of files, a stethoscope thrown down.
    b.tube('metal', '#9a8250', [-14.55, 0.76, Z1 - 0.3], 0.022, 0.075, 0.085, NO); b.tube('metal', '#9a8250', [-14.55, 0.9, Z1 - 0.3], 0.28, 0.008, 0.008, NO); b.shape('gloss', '#2c5a43', new THREE.CylinderGeometry(0.06, 0.06, 0.24, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), [-14.55, 1.03, Z1 - 0.32], [-0.2, 0, 0]);
    for (let i = 0; i < 7; i++) b.box('cloth', ['#b9a277', '#c7b48c', '#a99468'][i % 3]!, [-14.45 - (i % 2) * 0.012, 0.748 + i * 0.011, Z1 - 0.66], [-14.2 + (i % 3) * 0.01, 0.757 + i * 0.011, Z1 - 0.4], { ...NO, turn: [0, Math.sin(i * 2.3) * 0.09, 0] });
    const hose = new THREE.CatmullRomCurve3([[0, 0], [0.09, 0.04], [0.14, 0.14], [0.05, 0.2], [-0.05, 0.14], [0.02, 0.06], [0.16, 0.02], [0.25, 0.09]].map(([x, z]) => new THREE.Vector3(-15.62 + x!, 0.757, Z1 - 0.6 + z!))); b.shape('matte', '#1f2322', new THREE.TubeGeometry(hose, 48, 0.0055, 7), [0, 0, 0]); b.tube('metal', STEEL, [-15.37, 0.76, Z1 - 0.51], 0.014, 0.022, 0.022, NO);
    b.model('dining-chair', [-14.95, 0, -56.02], 0.35); b.solid([-15.17, 0, -56.25], [-14.73, 0.9, -55.8]);
    // The cabinet: white steel, and glass in the doors.
    const c = this.frame(X0, -58.62, 'east'), white = gloss(ENAMEL);
    c.carcass(white, [0, 0.1], [0.9, 1.86], 0.36, [0.5, 0.92, 1.34]); for (const u of [0.03, 0.83]) c.box(white, [u, 0, 0.03], [u + 0.04, 0.1, 0.33], NO); c.solid([0, 0, 0], [0.9, 1.86, 0.38]);
    for (const [i, u0, u1] of [[1, 0.002, 0.449], [2, 0.451, 0.898]] as const) this.storage(c.door(`flat22-cabinet-${i}`, 'medicine', white, [u0, 0.1], [u1, 1.86], 0.36, { hinge: i === 1 ? 'start' : 'end', extra: () => { c.box(gloss('#8fa6a6'), [u0 + 0.05, 0.9, 0.38], [u1 - 0.05, 1.8, 0.382], NO); c.box(matte('#a23a2e'), [u0 + 0.2, 0.56, 0.38], [u0 + 0.235, 0.7, 0.3815], NO); c.box(matte('#a23a2e'), [u0 + 0.15, 0.612, 0.38], [u0 + 0.285, 0.647, 0.3816], NO); } }), 3, 2, [1.357, 0.937, 0.517, 0.118].map((y) => c.shelf([u0 + 0.03, y, 0.03], [u1 - 0.03, 0.33], 0.36)));
    // Books up to the ceiling beside the kitchen door, and a plan of the district above the couch where nobody hangs pictures.
    const s = this.frame(X0, LIVE + 0.04, 'east');
    s.carcass(walnut, [0, 0], [1.02, 2.3], 0.28, [0.38, 0.74, 1.1, 1.46, 1.84]); s.solid([0, 0, 0], [1.02, 2.3, 0.3]);
    [0.018, 0.396, 0.756, 1.116, 1.476, 1.856].forEach((y, i) => this.books(s, 0.03 + (i === 3 ? 0.3 : 0), 0.99 - (i === 1 ? 0.25 : 0), y, 0.02, 11 + i * 7, 0.33));
    this.board([X0 + 0.006, 1.5, -59.28], Math.PI / 2, 0.94, 1.1, (g, w, h) => this.plan(g, w, h), { pixels: 768 });
    // The couch for patients below the east window, with paper from a roll.
    const [cx0, cx1, cz0, cz1] = [X1 - 0.68, X1 - 0.06, -60.05, -58.15];
    b.box('matte', '#5d4a3b', [cx0, 0.5, cz0], [cx1, 0.6, cz1], { round: 0.025 }); b.box('matte', '#5d4a3b', [cx0, 0.53, cz0 - 0.02], [cx1, 0.69, cz0 + 0.5], { round: 0.03, turn: [0.16, 0, 0] }); b.box('cloth', '#e6e3d8', [cx0 + 0.07, 0.6, cz0 + 0.52], [cx1 - 0.07, 0.604, cz1 - 0.02], NO); b.box('cloth', '#e6e3d8', [cx0 + 0.07, 0.3, cz1 + 0.004], [cx1 - 0.07, 0.6, cz1 + 0.008], NO);
    for (const x of [cx0 + 0.03, cx1 - 0.06]) for (const z of [cz0 + 0.06, cz1 - 0.1]) b.box('metal', STEEL, [x, 0, z], [x + 0.03, 0.5, z + 0.03], NO); b.box('metal', STEEL, [cx0 + 0.03, 0.44, cz0 + 0.06], [cx1 - 0.03, 0.5, cz1 - 0.06], NO); b.solid([cx0, 0, cz0], [cx1, 0.66, cz1]);
    // Letters to read from across the room, each row smaller than the one before.
    this.board([-14.58, 1.6, LIVE + 0.008], 0, 0.42, 0.72, (g, w, h) => { g.fillStyle = '#e9e5d8'; g.fillRect(0, 0, w, h); let y = h * 0.14; ['E', 'F P', 'T O Z', 'L P E D', 'P E C F D', 'E D F C Z P', 'F E L O P Z D'].forEach((row, i) => { const size = h * 0.17 * 0.74 ** i; letters(g, row, w / 2, y, size, '#1d1e1e', { fit: w * 0.86 }); y += size * 0.62 + h * 0.055; }); g.fillStyle = '#a23a2e'; g.fillRect(w * 0.12, h * 0.72, w * 0.76, 4); }, { pixels: 320 });
    // A white coat on a hook beside the front door. The other one went along.
    b.box('wood', WALNUT, [X0, 1.66, -57.62], [X0 + 0.02, 1.73, -57.32], NO); b.tube('metal', '#9a8250', [X0 + 0.035, 1.69, -57.49], 0.05, 0.006, 0.008, { ...NO, turn: [0, 0, Math.PI / 2], segments: 8 }); b.shape('cloth', '#e2dfd4', coat(1.1, 3).scale(0.8, 1, 1), [X0 + 0.012, 1.68, -57.49], [0, Math.PI / 2, 0]);
    this.luggage('flat22-bag', 'suitcase', [-14.35, 0, -57.35], 1.45, 0.8); b.solid(...b.boxOf('suitcase', [-14.35, 0, -57.35], 1.45, 0.8));
    this.lamp('living', [-15.4, -58.1], 'globe');
  }

  /** Streets as somebody draws them who walks them every day, with a pin for every house that was visited. */
  private plan(c: CanvasRenderingContext2D, w: number, h: number): void {
    c.fillStyle = '#d9d0b4'; c.fillRect(0, 0, w, h);
    const X = (x: number) => ((x + 64) / 112) * w, Y = (z: number) => ((z + 107) / 127) * h, block = (x0: number, z0: number, x1: number, z1: number, colour = '#b7aa88') => { c.fillStyle = colour; c.fillRect(X(x0), Y(z0), X(x1) - X(x0), Y(z1) - Y(z0)); c.strokeStyle = '#6f6449'; c.lineWidth = 2; c.strokeRect(X(x0), Y(z0), X(x1) - X(x0), Y(z1) - Y(z0)); };
    block(-39.4, -92.6, -28.8, -51.8, '#a9b88c'); block(-28.8, -66.8, -25.8, -54.8, '#a9b88c');
    for (const [a, b_, x, z] of [[-25.8, -66.8, -13.8, -54.8], [-28.8, -93, -13.8, -78], [14.5, -67.7, 39.6, -52.7], [14.9, -91.5, 39.6, -79.5], [-26.6, -40.8, -14.6, -28.8], [-53.5, -40.8, -41.5, -28.8], [12.1, -39, 30.1, -27], [-35.1, 0, -14.1, 15], [-61, 0, -37, 15], [-14, 0, 13, 15], [13.1, 0, 34, 15]] as const) block(a, b_, x, z);
    for (const [x0, z0, x1, z1] of [[-20, -4.4, -20, -24.4], [22, -4.4, 22, -24.4], [-12, -31, 9.6, -31], [-12, -103, 9.6, -103], [39.6, -50, 39.6, -42]] as const) { c.strokeStyle = '#a5281e'; c.lineWidth = 7; c.beginPath(); c.moveTo(X(x0), Y(z0)); c.lineTo(X(x1), Y(z1)); c.stroke(); }
    [en.four.plan.park, en.four.plan.avenue].forEach((t, i) => { c.save(); c.translate(X(i ? -1 : -34), Y(-72)); c.rotate(-Math.PI / 2); letters(c, t, 0, 0, h * 0.032, '#4d4630', { weight: 500 }); c.restore(); });
    const pin = (x: number, z: number, colour: string) => { c.fillStyle = 'rgb(0 0 0 / 0.35)'; c.beginPath(); c.arc(X(x) + 3, Y(z) + 4, 8, 0, 7); c.fill(); c.fillStyle = colour; c.beginPath(); c.arc(X(x), Y(z), 8, 0, 7); c.fill(); c.fillStyle = 'rgb(255 255 255 / 0.6)'; c.beginPath(); c.arc(X(x) - 2.5, Y(z) - 2.5, 2.4, 0, 7); c.fill(); };
    for (let i = 0; i < 46; i++) { const r = (k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1, home = [[-20, -60], [-21, -85], [22, -60], [21, -33], [-20, -35], [-47, -35], [-25, 7], [-49, 7], [0, 7], [23, 7]][Math.floor(r(1) * 10)]!; pin(home[0]! + (r(2) - 0.5) * 9, home[1]! + (r(3) - 0.5) * 9, i % 5 === 4 ? '#3c6a48' : i % 7 === 3 ? '#1e1e1e' : '#b5352a'); }
    en.four.plan.key.forEach((t, i) => { const y = Y(-22) + i * h * 0.036; c.fillStyle = ['#b5352a', '#3c6a48', '#1e1e1e'][i]!; c.beginPath(); c.arc(X(34), y, 7, 0, 7); c.fill(); letters(c, t, X(36), y, h * 0.024, '#33301f', { align: 'left', weight: 600, fit: w * 0.1 }); });
  }

  private kitchen(): void {
    const { b } = this, front = matte('#d3b96a'), top = wood('#6e5236');
    b.box('tile', '#d9d6c6', [-16.06, 0.9, KN], [X1, 1.5, KN + 0.008], NO);
    this.sink(this.frame(-16.05, KN, 'south'), front, top);
    this.cooker([-14.42, 0, KS - 0.36], Math.PI, en.four.stove);
    const u = this.frame(-16.05, KN, 'south');
    u.carcass(front, [0, 1.5], [1.46, 2.12], 0.3, [1.8]);
    this.storage(u.door('flat22-wall', 'cupboard', front, [0, 1.5], [0.73, 2.12], 0.3, { hinge: 'start' }), 5, 1, [1.818, 1.519].map((y) => u.shelf([0.03, y, 0.03], [0.7, 0.27], 0.26)));
    this.storage(u.door('flat22-wall-2', 'cupboard', front, [0.73, 1.5], [1.46, 2.12], 0.3, { hinge: 'end' }), 5, 1, [1.818, 1.519].map((y) => u.shelf([0.76, y, 0.03], [1.43, 0.27], 0.26)));
    const white = gloss('#dcdcd2'), f = this.frame(KW, KS - 0.63, 'east');
    f.carcass(white, [0, 0.05], [0.58, 1.48], 0.54, [0.4, 0.74, 1.08]); f.solid([0, 0, 0], [0.58, 1.5, 0.6]);
    this.storage(f.door('flat22-fridge', 'fridge', white, [0, 0.05], [0.58, 1.48], 0.54, { hinge: 'end', thick: 0.05, angle: BESIDE_WALL, pushes: true, round: 0.014 }), 5, 2, [0.758, 0.418, 0.07].map((y) => f.shelf([0.04, y, 0.05], [0.54, 0.46], 0.29)), 'fridge');
    // A pot in which needles were boiled, drying on a cloth.
    b.box('cloth', '#c8cdbf', [-15.3, 0.9, KN + 0.1], [-14.75, 0.905, KN + 0.48], { ...NO, round: 0.002 }); b.tube('metal', STEEL, [-15.05, 0.97, KN + 0.28], 0.13, 0.105, 0.1, { ...NO, open: true }); b.tube('metal', '#8d918e', [-15.05, 0.91, KN + 0.28], 0.006, 0.1, 0.1, NO);
    for (let i = 0; i < 4; i++) b.box('metal', '#c4c7c4', [-14.9 + i * 0.026, 0.906, KN + 0.18], [-14.892 + i * 0.026, 0.912, KN + 0.33], { ...NO, turn: [0, 0.06 * i - 0.1, 0] });
    const side: Vec3 = [-14.34, 0, -62.55]; b.model('side-table', side, Math.PI / 2, { scale: 0.95 }); b.solid(...b.boxOf('side-table', side, Math.PI / 2, 0.95)); const high = b.boxOf('side-table', side, 0, 0.95)[1][1];
    this.mug(-14.4, high, -62.62, '#c9c3ad'); this.mug(-14.24, high, -62.44, '#8aa08c');
    this.lamp('kitchen', [-15.5, -62.6], 'globe');
  }

  /** Somebody else was nursed here. A chair stands beside the bed, and not for clothes. */
  private bedroom(): void {
    const { b } = this;
    this.track('north', Z0, X2 + 0.1, X1 - 0.1); this.track('east', X1, Z0 + 0.1, BED - 0.1);
    this.curtain('north', Z0, X2 + 0.12, X2 + 0.9, '#8c5b3c'); this.curtain('east', X1, BED - 0.7, BED - 0.12, '#8c5b3c');
    this.bed([-15.52, -14.12], [BED - 2.04, BED - 0.02], 'south', WALNUT, '#dcd9ce', '#8a7d5e');
    this.fallen(-15.0, BED - 1.3, '#9c8f6c', 9, 0.3, 0.47);
    const night: Vec3 = [-15.86, 0, BED - 0.23]; b.model('nightstand', night, Math.PI, { scale: 0.85 }); b.solid(...b.boxOf('nightstand', night, Math.PI, 0.85)); const high = b.boxOf('nightstand', night, Math.PI, 0.85)[1][1];
    b.tube('gloss', '#bfc8c6', [-15.95, high + 0.05, BED - 0.25], 0.1, 0.032, 0.028, NO); this.paper('flat22-letter', 'letter', 'weiss', [-15.76, high + 0.003, BED - 0.24], [-Math.PI / 2, 0, 0.25], 0.15, 0.21, '#efe8d5');
    // A stand with a bottle that ran empty, and the hose wound around it.
    const [ix, iz] = [-15.82, BED - 0.85]; b.tube('metal', STEEL, [ix, 0.95, iz], 1.86, 0.01, 0.01, NO); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; b.shape('metal', STEEL, new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(ix, 0.05, iz), new THREE.Vector3(ix + Math.sin(a) * 0.22, 0.02, iz + Math.cos(a) * 0.22)), 1, 0.011, 7), [0, 0, 0]); } b.box('metal', STEEL, [ix - 0.1, 1.87, iz - 0.006], [ix + 0.1, 1.882, iz + 0.006], NO);
    b.tube('gloss', '#c5d0cd', [ix - 0.09, 1.72, iz], 0.18, 0.038, 0.038, NO); b.tube('matte', '#8a4a3c', [ix - 0.09, 1.61, iz], 0.035, 0.017, 0.02, NO); b.solid([ix - 0.1, 0, iz - 0.1], [ix + 0.1, 1.6, iz + 0.1]);
    b.shape('matte', '#c9c0a8', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.09, 1.6, 0], [-0.07, 1.3, 0.03], [0.03, 1.15, 0.02], [0.0, 1.05, -0.03], [-0.03, 1.12, 0.0], [0.04, 1.02, 0.03], [0.03, 0.8, 0.03]].map(([x, y, z]) => new THREE.Vector3(ix + x!, y!, iz + z!))), 40, 0.0035, 6), [0, 0, 0]);
    this.chair(-16.35, -65.55, -1.35, '#7d6a50');
    b.shape('gloss', '#d9dbd2', new THREE.LatheGeometry([[0, 0.006], [0.09, 0.004], [0.15, 0.06], [0.17, 0.1], [0.163, 0.1], [0.14, 0.062], [0.085, 0.014], [0, 0.014]].map(([a, h]) => new THREE.Vector2(a!, h!)), 30), [-16.0, 0.002, -66.15]); b.shape('cloth', '#c9c6b6', heap(0.09, 0.05, 0.07, 6), [-15.98, 0.05, -66.13]);
    this.wardrobe(this.frame(X2, BED - 1.34, 'east'), ['flat22-wardrobe-1', 'flat22-wardrobe-2'], wood(WALNUT));
    const chest: Vec3 = [-18.6, 0, Z0 + 0.32]; b.model('armchair-old', chest, 0.2, { scale: 0.9 }); b.solid(...b.boxOf('armchair-old', chest, 0.2, 0.85));
    b.box('carpet', '#6f4a36', [-18.5, 0.001, -65.9], [-16.6, 0.013, -64.9], { ...NO, round: 0.005 });
    this.lamp('bedroom', [-17.1, -65.3], 'drum');
  }

  private wet(): void {
    this.tiled([X2, WE], [KN, KS], '#6f7f78', '#d3d8cc', 1.6, [{ side: 'e', at: TO_BATH }]);
    this.bathroom([X2, WE], [KN, KS], X2 + 0.3, -63.62, matte('#d9d6c8'), 0.12);
    // Towels, washed and folded for the next one who needed them.
    const { b } = this; for (let i = 0; i < 4; i++) b.box('cloth', ['#d8d5c6', '#b6c2b4', '#d0cbb8', '#a9b7b9'][i]!, [X2 + 0.02, 0.57 + i * 0.045, -61.9], [X2 + 0.34, 0.612 + i * 0.045, -61.6], { ...NO, round: 0.014 });
    b.model('medical-box', [X2 + 0.28, 0, -62.55], 1.5); b.solid(...b.boxOf('medical-box', [X2 + 0.28, 0, -62.55], 1.5));
    this.lamp('bath', [(X2 + WE) / 2, -62.5], 'globe');
  }
}

