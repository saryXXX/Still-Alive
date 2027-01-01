import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import type { Builder, Colour } from '../apartment/Builder';
import { en } from '../../i18n/en';
import { across, blocksOf, wires } from './barrier';
import { CEIL, FrontBuilder, groundFloors, row, type Front, type FrontKit, type FrontLook, type Wall } from './fronts';
import { garment, sleeve } from '../apartment/shapes';
import { BACK_GATE, SHELTER, BLOCK, BLOCK_EDGE, BULGE, FRONT, HOUSES, KERB, LAUNDRY, SHED, STREET, WEST_HOUSE, YARD, type BlockSector } from './layout';

/** Lamps of this street, far enough from the first one that no light ends at the border between them. */
export const BLOCK_LAMPS: readonly Vec3[] = [[-45.2, KERB, -4.9], [-52.4, KERB, -26.6], [-68.4, KERB, -4.9], [-78.6, KERB, -22.6]];
/** Trees in the pavement: where, how high, and which way their branches turn. */
export const TREES: readonly { at: Vec3; high: number; turn: number }[] = [
  { at: [-39.4, KERB, -3.75], high: 6.4, turn: 0.4 }, { at: [-57.2, KERB, -3.75], high: 7.2, turn: 2.1 }, { at: [-74.2, KERB, -3.75], high: 6.1, turn: 4.4 }, { at: [-83.4, KERB, -3.8], high: 6.9, turn: 1.2 },
  { at: [-47.6, KERB, -27.0], high: 5.6, turn: 3.3 }, { at: [-66.4, KERB, -23.1], high: 6.6, turn: 5.2 },
  // The one in the courtyard, older than all the others.
  { at: [-30.4, KERB, -43.4], high: 8.4, turn: 0.9 },
];
/** The bus shelter on the south side: from and to in X, and its back and front in Z. */
const NEAR = -40, STONE = '#7f786b', S = Math.PI / 2;

/** Everything in the street behind the west barrier that is made of plain shapes. It is worked out before publishing, and again while playing for what stops people. */
export function buildShell(kit: FrontKit<Builder>, sector: BlockSector): void {
  const { b } = kit, near = sector === 's:0:0', [x0, x1] = near ? [BLOCK_EDGE, BLOCK.seam] : [BLOCK.west, BLOCK_EDGE];
  ground(b, x0, x1);
  if (near) nearHouses(kit); else farHouses(kit);
  if (near) courtyard(b);
  for (const { at: [x, , z] } of TREES) if (x > x0 && x <= x1) pit(b, x, z);
}

const chance = (i: number, k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;

function ground(b: Builder, x0: number, x1: number): void {
  const near = STREET.road[0], north = -26.3, inside = (a: number, c: number) => [Math.max(a, x0), Math.min(c, x1)] as const;
  b.box('asphalt', '#ffffff', [x0, -0.3, NEAR], [x1, 0, FRONT + 0.1], { touch: false, grain: 0 });
  const pavement = (a: number, z0: number, c: number, z1: number) => {
    if (c <= a) return;
    b.box('pavement', '#d8d2c6', [a, 0, z0], [c, KERB, z1], { touch: false, grain: 0 });
    b.physics.addBox([a, -0.5, z0], [c, KERB, z1], 3);
  };
  b.physics.addBox([x0, -1, NEAR], [x1, 0, FRONT + 0.1], 3);
  pavement(x0, near, x1, FRONT + 0.1); pavement(x0, NEAR, x1, north);
  const [b0, b1] = inside(BULGE.x[0], BULGE.x[1]);
  pavement(b0, north, b1, BULGE.z);
  const kerb = (a: number, z0: number, c: number, z1: number) => { b.box('concrete', '#b1aa9c', [a, 0, z0], [c, KERB + 0.004, z1], { touch: false, round: 0.02 }); };
  for (let x = x0; x < x1 - 0.1; x += 1.5) {
    const to = Math.min(x + 1.494, x1);
    kerb(x, near - 0.14, to, near);
    for (const [a, c, z] of [[x0, b0, north], [b0, b1, BULGE.z], [b1, x1, north]] as const) { const p = Math.max(x, a), q = Math.min(to, c); if (q - p > 0.05) kerb(p, z, q, z + 0.14); }
  }
  for (const x of [BULGE.x[0], BULGE.x[1] - 0.14]) if (x > x0 && x < x1) for (let z = north; z < BULGE.z - 0.1; z += 1.5) kerb(x, z, x + 0.14, Math.min(z + 1.494, BULGE.z));
  // Paint, worn away where wheels went.
  const middle = (near + STREET.road[1]) / 2;
  for (let x = Math.ceil((x0 + 1) / 4) * 4 - 1; x < x1; x += 4) for (let i = 0; i < 4; i++) {
    const seed = chance(x + i, 3), a = x + i * 0.5;
    if (seed < 0.13 || a < x0 || a + 0.5 > x1) continue;
    b.box('matte', seed > 0.6 ? '#8f8c82' : '#7c7a72', [a + 0.01, 0, middle - 0.07], [a + 0.49, 0.004, middle + 0.07], { touch: false });
  }
  for (let x = x0 + 5; x < x1; x += 11.5) for (const z of [near - 0.55, x > b0 && x < b1 ? BULGE.z + 0.16 : north + 0.16] as const) {
    b.box('metal', '#3a3935', [x, 0.001, z], [x + 0.6, 0.012, z + 0.39], { touch: false });
    for (let i = 1; i < 6; i++) b.box('matte', '#0e0e0d', [x + i * 0.1 - 0.02, 0.01, z + 0.05], [x + i * 0.1 + 0.02, 0.014, z + 0.35], { touch: false });
  }
  // Leaves lie thickest below the trees and in the gutters. Nobody sweeps any more.
  const trees = TREES.filter(({ at }) => at[0] > x0 && at[0] <= x1);
  for (let i = 0; i < 230; i++) {
    const r = (k: number) => chance(i + x0 * 7, k), below = i % 5 < 3 && trees.length ? trees[i % trees.length]! : null, leaf = !!below || i % 4 > 0, s = leaf ? 0.03 + r(2) * 0.03 : 0.07 + r(2) * 0.07;
    const angle = r(5) * 6.28, out = 0.3 + 2.6 * Math.sqrt(r(6)), x = below ? below.at[0] + Math.cos(angle) * out : x0 + r(1) * (x1 - x0), z = below ? Math.min(FRONT - 0.2, below.at[2] + Math.sin(angle) * out) : i % 2 ? near - 0.16 - r(3) ** 2 * 1.4 : FRONT - 0.2 - r(3) * 3.8;
    if (x < x0 + 0.1 || x > x1 - 0.1) continue;
    const y = z > near || z < north || (x > b0 && x < b1 && z < BULGE.z) ? KERB : 0;
    b.box(leaf ? 'matte' : 'cloth', leaf ? ['#6b4a26', '#8a662c', '#54401f', '#9a5a24'][i % 4]! : '#b9b3a3', [x - s, y + 0.002, z - s * 0.7], [x + s, y + 0.006, z + s * 0.7], { touch: false, turn: [0, r(4) * 6, 0] });
  }
}

/** An iron ring around the foot of a tree, with earth inside. */
function pit(b: Builder, x: number, z: number): void {
  b.box('matte', '#2b231a', [x - 0.55, KERB, z - 0.55], [x + 0.55, KERB + 0.006, z + 0.55], { touch: false });
  for (const s of [-1, 1]) { b.box('metal', '#3a3833', [x - 0.6, KERB, z + s * 0.57 - 0.03], [x + 0.6, KERB + 0.014, z + s * 0.57 + 0.03], { touch: false }); b.box('metal', '#3a3833', [x + s * 0.57 - 0.03, KERB, z - 0.6], [x + s * 0.57 + 0.03, KERB + 0.014, z + 0.6], { touch: false }); }
}

/** The side of a house next to a gap. */
function side(b: Builder, x: number, out: 1 | -1, front: number, colour: Colour, material: Wall): void {
  const a = Math.min(x, x + 0.07 * out), c = Math.max(x, x + 0.07 * out);
  b.box(material, colour, [a, KERB, NEAR], [c, CEIL, front], { grain: 2 });
  b.box('concrete', STONE, [Math.min(x, x + 0.1 * out), KERB, NEAR], [Math.max(x, x + 0.1 * out), KERB + 0.42, front], { touch: false });
  b.solid([a - 0.1, KERB, NEAR], [c + 0.1, 5, front]);
}

/** A wall between two houses. `face` is where it stands in Z, `out` the way it looks. */
function between(b: Builder, x0: number, x1: number, face: number, out: 1 | -1, high: number, colour: Colour, material: Wall): void {
  const z = (d: number) => face + out * d, box = (y0: number, d0: number, y1: number, d1: number, over = 0, m: Wall = material, c = colour) => b.box(m, c, [x0 - over, y0, Math.min(z(d0), z(d1))], [x1 + over, y1, Math.max(z(d0), z(d1))], { grain: 0 });
  box(KERB, -0.12, KERB + high, 0); box(KERB + high, -0.16, KERB + high + 0.07, 0.05, 0, 'concrete', STONE);
  b.solid([x0, KERB, Math.min(z(-0.12), z(0))], [x1, 5, Math.max(z(-0.12), z(0))]);
}

/** Rain pipes from the roof, where two houses meet. */
function pipe(b: Builder, x: number, front: number, out: 1 | -1): void {
  const z = front + out * 0.13;
  b.tube('metal', '#6d6f69', [x, KERB + 1.85, z], 3.3, 0.052, 0.052, { touch: false, segments: 12 });
  b.tube('metal', '#6d6f69', [x, KERB + 0.14, z + out * 0.05], 0.2, 0.052, 0.052, { touch: false, segments: 12, turn: [out * 0.7, 0, 0] });
  for (const y of [0.6, 1.9, 3.1]) b.box('metal', '#5a5b56', [x - 0.075, KERB + y, z - 0.07], [x + 0.075, KERB + y + 0.03, z + 0.06], { touch: false });
}

const look = (paint: string, trim: string, stripe: string, name: string, font?: string): FrontLook => ({ paint, trim, gilt: '#d3a94f', stripes: ['#ded5bf', stripe], name, small: '', ...(font ? { font } : {}) });
const HAND = '"Segoe Script", "Brush Script MT", cursive', SLAB = 'Bahnschrift, "Arial Narrow", sans-serif';
const span = (from: number, to: number, kind: Front['kind']): Front => ({ from, to, kind });

function nearHouses(kit: FrontKit<Builder>): void {
  const { b } = kit, south = new FrontBuilder(kit, FRONT, -1);
  // The rest of number 17, whose other half stands on the first street.
  groundFloors(b, FRONT, -1, [span(-35.1, -33.9, 'wall'), span(-33.9, -31, 'window')], '#947f78', 'brick');
  between(b, -37, -35.1, FRONT + 0.05, -1, 2.7, '#8f7d74', 'brick');
  pipe(b, -35.25, FRONT, -1); pipe(b, -61.2, FRONT, -1);
  // Number 15, a workshop once. A launderette moved into its east end.
  const { windows: [[w0, w1], [w2, w3]], door: [d0, d1] } = LAUNDRY, wash: FrontLook = { ...look('#23566b', '#3d7d95', '#2f7f9c', en.signs.wash[0]!, HAND), small: en.signs.wash[1]! };
  groundFloors(b, FRONT, -1, [
    span(-61, -60, 'wall'), span(-60, -56.6, 'factory'), span(-56.6, -53.2, 'factory'), span(-53.2, -48.6, 'gate'), span(-48.6, -45.2, 'hatch'), span(-45.2, w0, 'wall'), span(w0, w1, 'open'), span(w1, d0, 'wall'), span(d0, d1, 'open'), span(d1, w2, 'wall'), span(w2, w3, 'open'), span(w3, -37, 'wall'),
  ], '#857a74', 'oldBrick');
  for (const [a, c] of [[w0 - 0.32, w0], [w1 + 0.02, w1 + 0.48], [d0 - 0.4, d0 - 0.02], [d1 + 0.02, w2], [w3, w3 + 0.32]] as const) south.pilaster(a, c, 2.68, wash.paint, wash.trim);
  for (const [a, c] of [[w0, w1], [w2, w3]] as const) { south.riser(a, c, 0.38, 0.1, wash.paint, wash.trim); south.awning(a + 0.04, c - 0.04, 2.67, 1.0, 0.36, wash.stripes); }
  south.fascia(w0 - 0.36, w3 + 0.36, 2.72, 3.18, wash);
  for (const x of [-43, -39.2]) south.lamp(x, 3.24);
  // Painted timber around the glass, as the street sees it. What is behind belongs to the room and its light.
  const face = (x0: number, y0: number, x1: number, y1: number) => b.box('gloss', wash.paint, [x0, KERB + y0, -0.128], [x1, KERB + y1, -0.121], { touch: false });
  for (const [a, c] of [[w0, w1], [w2, w3]] as const) {
    const t = 0.055, panes = Math.max(1, Math.round((c - a) / 1.6)), wide = (c - a - t) / panes;
    face(a, 0.38, c, 0.38 + t); face(a, 2.4, c, 2.45); for (let i = 0; i <= panes; i++) face(a + wide * i, 0.38 + t, a + wide * i + t, 2.7);
  }
  const split = d1 - 0.98;
  face(d0, 0, d0 + 0.045, 2.7); face(d1 - 0.02, 0, d1, 2.7); face(split - 0.045, 0, split, 2.05); face(d0 + 0.045, 2.05, d1 - 0.02, 2.12); face(d0 + 0.045, 0, split - 0.045, 0.3);
  between(b, -62, -61, FRONT + 0.05, -1, 2.7, '#8f8a80', 'plaster');
  // Number 13 goes on in the next part.
  groundFloors(b, FRONT, -1, [span(BLOCK_EDGE, -62, 'wall')], CONCRETE, 'plaster');
  shelter(b);

  north22(kit);
}

function north22(kit: FrontKit<Builder>): void {
  const { b } = kit, { names } = en.signs, { x: [w0, w1], front } = HOUSES[22], north = new FrontBuilder(kit, front, 1);
  groundFloors(b, front, 1, [span(w0, w0 + 0.7, 'wall'), span(w0 + 0.7, w0 + 4.1, 'window-painted'), span(w0 + 4.1, w0 + 6.1, 'entrance'), span(w0 + 6.1, w0 + 8.2, 'door'), span(w0 + 8.2, w1 - 0.6, 'window'), span(w1 - 0.6, w1, 'wall')], '#a89a86', 'brick');
  north.closed(w0 + 0.75, w0 + 4.05, look('#7a4a22', '#9c6b38', '#a5713a', names.baker, HAND)); north.closed(w0 + 8.3, w1 - 0.6, look('#2d3240', '#4b5266', '#4e566d', names.clocks));
  side(b, w0, -1, front, '#a89a86', 'brick'); side(b, w1, 1, front, '#a89a86', 'brick');
  // The way to the courtyard: cobbles behind a fence of wire.
  b.box('cobbles', '#ffffff', [w1 + 0.1, KERB - 0.1, YARD.z[0] - 0.1], [WEST_HOUSE.x[0], KERB + 0.008, front], { touch: false, grain: 0 });
  // Boards around a gap where nothing was ever built.
  hoarding(b, HOUSES[24].x[1], w0, -27.2);
  groundFloors(b, HOUSES[24].front, 1, [span(BLOCK_EDGE, HOUSES[24].x[1], 'wall')], PALE, 'concrete');
  side(b, HOUSES[24].x[1], 1, HOUSES[24].front, PALE, 'concrete');
}
const CONCRETE = '#c4bdaf', PALE = '#b3aa9b';

function farHouses(kit: FrontKit<Builder>): void {
  const { b } = kit, { names } = en.signs, { x: [h0], front } = HOUSES[24], north = new FrontBuilder(kit, front, 1);
  groundFloors(b, FRONT, -1, [
    span(-86, -84.8, 'wall'), span(-84.8, -82.2, 'barred'), span(-82.2, -79.6, 'planks'), span(-79.6, -77, 'nailed'), span(-77, -74.4, 'barred'), span(-74.4, -71.8, 'barred'), span(-71.8, -69.4, 'entrance'), span(-69.4, -66.8, 'planks'), span(-66.8, BLOCK_EDGE, 'barred'),
  ], CONCRETE, 'plaster');
  between(b, -87, -86, FRONT + 0.05, -1, 2.7, '#8f8a80', 'plaster'); pipe(b, -86.15, FRONT, -1);
  // The first houses behind the last barrier. Nobody gets there, but everybody sees them.
  groundFloors(b, FRONT, -1, row(BLOCK.west, -87, ['window', 'wall', 'door', 'window']), '#9a857b', 'brick');
  groundFloors(b, front, 1, [
    span(h0, h0 + 0.8, 'wall'), span(h0 + 0.8, h0 + 4.0, 'window'), span(h0 + 4.0, h0 + 6.2, 'door-painted'), span(h0 + 6.2, h0 + 8.4, 'entrance'), span(h0 + 8.4, h0 + 11.6, 'window-painted'), span(h0 + 11.6, h0 + 14.4, 'barred'), span(h0 + 14.4, BLOCK_EDGE, 'barred'),
  ], PALE, 'concrete');
  north.closed(h0 + 0.85, h0 + 3.95, look('#8f2f26', '#b5493d', '#b0483c', names.toys, SLAB)); north.closed(h0 + 8.45, h0 + 11.55, look('#3f3327', '#665440', '#6a563f', names.shoes));
  side(b, h0, -1, front, PALE, 'concrete');
  const beyond = -89.78;
  groundFloors(b, -28.24, 1, row(BLOCK.west, beyond, ['wall', 'window', 'door-painted']), '#a59c8d', 'concrete'); side(b, beyond, 1, -28.24, '#a59c8d', 'concrete');
  between(b, beyond, h0, -28.0, 1, 2.9, '#8a7a70', 'brick');
  lastBarrier(b);
}

/** Boards on posts, painted once, with a door that is nailed shut. */
function hoarding(b: Builder, x0: number, x1: number, z: number): void {
  const n = Math.round((x1 - x0) / 0.19), wide = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const r = chance(i, 11), high = 2.35 + 0.05 * chance(i, 5), x = x0 + i * wide;
    b.box('wood', r > 0.8 ? '#8d7a5e' : r > 0.45 ? '#6f7a6c' : '#65705f', [x + 0.004, KERB + 0.04, z - 0.012], [x + wide - 0.004, KERB + high, z + 0.012 + 0.006 * (i % 2)], { touch: false, grain: 1 });
  }
  for (const y of [0.45, 1.95]) b.box('wood', '#7d6a50', [x0, KERB + y, z - 0.06], [x1, KERB + y + 0.09, z - 0.012], { touch: false });
  b.box('wood', '#8a7657', [x0, KERB + 2.38, z - 0.05], [x1, KERB + 2.42, z + 0.05], { touch: false });
  for (const [y, lean] of [[0.8, 0.06], [1.5, -0.05]] as const) b.box('wood', '#a58d6b', [(x0 + x1) / 2 - 0.75, KERB + y, z + 0.02], [(x0 + x1) / 2 + 0.75, KERB + y + 0.16, z + 0.045], { touch: false, turn: [0, 0, lean] });
  b.solid([x0, KERB, z - 0.08], [x1, 5, z + 0.05]); b.touch([x0, KERB, z - 0.08], [x1, KERB + 2.4, z + 0.05]);
}

/** Glass, steel and a bench. */
function shelter(b: Builder): void {
  const { x: [x0, x1], z: [back, front] } = SHELTER, steel = '#3c4446', top = KERB + 2.35;
  for (const x of [x0, (x0 + x1) / 2, x1]) { b.box('gloss', steel, [x - 0.035, KERB, back - 0.035], [x + 0.035, top, back + 0.035], { touch: false, round: 0.008 }); b.box('gloss', steel, [x - 0.03, top - 0.1, front], [x + 0.03, top, back], { touch: false, round: 0.008 }); }
  b.box('gloss', steel, [x0 - 0.12, top, front - 0.15], [x1 + 0.12, top + 0.07, back + 0.15], { round: 0.02, grain: 0 });
  for (const y of [KERB + 0.28, top - 0.14]) b.box('gloss', steel, [x0, y, back - 0.018], [x1, y + 0.035, back + 0.018], { touch: false });
  const middle = (x0 + x1) / 2;
  b.box('glass', '#c3d6d2', [x0 + 0.04, KERB + 0.31, back - 0.005], [middle - 0.04, top - 0.14, back + 0.005], { touch: false }); b.box('glass', '#c3d6d2', [middle + 0.04, KERB + 0.31, back - 0.005], [x1 - 0.04, top - 0.14, back + 0.005], { touch: false });
  // One side holds a frame for posters, on both faces.
  b.box('gloss', steel, [x1 - 0.06, KERB + 0.3, front + 0.05], [x1 + 0.06, top - 0.1, back - 0.05], { round: 0.012 });
  for (let i = 0; i < 4; i++) b.box('wood', '#8a6a45', [x0 + 0.35, KERB + 0.45, back - 0.5 + i * 0.105], [x1 - 0.55, KERB + 0.485, back - 0.42 + i * 0.105], { touch: false, round: 0.006 });
  for (const x of [x0 + 0.6, x1 - 0.8]) b.box('gloss', steel, [x - 0.025, KERB, back - 0.46], [x + 0.025, KERB + 0.45, back - 0.12], { touch: false });
  b.solid([x0 - 0.04, KERB, back - 0.05], [x1 + 0.04, 4, back + 0.05]); b.solid([x1 - 0.07, KERB, front + 0.04], [x1 + 0.07, 4, back]); b.solid([x0 + 0.33, KERB, back - 0.52], [x1 - 0.53, KERB + 0.485, back - 0.05]);
  b.touch([x0, KERB + 0.3, back - 0.02], [x1, top, back + 0.02]);
}

/** The last line in the west: posts and wire. Its concrete is a model and stands in Block.ts. */
export const LAST = { from: -28.0, to: FRONT } as const;
export const lastBlocks = (): { at: Vec3; turn: number }[] => blocksOf([BLOCK.end, 0, FRONT - 0.3], [BLOCK.end, 0, LAST.from + 0.2], S, (_x, z) => (z > STREET.road[0] || z < -26.3 ? KERB : 0));
function lastBarrier(b: Builder): void {
  const place = across('z', BLOCK.end);
  wires(b, 'z', BLOCK.end, LAST.from, LAST.to);
  b.solid(place(LAST.from, 0, -0.3), place(LAST.to, 4, 0.4));
}

/** Cloth on a line along Z: it hangs from y = 0, and the lower it is the more the air moves it. */
function washed(wide: number, long: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(0.007, long, wide, 1, 9, 14), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const down = 0.5 - p.getY(i) / long, along = p.getZ(i) / wide, sag = 0.035 * (1 - 4 * along * along) * (1 - down * 0.5);
    p.setXYZ(i, p.getX(i) + down * (0.05 + 0.05 * Math.sin(along * 9 + seed * 2.3)) + 0.012 * Math.sin(along * 23 + seed), -down * long - sag + 0.012 * Math.sin(along * 7 + seed) * down, p.getZ(i) * (1 - 0.05 * down));
  }
  g.computeVertexNormals();
  return g;
}

/** Behind the fence between number 22 and the corner house: walls, washing that nobody took in, and the outside of a shed. */
function courtyard(b: Builder): void {
  const { x: [W, E], z: [N], gate: [g0, g1] } = YARD, y = KERB, no = { touch: false } as const, ends = -40.84;
  b.physics.addBox([W - 0.4, -0.5, N - 0.4], [E + 0.4, KERB, NEAR], 3);
  // Garden walls where the houses end.
  const wall = (x0: number, z0: number, x1: number, z1: number) => {
    b.box('brick', '#8d7468', [x0, y - 0.1, z0], [x1, y + 2.85, z1], { ...no, grain: z1 - z0 > x1 - x0 ? 2 : 0 });
    b.box('concrete', STONE, [x0 - 0.05, y + 2.85, z0 - 0.05], [x1 + 0.05, y + 2.94, z1 + 0.05], { ...no, round: 0.012 }); b.box('concrete', STONE, [x0 - 0.03, y, z0 - 0.03], [x1 + 0.03, y + 0.3, z1 + 0.03], no);
  };
  const { x: [p0, p1], high } = BACK_GATE;
  wall(W - 0.24, N - 0.24, p0 - 0.12, N); wall(p1 + 0.12, N - 0.24, E + 0.24, N); wall(W - 0.24, N, W, ends); wall(E, N, E + 0.24, ends);
  // The sides of the two houses.
  b.solid([W - 0.5, y, NEAR], [W, 6, YARD.z[1]]); b.solid([E, y, NEAR], [E + 0.5, 6, YARD.z[1]]);
  // The back gate: posts of stone, a lintel with the same coping, and a worn step.
  for (const x of [p0 - 0.12, p1]) b.box('concrete', '#8d8577', [x, y - 0.1, N - 0.27], [x + 0.12, y + high, N + 0.03], { ...no, round: 0.012, grain: 1 });
  b.box('concrete', '#8d8577', [p0 - 0.22, y + high, N - 0.27], [p1 + 0.22, y + high + 0.22, N + 0.03], { ...no, round: 0.012 }); b.box('brick', '#8d7468', [p0 - 0.13, y + high + 0.22, N - 0.24], [p1 + 0.13, y + 2.85, N], no); b.box('concrete', STONE, [p0 - 0.17, y + 2.85, N - 0.29], [p1 + 0.17, y + 2.94, N + 0.05], { ...no, round: 0.012 });
  b.box('concrete', '#969083', [p0, y - 0.06, N - 0.26], [p1, y + 0.02, N + 0.02], { ...no, round: 0.012 });
  b.solid([p0 - 0.14, y + high, N - 0.3], [p1 + 0.14, 6, N]); b.touch([p0 - 0.14, y + high, N - 0.27], [p1 + 0.14, 3.2, N + 0.03]);
  for (const [x0, z0, x1, z1] of [[W - 0.3, N - 0.3, p0, N], [p1, N - 0.3, E + 0.3, N], [W - 0.3, N, W, NEAR + 0.1], [E, N, E + 0.3, NEAR + 0.1]] as const) { b.solid([x0, y, z0], [x1, 6, z1]); b.touch([x0, y, z0], [x1, 3.2, z1]); }
  // Pillars, and ivy that has reached the top in two places.
  for (const x of [-38.2, -30.2]) { b.box('brick', '#84695d', [x - 0.19, y, N], [x + 0.19, y + 2.96, N + 0.1], { ...no, grain: 1 }); b.box('concrete', STONE, [x - 0.24, y + 2.94, N - 0.28], [x + 0.24, y + 3.04, N + 0.15], { ...no, round: 0.015 }); }
  for (let i = 0; i < 420; i++) {
    const r = (k: number) => chance(i, 40 + k), east = i % 3 > 0, u = r(1) + r(2) - 1, high = 3.0 * Math.sqrt(r(3)) * (1 - Math.abs(u) * 0.55), s = 0.05 + 0.05 * r(4), lean: Vec3 = [(r(5) - 0.5) * 1.1, r(6) * 6, (r(7) - 0.5) * 1.1], colour = ['#2f4022', '#3c4d28', '#5a3b22', '#6b2f20', '#4a5a2e'][i % 5]!;
    const [x, z] = east ? [E - 0.03 - r(8) * 0.07, -48.6 + u * 2.6] : [-29 + u * 2.1, N + 0.03 + r(8) * 0.07];
    b.box('matte', colour, [x - s / 2, y + high - s / 2, z - s / 2], [x + s / 2, y + high + s / 2, z + s / 2 - s * 0.94], { ...no, turn: east ? [lean[0], Math.PI / 2 + (r(6) - 0.5), lean[2]] : [lean[0], r(6) - 0.5, lean[2]] });
  }
  // Slabs from the gate to the shed.
  const middle = (g0 + g1) / 2;
  for (let z = -29.3, i = 0; z > SHED.z[1] + 0.9; z -= 0.78, i++) { const off = (chance(i, 61) - 0.5) * 0.06; b.box('concrete', ['#a39d90', '#969083', '#aaa496'][i % 3]!, [middle - 0.5 + off, y, z - 0.37], [middle + 0.5 + off, y + 0.028, z + 0.37], { ...no, round: 0.012, turn: [0, (chance(i, 62) - 0.5) * 0.05, 0] }); }
  drying(b); beds(b); hut(b);
  // A bar to beat carpets on, with the last one still over it.
  const bar = y + 1.55, [c0, c1] = [-38.9, -36.7], cz = -35.2;
  for (const x of [c0, c1]) { b.tube('metal', '#5c6660', [x, y + 0.78, cz], 1.56, 0.03, 0.03, { ...no, segments: 12 }); b.ball('metal', '#5c6660', [x, bar, cz], [0.034, 0.034, 0.034]); b.solid([x - 0.06, y, cz - 0.06], [x + 0.06, bar, cz + 0.06]); }
  b.tube('metal', '#5c6660', [(c0 + c1) / 2, bar, cz], c1 - c0, 0.026, 0.026, { ...no, turn: [0, 0, Math.PI / 2], segments: 12 });
  for (const s of [-1, 1]) for (const [inset, colour, out] of [[0, '#5a211f', 0], [0.07, '#a98a55', 0.003], [0.1, '#3a2a3a', 0.005], [0.2, '#7a2b26', 0.007]] as const) {
    const long = s > 0 ? 0.95 : 0.72, a = Math.min(cz + s * 0.03, cz + s * (0.042 + out)), c = Math.max(cz + s * 0.03, cz + s * (0.042 + out));
    b.box('carpet', colour, [-38.5 + inset, bar + 0.02 - long + inset, a], [-37.2 - inset, bar + 0.02, c], { ...no, grain: 1 });
  }
  b.box('carpet', '#5a211f', [-38.5, bar + 0.018, cz - 0.042], [-37.2, bar + 0.036, cz + 0.042], { ...no, round: 0.008 });
  b.solid([c0, y, cz - 0.06], [c1, bar + 0.04, cz + 0.06]); b.touch([c0, y + 0.6, cz - 0.05], [c1, bar + 0.04, cz + 0.05]);
  // A bench in front of the warmest wall.
  const [bx, z0, z1] = [E - 0.28, -44.9, -43.0];
  for (let i = 0; i < 4; i++) b.box('wood', ['#7d6a4c', '#8a7452'][i % 2]!, [bx - 0.44 + i * 0.105, y + 0.44, z0], [bx - 0.35 + i * 0.105, y + 0.475, z1], { ...no, round: 0.008, grain: 2 });
  for (const [h, x] of [[0.58, 0.0], [0.72, 0.03], [0.86, 0.06]] as const) b.box('wood', '#82704f', [bx + x, y + h, z0], [bx + x + 0.025, y + h + 0.1, z1], { ...no, round: 0.008, grain: 2 });
  for (const z of [z0 + 0.25, z1 - 0.25]) { for (const x of [bx - 0.4, bx]) b.box('metal', '#2d302e', [x - 0.02, y, z - 0.02], [x + 0.02, y + 0.44, z + 0.02], no); b.box('metal', '#2d302e', [bx - 0.44, y + 0.41, z - 0.02], [bx + 0.03, y + 0.44, z + 0.02], no); b.box('metal', '#2d302e', [bx + 0.02, y + 0.44, z - 0.02], [bx + 0.05, y + 0.97, z + 0.02], { ...no, turn: [0, 0, -0.18] }); }
  b.solid([bx - 0.46, y, z0], [bx + 0.1, y + 0.48, z1]); b.touch([bx - 0.46, y + 0.4, z0], [bx + 0.1, y + 0.97, z1]);
  // Rain pipes down both houses, and a drain where the slabs cross the low point.
  for (const [x, z, s] of [[W, -33.9, 1], [W, -40.3, 1], [E, -34.6, -1], [E, -40.3, -1]] as const) { b.tube('metal', '#6d6f69', [x + s * 0.075, y + 1.8, z], 3.5, 0.05, 0.05, { ...no, segments: 12 }); for (const h of [0.5, 1.8, 3.1]) b.box('metal', '#5a5b56', [Math.min(x, x + s * 0.13), y + h, z - 0.07], [Math.max(x, x + s * 0.13), y + h + 0.03, z + 0.07], no); }
  b.box('metal', '#3a3935', [-36.3, y + 0.008, -40.2], [-35.8, y + 0.016, -39.7], no); for (let i = 1; i < 6; i++) b.box('matte', '#0e0e0d', [-36.3 + i * 0.083 - 0.014, y + 0.014, -40.15], [-36.3 + i * 0.083 + 0.014, y + 0.018, -39.75], no);
}

/** Two frames with lines between them. */
function drying(b: Builder): void {
  const y = KERB, [z0, z1] = [-46.7, -41.5], x = -39.9, top = y + 2.02, no = { touch: false } as const, green = '#4d6155', lines = [-0.62, 0, 0.62] as const;
  for (const z of [z0, z1]) {
    b.tube('metal', green, [x, y + 1.02, z], 2.04, 0.032, 0.036, { ...no, segments: 14 }); b.box('metal', green, [x - 0.72, top - 0.02, z - 0.025], [x + 0.72, top + 0.025, z + 0.025], { ...no, round: 0.01 }); b.tube('concrete', STONE, [x, y + 0.03, z], 0.07, 0.11, 0.14, { ...no, segments: 16 });
    b.solid([x - 0.08, y, z - 0.08], [x + 0.08, top, z + 0.08]); b.touch([x - 0.06, y, z - 0.06], [x + 0.06, top, z + 0.06]);
  }
  for (const [i, u] of lines.entries()) for (let k = 0; k < 8; k++) {
    // It sags between the frames.
    const low = (t: number) => top + 0.03 - 0.07 * Math.sin(Math.PI * t), a = k / 8, c = (k + 1) / 8, rise = low(c) - low(a), step = (z1 - z0) / 8;
    b.tube('matte', i === 1 ? '#8b8f88' : '#a9aba0', [x + u, (low(a) + low(c)) / 2, z0 + (a + c) * 0.5 * (z1 - z0)], Math.hypot(step, rise) + 0.01, 0.0035, 0.0035, { ...no, turn: [Math.PI / 2 - Math.atan2(rise, step), 0, 0], segments: 6 });
  }
  const at = (z: number) => top + 0.03 - 0.07 * Math.sin((Math.PI * (z - z0)) / (z1 - z0)), peg = (u: number, z: number, i: number) => b.box('wood', i % 2 ? '#a98d5e' : '#96794c', [x + u - 0.007, at(z) - 0.045, z - 0.006], [x + u + 0.007, at(z) + 0.03, z + 0.006], no);
  const cloths: readonly (readonly [u: number, z: number, wide: number, long: number, colour: Colour])[] = [[-0.62, -45.5, 1.55, 1.3, '#b9b6aa'], [-0.62, -43.6, 1.5, 1.22, '#8fa0a8'], [0.62, -45.9, 0.55, 0.85, '#a8674f'], [0.62, -45.2, 0.55, 0.8, '#b7a77c'], [0.62, -42.5, 1.2, 1.1, '#aeb3a6'], [0, -42.3, 0.5, 0.7, '#6f8a86']];
  cloths.forEach(([u, z, wide, long, colour], i) => {
    b.shape('cloth', colour, washed(wide, long, i + 1), [x + u, at(z) + 0.01, z]);
    for (const s of [-1, 1]) peg(u, z + s * (wide / 2 - 0.05), i);
    b.solid([x + u - 0.05, at(z) - long, z - wide / 2], [x + u + 0.09, at(z), z + wide / 2]); b.touch([x + u - 0.02, at(z) - long, z - wide / 2], [x + u + 0.07, at(z), z + wide / 2]);
  });
  for (const [i, [u, z, colour]] of ([[0.62, -44.2, '#4a5a74'], [0, -44.9, '#8a8f80'], [0, -44.1, '#743f3a']] as const).entries()) {
    const high = at(z) + 0.02;
    b.shape('cloth', colour, garment(0.48, 0.72, 0.13, i + 3), [x + u, high, z]);
    for (const s of [-1, 1]) { b.shape('cloth', colour, sleeve(0.15, 0.56, i * 2 + s), [x + u, high - 0.06, z + s * 0.235]); peg(u, z + s * 0.15, i); }
  }
}

/** Earth behind a low edge of brick, and what came up in it on its own. */
function beds(b: Builder): void {
  const y = KERB, no = { touch: false } as const, [x0, x1, z0, z1] = [-28.1, YARD.x[1], -51.5, -45.4];
  b.box('brick', '#84695d', [x0, y, z0], [x0 + 0.14, y + 0.3, z1], { ...no, grain: 2 }); b.box('brick', '#84695d', [x0 + 0.14, y, z1 - 0.14], [x1, y + 0.3, z1], { ...no, grain: 0 });
  b.box('matte', '#2e2418', [x0 + 0.14, y, z0], [x1, y + 0.23, z1 - 0.14], no); b.solid([x0, y, z0], [x1, y + 0.3, z1]); b.touch([x0, y, z0], [x1, y + 0.3, z1]);
  for (let i = 0; i < 34; i++) { const r = (k: number) => chance(i, 70 + k), s = 0.03 + 0.05 * r(3); b.ball('matte', ['#33281b', '#3b2e1f', '#271e14'][i % 3]!, [x0 + 0.2 + r(1) * 1.2, y + 0.225, z0 + 0.1 + r(2) * 5.7], [s, s * 0.45, s * 1.1]); }
  for (let i = 0; i < 190; i++) {
    // Tufts of blades, most of them yellow by now.
    const tuft = i % 19, r = (k: number) => chance(i, 80 + k), tx = x0 + 0.3 + chance(tuft, 91) * 1.0, tz = z0 + 0.25 + chance(tuft, 92) * 5.4, a = r(1) * 6.28, high = 0.16 + 0.3 * r(2) * (0.6 + chance(tuft, 93)), out = 0.02 + 0.06 * r(3);
    b.box('matte', ['#6f6a35', '#56602f', '#8a7a42', '#48552b'][i % 4]!, [tx + Math.cos(a) * out - 0.005, y + 0.22, tz + Math.sin(a) * out - 0.001], [tx + Math.cos(a) * out + 0.005, y + 0.22 + high, tz + Math.sin(a) * out + 0.001], { ...no, grain: 1, turn: [Math.sin(a) * 0.35, a, -Math.cos(a) * 0.35] });
  }
}

/** The shed from outside. What it hides is in Shed.ts. */
function hut(b: Builder): void {
  const { x: [x0, x1], z: [back, face], door: [d0, d1], window: [w0, w1], sill: [s0, s1] } = SHED, y = KERB, no = { touch: false } as const, front = face + 0.1, high = 2.52, low = 2.42;
  const plank = (i: number) => ['#6b5b45', '#75644b', '#62533f', '#7d6b50'][Math.floor(chance(i, 21) * 4)]!;
  const n = Math.round((x1 - x0 + 0.24) / 0.15), wide = (x1 - x0 + 0.24) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 - 0.12 + i * wide + 0.003, c = a + wide - 0.006, t = 0.006 * (i % 2), piece = (p: number, q: number, e = a, f = c) => { if (q - p > 0.02 && f - e > 0.01) b.box('wood', plank(i), [e, y + p, face + 0.06], [f, y + q, front + t], { ...no, grain: 1 }); };
    // Cut off where the door and the window are.
    const cuts = [[d0 - 0.005, d1 + 0.005, 0.02, 2.06], [w0, w1, s0, s1]].find(([p, q]) => c > p! && a < q!);
    if (!cuts) { piece(0.05, high); continue; }
    const [p, q, from, to] = cuts as [number, number, number, number];
    piece(0.05, from, Math.max(a, p), Math.min(c, q)); piece(to, high, Math.max(a, p), Math.min(c, q)); piece(0.05, high, a, Math.min(c, p)); piece(0.05, high, Math.max(a, q), c);
  }
  for (const [s, x] of [[-1, x0 - 0.1], [1, x1 + 0.1]] as const) {
    const m = Math.round((front - back) / 0.15), w = (front - back) / m;
    for (let i = 0; i < m; i++) b.box('wood', plank(i + 40 * s), [Math.min(x, x + s * 0.03), y + 0.05, back + i * w + 0.003], [Math.max(x, x + s * (0.03 + 0.005 * (i % 2))), y + low + 0.1, back + (i + 1) * w - 0.003], { ...no, grain: 1 });
  }
  for (const x of [x0 - 0.13, x1 + 0.05]) b.box('wood', '#54462f', [x, y, front - 0.03], [x + 0.08, y + high, front + 0.03], { ...no, grain: 1 });
  // Frames around the door and the window.
  const strip = (a: number, p: number, c: number, q: number) => b.box('wood', '#4f5d52', [a, y + p, front - 0.01], [c, y + q, front + 0.03], { ...no, round: 0.004 });
  strip(d0 - 0.08, 0, d0 - 0.002, 2.14); strip(d1 + 0.002, 0, d1 + 0.08, 2.14); strip(d0 - 0.08, 2.062, d1 + 0.08, 2.14);
  strip(w0 - 0.07, s0 - 0.07, w0, s1 + 0.07); strip(w1, s0 - 0.07, w1 + 0.07, s1 + 0.07); strip(w0, s1, w1, s1 + 0.07); strip(w0 - 0.1, s0 - 0.07, w1 + 0.1, s0);
  b.box('concrete', '#8a857a', [d0 - 0.15, y, front - 0.02], [d1 + 0.15, y + 0.05, front + 0.34], { ...no, round: 0.012 });
  // Corrugated sheets that lean back to the wall. The rain runs into a barrel.
  const lean = Math.atan2(0.14, front + 0.3 - back), sheets = Math.round((x1 - x0 + 0.7) / 0.076);
  for (let i = 0; i < sheets; i++) { const x = x0 - 0.35 + (i + 0.5) * 0.076; b.tube('metal', i % 9 === 4 || i % 13 === 7 ? '#7a5138' : '#777b76', [x, y + high + 0.03, (front + 0.3 + back) / 2], front + 0.3 - back, 0.026, 0.026, { ...no, turn: [Math.PI / 2 - lean, 0, 0], segments: 8 }); }
  b.box('metal', '#5f625d', [x0 - 0.35, y + high - 0.01, back], [x1 + 0.35, y + high + 0.02, front + 0.3], { ...no, turn: [-lean, 0, 0] });
  b.box('wood', '#4f5d52', [x0 - 0.35, y + high - 0.06, front + 0.27], [x1 + 0.35, y + high + 0.08, front + 0.3], no);
  b.touch([x0 - 0.3, y + 2.35, back], [x1 + 0.3, y + 2.7, front + 0.3]);
  const [rx, rz] = [x1 + 0.52, front - 0.35];
  b.tube('matte', '#2f4a44', [rx, y + 0.45, rz], 0.9, 0.29, 0.26, { open: true, segments: 26 }); b.tube('gloss', '#1c2422', [rx, y + 0.78, rz], 0.004, 0.275, 0.275, { ...no, segments: 26 }); for (const h of [0.2, 0.68]) b.tube('matte', '#28403b', [rx, y + h, rz], 0.035, 0.296, 0.292, { ...no, open: true, segments: 26 });
  b.solid([rx - 0.27, y, rz - 0.27], [rx + 0.27, y + 0.9, rz + 0.27]);
  // Boards that lean against the side.
  for (let i = 0; i < 6; i++) b.box('wood', ['#9a835f', '#86714f', '#a58d68'][i % 3]!, [x0 - 0.36 + i * 0.012, y + 0.02, back + 0.5 + i * 0.19], [x0 - 0.334 + i * 0.012, y + 1.75 + 0.3 * chance(i, 33), back + 0.66 + i * 0.19], { ...no, grain: 1, turn: [0, 0, -0.11] });
  b.solid([x0 - 0.45, y, back + 0.45], [x0 - 0.1, y + 1.7, back + 1.7]);
}
