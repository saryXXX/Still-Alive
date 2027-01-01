import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import type { Colour } from '../apartment/Builder';
import { Hinge, Slide } from '../apartment/interactables';
import { DOOR_TOP, matte, type Opening, wood } from '../apartment/Site';
import { drape } from '../apartment/shapes';
import type { ModelName } from '../apartment/models';
import { Flat17, PAPERS, type Room } from './Flat17';
import { SEVENTEEN, WINDOW_HIGH, windowOf } from './layout';
import { letters, type PlaceParts } from './Place';

const { b: P, flatDoors } = SEVENTEEN, [X0, X1] = P.x, [, Z1] = P.z, [WA, WB] = P.walls, B = P.bath, [BAY0, BAY1] = P.bay, DEEP = P.deep + 0.05, HIGH = SEVENTEEN.high;
/** Faces of the inner walls: living room and kitchen, kitchen and bedroom, kitchen and bath. */
const LIVE = WA - 0.05, K0 = WA + 0.05, K1 = WB - 0.05, BED = WB + 0.05, KS = B - 0.05, BN = B + 0.05;
const TO_KITCHEN = [2.7, 3.55] as const, TO_BEDROOM = [2.7, 3.55] as const, TO_BATH = [4.55, 5.35] as const;
const GREEN = '#5c6a55', ROSE = '#c4a594', CREAM = '#c9c3a4', TILED = '#b9c4b4', PANEL = '#5f4128', DADO = 0.79;
const NO = { touch: false } as const, OAK = '#6e4a2f';
const door = ([from, to]: readonly [number, number]): Opening => ({ from, to, y0: 0, y1: DOOR_TOP });

/** 2B. A. Novak lived here for fifty years, stayed when everybody left, and then went across the road. */
export class Flat2B extends Flat17 {
  protected readonly bulbs: readonly Room[] = ['kitchen', 'living', 'bedroom', 'bath'];

  constructor(parts: PlaceParts) {
    super(parts, 'flat2b', P.floor, P.x, [P.deep, Z1]);
    const [wk, wl, wb] = [5, 4, 6].map(windowOf) as [readonly [number, number], readonly [number, number], readonly [number, number]], bay: Opening = { from: BAY0, to: BAY1, y0: 0, y1: 2.42 };
    this.floorOf('oldBoards', '#c9ab8d', P.x, [0, Z1]);
    this.wall('x', -0.2, 0, X0 - 0.07, WA, [GREEN, GREEN], [bay]); this.wall('x', -0.2, 0, WA, WB, [null, CREAM], [this.window(wk)]); this.wall('x', -0.2, 0, WB, X1 + 0.15, [null, ROSE], [this.window(wb)]);
    this.wall('z', X0 - 0.07, X0, 0, Z1, [null, GREEN], [door(flatDoors)]); this.wall('z', X1, X1 + 0.15, 0, Z1, [ROSE, null]);
    this.wall('x', Z1, Z1 + 0.1, X0 - 0.07, WA, [GREEN, null]); this.wall('x', Z1, Z1 + 0.1, WA, WB, [TILED, null]); this.wall('x', Z1, Z1 + 0.1, WB, X1 + 0.15, [ROSE, null]);
    this.wall('z', LIVE, K0, 0, B, [GREEN, CREAM], [door(TO_KITCHEN)]); this.wall('z', LIVE, K0, B, Z1, [GREEN, TILED], [door(TO_BATH)]);
    this.wall('z', K1, BED, 0, B, [CREAM, ROSE], [door(TO_BEDROOM)]); this.wall('z', K1, BED, B, Z1, [TILED, ROSE]);
    this.wall('x', KS, BN, K0, K1, [CREAM, TILED]);
    this.bay(wl);
    for (const x of [wk, wb]) this.pane(x, WINDOW_HIGH);
    const { damask, stripes } = PAPERS;
    this.papered('damask', damask, 'x', 0, 1, X0, LIVE, [bay], DADO); this.papered('damask', damask, 'x', Z1, -1, X0, LIVE, [], DADO);
    this.papered('damask', damask, 'z', X0, 1, 0, Z1, [door(flatDoors)], DADO); this.papered('damask', damask, 'z', LIVE, -1, 0, Z1, [door(TO_KITCHEN), door(TO_BATH)], DADO);
    this.papered('stripes', stripes, 'x', 0, 1, BED, X1, [this.window(wb)]); this.papered('stripes', stripes, 'x', Z1, -1, BED, X1);
    this.papered('stripes', stripes, 'z', BED, 1, 0, Z1, [door(TO_BEDROOM)]); this.papered('stripes', stripes, 'z', X1, -1, 0, Z1);
    this.panels();
    this.between('flat2b-kitchen-door', 'z', WA, TO_KITCHEN, ['living', 'kitchen'], 1, '#b8ab8c');
    this.between('flat2b-bath-door', 'z', WA, TO_BATH, ['living', 'bath'], 1, '#b8ab8c');
    this.between('flat2b-bedroom-door', 'z', WB, TO_BEDROOM, ['kitchen', 'bedroom'], -1, '#b8ab8c');
    this.living(wl); this.kitchen(wk); this.bedroom(wb); this.wet();
    this.done([X0, P.deep, X1, Z1], [{ x: wk }, { x: wl, z: DEEP }, { x: wb }]);
  }

  /** The window that hangs over the pavement. */
  private bay(w: readonly [number, number]): void {
    const { b } = this, [w0, w1] = WINDOW_HIGH, out = DEEP - 0.2, green = '#66745e';
    b.box('oldBoards', '#c9ab8d', [BAY0, -0.12, DEEP], [BAY1, 0, 0], { grain: 0 }); b.solid([BAY0 - 0.1, -0.3, out], [BAY1 + 0.1, 0, 0]);
    b.box('wall', '#d3cdbe', [BAY0 - 0.1, 2.42, out], [BAY1 + 0.1, 2.55, -0.19], NO);
    const face = (x0: number, x1: number, y0: number, y1: number) => { if (x1 > x0) b.box('wall', green, [x0, y0, out], [x1, y1, DEEP]); };
    face(BAY0, w[0], 0, 2.42); face(w[1], BAY1, 0, 2.42); face(w[0], w[1], 0, w0); face(w[0], w[1], w1, 2.42);
    for (const [x0, x1] of [[BAY0 - 0.1, BAY0], [BAY1, BAY1 + 0.1]] as const) { b.box('wall', green, [x0, 0, out], [x1, 2.42, 0]); b.solid([x0, 0, out], [x1, HIGH, 0]); }
    // The thick front wall is lined with the same wood.
    for (const [x0, x1] of [[BAY0, BAY0 + 0.02], [BAY1 - 0.02, BAY1]] as const) b.box('wood', PANEL, [x0, 0, -0.215], [x1, 2.42, 0.02], NO);
    b.box('wood', PANEL, [BAY0, 2.4, -0.215], [BAY1, 2.42, 0.02], { ...NO, grain: 0 });
    b.solid([BAY0, 0, out], [BAY1, HIGH, DEEP]);
    this.pane(w, WINDOW_HIGH, DEEP);
    // Boards below the window, and a broad sill where things could stand.
    b.box('wood', PANEL, [BAY0, 0, DEEP], [BAY1, w0 - 0.03, DEEP + 0.018], NO);
    for (let i = 0; i < 4; i++) { const n = (BAY1 - BAY0) / 4, x = BAY0 + i * n; b.box('wood', '#6b4a2e', [x + 0.08, 0.17, DEEP + 0.018], [x + n - 0.08, w0 - 0.13, DEEP + 0.028], { ...NO, round: 0.006 }); }
    for (const [x0, x1] of [[BAY0, BAY0 + 0.018], [BAY1 - 0.018, BAY1]] as const) b.box('wood', PANEL, [x0, 0, DEEP], [x1, w0 - 0.03, 0], NO);
    b.box('wood', '#7a5535', [BAY0, w0 - 0.03, DEEP - 0.14], [BAY1, w0 + 0.004, DEEP + 0.17], { round: 0.008, grain: 0 });
  }

  /** Dark wood along the lower walls of the living room. */
  private panels(): void {
    const { b } = this;
    const run = (along: 'x' | 'z', at: number, side: 1 | -1, from: number, to: number) => {
      const box = (a: number, y0: number, d0: number, c: number, y1: number, d1: number, colour: Colour, round = 0) => { const p = Math.min(at + side * d0, at + side * d1), q = Math.max(at + side * d0, at + side * d1); if (along === 'x') b.box('wood', colour, [a, y0, p], [c, y1, q], { ...NO, round }); else b.box('wood', colour, [p, y0, a], [q, y1, c], { ...NO, round }); };
      box(from, 0, 0, to, DADO, 0.014, PANEL); box(from, 0, 0.014, to, 0.12, 0.026, PANEL); box(from, DADO - 0.015, 0, to, DADO + 0.02, 0.036, '#6b4a2e', 0.008);
      const n = Math.max(1, Math.round((to - from) / 0.5)), w = (to - from) / n;
      for (let i = 0; i < n; i++) if (w > 0.2) box(from + i * w + 0.05, 0.19, 0.014, from + (i + 1) * w - 0.05, DADO - 0.09, 0.023, '#6b4a2e', 0.006);
    };
    run('z', X0, 1, 0, flatDoors[0] - 0.066); run('z', X0, 1, flatDoors[1] + 0.066, Z1); run('x', Z1, -1, X0, LIVE);
    run('z', LIVE, -1, 0, TO_KITCHEN[0] - 0.066); run('z', LIVE, -1, TO_KITCHEN[1] + 0.066, TO_BATH[0] - 0.066); run('z', LIVE, -1, TO_BATH[1] + 0.066, Z1);
    run('x', 0, 1, X0, BAY0 - 0.066); run('x', 0, 1, BAY1 + 0.066, LIVE);
  }

  private living(w: readonly [number, number]): void {
    const { b } = this;
    this.drapes(w, '#6b2f2c', 0.08, DEEP + 0.1, 0.12);
    // The armchair in the window, turned to the houses across the road.
    const seat: Vec3 = [-21.95, 0, 0.14];
    b.model('armchair-old', seat, Math.PI + 0.22); b.solid([-22.4, 0, -0.26], [-21.5, 1.0, 0.54]);
    b.box('wool', '#7d5a3c', [-22.29, 0.455, -0.1], [-21.63, 0.475, 0.3], { ...NO, round: 0.009, turn: [0, 0.22, 0] });
    const side: Vec3 = [-20.72, 0, -0.42], top = b.boxOf('nightstand', side, 0, 0.92)[1][1];
    b.model('nightstand', side, 0, { scale: 0.92 }); b.solid(...b.boxOf('nightstand', side, 0, 0.92));
    this.paper('flat2b-diary', 'letter', 'novak', [-20.76, top + 0.012, -0.36], [-Math.PI / 2, 0, 0.18], 0.16, 0.22, '#e6dcc0');
    b.box('matte', '#4c2a26', [-20.86, top, -0.48], [-20.66, top + 0.01, -0.23], { ...NO, round: 0.004, turn: [0, 0.18, 0] });
    b.tube('gloss', '#2c3e55', [-20.62, top + 0.016, -0.36], 0.14, 0.004, 0.004, { ...NO, turn: [Math.PI / 2, 0, 0.3], segments: 8 });
    this.mug(-20.62, top, -0.53, '#b9a27c');
    // Glasses folded on the sill, where they were taken off.
    const sill = WINDOW_HIGH[0] + 0.004;
    for (const s of [-1, 1]) b.shape('metal', '#8d7746', new THREE.TorusGeometry(0.021, 0.0016, 6, 20), [-21.05 + s * 0.028, sill + 0.004, DEEP + 0.06], [Math.PI / 2, 0, 0]);
    b.box('metal', '#8d7746', [-21.06, sill + 0.003, DEEP + 0.058], [-21.04, sill + 0.005, DEEP + 0.061], NO);
    b.model('plant-small', [-22.68, sill, DEEP + 0.09], 0.9, { scale: 0.5 });
    // Carpet, round table for one.
    b.box('carpet', '#5b2b2a', [-22.35, 0.001, 1.35], [-20.35, 0.011, 4.2], NO); b.box('carpet', '#a98a55', [-22.25, 0.011, 1.45], [-20.45, 0.0125, 4.1], NO); b.box('carpet', '#3d3a4c', [-22.17, 0.0125, 1.53], [-20.53, 0.014, 4.02], NO); b.box('carpet', '#6a3231', [-21.95, 0.014, 1.8], [-20.75, 0.0155, 3.75], NO);
    const table: Vec3 = [-21.3, 0.0155, 2.15], high = b.boxOf('round-table', table, 0, 0.75)[1][1];
    b.model('round-table', table, 0.2, { scale: 0.75 }); b.solid([-21.75, 0, 1.7], [-20.85, high, 2.6]);
    b.shape('cloth', '#cfc6ae', new THREE.CircleGeometry(0.33, 40), [-21.3, high + 0.003, 2.15], [-Math.PI / 2, 0, 0]);
    const plate = (x: number, y: number, z: number, r: number, colour: Colour) => b.shape('gloss', colour, new THREE.LatheGeometry([[0, 0.004], [r * 0.62, 0.004], [r, 0.018], [r * 0.98, 0.021], [r * 0.6, 0.009], [0, 0.008]].map(([a, h]) => new THREE.Vector2(a!, h!)), 30), [x, y, z]);
    plate(-21.24, high + 0.003, 2.36, 0.12, '#ddd6c2'); plate(-21.24, high + 0.011, 2.36, 0.085, '#cfd3c6');
    for (const [x, l] of [[-21.41, 0.17], [-21.07, 0.19], [-21.045, 0.18]] as const) b.box('metal', '#b9b8b0', [x - 0.007, high + 0.004, 2.36 - l / 2], [x + 0.007, high + 0.008, 2.36 + l / 2], { ...NO, round: 0.002 });
    b.box('cloth', '#8c3f38', [-21.52, high + 0.004, 2.27], [-21.44, high + 0.012, 2.43], { ...NO, round: 0.003 });
    b.tube('metal', '#a3874a', [-21.35, high + 0.012, 2.02], 0.018, 0.035, 0.045, NO); b.tube('cloth', '#ddd2b6', [-21.35, high + 0.05, 2.02], 0.06, 0.011, 0.011, { ...NO, segments: 14 });
    b.model('dining-chair', [-21.25, 0.0155, 2.92], Math.PI - 0.12); b.solid([-21.46, 0, 2.68], [-21.03, 0.95, 3.16]); b.model('dining-chair', [LIVE - 0.32, 0, 0.45], -Math.PI / 2); b.solid([LIVE - 0.6, 0, 0.22], [LIVE - 0.04, 0.95, 0.68]);
    this.cabinet();
    // The old television on its little table, dark for good.
    const stand: Vec3 = [LIVE - 0.27, 0, 1.75], t = b.boxOf('side-table', stand, -Math.PI / 2, 1)[1][1];
    b.model('side-table', stand, -Math.PI / 2); b.solid(...b.boxOf('side-table', stand, -Math.PI / 2)); b.model('television', [stand[0], t, stand[2]], -Math.PI / 2, { scale: 0.92 });
    // Photographs of one long life.
    const face = (c: CanvasRenderingContext2D, x: number, y: number, r: number, coat: string, hair: string) => { c.fillStyle = coat; c.beginPath(); c.ellipse(x, y + r * 2.5, r * 1.9, r * 1.7, 0, Math.PI, 0); c.fill(); c.fillStyle = '#b89d7a'; c.fillRect(x - r * 0.3, y + r * 0.6, r * 0.6, r * 0.6); c.beginPath(); c.ellipse(x, y, r * 0.8, r, 0, 0, 7); c.fill(); c.fillStyle = hair; c.beginPath(); c.ellipse(x, y - r * 0.35, r * 0.88, r * 0.8, 0, Math.PI, 0); c.fill(); };
    const old = (two: boolean, seed: number) => (c: CanvasRenderingContext2D, wide: number, h: number) => {
      const g = c.createRadialGradient(wide / 2, h * 0.45, 10, wide / 2, h / 2, h * 0.8); g.addColorStop(0, '#c9b48e'); g.addColorStop(1, '#6b553a'); c.fillStyle = g; c.fillRect(0, 0, wide, h);
      c.filter = 'blur(1.6px)'; if (two) { face(c, wide * 0.36, h * 0.42, h * 0.13, '#3b2f22', '#2c2118'); face(c, wide * 0.64, h * 0.46, h * 0.12, '#d6c7a6', '#4a3522'); } else face(c, wide * 0.5, h * 0.42, h * 0.16, seed % 2 ? '#4a3b2a' : '#cdbd9b', seed % 2 ? '#2a2017' : '#8f7c60'); c.filter = 'none';
      c.strokeStyle = '#dccba6'; c.lineWidth = h * 0.05; c.strokeRect(0, 0, wide, h);
    };
    this.print([X0, 1.6, 5.35], 'east', 0.36, 0.28, '#4b3020', old(true, 1)); this.print([X0, 1.72, 4.93], 'east', 0.17, 0.22, '#7c5a34', old(false, 2)); this.print([X0, 1.42, 4.92], 'east', 0.2, 0.15, '#4b3020', old(true, 3));
    this.print([LIVE, 1.62, 1.6], 'west', 0.62, 0.44, '#8a6a34', (c, wide, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8d9c98'); g.addColorStop(0.5, '#c5b48c'); g.addColorStop(0.52, '#6d7a5a'); g.addColorStop(1, '#3f4a33'); c.fillStyle = g; c.fillRect(0, 0, wide, h); for (let i = 0; i < 26; i++) { const x = ((i * 97) % 100) / 100 * wide, s = h * (0.05 + (i % 5) * 0.018); c.fillStyle = ['#39442e', '#4a5638', '#2f3a2a'][i % 3]!; c.beginPath(); c.ellipse(x, h * 0.53 + s * 0.2, s, s * 1.5, 0, 0, 7); c.fill(); } c.fillStyle = '#a8402f'; c.fillRect(wide * 0.6, h * 0.5, wide * 0.1, h * 0.08); c.fillStyle = '#d7cdb2'; c.fillRect(wide * 0.61, h * 0.53, wide * 0.08, h * 0.06); });
    // Days counted in pencil beside the window: a stroke for each, a line through every seventh.
    this.board([BAY1 + 0.36, 1.42, 0.006], 0, 0.42, 0.3, (c, wide, h) => { c.clearRect(0, 0, wide, h); c.strokeStyle = 'rgb(222 214 190 / 0.82)'; c.lineWidth = 3; c.lineCap = 'round'; for (let i = 0; i < 17; i++) { const r = Math.floor(i / 7), k = i % 7, x = wide * (0.07 + k * 0.05), y = h * (0.12 + r * 0.3); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(i * 5) * 3, y + h * 0.2); c.stroke(); if (k === 6) { c.beginPath(); c.moveTo(wide * 0.04, y + h * 0.15); c.lineTo(wide * 0.42, y + h * 0.05); c.stroke(); } } }, { clear: true });
    this.lamp('living', [-21.3, 2.4], 'drum');
  }

  /** The good cabinet. Its lower doors open. */
  private cabinet(): void {
    const { b, name } = this, x = X0 + 0.31, z = 3.62, turn = Math.PI / 2, at: Vec3 = [x, 0, z];
    b.model('cabinet-body', at, turn); b.solid(...b.boxOf('cabinet-body', at, turn));
    for (const [i, side] of [1, -1].entries()) {
      // The one on the left hangs on its left side.
      const f = this.frame(0, 0, 'east'), pivot: Vec3 = [x + 0.344, 0.143, z + side * 0.885], model = side > 0 ? 'cabinet-door-left' : 'cabinet-door-right';
      const [low, high] = b.boxOf(model, at, turn);
      const thing = f.mover([pivot[2], pivot[1], pivot[0]], () => { b.model(model, at, turn, NO); b.touch(low, high); }, (part) => new Hinge(`${name}-cabinet-${i + 1}`, 'cupboard', { part, origin: b.origin, leaf: [0, -side * 0.387], angle: -side * 1.7 }));
      const c0 = z + side * 0.69 - 0.18, w0 = x - 0.2;
      this.storage(thing, 4, 2, [f.shelf([c0, 0.165, w0], [c0 + 0.36, w0 + 0.44], 0.3), f.shelf([c0, 0.49, w0], [c0 + 0.36, w0 + 0.44], 0.3)]);
    }
  }

  private kitchen(w: readonly [number, number]): void {
    const { b, name } = this, front = matte('#a9ab8d');
    b.box('tile', '#c3c9b4', [K0, 0.9, 0.05], [K0 + 0.008, 1.5, 1.6], NO);
    this.sink(this.frame(K0, 0.05, 'east'), front, { material: 'slate', colour: '#b9b2a4' });
    this.cooker([K0 + 0.36, 0, 1.92], Math.PI / 2);
    // Curtains for half the window, as in every kitchen of this street.
    b.tube('metal', '#8d7a4c', [(w[0] + w[1]) / 2, 1.52, -0.03], w[1] - w[0] + 0.02, 0.006, 0.006, { ...NO, turn: [0, 0, Math.PI / 2], segments: 8 });
    const lace = new THREE.PlaneGeometry(w[1] - w[0] - 0.02, 0.62, 50, 3), p = lace.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 74) * 0.013); lace.computeVertexNormals(); b.shape('cloth', '#d8d2bd', lace, [(w[0] + w[1]) / 2, 1.2, -0.03]);
    // An open larder: boards along the east wall, and rows of tins, washed and stacked, every one of them empty.
    const s = this.frame(K1, 0.06, 'west'), long = 1.62, pale = wood('#a08460'), levels = [0.12, 0.5, 0.9, 1.32, 1.72];
    for (const u of [0, long - 0.022]) s.box(pale, [u, 0, 0], [u + 0.022, 2.0, 0.32], { grain: 1 });
    for (const y of levels) s.box(pale, [0.022, y - 0.02, 0], [long - 0.022, y, 0.32], { grain: 0 });
    s.solid([0, 0, 0], [long, 2.0, 0.33]);
    this.shelving(`${name}-pantry`, 'shelf', s.at(long / 2, 0.7, 0.1), 6, 2, [s.shelf([0.05, 0.9, 0.03], [long - 0.05, 0.3], 0.38), s.shelf([0.05, 0.5, 0.03], [long - 0.05, 0.3], 0.36)]);
    let n = 0;
    for (const [y, rows] of [[1.72, 1], [1.32, 2]] as const) for (let k = 0; k < rows; k++) for (let i = 0; i < 17; i++) for (const d of [0.09, 0.22]) {
      n++;
      if ((n * 7) % 23 === 3 && k === rows - 1) continue;
      const at = s.at(0.09 + i * 0.09 + Math.sin(n * 3.7) * 0.004, y + 0.055 + k * 0.111, d + Math.cos(n * 2.1) * 0.005);
      b.tube('metal', ['#a5a49c', '#9a9991', '#b0aea4'][n % 3]!, at, 0.11, 0.036, 0.036, { ...NO, segments: 14, open: true });
    }
    // Lids in a jar, and string wound on a stick. Nothing was thrown away here.
    b.tube('glass', '#b9ccc8', s.at(0.22, 0.2, 0.16), 0.16, 0.055, 0.055, { ...NO, segments: 18 }); for (let i = 0; i < 9; i++) b.tube('metal', '#a5a49c', s.at(0.22 + Math.sin(i * 2) * 0.012, 0.13 + i * 0.013, 0.16), 0.002, 0.037, 0.037, { ...NO, turn: [Math.sin(i) * 0.2, 0, Math.cos(i * 3) * 0.2], segments: 14 });
    this.luggage(`${name}-crate`, 'crate', [K1 - 0.36, 0, 2.05], Math.PI / 2, 0.8); b.solid(...b.boxOf('crate', [K1 - 0.36, 0, 2.05], Math.PI / 2, 0.8));
    // One plate, one glass and one spoon beside the sink.
    b.box('wood', '#8f714c', [K0 + 0.12, 0.9, 1.02], [K0 + 0.44, 0.912, 1.44], { ...NO, round: 0.004 }); b.shape('gloss', '#d9d3c0', new THREE.CylinderGeometry(0.115, 0.07, 0.014, 30), [K0 + 0.26, 0.92, 1.18]); b.tube('glass', '#c7d6d2', [K0 + 0.27, 0.962, 1.37], 0.1, 0.032, 0.027, { ...NO, open: true, segments: 18 });
    b.box('cloth', '#b7a36f', [K0 + 0.535, 0.55, 0.92], [K0 + 0.55, 0.86, 1.18], { ...NO, round: 0.005 });
    // A calendar whose days are crossed out, up to one Wednesday.
    this.board([K0 + 0.004, 1.62, 2.4], Math.PI / 2, 0.24, 0.34, (c, wide, h) => { c.fillStyle = '#ddd5bf'; c.fillRect(0, 0, wide, h); c.fillStyle = '#6e8a77'; c.fillRect(0, 0, wide, h * 0.42); c.fillStyle = '#c8b474'; c.beginPath(); c.arc(wide * 0.7, h * 0.14, h * 0.05, 0, 7); c.fill(); c.fillStyle = '#4d6451'; c.beginPath(); c.moveTo(0, h * 0.42); c.lineTo(wide * 0.3, h * 0.18); c.lineTo(wide * 0.6, h * 0.42); c.moveTo(wide * 0.4, h * 0.42); c.lineTo(wide * 0.75, h * 0.24); c.lineTo(wide, h * 0.42); c.fill(); for (let i = 0; i < 35; i++) { const x = wide * (0.09 + (i % 7) * 0.137), y = h * (0.51 + Math.floor(i / 7) * 0.095); letters(c, String((i % 31) + 1), x, y, h * 0.045, '#3a352c'); if (i < 17) { c.strokeStyle = '#8c2f24'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x - 9, y - 9); c.lineTo(x + 9, y + 9); c.stroke(); } } }, { pixels: 256 });
    this.lamp('kitchen', [-18.2, 1.9], 'globe');
  }

  private bedroom(w: readonly [number, number]): void {
    const { b, name } = this;
    this.drapes(w, '#8b7b5a', 0.72);
    // Made as neatly as every morning.
    this.bed([X1 - 1.0, X1 - 0.03], [0.62, 2.66], 'north', '#5f3f28', '#d3ccb9', '#5e6b5a');
    b.box('cloth', '#d3ccb9', [X1 - 0.985, 0.5, 1.24], [X1 - 0.045, 0.512, 1.5], { ...NO, round: 0.006 });
    for (const z of [1.75, 2.05, 2.35]) b.box('wool', '#8b9079', [X1 - 0.992, 0.38, z], [X1 - 0.038, 0.507, z + 0.05], { ...NO, round: 0.006 });
    b.box('carpet', '#6d5a48', [X1 - 1.62, 0.001, 1.05], [X1 - 1.08, 0.014, 2.25], { ...NO, round: 0.005 });
    for (const [z, t] of [[1.5, 0.05], [1.64, -0.04]] as const) { b.box('wool', '#6a4638', [X1 - 1.42, 0.014, z - 0.045], [X1 - 1.16, 0.03, z + 0.045], { ...NO, round: 0.007, turn: [0, t, 0] }); b.box('wool', '#7a5242', [X1 - 1.29, 0.026, z - 0.047], [X1 - 1.15, 0.075, z + 0.047], { ...NO, round: 0.022, turn: [0, t, 0] }); }
    // The bureau with its four drawers against the south wall.
    const at: Vec3 = [-15.35, 0, Z1 - 0.27], turn = Math.PI, f = this.frame(0, Z1 - 0.27, 'north');
    b.model('bureau-body', at, turn); b.solid(...b.boxOf('bureau-body', at, turn));
    [[0.954, 0.149], [0.779, 0.149], [0.6045, 0.1485], [0.4296, 0.1484]].forEach(([y, h], i) => {
      const model = `bureau-drawer-${i + 1}` as ModelName, [low, high] = b.boxOf(model, at, turn), owner: { thing?: Slide } = {};
      const part = b.part([at[0], y!, at[2]], owner, () => { b.model(model, at, turn, NO); b.touch(low, high); });
      const slide = this.add(new Slide(`${name}-bureau-${i + 1}`, 'drawer', part, b.origin, [0, 0, -0.27]));
      owner.thing = slide;
      this.storage(slide, 5, 2, [f.shelf([at[0] - 0.46, y! + 0.016, -0.15], [at[0] + 0.46, 0.17], h! - 0.03, slide.part)]);
    });
    this.wardrobe(this.frame(BED, 4.45, 'east'), [`${name}-wardrobe`], wood(OAK), 0.8);
    this.print([X1, 1.65, 1.6], 'west', 0.3, 0.4, '#4b3020', (c, wide, h) => { c.fillStyle = '#d9ceb2'; c.fillRect(0, 0, wide, h); c.lineWidth = 3; for (let i = 0; i < 7; i++) { const x = wide * (0.3 + (i % 3) * 0.2), y = h * (0.25 + (i % 4) * 0.09); c.strokeStyle = '#5f7050'; c.beginPath(); c.moveTo(wide * 0.5, h * 0.88); c.quadraticCurveTo(wide * 0.5, h * 0.6, x, y); c.stroke(); c.fillStyle = ['#8a7aa3', '#b07a86', '#8193b0'][i % 3]!; for (let k = 0; k < 6; k++) { const a = k * 1.05; c.beginPath(); c.arc(x + Math.cos(a) * 13, y + Math.sin(a) * 13, 9, 0, 7); c.fill(); } c.fillStyle = '#d5b55c'; c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); } });
    this.lamp('bedroom', [-15.7, 3.3], 'drum');
  }

  private wet(): void {
    const { b } = this;
    this.tiled([K0, K1], [BN, Z1], '#7f8a80', '#aebcae', 1.35, [{ side: 'w', at: TO_BATH }]);
    this.bathroom([K0, K1], [BN, Z1], K0 + 1.12, 4.95, wood('#7c5a3c'), 0.38);
    // Filled to the rim when the notice came, and buckets beside it.
    for (const [x, z, colour] of [[K0 + 2.12, 5.62, '#8b9aa0'], [K0 + 2.35, 5.85, '#a2553f']] as const) { b.tube('gloss', colour, [x, 0.13, z], 0.26, 0.13, 0.1, { ...NO, open: true, segments: 24 }); b.tube('gloss', colour, [x, 0.01, z], 0.015, 0.1, 0.1, { ...NO, segments: 24 }); b.shape('metal', '#8f8f89', new THREE.TorusGeometry(0.13, 0.003, 6, 24, Math.PI), [x, 0.255, z], [1.25, 0.4, 0]); }
    b.solid([K0 + 1.98, 0, 5.48], [K1, 0.27, Z1]);
    b.shape('wool', '#b8a582', drape([[-0.05, 0.78], [-0.046, 1.0], [-0.042, 1.28], [-0.03, 1.32], [-0.012, 1.28], [-0.01, 0.95]], 0.36, 0.009, 4), [K1, 0, 4.42]); b.tube('metal', '#b9b8b0', [K1 - 0.03, 1.31, 4.42], 0.48, 0.007, 0.007, { ...NO, turn: [Math.PI / 2, 0, 0], segments: 8 });
    this.lamp('bath', [-18.2, 4.9], 'globe');

  }
}
