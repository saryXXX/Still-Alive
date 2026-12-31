import type { Vec3 } from '../../physics/Physics';
import type { Builder, Colour } from '../apartment/Builder';
import { en } from '../../i18n/en';
import { across, blocksOf, wires } from './barrier';
import { CEIL, FrontBuilder, groundFloors, row, type Front, type FrontKit, type FrontLook, type Wall } from './fronts';
import { SHELTER, BLOCK, BLOCK_EDGE, BULGE, FRONT, HOUSES, KERB, STREET, WEST_HOUSE, type BlockSector } from './layout';

/** Lamps of this street, far enough from the first one that no light ends at the border between them. */
export const BLOCK_LAMPS: readonly Vec3[] = [[-45.2, KERB, -4.9], [-52.4, KERB, -26.6], [-68.4, KERB, -4.9], [-78.6, KERB, -22.6]];
/** Trees in the pavement: where, how high, and which way their branches turn. */
export const TREES: readonly { at: Vec3; high: number; turn: number }[] = [
  { at: [-39.4, KERB, -3.75], high: 6.4, turn: 0.4 }, { at: [-57.2, KERB, -3.75], high: 7.2, turn: 2.1 }, { at: [-74.2, KERB, -3.75], high: 6.1, turn: 4.4 }, { at: [-83.4, KERB, -3.8], high: 6.9, turn: 1.2 },
  { at: [-47.6, KERB, -27.0], high: 5.6, turn: 3.3 }, { at: [-66.4, KERB, -23.1], high: 6.6, turn: 5.2 },
];
/** The bus shelter on the south side: from and to in X, and its back and front in Z. */
const NEAR = -40, STONE = '#7f786b', S = Math.PI / 2;

/** Everything in the street behind the west barrier that is made of plain shapes. It is worked out before publishing, and again while playing for what stops people. */
export function buildShell(kit: FrontKit, sector: BlockSector): void {
  const { b } = kit, near = sector === 's:0:0', [x0, x1] = near ? [BLOCK_EDGE, BLOCK.seam] : [BLOCK.west, BLOCK_EDGE];
  ground(b, x0, x1);
  if (near) nearHouses(kit); else farHouses(kit);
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

function nearHouses(kit: FrontKit): void {
  const { b } = kit, { names } = en.signs, south = new FrontBuilder(kit, FRONT, -1);
  // The rest of number 17, whose other half stands on the first street.
  groundFloors(b, FRONT, -1, [span(-35.1, -33.9, 'wall'), span(-33.9, -31, 'window')], '#947f78', 'brick');
  between(b, -37, -35.1, FRONT + 0.05, -1, 2.7, '#8f7d74', 'brick');
  pipe(b, -35.25, FRONT, -1); pipe(b, -61.2, FRONT, -1);
  // Number 15, a workshop once. A launderette moved into its east end.
  groundFloors(b, FRONT, -1, [
    span(-61, -60, 'wall'), span(-60, -56.6, 'factory'), span(-56.6, -53.2, 'factory'), span(-53.2, -48.6, 'gate'), span(-48.6, -45.2, 'hatch'), span(-45.2, -43.4, 'wall'), span(-43.4, -40.6, 'window-painted'), span(-40.6, -38.4, 'door'), span(-38.4, -37, 'wall'),
  ], '#857a74', 'oldBrick');
  south.closed(-43.5, -40.5, look('#23566b', '#3d7d95', '#2f7f9c', names.wash, HAND));
  between(b, -62, -61, FRONT + 0.05, -1, 2.7, '#8f8a80', 'plaster');
  // Number 13 goes on in the next part.
  groundFloors(b, FRONT, -1, [span(BLOCK_EDGE, -62, 'wall')], CONCRETE, 'plaster');
  shelter(b);

  const { x: [w0, w1], front } = HOUSES[22], north = new FrontBuilder(kit, front, 1);
  groundFloors(b, front, 1, [span(w0, w0 + 0.7, 'wall'), span(w0 + 0.7, w0 + 4.1, 'window-painted'), span(w0 + 4.1, w0 + 6.1, 'entrance'), span(w0 + 6.1, w0 + 8.2, 'door'), span(w0 + 8.2, w1 - 0.6, 'window'), span(w1 - 0.6, w1, 'wall')], '#a89a86', 'brick');
  north.closed(w0 + 0.75, w0 + 4.05, look('#7a4a22', '#9c6b38', '#a5713a', names.baker, HAND)); north.closed(w0 + 8.3, w1 - 0.6, look('#2d3240', '#4b5266', '#4e566d', names.clocks));
  side(b, w0, -1, front, '#a89a86', 'brick'); side(b, w1, 1, front, '#a89a86', 'brick');
  // The way to the courtyard: cobbles behind a fence of wire.
  b.box('cobbles', '#ffffff', [w1 + 0.1, KERB, NEAR], [WEST_HOUSE.x[0], KERB + 0.008, front], { touch: false, grain: 0 });
  // Boards around a gap where nothing was ever built.
  hoarding(b, HOUSES[24].x[1], w0, -27.2);
  groundFloors(b, HOUSES[24].front, 1, [span(BLOCK_EDGE, HOUSES[24].x[1], 'wall')], PALE, 'concrete');
  side(b, HOUSES[24].x[1], 1, HOUSES[24].front, PALE, 'concrete');
}
const CONCRETE = '#c4bdaf', PALE = '#b3aa9b';

function farHouses(kit: FrontKit): void {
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
