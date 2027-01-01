import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import { BESIDE_WALL } from '../apartment/Frame';
import { Hinge } from '../apartment/interactables';
import { garment, heap, sleeve } from '../apartment/shapes';
import { DOOR_TOP, gloss, matte, type Opening, wood } from '../apartment/Site';
import { Flat17, PAPERS, type Room } from './Flat17';
import { SEVENTEEN, windowOf } from './layout';
import { letters, type PlaceParts } from './Place';

const { a: A, flatDoors } = SEVENTEEN, [X0, X1] = A.x, [, Z1] = A.z, [WA, WB] = A.walls, B = A.bath;
/** Faces of the inner walls: bedroom and living room, living room and kitchen, kitchen and bath. */
const BED = WA - 0.05, LIVE0 = WA + 0.05, LIVE1 = WB - 0.05, KIT = WB + 0.05, KS = B - 0.05, BN = B + 0.05;
const TO_BED = [4.6, 5.45] as const, TO_LIVE = [2.9, 3.75] as const, TO_BATH = [-27.55, -26.75] as const;
const SHOWN = { kitchen: '#c3bd9d', bath: '#c5cbc3' };
const NO = { touch: false } as const, PINE = '#c19a69';
const door = ([from, to]: readonly [number, number]): Opening => ({ from, to, y0: 0, y1: DOOR_TOP });

/** 1A. Two parents and two children had one evening to pack. */
export class Flat1A extends Flat17 {
  protected readonly bulbs: readonly Room[] = ['kitchen', 'living', 'bedroom', 'bath'];

  constructor(parts: PlaceParts) {
    super(parts, 'flat1a', A.floor, A.x, A.z);
    const wins = [2, 1, 0].map(windowOf) as [readonly [number, number], readonly [number, number], readonly [number, number]], [wk, wl, wb] = wins;
    this.floorOf('parquet', '#d9c6ae', A.x, A.z);
    // Outer walls. The one towards the stairs has the front door in it.
    this.wall('x', -0.2, 0, X0 - 0.1, WA, [null, '#a3b5b6'], [this.window(wb)]); this.wall('x', -0.2, 0, WA, WB, [null, '#cdbb8e'], [this.window(wl)]); this.wall('x', -0.2, 0, WB, X1 + 0.07, [null, SHOWN.kitchen], [this.window(wk)]);
    this.wall('z', X0 - 0.1, X0, 0, Z1, [null, '#a3b5b6']); this.wall('z', X1, X1 + 0.07, 0, Z1, [SHOWN.kitchen, null], [door(flatDoors)]);
    this.wall('x', Z1, Z1 + 0.1, X0 - 0.1, WA, ['#a3b5b6', null]); this.wall('x', Z1, Z1 + 0.1, WA, WB, ['#cdbb8e', null]); this.wall('x', Z1, Z1 + 0.1, WB, X1 + 0.07, [SHOWN.bath, null]);
    this.wall('z', BED, LIVE0, 0, Z1, ['#a3b5b6', '#cdbb8e'], [door(TO_BED)]);
    this.wall('z', LIVE1, KIT, 0, B, ['#cdbb8e', SHOWN.kitchen], [door(TO_LIVE)]); this.wall('z', LIVE1, KIT, B, Z1, ['#cdbb8e', SHOWN.bath]);
    this.wall('x', KS, BN, KIT, X1, [SHOWN.kitchen, SHOWN.bath], [door(TO_BATH)]);
    for (const x of wins) this.pane(x, [this.window(x).y0, this.window(x).y1]);
    const { sprigs, boats } = PAPERS;
    this.papered('sprigs', sprigs, 'x', 0, 1, LIVE0, LIVE1, [this.window(wl)]); this.papered('sprigs', sprigs, 'x', Z1, -1, LIVE0, LIVE1);
    this.papered('sprigs', sprigs, 'z', LIVE0, 1, 0, Z1, [door(TO_BED)]); this.papered('sprigs', sprigs, 'z', LIVE1, -1, 0, Z1, [door(TO_LIVE)]);
    this.papered('boats', boats, 'x', 0, 1, X0, BED, [this.window(wb)]); this.papered('boats', boats, 'x', Z1, -1, X0, BED);
    this.papered('boats', boats, 'z', X0, 1, 0, Z1); this.papered('boats', boats, 'z', BED, -1, 0, Z1, [door(TO_BED)]);
    this.between('flat1a-living-door', 'z', WB, TO_LIVE, ['kitchen', 'living'], 1, '#cfc6b0');
    this.between('flat1a-bedroom-door', 'z', WA, TO_BED, ['living', 'bedroom'], 1, '#cfc6b0');
    this.between('flat1a-bath-door', 'x', B, TO_BATH, ['kitchen', 'bath'], 1, '#cfc6b0');
    this.kitchen(); this.living(wl); this.bedroom(wb); this.wet();
    this.done([X0, 0, X1, Z1], wins.map((x) => ({ x })));
  }

  private kitchen(): void {
    const { b } = this, front = { material: 'matte', colour: '#8fa08c' } as const;
    // Along the wall to the living room: the fridge, then the worktop.
    b.box('tile', '#d8d3c2', [KIT, 0.9, 0.66], [KIT + 0.008, 1.5, 2.2], NO);
    const k = this.frame(KIT, 0.68, 'east');
    this.sink(k, front, wood('#8a6440'));
    const f = this.frame(KIT, 0.05, 'east'), white = gloss('#d9d6cb');
    f.carcass(white, [0, 0.05], [0.58, 1.48], 0.54, [0.4, 0.74, 1.08]);
    f.solid([0, 0, 0], [0.58, 1.5, 0.6]);
    this.storage(f.door('flat1a-fridge', 'fridge', white, [0, 0.05], [0.58, 1.48], 0.54, { hinge: 'start', thick: 0.05, angle: BESIDE_WALL, pushes: true, round: 0.014 }), 5, 2, [0.758, 0.418, 0.07].map((y) => f.shelf([0.04, y, 0.05], [0.54, 0.46], 0.29)), 'fridge');
    // Magnets hold a drawing and a timetable.
    this.board([KIT + 0.5945, 1.08, 0.3], Math.PI / 2, 0.21, 0.28, (c, w, h) => {
      c.fillStyle = '#ece4d0'; c.fillRect(0, 0, w, h); c.lineWidth = 9; c.lineCap = 'round';
      c.strokeStyle = '#4b7fa3'; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(w * 0.1, h * (0.75 + i * 0.05)); c.quadraticCurveTo(w * 0.5, h * (0.68 + i * 0.05), w * 0.9, h * (0.75 + i * 0.05)); c.stroke(); }
      c.strokeStyle = '#b2452f'; c.beginPath(); c.moveTo(w * 0.2, h * 0.6); c.lineTo(w * 0.8, h * 0.6); c.lineTo(w * 0.68, h * 0.72); c.lineTo(w * 0.32, h * 0.72); c.closePath(); c.moveTo(w * 0.5, h * 0.58); c.lineTo(w * 0.5, h * 0.24); c.lineTo(w * 0.74, h * 0.5); c.lineTo(w * 0.5, h * 0.5); c.stroke();
      c.fillStyle = '#d9a92f'; c.beginPath(); c.arc(w * 0.18, h * 0.16, w * 0.09, 0, 7); c.fill(); letters(c, 'LEO', w * 0.72, h * 0.12, h * 0.11, '#33404f');
    }, { pixels: 256 });
    b.tube('gloss', '#b0392c', [KIT + 0.598, 1.21, 0.3], 0.008, 0.013, 0.013, { ...NO, turn: [0, 0, Math.PI / 2], segments: 12 });
    // The stove, and a cupboard on the wall above the sink.
    this.cooker([KIT + 0.36, 0, 2.52], Math.PI / 2);
    const u = this.frame(KIT, 0.7, 'east');
    u.carcass(front, [0, 1.5], [1.46, 2.12], 0.3, [1.8]);
    this.storage(u.door('flat1a-wall', 'cupboard', front, [0, 1.5], [0.73, 2.12], 0.3, { hinge: 'start' }), 5, 1, [1.818, 1.519].map((y) => u.shelf([0.03, y, 0.03], [0.7, 0.27], 0.26)));
    // Its other door was left open, and there is nothing behind it but a cracked cup.
    b.box('matte', '#8fa08c', [KIT + 0.3, 1.503, 2.158], [KIT + 0.99, 2.117, 2.178], { ...NO, grain: 1, round: 0.003 });
    b.box('metal', '#8f918f', [KIT + 0.93, 1.54, 2.128], [KIT + 0.94, 1.67, 2.14], { ...NO, round: 0.004 });
    this.mug(KIT + 0.16, 1.518, 1.7, '#7d94a3');
    // The table. Breakfast was the last thing they did here.
    const table: Vec3 = [-27.35, 0, 0.62], top = b.boxOf('kitchen-table', table, 0, 0.72)[1][1];
    b.model('kitchen-table', table, 0, { scale: 0.72 }); b.solid(...b.boxOf('kitchen-table', table, 0, 0.72));
    for (const [x, z, r, colour] of [[-27.62, 0.5, 0.075, '#d6cfba'], [-27.1, 0.72, 0.075, '#a9bcc0']] as const) { b.shape('gloss', colour, new THREE.LatheGeometry([[0, 0.006], [r * 0.45, 0.004], [r * 0.8, 0.03], [r, 0.055], [r * 0.95, 0.055], [r * 0.7, 0.028], [0, 0.014]].map(([a, h]) => new THREE.Vector2(a!, h!)), 24), [x, top, z]); b.box('metal', '#b5b5af', [x + 0.03, top + 0.05, z - 0.01], [x + 0.17, top + 0.055, z + 0.004], { ...NO, turn: [0, 0.5, 0.14] }); }
    b.box('matte', '#b8763b', [-27.42, top, 0.4], [-27.24, top + 0.27, 0.46], { ...NO, round: 0.004, turn: [0, 0.35, 0] });
    this.paper('flat1a-list', 'list', 'packing17', [-27.32, top + 0.003, 0.79], [-Math.PI / 2, 0, 0.2], 0.15, 0.21, '#eee5cf');
    this.chair(-26.88, 1.02, 0.25, '#8d9a88'); this.chair(-27.85, 1.3, -0.75, '#8d9a88');
    // Hooks beside the front door. One coat stayed, and the shoes nobody needed.
    b.box('wood', PINE, [X1 - 0.022, 1.58, 2.56], [X1, 1.67, 3.5], NO);
    for (let i = 0; i < 5; i++) b.box('metal', '#8d7a4c', [X1 - 0.075, 1.6, 2.65 + i * 0.19], [X1 - 0.02, 1.615, 2.665 + i * 0.19], { ...NO, round: 0.004 });
    b.shape('wool', '#5a3f39', garment(0.44, 0.95, 0.13, 7), [X1 - 0.1, 1.6, 3.04]);
    for (const s of [-1, 1]) b.shape('wool', '#553a35', sleeve(0.14, 0.62, 7 + s), [X1 - 0.12, 1.57, 3.04 + s * 0.19], [s * 0.05, 0, 0]);
    b.box('wood', PINE, [X1 - 0.3, 0.16, 2.56], [X1 - 0.01, 0.18, 3.5], NO); for (const z of [2.56, 3.48]) b.box('wood', PINE, [X1 - 0.3, 0, z], [X1 - 0.01, 0.3, z + 0.02], NO);
    b.solid([X1 - 0.3, 0, 2.56], [X1, 0.3, 3.5]);
    b.model('boots', [X1 - 0.16, 0.18, 2.86], -1.5, { scale: 0.8 }); b.model('boots', [X1 - 0.15, 0, 3.28], -1.7, { scale: 0.55 });
    this.fallen(-27.75, 2.35, '#8b5e52', 3, 0.15); this.fallen(-27.2, 3.35, '#7d8c93', 8, 0.12);
    this.lamp('kitchen', [-27.7, 1.9], 'globe');
  }

  private living(w: readonly [number, number]): void {
    const { b } = this;
    this.drapes(w, '#a8583c', 0.12);
    this.radiator(this.frame(0, 0, 'south'), w[0] + 0.2, w[1] - 0.2);
    b.box('carpet', '#6f3a34', [-31.85, 0.001, 2.1], [-29.95, 0.012, 4.1], NO); b.box('carpet', '#b49463', [-31.75, 0.012, 2.2], [-30.05, 0.0135, 4.0], NO); b.box('carpet', '#7a4039', [-31.68, 0.0135, 2.27], [-30.12, 0.015, 3.93], NO);
    b.model('sofa-old', [LIVE0 + 0.5, 0, 2.75], Math.PI / 2); b.solid(...b.boxOf('sofa-old', [LIVE0 + 0.5, 0, 2.75], Math.PI / 2));
    this.fallen(LIVE0 + 0.5, 2.25, '#c79a4e', 5, 0.17, 0.42);
    const table: Vec3 = [-30.9, 0.013, 2.9], at = b.boxOf('coffee-table', table, 1.65, 0.8);
    b.model('coffee-table', table, 1.65, { scale: 0.8 }); b.solid(...at);
    // An empty place where the television stood, and the cable that nobody wound up.
    const tv = b.boxOf('tv-cabinet', [LIVE1 - 0.27, 0, 1.55], -Math.PI / 2, 0.8);
    b.model('tv-cabinet', [LIVE1 - 0.27, 0, 1.55], -Math.PI / 2, { scale: 0.8 }); b.solid(...tv);
    b.box('matte', '#4b4138', [LIVE1 - 0.42, tv[1][1], 1.3], [LIVE1 - 0.12, tv[1][1] + 0.0012, 1.8], NO);
    const cable = new THREE.CatmullRomCurve3([[-0.02, 0.35, 0.75], [-0.05, 0.02, 0.8], [-0.3, 0.012, 0.95], [-0.52, 0.012, 0.7], [-0.4, 0.012, 0.45], [-0.62, 0.012, 0.3]].map(([x, y, z]) => new THREE.Vector3(LIVE1 + x!, y, 1.5 + z!)));
    b.shape('matte', '#1c1b1a', new THREE.TubeGeometry(cable, 40, 0.0045, 6), [0, 0, 0]);
    // The table where they sorted what to take.
    const round: Vec3 = [-30.55, 0, 5.1], high = b.boxOf('round-table', round, 0, 0.76)[1][1];
    b.model('round-table', round, 0.4, { scale: 0.76 }); b.solid([-31.0, 0, 4.65], [-30.1, high, 5.55]);
    b.model('dining-chair', [-29.72, 0, 5.05], -1.35); b.solid([-29.94, 0, 4.85], [-29.5, 0.9, 5.27]); b.model('dining-chair', [-31.4, 0, 5.72], 2.3); b.solid([-31.62, 0, 5.5], [-31.18, 0.9, 5.95]);
    b.model('old-books', [-30.7, high, 5.25], 0.6, { scale: 0.8 });
    // Frames without their pictures.
    for (const [x, z, t, s] of [[-30.36, 5.02, 0.4, 0.85], [-30.6, 4.84, 1.9, 0.7]] as const) { const c = Math.cos(t), q = Math.sin(t); for (const [dx, dz, w, d] of [[-0.085, 0, 0.018, 0.23], [0.085, 0, 0.018, 0.23], [0, -0.115, 0.188, 0.018], [0, 0.115, 0.188, 0.018]] as const) { const X = x + (dx * c + dz * q) * s, Z = z + (dz * c - dx * q) * s; b.box('wood', '#6b4b30', [X - (w * s) / 2, high, Z - (d * s) / 2], [X + (w * s) / 2, high + 0.013, Z + (d * s) / 2], { ...NO, turn: [0, t, 0] }); } }
    this.luggage('flat1a-box', 'box', [-29.42, 0, 0.34], 0.2); b.solid(...b.boxOf('box', [-29.42, 0, 0.34], 0.2));
    this.luggage('flat1a-suitcase', 'suitcase', [-31.95, 0, 0.75], 1.7); b.solid(...b.boxOf('suitcase', [-31.95, 0, 0.75], 1.7));
    for (const [x, z, colour, seed, s] of [[-31.3, 1.35, '#7d8c93', 4, 0.2], [-30.6, 1.05, '#b9a58a', 6, 0.16], [-30.05, 1.75, '#a2574a', 9, 0.13], [-31.5, 4.45, '#5f7262', 12, 0.18]] as const) this.fallen(x, z, colour, seed, s);
    // Pictures hung here for nine years.
    this.ghosts([LIVE0 + 0.006, 1.62, 2.75], 'east', 1.7, 0.9, [[0.3, 0.55, 0.28, 0.36], [0.72, 0.62, 0.36, 0.28], [1.14, 0.5, 0.26, 0.34], [0.72, 0.24, 0.2, 0.26], [1.46, 0.62, 0.18, 0.24]], '#dccb9c');
    b.model('plant-small', [-31.85, 0, 5.75], 1.1);
    this.lamp('living', [-30.7, 3.1], 'drum');
  }

  private bedroom(w: readonly [number, number]): void {
    const { b } = this;
    this.drapes(w, '#7f96a0', 0.75);
    // Bunk beds on the west wall, made of pine.
    const x0 = X0 + 0.02, x1 = X0 + 0.92, z0 = 0.28, z1 = 2.24;
    for (const x of [x0, x1 - 0.06]) for (const z of [z0, z1 - 0.06]) b.box('wood', PINE, [x, 0, z], [x + 0.06, 1.68, z + 0.06], { round: 0.008 });
    this.bed([x0, x1], [z0, z1], 'north', PINE, '#b9c3c4', '#8a4b3f', 0.02); this.bed([x0, x1], [z0, z1], 'north', PINE, '#c6c1ae', null, 0.98);
    b.solid([x0, 0, z0], [x1, 1.6, z1]); b.touch([x0, 0.1, z0], [x1, 0.55, z1]);
    for (const y of [1.45, 1.58]) b.box('wood', PINE, [x1 - 0.05, y, z0 + 0.05], [x1 - 0.025, y + 0.07, z1 - 0.55], { ...NO, round: 0.006 });
    for (let i = 0; i < 5; i++) b.box('wood', PINE, [x1 - 0.035, 0.26 + i * 0.27, z1 - 0.5], [x1 + 0.005, 0.3 + i * 0.27, z1 - 0.06], { ...NO, round: 0.01 }); b.box('wood', PINE, [x1 - 0.03, 0.05, z1 - 0.52], [x1 + 0.005, 1.68, z1 - 0.48], NO);
    this.fallen(x0 + 0.5, 1.6, '#9fb0b4', 21, 0.26, 1.46);
    // The bed of the parents in the other half, stripped.
    this.bed([X0 + 0.03, X0 + 1.42], [4.02, Z1 - 0.02], 'south', '#7b5638', '#c4bda8', null);
    this.fallen(X0 + 0.7, 4.7, '#a08d70', 23, 0.3, 0.46);
    const night: Vec3 = [X0 + 1.72, 0, Z1 - 0.23];
    b.model('nightstand', night, Math.PI, { scale: 0.9 }); b.solid(...b.boxOf('nightstand', night, Math.PI, 0.9));
    // The wardrobe, open and nearly empty, and drawers for the children.
    const k = this.frame(BED, 2.42, 'west'); // Doors towards the west.
    this.wardrobe(k, ['flat1a-wardrobe-1', 'flat1a-wardrobe-2'], wood('#a9835a'));
    const d = this.frame(BED, 0.7, 'west'), pine = wood(PINE);
    d.carcass(pine, [0, 0.05], [1.1, 0.8], 0.42); d.box(pine, [-0.015, 0.8, 0], [1.115, 0.825, 0.455], { round: 0.005 }); d.solid([0, 0, 0], [1.1, 0.82, 0.45]);
    [0.07, 0.315, 0.56].forEach((y, i) => { const slide = d.drawer(`flat1a-drawer-${i + 1}`, i === 1 ? matte('#8aa3ad') : pine, wood('#d8cfbb'), [0.02, y], [1.08, y + 0.235], 0.42, { handle: matte('#8a4b3f') }); this.storage(slide, 5, 2, [d.shelf([0.08, y + 0.036, 0.09], [1.02, 0.4], 0.15, slide.part)]); });
    // Marks on the door frame: how tall they were, year after year.
    this.board([BED - 0.024, 1.1, TO_BED[0] - 0.03], -Math.PI / 2, 0.055, 1.0, (c, w1, h) => { c.clearRect(0, 0, w1, h); for (const [y, l, colour] of [[0.92, '3', '#30455c'], [0.78, '4', '#30455c'], [0.66, '5', '#30455c'], [0.55, '6', '#30455c'], [0.47, '7', '#30455c'], [0.86, '2', '#8c3a2c'], [0.72, '3', '#8c3a2c'], [0.61, '4', '#8c3a2c']] as const) { c.fillStyle = colour; c.fillRect(0, h * y, w1 * 0.6, 4); letters(c, l, w1 * 0.8, h * y, w1 * 0.4, colour); } }, { pixels: 64, clear: true });
    // Toys. Everything soft was taken, except what lies under the bed.
    b.box('carpet', '#54707a', [-33.75, 0.001, 0.75], [-33.05, 0.013, 2.0], { ...NO, round: 0.005 });
    for (const [x, z, s, colour, t] of [[-33.45, 1.15, 0.05, '#b2452f', 0.3], [-33.38, 1.27, 0.05, '#d1a33c', 1.1], [-33.55, 1.32, 0.05, '#3f6b86', 0.7], [-33.44, 1.17, 0.045, '#4f7d4a', 0.8]] as const) { const y = colour === '#4f7d4a' ? 0.063 : 0.013; b.box('wood', colour, [x - s / 2, y, z - s / 2], [x + s / 2, y + s, z + s / 2], { ...NO, round: 0.004, turn: [0, t, 0] }); }
    // Rabbit fell behind the leg of the bunk bed.
    const rx = x1 + 0.07, rz = z0 - 0.12, grey = '#b5a48c';
    b.shape('wool', grey, heap(0.075, 0.07, 0.06, 31), [rx, 0.014, rz]); b.ball('wool', grey, [rx + 0.075, 0.05, rz + 0.02], [0.045, 0.04, 0.042]);
    for (const s of [-1, 1]) b.ball('wool', '#a9967c', [rx + 0.115, 0.03, rz + 0.02 + s * 0.035], [0.055, 0.012, 0.018], [0, s * 0.35, 0]);
    for (const s of [-1, 1]) b.ball('gloss', '#1c1814', [rx + 0.112, 0.062, rz + 0.02 + s * 0.017], [0.005, 0.005, 0.005]);
    this.print([X0, 1.62, 3.1], 'east', 0.42, 0.56, '#c19a69', (c, w1, h) => {
      c.fillStyle = '#dfe0d2'; c.fillRect(0, 0, w1, h); c.fillStyle = '#7ba0ac'; c.fillRect(0, h * 0.6, w1, h * 0.4);
      c.fillStyle = '#c9574a'; c.beginPath(); c.moveTo(w1 * 0.2, h * 0.66); c.lineTo(w1 * 0.8, h * 0.66); c.lineTo(w1 * 0.7, h * 0.78); c.lineTo(w1 * 0.3, h * 0.78); c.fill(); c.fillStyle = '#efe8d6'; c.beginPath(); c.moveTo(w1 * 0.5, h * 0.22); c.lineTo(w1 * 0.75, h * 0.6); c.lineTo(w1 * 0.5, h * 0.6); c.fill();
      c.fillStyle = '#3a3a3a'; c.fillRect(w1 * 0.49, h * 0.2, w1 * 0.015, h * 0.46); letters(c, 'AHOY', w1 / 2, h * 0.9, h * 0.11, '#efe8d6');
    });
    this.fallen(-33.0, 3.9, '#c4b79c', 14, 0.17); this.fallen(-33.25, 5.35, '#6d7d63', 17, 0.2);
    this.lamp('bedroom', [-33.5, 3.2], 'drum');
  }

  private wet(): void {
    const { b } = this, R = X1;
    this.tiled([KIT, R], [BN, Z1], '#a7aaa0', '#d6d8ce', 1.5, [{ side: 'n', at: TO_BATH }]);
    this.bathroom([KIT, R], [BN, Z1], KIT + 0.72, 5.0, matte('#c9c2ae'), 0.15);
    // The washing machine stands at the foot of the bath. Its door hangs open, and a sock was forgotten.
    const m = this.frame(KIT + 1.76, Z1 - 0.012, 'north'), white = gloss('#dad8d0');
    m.carcass(white, [0, 0.03], [0.6, 0.85], 0.58); m.box(white, [0, 0.7, 0.4], [0.6, 0.85, 0.585], { round: 0.006 }); m.box(white, [0, 0.03, 0.56], [0.6, 0.18, 0.585]); m.box(white, [0, 0.18, 0.56], [0.1, 0.7, 0.585]); m.box(white, [0.5, 0.18, 0.56], [0.6, 0.7, 0.585]);
    m.box(matte('#2a2c30'), [0.36, 0.755, 0.585], [0.52, 0.8, 0.587], NO); b.tube('gloss', '#c9c7bf', m.at(0.14, 0.777, 0.6), 0.03, 0.03, 0.03, { ...NO, turn: [Math.PI / 2, 0, 0] });
    b.shape('metal', '#8b8d8c', new THREE.CylinderGeometry(0.22, 0.22, 0.38, 28, 1, true), m.at(0.3, 0.44, 0.36), [Math.PI / 2, 0, 0]); b.shape('cloth', '#a2574a', heap(0.07, 0.03, 0.05, 2), m.at(0.29, 0.25, 0.42));
    m.solid([0, 0, 0], [0.6, 0.86, 0.6]);
    m.mover([0.52, 0.2, 0.65], () => {
      b.shape('gloss', '#c2c1ba', new THREE.TorusGeometry(0.175, 0.034, 10, 32), m.at(0.3, 0.44, 0.6));
      b.shape('gloss', '#33393c', new THREE.SphereGeometry(0.16, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1), m.at(0.3, 0.44, 0.6), [-Math.PI / 2, 0, 0]);
      m.box(gloss('#e9e6dc'), [0.075, 0.4, 0.6], [0.11, 0.48, 0.63], { round: 0.01, touch: false }); m.touch([0.08, 0.22, 0.585], [0.52, 0.66, 0.65]);
    }, (part) => { const leaf = m.direction(-0.44, 0), out = m.direction(0, 1); return new Hinge('flat1a-washer', 'washer', { part, origin: b.origin, leaf, angle: Math.sign(leaf[1] * out[0] - leaf[0] * out[1]) * 1.9 }); });
    // A stool so that small people reach the basin.
    b.box('wood', '#8aa3ad', [KIT + 1.44, 0.17, 4.42], [KIT + 1.74, 0.2, 4.64], { ...NO, round: 0.008 }); for (const x of [KIT + 1.46, KIT + 1.7]) b.box('wood', '#7f98a2', [x, 0, 4.44], [x + 0.02, 0.17, 4.62], NO);
    this.fallen(-27.9, 5.05, '#c9c4b2', 27, 0.16);
    this.lamp('bath', [-27.8, 4.9], 'globe');

  }
}
