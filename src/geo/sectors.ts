import { STREAM } from '../balance/world';
import { WORLD, areaAt, type Area } from './areas';
import { LINES, WAYS, type Point } from './lines';

/** Changes whenever the same seed would no longer give the same world. Saves remember it, see docs/WORLD_PLAN.md. */
export const WORLD_RULES = 1;

/** A square of the world, for loading and saving. Players never notice one. */
export interface Sector {
  readonly id: string; readonly ix: number; readonly iz: number;
  /** North-west corner, and the length of a side. */
  readonly x: number; readonly z: number; readonly size: number;
  /** Where its middle lies, or null in the sea. */
  readonly area: Area | null;
  /** For everything that is made here. */
  readonly seed: number;
}
/** Where a road, the railway or the river crosses an edge. The sector on the other side finds the same spot. */
export interface Crossing { line: string; x: number; z: number; }

export class Sectors {
  readonly west: number; readonly north: number; readonly columns: number; readonly rows: number;
  private readonly known = new Map<string, Sector>();
  private readonly pieces = new Map<string, Point[]>();

  /** The player's house is never on an edge. */
  constructor(readonly seed: number, readonly size: number = STREAM.size) {
    const index = (v: number) => Math.floor(v / size + 0.5);
    this.west = index(WORLD.west); this.north = index(WORLD.north);
    this.columns = index(WORLD.east) - this.west + 1; this.rows = index(WORLD.south) - this.north + 1;
    for (const { id } of LINES) for (const point of WAYS.get(id)!.slice(0, -1)) {
      const next = WAYS.get(id)![point.i + 1]!, home = this.idAt((point.x + next.x) / 2, (point.z + next.z) / 2);
      if (this.pieces.has(home)) this.pieces.get(home)!.push(point); else this.pieces.set(home, [point]);
    }
  }

  has(ix: number, iz: number): boolean { return ix >= this.west && iz >= this.north && ix < this.west + this.columns && iz < this.north + this.rows; }
  idAt(x: number, z: number): string { return `s:${Math.floor(x / this.size + 0.5)}:${Math.floor(z / this.size + 0.5)}`; }
  /** Null outside the world. */
  at(x: number, z: number): Sector | null { return this.get(Math.floor(x / this.size + 0.5), Math.floor(z / this.size + 0.5)); }
  get(ix: number, iz: number): Sector | null {
    if (!this.has(ix, iz)) return null;
    const id = `s:${ix}:${iz}`;
    let sector = this.known.get(id);
    if (!sector) this.known.set(id, sector = { id, ix, iz, x: (ix - 0.5) * this.size, z: (iz - 0.5) * this.size, size: this.size, area: areaAt([ix * this.size, iz * this.size]), seed: this.seedOf(ix, iz) });
    return sector;
  }
  *all(): Generator<Sector> { for (let k = 0; k < this.rows; k++) for (let i = 0; i < this.columns; i++) yield this.get(this.west + i, this.north + k)!; }

  private seedOf(ix: number, iz: number): number {
    // One after the other: mixed in together, neighbours would end up with the same number.
    let h = this.seed;
    for (const part of [WORLD_RULES, ix, iz]) { h = Math.imul(h ^ part ^ (h >>> 16), 0x85ebca6b) + 0x6d2b79f5; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); }
    return (h ^ (h >>> 16)) >>> 0;
  }

  /** Metres from a spot to the nearest edge of a sector, 0 inside. */
  far({ x, z, size }: Sector, px: number, pz: number): number { return Math.hypot(Math.max(x - px, 0, px - x - size), Math.max(z - pz, 0, pz - z - size)); }

  /** Pieces of roads, railway and river here, each from its point to the next one of that line. Every piece belongs to one sector only, and all share their ends. */
  lines(sector: Sector): readonly Point[] { return this.pieces.get(sector.id) ?? []; }

  /** Lines that go on in a sector beside this one. */
  crossings(sector: Sector): Crossing[] {
    const found: Crossing[] = [];
    for (const point of this.lines(sector)) for (const step of [0, 1]) {
      const way = WAYS.get(point.line.id)!, end = way[point.i + step]!, [a, b] = step ? [end, way[point.i + 2]] : [way[point.i - 1], end];
      if (a && b && this.idAt((a.x + (b === end ? end.x : b.x)) / 2, (a.z + (b === end ? end.z : b.z)) / 2) !== sector.id) found.push({ line: point.line.id, x: end.x, z: end.z });
    }
    return found;
  }
}
