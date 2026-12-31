import { STREAM } from '../balance/world';
import type { Sector, Sectors } from '../geo/sectors';

export type Detail = 'near' | 'mid';
/** `more`: go on at once if there is time. `picture`: only after the next picture was drawn. */
export type Pause = 'more' | 'picture';
export interface Placed { /** Both kinds of the same sector may be there. Only one is seen. */ show(on: boolean): void; remove(): Generator<Pause, void>; }
export interface Maker<Shape> {
  /** Away from the picture, in a second thread where there is one. */
  prepare(sector: Sector, detail: Detail): Promise<Shape>;
  /** In small steps, hidden until it is done. */
  place(sector: Sector, detail: Detail, shape: Shape): Generator<Pause, Placed>;
  /** The outlines of this sector make way for what is better, or come back. */
  cover(sector: Sector, covered: boolean): void;
}
export interface Rings { near: number; mid: number; keep: number; ahead: number; budget: number; together: number; }

interface Entry<Shape> { sector: Sector; detail: Detail; far: number; state: 'wanted' | 'preparing' | 'ready' | 'placing' | 'here'; shape?: Shape; work?: Generator<Pause, Placed>; placed?: Placed; dropped?: boolean; }

/**
 * Decides which sectors are there, and brings them in and takes them away in small steps.
 * What is seen changes only once the better one is complete, so there is never a hole.
 */
export class Streaming<Shape> {
  private readonly entries = new Map<string, Entry<Shape>>();
  private readonly leaving: Generator<Pause, void>[] = [];
  private readonly rings: Rings;
  /** Longest time spent on this in one picture, in milliseconds. */
  slowest = 0;
  /** Problems while preparing. A sector that failed is tried again. */
  failed = 0;

  constructor(private readonly sectors: Sectors, private readonly maker: Maker<Shape>, rings: Partial<Rings> = {}, private readonly now: () => number = () => performance.now()) {
    this.rings = { ...STREAM, ...rings };
  }

  /** Call once for each picture. `vx` and `vz` are metres per second. */
  update(x: number, z: number, vx = 0, vz = 0): void {
    const start = this.now();
    this.want(x, z, vx, vz);
    this.prepare();
    this.work(start + this.rings.budget);
    this.slowest = Math.max(this.slowest, this.now() - start);
  }

  /** Whether somebody can stand here. */
  isHere(x: number, z: number): boolean { const sector = this.sectors.at(x, z); return !!sector && this.entries.get(`near ${sector.id}`)?.state === 'here'; }
  /** Everything that was asked for is there. */
  get settled(): boolean { return [...this.entries.values()].every(({ state }) => state === 'here'); }
  get count(): { near: number; mid: number; waiting: number } {
    const all = [...this.entries.values()], here = (detail: Detail) => all.filter((one) => one.detail === detail && one.state === 'here').length;
    return { near: here('near'), mid: here('mid'), waiting: all.filter((one) => one.state !== 'here').length + this.leaving.length };
  }

  private want(x: number, z: number, vx: number, vz: number): void {
    const { size } = this.sectors, { mid, keep, ahead } = this.rings, ax = x + vx * ahead, az = z + vz * ahead, reach = Math.ceil((mid + Math.hypot(vx, vz) * ahead) / size) + 1;
    const far = (sector: Sector) => Math.min(this.sectors.far(sector, x, z), this.sectors.far(sector, ax, az));
    const cx = Math.floor(x / size + 0.5), cz = Math.floor(z / size + 0.5);
    for (let iz = cz - reach; iz <= cz + reach; iz++) for (let ix = cx - reach; ix <= cx + reach; ix++) {
      const sector = this.sectors.get(ix, iz);
      if (!sector) continue;
      const away = far(sector);
      for (const detail of ['near', 'mid'] as const) {
        if (away > this.rings[detail]) continue;
        const id = `${detail} ${sector.id}`;
        if (!this.entries.has(id)) this.entries.set(id, { sector, detail, far: away, state: 'wanted' });
      }
    }
    for (const [id, entry] of this.entries) {
      entry.far = far(entry.sector);
      if (entry.far <= this.rings[entry.detail] + keep) continue;
      this.entries.delete(id);
      this.drop(entry);
    }
  }

  private drop(entry: Entry<Shape>): void {
    entry.dropped = true;
    const { work, placed } = entry;
    // Half placed: finish it first, or parts would stay behind.
    if (work) this.leaving.push((function* () { let step = work.next(); while (!step.done) { yield step.value; step = work.next(); } yield* step.value.remove(); })());
    if (placed) { this.see(entry.sector); placed.show(false); this.leaving.push(placed.remove()); }
  }

  private prepare(): void {
    let busy = 0;
    const open: Entry<Shape>[] = [];
    for (const entry of this.entries.values()) if (entry.state === 'preparing' || entry.state === 'ready') busy++; else if (entry.state === 'wanted') open.push(entry);
    if (busy >= this.rings.together || !open.length) return;
    open.sort((a, b) => this.urgency(a) - this.urgency(b));
    for (const entry of open.slice(0, this.rings.together - busy)) {
      entry.state = 'preparing';
      this.maker.prepare(entry.sector, entry.detail).then(
        (shape) => { if (!entry.dropped) { entry.shape = shape; entry.state = 'ready'; } },
        (error: unknown) => { this.failed++; console.error(error); if (!entry.dropped) entry.state = 'wanted'; },
      );
    }
  }
  /** What somebody could walk onto comes first, then what is seen best. */
  private urgency({ detail, far }: Entry<Shape>): number { return detail === 'near' ? far : far + this.rings.near * 0.6; }

  private work(until: number): void {
    // One piece of work after the other, the most urgent first. Two begun ones would only both be late.
    while (this.now() < until) {
      let entry = [...this.entries.values()].find(({ state }) => state === 'placing');
      if (!entry) {
        const ready = [...this.entries.values()].filter(({ state }) => state === 'ready').sort((a, b) => this.urgency(a) - this.urgency(b));
        if (ready[0]) { entry = ready[0]; entry.state = 'placing'; entry.work = this.maker.place(entry.sector, entry.detail, entry.shape!); delete entry.shape; }
      }
      if (entry) {
        const step = entry.work!.next();
        if (!step.done) { if (step.value === 'picture') return; continue; }
        entry.placed = step.value; entry.state = 'here'; delete entry.work;
        this.see(entry.sector);
        return;
      }
      const leaving = this.leaving[0];
      if (!leaving) return;
      const step = leaving.next();
      if (step.done) this.leaving.shift(); else if (step.value === 'picture') return;
    }
  }

  /** Shows the best that is complete. All of it changes in the same picture. */
  private see(sector: Sector): void {
    const near = this.entries.get(`near ${sector.id}`)?.placed, mid = this.entries.get(`mid ${sector.id}`)?.placed;
    near?.show(true);
    mid?.show(!near);
    this.maker.cover(sector, !!near || !!mid);
  }
}
