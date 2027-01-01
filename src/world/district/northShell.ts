import { en } from '../../i18n/en';
import type { Vec3 } from '../../physics/Physics';
import type { Builder, Colour } from '../apartment/Builder';
import { across, blocksOf, wires } from './barrier';
import { FrontBuilder, groundFloors, row, type Front, type FrontKit, type FrontLook, type Wall } from './fronts';
import { CORNER, GARAGE, KERB, NORTH, NORTH_HOUSES, PARK, WEST_HOUSE, YARD, type NorthPart } from './layout';
import { SideFront, turnedKit } from './turned';

/** Lamps of the avenue and of the park. Each place has a light of its own, so none stands close to the border between them. */
export const AVENUE_LAMPS: readonly Vec3[] = [[11.0, KERB, -47.6], [-1.25, KERB, -60], [28.6, KERB, -70.9], [-1.25, KERB, -90.5]];
export const PARK_LAMPS: readonly Vec3[] = [[-24.6, KERB, -45.2], [-33.9, KERB, -57.6], [-31.6, KERB, -72.2], [-34.4, KERB, -86.4]];
export interface Tree { at: Vec3; high: number; turn: number }
export const AVENUE_TREES: readonly Tree[] = [
  { at: [-1.25, KERB, -56.2], high: 7.4, turn: 0.7 }, { at: [-1.25, KERB, -63.6], high: 6.8, turn: 2.9 }, { at: [-1.25, KERB, -84.2], high: 7.6, turn: 4.1 }, { at: [-1.25, KERB, -97.2], high: 6.6, turn: 1.6 },
];
export const PARK_TREES: readonly Tree[] = [
  { at: [-20.4, KERB, -47.4], high: 6.9, turn: 1.1 }, { at: [-37.2, KERB, -61.4], high: 8.2, turn: 2.3 }, { at: [-28.4, KERB, -63.2], high: 6.6, turn: 5.1 }, { at: [-37.0, KERB, -75.2], high: 8.8, turn: 0.2 }, { at: [-30.9, KERB, -82.6], high: 7.3, turn: 3.6 }, { at: [-37.3, KERB, -88.8], high: 7.9, turn: 4.7 },
];
/** Ways that feet have trodden through the park, from its south half and from its north half. */
export const PARK_PATHS: Readonly<Record<'south' | 'north', readonly (readonly (readonly [number, number])[])[]>> = {
  south: [[[PARK.gate + 0.4, -53.35], [-31.6, -53.35], [-33.2, -56.4], [-33.2, -60.6], [-32.2, NORTH.edge]], [[-31.25, PARK.z[1]], [-31.4, -53.35]]],
  north: [[[-32.2, NORTH.edge], [-32.4, -68.6], [-33.4, -76], [-33.8, -84], [-33.2, -90.6]], [[-28.6, -72.4], [-32.9, -72.4]]],
};
/** Grass and leaves, at a point of the world. */
export function isSoft(x: number, z: number): boolean {
  const { strip } = NORTH;
  if (x > NORTH.west) return x > strip.x[0] && x < strip.x[1] && strip.z.some(([a, c]) => z > a + 1.6 && z < c - 1.6);
  if (x > NORTH_HOUSES.park.x[0] || z > PARK.z[1] || (x > PARK.x[1] && z < PARK.lane[1])) return false;
  return ![...PARK_PATHS.south, ...PARK_PATHS.north].some((points) => points.some(([x1, z1], i) => {
    if (!i) return false;
    const [x0, z0] = points[i - 1]!, a = x1 - x0, c = z1 - z0, t = Math.min(1, Math.max(0, ((x - x0) * a + (z - z0) * c) / (a * a + c * c)));
    return Math.hypot(x - x0 - a * t, z - z0 - c * t) < 0.75;
  }));
}
/** A bus that somebody left across the road, or had to. */
export const BUS = { at: [-3.4, 0, -73.9] as Vec3, turn: 0.22, size: [11.2, 2.95, 2.5] as Vec3 };

const STONE = '#7f786b', quiet = { touch: false } as const, EDGE = NORTH.edge;
const chance = (i: number, k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
const span = (from: number, to: number, kind: Front['kind']): Front => ({ from, to, kind });
const look = (paint: string, trim: string, stripe: string, name: string, font?: string): FrontLook => ({ paint, trim, gilt: '#d3a94f', stripes: ['#ded5bf', stripe], name, small: '', ...(font ? { font } : {}) });
const HAND = '"Segoe Script", "Brush Script MT", cursive', SLAB = 'Bahnschrift, "Arial Narrow", sans-serif';
export const WALLS = { park: '#b3a58c', tower: '#a79f93', market: '#b4aea2', garage: '#8b807a', west: '#a39a8c', corner: '#8d7f7a' } as const;

/** Everything north of the avenue's barrier that is made of plain shapes, a part at a time. */
export function buildNorth(kit: FrontKit<Builder>, part: NorthPart): void {
  if (part === 'n:0') avenueSouth(kit); else if (part === 'n:1') avenueNorth(kit); else if (part === 'p:0') parkSouth(kit); else parkNorth(kit);
}

// ---------------------------------------------------------------- ground

type Box2 = readonly [x0: number, z0: number, x1: number, z1: number];
function asphalt(b: Builder, [x0, z0, x1, z1]: Box2): void {
  b.box('asphalt', '#ffffff', [x0, -0.3, z0], [x1, 0, z1], { ...quiet, grain: 0 }); b.physics.addBox([x0, -1, z0], [x1, 0, z1], 3);
}
function raised(b: Builder, [x0, z0, x1, z1]: Box2, material: 'pavement' | 'cobbles' | 'grass' | 'leaves' | 'asphalt' = 'pavement', colour: Colour = '#d8d2c6'): void {
  b.box(material, colour, [x0, 0, z0], [x1, KERB, z1], { ...quiet, grain: 0 }); b.physics.addBox([x0, -0.5, z0], [x1, KERB, z1], 3);
}
const PIECE = 2.4;
/** Kerb stones along X or Z, in front of an edge. */
function kerb(b: Builder, along: 'x' | 'z', at: number, from: number, to: number, out: 1 | -1): void {
  const n = Math.max(1, Math.round((to - from) / PIECE)), a = Math.min(at, at + out * 0.14), c = Math.max(at, at + out * 0.14);
  for (let i = 0; i < n; i++) {
    const p = from + ((to - from) * i) / n, q = from + ((to - from) * (i + 1)) / n - 0.006;
    b.box('concrete', '#b1aa9c', along === 'x' ? [p, 0, a] : [a, 0, p], along === 'x' ? [q, KERB + 0.004, c] : [c, KERB + 0.004, q], { ...quiet, round: 0.02 });
  }
}
/** Paint on the road, worn away where wheels went. */
function paint(b: Builder, [x0, z0, x1, z1]: Box2): void {
  const wide = x1 - x0 > z1 - z0, long = wide ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(long / 0.5));
  for (let i = 0; i < n; i++) {
    const seed = chance(x0 + i, z0);
    if (seed < 0.14) continue;
    const p = (i + 0.02) / n, q = (i + 0.98) / n;
    b.box('matte', seed > 0.6 ? '#8f8c82' : '#7c7a72', wide ? [x0 + long * p, 0, z0] : [x0, 0, z0 + long * p], wide ? [x0 + long * q, 0.004, z1] : [x1, 0.004, z0 + long * q], quiet);
  }
}
function drain(b: Builder, x: number, z: number): void {
  b.box('metal', '#3a3935', [x, 0.001, z], [x + 0.6, 0.012, z + 0.39], quiet);
  for (let i = 1; i < 6; i++) b.box('matte', '#0e0e0d', [x + i * 0.1 - 0.02, 0.01, z + 0.05], [x + i * 0.1 + 0.02, 0.014, z + 0.35], quiet);
}
/** Leaves, and paper here and there. `place` says where the next one lies, or nothing. */
function litter(b: Builder, count: number, seed: number, place: (r: (k: number) => number, i: number) => readonly [x: number, z: number, y: number] | null, paper = 9): void {
  for (let i = 0; i < count; i++) {
    const r = (k: number) => chance(i + seed * 131, k), at = place(r, i), leaf = i % paper > 0, s = leaf ? 0.03 + r(2) * 0.03 : 0.07 + r(2) * 0.07;
    if (!at) continue;
    const [x, z, y] = at;
    b.box(leaf ? 'matte' : 'cloth', leaf ? ['#6b4a26', '#8a662c', '#54401f', '#9a5a24'][i % 4]! : '#b9b3a3', [x - s, y + 0.002, z - s * 0.7], [x + s, y + 0.006, z + s * 0.7], { ...quiet, turn: [0, r(4) * 6, 0] });
  }
}
/** Around the foot of a tree, as far as its leaves fall. */
const below = (trees: readonly Tree[], r: (k: number) => number, i: number): [number, number] => { const { at } = trees[i % trees.length]!, a = r(5) * 6.28, out = 0.3 + 3 * Math.sqrt(r(6)); return [at[0] + Math.cos(a) * out, at[2] + Math.sin(a) * out]; };
function pit(b: Builder, x: number, z: number): void {
  b.box('matte', '#2b231a', [x - 0.55, KERB, z - 0.55], [x + 0.55, KERB + 0.006, z + 0.55], quiet);
  for (const s of [-1, 1]) { b.box('metal', '#3a3833', [x - 0.6, KERB, z + s * 0.57 - 0.03], [x + 0.6, KERB + 0.014, z + s * 0.57 + 0.03], quiet); b.box('metal', '#3a3833', [x + s * 0.57 - 0.03, KERB, z - 0.6], [x + s * 0.57 + 0.03, KERB + 0.014, z + 0.6], quiet); }
}
/** The planted strip between the two roads: grass inside a kerb, rounded off with cobbles at both ends. */
function strip(b: Builder, [z0, z1]: readonly [number, number], trees: readonly Tree[]): void {
  const [x0, x1] = NORTH.strip.x, turf = 1.6;
  raised(b, [x0, z0 + turf, x1, z1 - turf], 'grass', '#ffffff'); raised(b, [x0, z0, x1, z0 + turf], 'cobbles', '#ffffff'); raised(b, [x0, z1 - turf, x1, z1], 'cobbles', '#ffffff');
  kerb(b, 'z', x0, z0, z1, -1); kerb(b, 'z', x1, z0, z1, 1); kerb(b, 'x', z0, x0 - 0.14, x1 + 0.14, -1); kerb(b, 'x', z1, x0 - 0.14, x1 + 0.14, 1);
  for (const { at } of trees) { b.box('leaves', '#ffffff', [at[0] - 1.25, KERB, at[2] - 1.5], [at[0] + 1.25, KERB + 0.008, at[2] + 1.5], { ...quiet, grain: 0 }); }
}

// ---------------------------------------------------------------- walls

/** A garden wall with a coping of stone. Nobody climbs it. */
function wall(b: Builder, [x0, z0, x1, z1]: Box2, colour: Colour, material: Wall = 'brick', high = 2.85): void {
  const along = z1 - z0 > x1 - x0;
  b.box(material, colour, [x0, 0, z0], [x1, KERB + high, z1], { ...quiet, grain: along ? 2 : 0 });
  b.box('concrete', STONE, [x0 - 0.05, KERB + high, z0 - 0.05], [x1 + 0.05, KERB + high + 0.09, z1 + 0.05], { ...quiet, round: 0.012 }); b.box('concrete', STONE, [x0 - 0.03, 0, z0 - 0.03], [x1 + 0.03, KERB + 0.3, z1 + 0.03], quiet);
  for (let u = (along ? z0 : x0) + 1.6; u < (along ? z1 : x1) - 1; u += 3.6) b.box(material, colour, along ? [x0 - 0.07, 0, u] : [u, 0, z0 - 0.07], along ? [x1 + 0.07, KERB + high, u + 0.36] : [u + 0.36, KERB + high, z1 + 0.07], { ...quiet, grain: 1 });
  b.solid([x0, 0, z0], [x1, 6, z1]); b.touch([x0, 0, z0], [x1, KERB + high, z1]);
}
function ivy(b: Builder, along: 'x' | 'z', at: number, middle: number, wide: number, out: 1 | -1, count: number, seed: number): void {
  for (let i = 0; i < count; i++) {
    const r = (k: number) => chance(i + seed * 97, 40 + k), u = r(1) + r(2) - 1, high = 3.1 * Math.sqrt(r(3)) * (1 - Math.abs(u) * 0.55), s = 0.06 + 0.06 * r(4), colour = ['#2f4022', '#3c4d28', '#5a3b22', '#6b2f20', '#4a5a2e'][i % 5]!, d = at + out * (0.04 + r(8) * 0.07), m = middle + u * wide;
    const [x, z] = along === 'x' ? [m, d] : [d, m];
    b.box('matte', colour, [x - s / 2, KERB + high - s / 2, z - 0.003], [x + s / 2, KERB + high + s / 2, z + 0.003], { ...quiet, turn: [(r(5) - 0.5) * 1.1, (along === 'x' ? 0 : Math.PI / 2) + r(6) - 0.5, (r(7) - 0.5) * 1.1] });
  }
}
/** Boards on posts, painted once. Along X or Z, and seen from `out`. */
function boards(b: Builder, along: 'x' | 'z', at: number, from: number, to: number, out: 1 | -1): void {
  const n = Math.round((to - from) / 0.24), wide = (to - from) / n;
  const put = (u0: number, y0: number, d0: number, u1: number, y1: number, d1: number, colour: Colour) => { const [p, q] = [Math.min(at + out * d0, at + out * d1), Math.max(at + out * d0, at + out * d1)]; b.box('wood', colour, along === 'x' ? [u0, KERB + y0, p] : [p, KERB + y0, u0], along === 'x' ? [u1, KERB + y1, q] : [q, KERB + y1, u1], { ...quiet, grain: u1 - u0 > y1 - y0 ? (along === 'x' ? 0 : 2) : 1 }); };
  for (let i = 0; i < n; i++) { const r = chance(i, 11 + at), u = from + i * wide; put(u + 0.004, 0.04, 0, u + wide - 0.004, 2.35 + 0.05 * chance(i, 5), 0.022 + 0.006 * (i % 2), r > 0.8 ? '#8d7a5e' : r > 0.45 ? '#6f7a6c' : '#65705f'); }
  for (const y of [0.45, 1.95]) put(from, y, -0.05, to, y + 0.09, 0, '#7d6a50');
  put(from, 2.38, -0.04, to, 2.42, 0.06, '#8a7657');
  for (let u = from + 1.2; u < to; u += 3) put(u, 0, -0.14, u + 0.1, 2.3, -0.05, '#7d6a50');
  const box = (d0: number, y: number, d1: number): [Vec3, Vec3] => { const p = Math.min(at + out * d0, at + out * d1), q = Math.max(at + out * d0, at + out * d1); return along === 'x' ? [[from, 0, p], [to, y, q]] : [[p, 0, from], [q, y, to]]; };
  b.solid(...box(-0.08, 5, 0.05)); b.touch(...box(-0.08, KERB + 2.4, 0.05));
}

// ---------------------------------------------------------------- avenue

/** Concrete for the far ends. They are models, so they stand in Avenue.ts. */
export const farBlocks = (): { at: Vec3; turn: number }[] => [
  ...blocksOf([NORTH.west + 0.1, 0, NORTH.end], [14.0, 0, NORTH.end], 0, (x) => (x < NORTH.road[0] || x > NORTH.road[1] ? KERB : 0)),
  ...blocksOf([NORTH.east, 0, NORTH.first.z[1] - 0.2], [NORTH.east, 0, -49.9], Math.PI / 2, (_x, z) => (z > NORTH.first.road[1] ? KERB : 0)),
  ...blocksOf([NORTH.east, 0, NORTH.second.z[1] - 0.2], [NORTH.east, 0, NORTH.second.z[0] + 0.2], Math.PI / 2, (_x, z) => (z > NORTH.second.road[1] || z < NORTH.second.road[0] ? KERB : 0)),
];
function line(b: Builder, along: 'x' | 'z', at: number, from: number, to: number): void {
  const place = across(along, at), [p, q] = [place(from, 0, -0.3), place(to, 4, 0.4)];
  wires(b, along, at, from, to);
  b.solid([Math.min(p[0], q[0]), 0, Math.min(p[2], q[2])], [Math.max(p[0], q[0]), 4, Math.max(p[2], q[2])]);
}

function avenueSouth(kit: FrontKit<Builder>): void {
  const { b } = kit, { seam, west, road: [r0, r1], east, first: { road: [s0, s1] } } = NORTH, { market, annexe, park } = NORTH_HOUSES, top = seam, far = 48, { names } = en.signs;
  asphalt(b, [west, EDGE, far, top]);
  raised(b, [west, EDGE, r0, top]); raised(b, [r1, s1, far, top]); raised(b, [r1, EDGE, market.x[0], s0]); raised(b, [market.x[0], annexe.z[1], far, s0]);
  kerb(b, 'z', r0, EDGE, top, 1); kerb(b, 'z', r1, s1, top, -1); kerb(b, 'z', r1, EDGE, s0, -1); kerb(b, 'x', s1, r1, far, -1); kerb(b, 'x', s0, r1, far, 1);
  for (let z = -52; z > EDGE; z -= 4) for (const x of [-7.4, 4.9]) paint(b, [x - 0.07, z - 2, x + 0.07, z]);
  for (let x = 13; x < 38; x += 4) paint(b, [x, (s0 + s1) / 2 - 0.07, x + 2, (s0 + s1) / 2 + 0.07]);
  // Where people crossed: over the side street, and over the avenue to the square.
  for (let i = 0; i < 7; i++) paint(b, [10.0, s1 - 0.8 - i * 1.05, 12.6, s1 - 0.3 - i * 1.05]);
  for (let i = 0; i < 20; i++) paint(b, [r0 + 0.7 + i * 1.05, -51.6, r0 + 1.2 + i * 1.05, -49.2]);
  for (const [x, z] of [[r0 + 0.16, -46.4], [r0 + 0.16, -58.2], [r1 - 0.76, -57.4], [20, s0 + 0.16], [31, s1 - 0.55]] as const) drain(b, x, z);
  strip(b, NORTH.strip.z[0], AVENUE_TREES.slice(0, 2));
  litter(b, 300, 1, (r, i) => {
    if (i % 2) { const [x, z] = below(AVENUE_TREES.slice(0, 2), r, i); return z > EDGE ? [x, z, x > NORTH.strip.x[0] && x < NORTH.strip.x[1] && z < NORTH.strip.z[0][1] ? KERB + 0.008 : 0] : null; }
    const z = EDGE + 0.2 + r(1) * (top - EDGE - 0.4);
    return i % 4 ? [r0 + 0.16 + r(3) ** 2 * 1.5, z, 0] : [west + 0.3 + r(3) * 1.3, z, KERB];
  });
  litter(b, 90, 2, (r, i) => { const x = r1 + 1 + r(1) * 28; return i % 2 ? [x, s0 + 0.16 + r(3) ** 2 * 1.3, 0] : [x, top - 0.2 - r(3) * 1.6, KERB]; }, 4);

  // The back of the corner house, whose front is the pharmacy, and boards where its courtyard opens.
  groundFloors(b, CORNER.front - 12, -1, [span(CORNER.x[0], 13.4, 'wall'), span(13.4, 16.2, 'barred'), span(16.2, 19, 'barred'), span(19, 21.6, 'entrance'), span(21.6, 24.4, 'planks'), span(24.4, 27.2, 'barred'), span(27.2, CORNER.x[1], 'wall')], WALLS.corner, 'brick');
  raised(b, [CORNER.x[0], top, CORNER.x[1], CORNER.front - 11.9]);
  const sideOf = new SideFront(kit, CORNER.x[0], -1); sideOf.floors([span(top, CORNER.front - 12, 'wall')], WALLS.corner, 'brick');
  boards(b, 'x', top, CORNER.x[1], 41, -1);
  supermarket(kit);
  // The house by the park, from the avenue.
  const side = new SideFront(kit, park.x[1], 1), [z0, z1] = park.z;
  side.floors([span(z0, z0 + 0.7, 'wall'), span(z0 + 0.7, z0 + 4.1, 'planks'), span(z0 + 4.1, z0 + 7.9, 'papered'), span(z0 + 7.9, z1 - 0.6, 'papered'), span(z1 - 0.6, z1, 'wall')], WALLS.park, 'plaster');
  side.shops.closed(...side.span(z0 + 0.75, z0 + 4.05), look('#6b3f1d', '#8d5a2f', '#9a5f2c', names.photo, SLAB));
  side.shops.closed(...side.span(z0 + 4.25, z1 - 0.65), look('#274236', '#3f6252', '#3d6a52', names.parc, HAND));
  // The corner house of the first street ends here.
  const old = new SideFront(kit, WEST_HOUSE.x[1], 1); old.floors([span(PARK.square.z[1], top, 'wall')], WALLS.west, 'brick');
  raised(b, [WEST_HOUSE.x[1], PARK.square.z[1], west, top]);
  line(b, 'z', east, -49.9, top);
}

/** Glass from one end to the other, hung with newspaper. Whoever closed it meant to come back. */
function supermarket(kit: FrontKit<Builder>): void {
  const { b } = kit, { market: { x: [x0, x1], z: [z0, z1] }, annexe } = NORTH_HOUSES, side = new SideFront(kit, x0, -1), face = new FrontBuilder(kit, z1, 1), brand = { ...look('#7c1f1d', '#99423a', '#9c3b30', en.signs.tilia[0]!, SLAB), small: en.signs.tilia[1]! };
  side.floors([span(z0, z0 + 0.7, 'wall'), span(z0 + 0.7, z0 + 3.9, 'papered'), span(z0 + 3.9, z0 + 7.1, 'papered'), span(z0 + 7.1, z0 + 10, 'parted'), span(z0 + 10, z0 + 13.2, 'papered'), span(z0 + 13.2, z1, 'wall')], WALLS.market, 'concrete');
  side.shops.fascia(...side.span(z0 + 0.5, z1 - 0.5), 2.86, 3.42, brand);
  for (const z of [z0 + 3, z0 + 8.5, z0 + 12.4]) side.shops.lamp(side.along(z), 3.5);
  // A concrete roof over the door, on two posts.
  const [a, c] = side.span(z0 + 6.9, z0 + 10.2), t = side.kit.b, f = x0 * -1;
  t.box('concrete', '#a9a49a', [a, KERB + 2.72, f], [c, KERB + 2.84, f + 1.5], { ...quiet, round: 0.012 });
  for (const u of [a + 0.12, c - 0.12]) { t.tube('metal', '#8f9492', [u, KERB + 1.36, f + 1.36], 2.72, 0.04, 0.04, { ...quiet, segments: 14 }); t.solid([u - 0.06, KERB, f + 1.3], [u + 0.06, KERB + 2.7, f + 1.42]); }
  groundFloors(b, z1, 1, [span(x0, x0 + 1.2, 'wall'), span(x0 + 1.2, x0 + 4.4, 'papered'), span(x0 + 4.4, x0 + 7.6, 'papered'), span(x0 + 7.6, x0 + 10.6, 'wall'), span(x0 + 10.6, x0 + 12.6, 'barred'), span(x0 + 12.6, x1, 'barred')], WALLS.market, 'concrete');
  face.fascia(x0 + 0.9, x0 + 7.9, 2.86, 3.42, { ...brand, small: '' });
  // The store behind: one floor, a flat roof, and a ramp where lorries stopped.
  const { x: [e0, e1], z: [n0, n1] } = annexe, high = 3.82;
  groundFloors(b, n1, 1, [span(e0, e0 + 1, 'wall'), span(e0 + 1, e0 + 5, 'raised'), span(e0 + 5, e0 + 7.2, 'nailed'), span(e0 + 7.2, e1, 'wall')], '#9f988b', 'concrete');
  new SideFront(kit, x1, 1).floors([span(n1, z1, 'wall')], WALLS.market, 'concrete');
  b.box('matte', '#3a3936', [e0, 3.5, n0], [e1 + 0.06, 3.6, n1], { ...quiet, grain: 0 });
  for (const [p, q, r, s] of [[e0, n1 - 0.24, e1 + 0.06, n1 + 0.08], [e0, n0 - 0.08, e1 + 0.06, n0 + 0.24], [e1 - 0.2, n0, e1 + 0.08, n1]] as const) b.box('concrete', '#a19a8e', [p, 3.5, q], [r, high + 0.14, s], quiet);
  for (const [x, z, w] of [[33, -60.4, 1.1], [36.2, -64.3, 0.8]] as const) { b.box('metal', '#8d918e', [x - w, 3.6, z - 0.6], [x + w, 4.35, z + 0.6], { ...quiet, round: 0.02 }); b.tube('metal', '#5a5d5b', [x - w * 0.35, 4.37, z], 0.05, 0.4, 0.4, { ...quiet, segments: 20 }); }
  // The ramp: a platform at the height of a lorry, an edge of rubber, and steps.
  const [p0, p1] = [e0 + 0.9, e0 + 7.3], deep = n1 + 2.0;
  b.box('concrete', '#968f83', [p0, KERB, n1 + 0.07], [p1, KERB + 0.06, deep], { ...quiet, round: 0.02, grain: 0 });
  for (let i = 0; i < 12; i++) b.box('matte', i % 2 ? '#26231f' : '#b9a238', [p0 + ((p1 - p0) * i) / 12, KERB + 0.06, deep - 0.16], [p0 + ((p1 - p0) * (i + 1)) / 12, KERB + 0.063, deep - 0.03], quiet);
  for (const x of [e0 + 1.05, e0 + 4.75]) { b.tube('metal', '#b9a238', [x + 0.05, KERB + 0.45, n1 + 0.5], 0.9, 0.06, 0.06, { ...quiet, segments: 14 }); for (const y of [0.3, 0.62]) b.tube('matte', '#26231f', [x + 0.05, KERB + y, n1 + 0.5], 0.12, 0.0615, 0.0615, { ...quiet, segments: 14 }); b.solid([x - 0.03, KERB, n1 + 0.42], [x + 0.13, KERB + 0.9, n1 + 0.58]); }
}

function avenueNorth(kit: FrontKit<Builder>): void {
  const { b } = kit, { back, west, end, road: [r0, r1], east, second: { z: [q0, q1], road: [s0, s1] } } = NORTH, { market, annexe, garage, garageYard, tower } = NORTH_HOUSES, far = 48, { names } = en.signs;
  asphalt(b, [west, back, far, EDGE]);
  raised(b, [west, back, r0, EDGE]); raised(b, [r1, s1, market.x[0], EDGE]); raised(b, [market.x[0], s1, far, market.z[0]]); raised(b, [r1, garage.z[1], far, s0]); raised(b, [r1, back, garage.x[0], garage.z[1]]);
  kerb(b, 'z', r0, back, EDGE, 1); kerb(b, 'z', r1, s1, EDGE, -1); kerb(b, 'z', r1, back, s0, -1); kerb(b, 'x', s1, r1, far, -1); kerb(b, 'x', s0, r1, far, 1);
  for (let z = -80; z > back; z -= 4) for (const x of [-7.4, 4.9]) paint(b, [x - 0.07, z - 2, x + 0.07, z]);
  for (let x = 13; x < 38; x += 4) paint(b, [x, (s0 + s1) / 2 - 0.07, x + 2, (s0 + s1) / 2 + 0.07]);
  for (let i = 0; i < 6; i++) paint(b, [10.0, s1 - 0.8 - i * 1.05, 12.6, s1 - 0.3 - i * 1.05]);
  for (const [x, z] of [[r0 + 0.16, -69.3], [r0 + 0.16, -86.6], [r1 - 0.76, -84], [22, s0 + 0.16], [33, s1 - 0.55]] as const) drain(b, x, z);
  strip(b, NORTH.strip.z[1], AVENUE_TREES.slice(2));
  litter(b, 300, 3, (r, i) => {
    if (i % 2) { const [x, z] = below(AVENUE_TREES.slice(2), r, i); return [x, z, x > NORTH.strip.x[0] && x < NORTH.strip.x[1] ? KERB + 0.008 : 0]; }
    const z = back + 0.2 + r(1) * (EDGE - back - 0.4);
    return i % 4 ? [r0 + 0.16 + r(3) ** 2 * 1.5, z, 0] : [west + 0.3 + r(3) * 1.3, z, KERB];
  });
  litter(b, 90, 4, (r, i) => { const x = r1 + 1 + r(1) * 28; return i % 2 ? [x, s1 - 0.16 - r(3) ** 2 * 1.3, 0] : [x, q0 + 0.2 + r(3) * 1.6, KERB]; }, 4);

  // The supermarket and its store from behind.
  groundFloors(b, market.z[0], -1, [span(market.x[0], 17, 'wall'), span(17, 19.6, 'barred'), span(19.6, 22.2, 'barred'), span(22.2, 24.6, 'wall'), span(24.6, 27, 'nailed'), span(27, market.x[1], 'wall')], WALLS.market, 'concrete');
  groundFloors(b, annexe.z[0], -1, [span(annexe.x[0], annexe.x[0] + 4, 'wall'), span(annexe.x[0] + 4, annexe.x[0] + 7, 'hatch'), span(annexe.x[0] + 7, annexe.x[1] + 0.06, 'wall')], '#9f988b', 'concrete');
  // A garage that was a smithy once: two roller doors to the side street, and a yard behind a wall.
  const { x: [g0, g1], z: [h0, h1] } = garage, south = new FrontBuilder(kit, h1, 1), side = new SideFront(kit, g0, -1);
  groundFloors(b, h1, 1, [span(g0, g0 + 0.6, 'wall'), span(g0 + 0.6, g0 + 4.6, 'roller'), span(g0 + 4.6, g0 + 8.6, 'rolling'), span(g0 + 8.6, g0 + 11, 'nailed'), span(g0 + 11, g1, 'wall')], WALLS.garage, 'oldBrick');
  south.fascia(g0 + 0.5, g0 + 8.7, 3.12, 3.52, look('#26384a', '#425a70', '#3f5a72', en.signs.garage, SLAB));
  side.floors([span(h0, h0 + 0.9, 'wall'), span(h0 + 0.9, h0 + 4.3, 'factory'), span(h0 + 4.3, h0 + 7.7, 'factory'), span(h0 + 7.7, h0 + 11.1, 'hatch'), span(h0 + 11.1, h1, 'wall')], WALLS.garage, 'oldBrick');
  // The yard: a wall with one gate to the street, whose leaves hang in Avenue.ts, a wall behind, and the back of the house next door.
  const [gate, beyond] = GARAGE.gate, [w0, w1] = [h1 - 0.24, h1], y1 = garageYard.x[1], [d0, d1] = GARAGE.door, door = (d0 + d1) / 2;
  raised(b, [g1 - 0.05, h0 - 0.3, y1 + 0.1, h1], 'asphalt', '#ffffff');
  wall(b, [g1, w0, gate, w1], '#8d7468'); wall(b, [beyond, w0, y1 + 0.06, w1], '#8d7468'); wall(b, [g1 - 0.1, h0 - 0.24, y1 + 0.1, h0], '#8d7468');
  new SideFront(kit, g1, 1).floors([span(h0, h0 + 1.4, 'wall'), span(h0 + 1.4, h0 + 4.6, 'factory'), span(h0 + 4.6, door - 0.9, 'wall'), span(door - 0.9, door + 0.9, 'doorway'), span(door + 0.9, h1, 'wall')], WALLS.garage, 'oldBrick');
  new SideFront(kit, y1, -1).floors([span(h0, h0 + 2.2, 'wall'), span(h0 + 2.2, h0 + 4.6, 'barred'), span(h0 + 4.6, h0 + 7, 'wall'), span(h0 + 7, h0 + 9.4, 'planks'), span(h0 + 9.4, h1, 'wall')], '#85796c', 'plaster');
  litter(b, 120, 6, (r, i) => [g1 + 0.3 + r(1) * (y1 - g1 - 0.6), i % 2 ? h0 + 0.1 + r(3) ** 2 * 2 : h0 + 0.3 + r(3) * 11, KERB], 7);
  ivy(b, 'x', h0, 36.2, 2.2, 1, 260, 5);
  // The tower on the west side.
  const t = new SideFront(kit, tower.x[1], 1), [t0, t1] = tower.z;
  t.floors([span(t0, t0 + 0.8, 'wall'), span(t0 + 0.8, t0 + 4.2, 'papered'), span(t0 + 4.2, t0 + 6.9, 'nailed'), span(t0 + 6.9, t0 + 10.3, 'papered'), span(t0 + 10.3, t0 + 13.6, 'planks'), span(t0 + 13.6, t1, 'wall')], WALLS.tower, 'concrete');
  t.shops.fascia(...t.span(t0 + 0.7, t0 + 10.4), 2.95, 3.42, look('#2b2340', '#4a4163', '#4f4570', names.hotel));
  t.shops.closed(...t.span(t0 + 10.35, t1 - 0.9), look('#1f4d55', '#35707a', '#2f6771', names.fish, SLAB));
  for (const z of [t0 + 2.5, t0 + 8.6]) t.shops.lamp(t.along(z), 3.5);
  // Where the avenue goes on without anybody: boards on both sides, wire across, and two fronts behind it.
  boards(b, 'z', west, back, t0, 1); boards(b, 'z', g0, back, h0, -1);
  line(b, 'x', end, west, g0);
  groundFloors(b, back, 1, row(-29.5, -11.5, ['window', 'wall', 'barred', 'planks', 'wall', 'barred', 'wall']), '#9a8f80', 'plaster');
  groundFloors(b, -105.7, 1, row(12.8, 27.8, ['wall', 'barred', 'planks', 'wall', 'barred']), '#8f8479', 'brick');
  line(b, 'z', east, q0, q1);
  bus(kit);
}

/** Eleven metres of city bus. Its doors are shut, and nobody left anything behind the glass. */
function bus(kit: FrontKit<Builder>): void {
  const { at, turn, size: [long, high, wide] } = BUS, k = turnedKit(kit, turn, at), { b } = k, x0 = -long / 2, x1 = long / 2, z = wide / 2, cream = '#c8bd9f', red = '#8a2d25', dark = '#151a1c', frame = '#2a2f31';
  const box = (m: 'gloss' | 'matte' | 'metal', c: Colour, p: Vec3, q: Vec3, round = 0) => b.box(m, c, p, q, { ...quiet, ...(round ? { round } : {}) });
  box('matte', '#1b1b1a', [x0 + 0.2, 0.28, -z + 0.1], [x1 - 0.2, 0.5, z - 0.1]);
  // Below, windows, above: with openings for the wheels.
  const wheels = [x0 + 2.6, x1 - 2.55], r = 0.5;
  for (const s of [-1, 1]) {
    const d0 = s > 0 ? z - 0.09 : -z, d1 = s > 0 ? z : -z + 0.09, edges = [x0 + 0.12, wheels[0]! - r - 0.1, wheels[0]! + r + 0.1, wheels[1]! - r - 0.1, wheels[1]! + r + 0.1, x1 - 0.12];
    for (let i = 0; i < 6; i += 2) box('gloss', red, [edges[i]!, 0.34, d0], [edges[i + 1]!, 1.12, d1], 0.012);
    for (const w of wheels) { box('gloss', red, [w - r - 0.1, 1.02, d0], [w + r + 0.1, 1.12, d1]); box('matte', '#0d0d0d', [w - r - 0.1, 0.34, s > 0 ? z - 0.5 : -z + 0.48], [w + r + 0.1, 1.02, s > 0 ? z - 0.48 : -z + 0.5]); }
    box('gloss', cream, [x0 + 0.1, 1.12, d0], [x1 - 0.1, 1.3, d1]); box('gloss', cream, [x0 + 0.1, 2.34, d0], [x1 - 0.1, 2.72, d1]);
    box('metal', '#a9a79d', [x0 + 0.1, 1.105, s > 0 ? z - 0.01 : -z - 0.008], [x1 - 0.1, 1.135, s > 0 ? z + 0.008 : -z + 0.01]);
    // Panes between posts. The right side has two doors that fold.
    const doors = s > 0 ? [] : [x1 - 1.5, 0.1], panes = 8, step = (long - 0.3) / panes;
    for (let i = 0; i < panes; i++) { const a = x0 + 0.15 + i * step; box('gloss', dark, [a + 0.05, 1.3, s > 0 ? z - 0.06 : -z + 0.04], [a + step - 0.05, 2.34, s > 0 ? z - 0.04 : -z + 0.06]); box('gloss', frame, [a - 0.03, 1.3, d0], [a + 0.05, 2.34, d1]); box('gloss', frame, [a + 0.05, 2.02, d0 + 0.02], [a + step - 0.03, 2.05, d1 - 0.02]); }
    for (const a of doors) for (const q of [0, 0.62]) { box('gloss', '#3b4042', [a + q, 0.36, -z - 0.012], [a + q + 0.6, 2.36, -z + 0.03], 0.01); box('gloss', dark, [a + q + 0.08, 0.5, -z - 0.018], [a + q + 0.52, 2.2, -z - 0.01]); box('matte', '#0c0c0c', [a + q + 0.585, 0.36, -z - 0.02], [a + q + 0.62, 2.36, -z + 0.03]); }
  }
  box('gloss', cream, [x0 + 0.06, 2.7, -z + 0.03], [x1 - 0.06, 2.86, z - 0.03], 0.07); box('metal', '#8e8c84', [x0 + 1.4, 2.84, -0.55], [x0 + 3.2, high, 0.55], 0.03); box('metal', '#8e8c84', [x1 - 4.1, 2.84, -0.45], [x1 - 3.1, high, 0.45], 0.03);
  // Front and back.
  for (const s of [-1, 1]) {
    const e = s > 0 ? x1 : x0, p = (d: number) => e - s * d, span2 = (d0: number, d1: number): [number, number] => [Math.min(p(d0), p(d1)), Math.max(p(d0), p(d1))], [a, c] = span2(0, 0.14), [g, h] = span2(0.03, 0.06), [m, n] = span2(-0.03, 0.05);
    box('gloss', red, [a, 0.34, -z + 0.02], [c, 1.16, z - 0.02], 0.05); box('gloss', cream, [a, 2.3, -z + 0.02], [c, 2.8, z - 0.02], 0.05); for (const q of [-1, 1]) box('gloss', cream, [a, 1.1, q > 0 ? z - 0.12 : -z + 0.02], [c, 2.36, q > 0 ? z - 0.02 : -z + 0.12], 0.02);
    box('gloss', dark, [g, 1.16, -z + 0.12], [h, 2.3, z - 0.12]); box('gloss', frame, [g, 1.16, -0.02], [Math.max(h, g + 0.045), 2.3, 0.02]);
    box('matte', '#2b2d2c', [m, 0.32, -z + 0.05], [n, 0.56, z - 0.05], 0.03);
    for (const q of [-1, 1]) { b.tube('metal', '#8f918b', [p(-0.005), 0.84, q * (z - 0.34)], 0.03, 0.13, 0.13, { ...quiet, turn: [0, 0, Math.PI / 2], segments: 20 }); b.tube('gloss', s > 0 ? '#c9c8ba' : '#6e1c16', [p(-0.022), 0.84, q * (z - 0.34)], 0.02, 0.105, 0.105, { ...quiet, turn: [0, 0, Math.PI / 2], segments: 20 }); }
  }
  for (const s of [-1, 1]) box('matte', '#1a1a19', [x1 + 0.02, 1.5, s * (z + 0.14) - 0.09], [x1 + 0.07, 1.94, s * (z + 0.14) + 0.09], 0.02);
  for (const w of wheels) for (const s of [-1, 1]) {
    // One of them has gone flat.
    const flat = s > 0 && w === wheels[1] ? 0.07 : 0, ax = { ...quiet, turn: [Math.PI / 2, 0, 0] as Vec3, segments: 28 };
    b.tube('matte', '#161615', [w, r - flat, s * (z - 0.17)], 0.28, r, r, ax); b.tube('metal', '#8b8a82', [w, r - flat, s * (z - 0.035)], 0.03, 0.27, 0.27, ax); b.tube('metal', '#5c5b55', [w, r - flat, s * (z - 0.015)], 0.04, 0.09, 0.09, ax);
    for (let i = 0; i < 8; i++) { const t = (i / 8) * 6.283; b.tube('metal', '#55544f', [w + Math.cos(t) * 0.17, r - flat + Math.sin(t) * 0.17, s * (z - 0.015)], 0.02, 0.014, 0.014, { ...ax, segments: 6 }); }
  }
  k.board([x1 + 0.005, 2.55, 0], Math.PI / 2, 1.7, 0.3, (c, w, h) => { c.fillStyle = '#101110'; c.fillRect(0, 0, w, h); c.font = `700 ${h * 0.62}px ${SLAB}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#b9a45a'; c.fillText(en.signs.bus, w / 2, h * 0.54, w * 0.92); }, { pixels: 512 });
}

// ---------------------------------------------------------------- park

/** The square in front of the house, and the near half of the park. */
function parkSouth(kit: FrontKit<Builder>): void {
  const { b } = kit, { square: { x: [q0, q1], z: [z0, z1] }, x: [p0], z: [, top] } = PARK, { park } = NORTH_HOUSES, yard = YARD.z[0] - 0.24;
  raised(b, [q0, z0, q1, z1]);
  // Worn cobbles in the middle, around the tree.
  b.box('cobbles', '#ffffff', [-23.2, KERB - 0.05, -50.2], [-17.4, KERB + 0.01, -44.4], { ...quiet, grain: 0 });
  for (const [x0, a, x1, c] of [[-23.34, -50.34, -17.26, -50.2], [-23.34, -44.4, -17.26, -44.26], [-23.34, -50.2, -23.2, -44.4], [-17.4, -50.2, -17.26, -44.4]] as const) b.box('concrete', '#b1aa9c', [x0, KERB - 0.05, a], [x1, KERB + 0.014, c], { ...quiet, round: 0.006 });
  pit(b, -20.4, -47.4);
  // The back of the corner house, and the front of the one that looks at the park.
  groundFloors(b, z1, -1, [span(WEST_HOUSE.x[0], -25.9, 'wall'), span(-25.9, -23.3, 'barred'), span(-23.3, -20.7, 'entrance'), span(-20.7, -18, 'barred'), span(-18, -15.3, 'planks'), span(-15.3, WEST_HOUSE.x[1], 'wall')], WALLS.west, 'brick');
  groundFloors(b, park.z[1], 1, [span(park.x[0], -25, 'wall'), span(-25, -22.2, 'barred'), span(-22.2, -19.6, 'barred'), span(-19.6, -17.2, 'entrance'), span(-17.2, -14.6, 'barred'), span(-14.6, park.x[1], 'wall')], WALLS.park, 'plaster');
  // Between the square and the courtyard stands the courtyard's own wall. Beside the iron gate there is nothing but its posts.
  // Ground of the park: grass, and leaves where trees stand.
  raised(b, [p0 - 0.2, EDGE, park.x[0], top], 'grass', '#ffffff'); raised(b, [park.x[0], z0, q0, top]);
  patches(b, PARK_TREES.slice(1, 3), EDGE, top);
  for (const way of PARK_PATHS.south) path(b, way);
  ivy(b, 'x', yard, -37.2, 1.8, -1, 260, 1); ivy(b, 'z', park.x[0], -60.4, 2.4, -1, 320, 2);
  litter(b, 420, 5, (r, i) => { if (i % 3 === 0) { const [x, z] = below([PARK_TREES[0]!], r, i); return [x, z, KERB + 0.01]; } const [x, z] = below(PARK_TREES.slice(1, 3), r, i); return x > p0 + 0.1 && x < park.x[0] - 0.1 && z > EDGE && z < top - 0.1 ? [x, z, KERB + 0.01] : null; }, 31);
  const houses = new SideFront(kit, park.x[0], -1); houses.floors([span(EDGE - 2.8, EDGE - 0.4, 'wall'), span(EDGE - 0.4, EDGE + 2.4, 'barred'), span(EDGE + 2.4, EDGE + 5.4, 'wall'), span(EDGE + 5.4, park.z[1] - 0.6, 'barred'), span(park.z[1] - 0.6, park.z[1], 'wall')], WALLS.park, 'plaster');
  wall(b, [p0 - 0.24, EDGE, p0, top - 0.02], '#8d7468');
}

/** Earth that feet have trodden, in straight pieces with round joints. */
function path(b: Builder, points: readonly (readonly [number, number])[], goesOn = false): void {
  const wide = 1.5;
  for (let i = 1; i < points.length; i++) {
    const [[x0, z0], [x1, z1]] = [points[i - 1]!, points[i]!], long = Math.hypot(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    b.box('cobbles', '#cdbf9f', [cx - long / 2, KERB - 0.05, cz - wide / 2], [cx + long / 2, KERB + 0.012 + 0.0004 * i, cz + wide / 2], { ...quiet, grain: 0, turn: [0, -Math.atan2(z1 - z0, x1 - x0), 0] });
    if (i > 1 || goesOn) b.tube('cobbles', '#cdbf9f', [x0, KERB - 0.02, z0], 0.065 + 0.0008 * i, wide / 2, wide / 2, { ...quiet, segments: 24 });
  }
}
/** Leaves lie so thick below the trees that no grass is left: several flat rounds over each other. */
function patches(b: Builder, trees: readonly Tree[], z0: number, z1: number): void {
  for (const [n, { at }] of trees.entries()) for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + n, out = i ? 1.1 : 0, x = at[0] + Math.cos(a) * out, r = 1.5 - 0.12 * i, z = Math.min(z1 - r - 0.02, Math.max(z0 + r + 0.02, at[2] + Math.sin(a) * out));
    b.tube('leaves', '#ffffff', [Math.min(NORTH_HOUSES.tower.x[1], x), KERB, z], 0.012 + 0.0016 * i, r, r, { ...quiet, segments: 11, turn: [0, i * 1.7, 0] });
  }
}

function parkNorth(kit: FrontKit<Builder>): void {
  const { b } = kit, { x: [p0, p1], z: [z0], lane: [l0, l1] } = PARK, { park, tower } = NORTH_HOUSES;
  raised(b, [p0 - 0.2, z0 - 0.3, p1, EDGE], 'grass', '#ffffff'); raised(b, [p1, l1, park.x[0], EDGE], 'grass', '#ffffff'); raised(b, [p1, l0, NORTH.west, l1], 'cobbles', '#ffffff');
  patches(b, PARK_TREES.slice(3), z0, EDGE);
  for (const [i, way] of PARK_PATHS.north.entries()) path(b, way, !i);
  // Posts that keep cars out of the lane, one of them bent.
  for (let i = 0; i < 6; i++) { const z = l0 + 1.1 + i * 1.8; b.tube('metal', '#33383a', [-14.3, KERB + 0.45, z], 0.9, 0.055, 0.065, { ...quiet, segments: 14, ...(i === 3 ? { turn: [0, 0, -0.3] as Vec3 } : {}) }); b.ball('metal', '#33383a', [-14.3 + (i === 3 ? 0.14 : 0), KERB + 0.93 - (i === 3 ? 0.03 : 0), z], [0.07, 0.07, 0.07]); b.solid([-14.38, KERB, z - 0.08], [-14.22, KERB + 0.9, z + 0.08]); }
  groundFloors(b, park.z[0], -1, [span(park.x[0], -24.6, 'wall'), span(-24.6, -22, 'barred'), span(-22, -19.4, 'barred'), span(-19.4, -16.6, 'nailed'), span(-16.6, park.x[1], 'wall')], WALLS.park, 'plaster');
  groundFloors(b, tower.z[1], 1, [span(tower.x[0], -28, 'wall'), span(-28, -25.2, 'barred'), span(-25.2, -22.4, 'barred'), span(-22.4, -19.6, 'entrance'), span(-19.6, -16.8, 'barred'), span(-16.8, tower.x[1], 'wall')], WALLS.tower, 'concrete');
  new SideFront(kit, tower.x[0], -1).floors([span(z0 - 0.4, z0 + 2, 'wall'), span(z0 + 2, z0 + 5, 'barred'), span(z0 + 5, z0 + 9.4, 'wall'), span(z0 + 9.4, z0 + 12.4, 'barred'), span(z0 + 12.4, tower.z[1], 'wall')], WALLS.tower, 'concrete');
  wall(b, [p0 - 0.24, z0, p0, EDGE], '#8d7468'); wall(b, [p0 - 0.24, z0 - 0.24, p1, z0], '#8d7468');
  ivy(b, 'z', p0, -70.5, 2.6, 1, 320, 3); ivy(b, 'x', z0, -35.5, 2.2, 1, 300, 4); ivy(b, 'z', p1, -85.6, 1.6, -1, 240, 5);
  litter(b, 420, 6, (r, i) => { const [x, z] = below(PARK_TREES.slice(3), r, i); return x > p0 + 0.1 && x < p1 - 0.1 && z > z0 + 0.1 && z < EDGE ? [x, z, KERB + 0.01] : null; }, 31);
  litter(b, 60, 7, (r) => [p1 + 0.3 + r(1) * 14, l0 + 0.2 + r(3) ** 2 * 3, KERB], 3);
}
