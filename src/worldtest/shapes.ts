import { seeded } from '../core/random';
import { bedAt, groundAt } from '../geo/ground';
import { WAYS, type Point } from '../geo/lines';
import type { Sector, Sectors } from '../geo/sectors';
import type { Detail } from '../stream/Streaming';
import { planOf, type Block, type Crate, type Plan } from './plan';

/** One piece for the graphics chip, small enough to be sent in one picture. Positions count from the corner of the sector. */
export interface Piece { position: Float32Array<ArrayBuffer>; normal: Int8Array<ArrayBuffer>; colour: Uint8Array<ArrayBuffer>; index: Uint32Array<ArrayBuffer>; }
export interface Shape {
  pieces: Piece[];
  /** Heights of the ground for the body to walk on, column by column. Only near. */
  heights: Float32Array<ArrayBuffer> | null; points: number;
  /** Solid boxes: x, y, z of the middle and half sizes. */
  solids: Float32Array<ArrayBuffer>;
  crates: Crate[];
}
type RGB = readonly [number, number, number];
const GROUND_GRID = { near: 4, mid: 16 } as const, WINDOW = 3.1;

/** Collects triangles. Growing lists of numbers would be slow with a hundred thousand of them. */
class Pile {
  private p = new Float32Array(3 * 4096); private n = new Int8Array(4 * 4096); private c = new Uint8Array(4 * 4096); private i = new Uint32Array(8192);
  count = 0; private marks = 0;
  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, [r, g, b]: RGB): number {
    if (this.count * 3 + 3 > this.p.length) { this.p = grown(this.p, new Float32Array(this.p.length * 2)); this.n = grown(this.n, new Int8Array(this.n.length * 2)); this.c = grown(this.c, new Uint8Array(this.c.length * 2)); }
    this.p.set([x, y, z], this.count * 3); this.n.set([nx * 127, ny * 127, nz * 127, 0], this.count * 4); this.c.set([r, g, b, 255], this.count * 4);
    return this.count++;
  }
  vertexAt(i: number): readonly [number, number, number] { return [this.p[i * 3]!, this.p[i * 3 + 1]!, this.p[i * 3 + 2]!]; }
  /** Moves everything from this vertex on. */
  shift(from: number, x: number, z: number): void { for (let i = from; i < this.count; i++) { this.p[i * 3]! += x; this.p[i * 3 + 2]! += z; } }
  face(...corners: number[]): void {
    if (this.marks + 6 > this.i.length) this.i = grown(this.i, new Uint32Array(this.i.length * 2));
    const [a, b, c, d] = corners as [number, number, number, number];
    this.i.set([a, b, c, a, c, d], this.marks); this.marks += 6;
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, colour: RGB, bottom = false): void {
    const side = (nx: number, ny: number, nz: number, ...at: (readonly [number, number, number])[]) => this.face(...at.map(([x, y, z]) => this.vertex(x, y, z, nx, ny, nz, colour)));
    side(0, 0, 1, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); side(0, 0, -1, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    side(1, 0, 0, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); side(-1, 0, 0, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    side(0, 1, 0, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (bottom) side(0, -1, 0, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  }
  take(): Piece { return { position: this.p.slice(0, this.count * 3), normal: this.n.slice(0, this.count * 4), colour: this.c.slice(0, this.count * 4), index: this.i.slice(0, this.marks) }; }
}
function grown<T extends { set(from: ArrayLike<number>): void }>(from: T & ArrayLike<number>, to: T): T { to.set(from); return to; }

function ground(pile: Pile, sector: Sector, grid: number): Float32Array<ArrayBuffer> {
  const n = sector.size / grid + 1, heights = new Float32Array(n * n), high = (i: number, k: number) => groundAt(sector.x + i * grid, sector.z + k * grid), green = sector.area ? sector.area.region === 'city' || sector.area.region === 'industry' ? [104, 103, 100] as const : [92, 106, 78] as const : [150, 140, 112] as const;
  const at: number[] = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const y = heights[i * n + k] = high(i, k), x = i * grid, z = k * grid, sx = (groundAt(sector.x + x + 1, sector.z + z) - groundAt(sector.x + x - 1, sector.z + z)) / 2, sz = (groundAt(sector.x + x, sector.z + z + 1) - groundAt(sector.x + x, sector.z + z - 1)) / 2, l = Math.hypot(sx, sz, 1);
    at.push(pile.vertex(x, y, z, -sx / l, 1 / l, -sz / l, green));
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < n - 1; k++) pile.face(at[i * n + k]!, at[i * n + k + 1]!, at[(i + 1) * n + k + 1]!, at[(i + 1) * n + k]!);
  // A strip hangs down all around. Beside a coarser neighbour it closes the crack.
  const low = grid * 0.4 + 0.3, rim = (list: number[], nx: number, nz: number) => {
    for (let i = 1; i < list.length; i++) {
      const a = pile.vertexAt(list[i - 1]!), b = pile.vertexAt(list[i]!);
      pile.face(...([[a, 0], [b, 0], [b, low], [a, low]] as const).map(([[x, y, z], down]) => pile.vertex(x, y - down, z, nx, 0.7, nz, green)));
    }
  };
  const line = (f: (i: number) => number) => Array.from({ length: n }, (_, i) => at[f(i)]!);
  rim(line((i) => i), -0.7, 0); rim(line((i) => (n - 1) * n + i), 0.7, 0); rim(line((i) => i * n), 0, -0.7); rim(line((i) => i * n + n - 1), 0, 0.7);
  return heights;
}

/** Where two cross, one lies on the other. */
const LIFT: Record<string, number> = { highway: 0.06, rail: 0.05, main: 0.04, street: 0.03, lane: 0.02, river: 3.2 };
const PAINT: Record<string, RGB> = { highway: [66, 66, 68], main: [74, 74, 76], street: [80, 80, 82], lane: [112, 102, 84], rail: [98, 90, 82], river: [70, 96, 112] };
/** Every piece ends exactly where the next one begins, also in the next sector, because both read the same line. */
function strips(pile: Pile, sector: Sector, points: readonly Point[]): void {
  for (const point of points) {
    const { line, i } = point, next = WAYS.get(line.id)![i + 1]!, half = line.width / 2, lift = LIFT[line.kind]!, parts = line.kind === 'river' ? 1 : Math.max(1, Math.round(line.width / 4));
    const y = (x: number, z: number, p: Point) => (line.kind === 'river' ? bedAt(p.x, p.z) : groundAt(x, z)) + lift;
    for (let s = 0; s < parts; s++) {
      const a = -half + (line.width * s) / parts, b = -half + (line.width * (s + 1)) / parts;
      pile.face(...([[point, b], [next, b], [next, a], [point, a]] as const).map(([p, off]) => { const x = p.x + p.rx * off, z = p.z + p.rz * off; return pile.vertex(x - sector.x, y(x, z, p), z - sector.z, 0, 1, 0, PAINT[line.kind]!); }));
    }
  }
}

const shade = (seed: number): RGB => { const v = 128 + ((seed * 37) % 60); return [v, v - 3, v - 8]; };
/** A house with sills, frames and glass around every window, as heavy as the real ones in the street. */
function house(pile: Pile, { x, y, z, w, d, h }: Block, sector: Sector, colour: RGB, solids: number[]): void {
  const X = x - sector.x, Z = z - sector.z, x0 = X - w / 2, x1 = X + w / 2, z0 = Z - d / 2, z1 = Z + d / 2, dark: RGB = [44, 50, 58], light: RGB = [Math.min(255, colour[0] + 24), Math.min(255, colour[1] + 24), Math.min(255, colour[2] + 22)];
  pile.box(x0, y, z0, x1, y + h, z1, colour);
  solids.push(x, y + h / 2, z, w / 2, h / 2, d / 2);
  pile.box(x0 - 0.25, y + h - 0.4, z0 - 0.25, x1 + 0.25, y + h + 0.3, z1 + 0.25, light, true);
  for (const [axis, from, to, wall, out] of [[0, x0, x1, z1, 1], [0, x0, x1, z0, -1], [1, z0, z1, x1, 1], [1, z0, z1, x0, -1]] as const) {
    const count = Math.floor((to - from) / WINDOW), step = (to - from) / count;
    for (let level = 0; level * 3.1 + 2.9 < h; level++) for (let i = 0; i < count; i++) {
      const mid = from + step * (i + 0.5), base = y + 0.3 + level * 3.1;
      const part = (a: number, b: number, low: number, high: number, deep: number, thick: number, c: RGB) => { const p = wall + out * deep, q = wall + out * (deep + thick), [n0, n1] = p < q ? [p, q] : [q, p]; if (axis === 0) pile.box(mid + a, base + low, n0, mid + b, base + high, n1, c, true); else pile.box(n0, base + low, mid + a, n1, base + high, mid + b, c, true); };
      part(-0.6, 0.6, 0.9, 2.5, -0.02, 0.04, dark); part(-0.75, 0.75, 0.78, 0.9, 0, 0.18, light); part(-0.7, 0.7, 2.5, 2.64, 0, 0.12, light);
      part(-0.7, -0.6, 0.9, 2.5, 0, 0.1, light); part(0.6, 0.7, 0.9, 2.5, 0, 0.1, light); part(-0.03, 0.03, 0.9, 2.5, 0.02, 0.05, light); part(-0.6, 0.6, 1.9, 1.96, 0.02, 0.05, light);
      // Sills and steps at the height of a body are solid, as in the street of today.
      if (level === 0) { const deep = wall + out * 0.09, half = [0.75, 0.06, 0.09] as const; if (axis === 0) solids.push(sector.x + mid, base + 0.84, sector.z + deep, half[0], half[1], half[2]); else solids.push(sector.x + deep, base + 0.84, sector.z + mid, half[2], half[1], half[0]); }
    }
  }
}

/** Rooms with furniture behind the walls, two floors to a piece. In the game they will only be drawn when somebody can look in. */
function rooms({ x, y, z, w, d, h, id }: Block, sector: Sector, solids: number[]): Piece[] {
  const across = Math.max(1, Math.floor(w / 4.2)), deep = Math.max(1, Math.floor(d / 4.2)), sw = (w - 0.6) / across, sd = (d - 0.6) / deep, pieces: Piece[] = [], random = seeded(sector.seed ^ (id.length * 7919 + Math.round(x * 13 + z)));
  let pile = new Pile();
  for (let level = 0; level * 3.1 + 2.9 < h; level++) {
    for (let i = 0; i < across; i++) for (let k = 0; k < deep; k++) {
      const X = x - w / 2 + 0.3 + sw * i, Z = z - d / 2 + 0.3 + sd * k, floor = y + 0.32 + level * 3.1, tone: RGB = [120 + random() * 50, 104 + random() * 40, 86 + random() * 40];
      const part = (a: number, low: number, b: number, long: number, high: number, wide: number, solid = false) => {
        pile.box(X + a - sector.x, floor + low, Z + b - sector.z, X + a + long - sector.x, floor + low + high, Z + b + wide - sector.z, tone, true);
        if (solid && !level) solids.push(X + a + long / 2, floor + low + high / 2, Z + b + wide / 2, long / 2, high / 2, wide / 2);
      };
      part(0, 0, 0, sw - 0.9, 2.7, 0.1, true); part(0, 0, 0, 0.1, 2.7, sd - 0.9, true); part(0, -0.05, 0, sw, 0.05, sd);
      // A cupboard with shelves, a table with legs, and two chairs.
      part(0.2, 0, 0.2, 1.1, 1.9, 0.45, true); for (let s = 0; s < 4; s++) part(0.24, 0.15 + s * 0.45, 0.64, 1.02, 0.38, 0.03);
      part(1.7, 0.7, 1.6, 1.2, 0.05, 0.8, true); for (const [a, b] of [[1.75, 1.65], [2.8, 1.65], [1.75, 2.3], [2.8, 2.3]] as const) part(a, 0, b, 0.05, 0.7, 0.05);
      for (const b of [1.05, 2.6]) { part(2, 0.42, b, 0.42, 0.04, 0.42); part(2, 0, b, 0.04, 0.42, 0.42); part(2.38, 0, b, 0.04, 0.42, 0.42); part(2, 0.46, b, 0.42, 0.45, 0.04); }
    }
    if (level % 2) { pieces.push(pile.take()); pile = new Pile(); }
  }
  if (pile.count) pieces.push(pile.take());
  return pieces;
}

export function shapeOf(sector: Sector, points: readonly Point[], detail: Detail): Shape {
  const plan: Plan = planOf(sector), pieces: Piece[] = [], solids: number[] = [], base = new Pile();
  const heights = ground(base, sector, GROUND_GRID[detail]);
  strips(base, sector, points);
  if (detail === 'mid') {
    plan.blocks.forEach(({ x, y, z, w, d, h }, i) => base.box(x - sector.x - w / 2, y, z - sector.z - d / 2, x - sector.x + w / 2, y + h, z - sector.z + d / 2, shade(sector.seed % 97 + i)));
    for (const { x, y, z, h } of plan.trees) base.box(x - sector.x - h * 0.16, y + h * 0.2, z - sector.z - h * 0.16, x - sector.x + h * 0.16, y + h, z - sector.z + h * 0.16, [70, 84, 58]);
    return { pieces: [base.take()], heights: null, points: 0, solids: new Float32Array(), crates: [] };
  }
  pieces.push(base.take());
  plan.blocks.forEach((block, i) => { const pile = new Pile(); house(pile, block, sector, shade(sector.seed % 97 + i), solids); pieces.push(pile.take(), ...rooms(block, sector, solids)); });
  if (plan.trees.length) {
    const wood = new Pile();
    for (const { x, y, z, h } of plan.trees) {
      const X = x - sector.x, Z = z - sector.z;
      wood.box(X - 0.14, y - 0.2, Z - 0.14, X + 0.14, y + h * 0.4, Z + 0.14, [84, 70, 56]);
      for (let k = 0; k < 5; k++) { const s = h * (0.2 - k * 0.032); wood.box(X - s, y + h * (0.28 + k * 0.145), Z - s, X + s, y + h * (0.42 + k * 0.145), Z + s, [66 + k * 4, 82 + k * 5, 54], true); }
      solids.push(x, y + h / 2, z, 0.16, h / 2, 0.16);
    }
    pieces.push(wood.take());
  }
  return { pieces, heights, points: sector.size / GROUND_GRID.near + 1, solids: new Float32Array(solids), crates: plan.crates };
}

export interface Far { ground: Piece; /** For each house: x, y, z of the foot, width, height, depth and the shade. */ blocks: Float32Array<ArrayBuffer>; }
/** The whole world at once, as seen from far away. */
export function farShape(sectors: Sectors): Far {
  const pile = new Pile(), blocks: number[] = [], grid = sectors.size / Math.round(sectors.size / 32);
  for (const sector of sectors.all()) {
    const from = pile.count;
    ground(pile, sector, grid);
    pile.shift(from, sector.x, sector.z);
    planOf(sector).blocks.forEach(({ x, y, z, w, d, h }, i) => blocks.push(x, y, z, w, h, d, shade(sector.seed % 97 + i)[0] / 255));
  }
  return { ground: pile.take(), blocks: new Float32Array(blocks) };
}
