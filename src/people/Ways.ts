import type { Physics } from '../physics/Physics';
import { streetAt } from '../geo/places';
import { BLOCK, FRONT, GAP, GROCERY, HOUSES, LAUNDRY, NORTH, PARK, PHARMACY, STREET, TILIA } from '../world/district/layout';

export type Spot = readonly [x: number, z: number];
export type Floor = 'street' | 'grocery' | 'pharmacy' | 'block' | 'laundry' | 'north' | 'tilia';
/** Where people live. Nobody goes from one to the other, so each has its own paths. */
export type Quarter = 'street' | 'block' | 'north';
export const QUARTERS: readonly Quarter[] = ['street', 'block', 'north'];
export const quarterOf = (floor: Floor): Quarter => (floor === 'north' || floor === 'tilia' ? 'north' : floor === 'block' || floor === 'laundry' ? 'block' : 'street');

const CELL = 0.4;
interface Area { x: readonly [number, number]; z: readonly [number, number]; /** Everything that can be reached from here. */ from: Spot; closed(x: number, z: number): boolean; exits: readonly Spot[]; }
/** Room around the barrier, whose concrete is not always in the same place. */
const atGap = (z: number) => z > GAP.z[0] - 2.4 && z < GAP.z[1] + 2.4;
/** `exits` are the ends of each part, behind which the city goes on. */
export const AREAS: Record<Quarter, Area> = {
  street: {
    x: [STREET.west + 0.6, STREET.east - 0.6], z: [PHARMACY.z[0] + 0.2, GROCERY.z[1] - 0.2], from: [0, -8],
    closed: (x, z) => z > FRONT - 0.35 || (z < -26.6 && x > 12) || (z < -28.2 && x < -14.3) || z < STREET.north + 0.6,
    exits: [[STREET.west + 1.2, -2.4], [STREET.west + 1.2, -13], [STREET.east - 1.2, -2.6], [STREET.east - 1.2, -13], [-3, STREET.north + 1.4], [5, STREET.north + 1.4]],
  },
  block: {
    x: [BLOCK.end + 0.6, STREET.west - 0.7], z: [HOUSES[22].front, LAUNDRY.z[1] - 0.2], from: [-45, -12],
    closed: (x, z) => z > FRONT - 0.35 || z < HOUSES[22].front + 0.6 || (x > STREET.west - 2.6 && atGap(z)),
    exits: [[BLOCK.end + 1.4, -2.4], [BLOCK.end + 1.4, -13], [BLOCK.end + 1.4, -19], [-57.6, -27.6]],
  },
  // The avenue, its side streets and the park.
  north: {
    x: [PARK.x[0] + 0.2, NORTH.east - 0.6], z: [NORTH.end + 0.6, NORTH.seam - 0.6], from: [5, -58],
    closed: () => false,
    exits: [[-6, NORTH.end + 1.4], [4, NORTH.end + 1.4], [NORTH.east - 1.4, -46.4], [NORTH.east - 1.4, -73.6], [-13, NORTH.end + 1.4]],
  },
};

/** Shop doors: where to wait outside, and where one stands after walking through. */
export const GATES = [
  { id: 'grocery-door', shop: 'grocery', outside: [GROCERY.door[1] - 0.5, GROCERY.z[0] - 1.35], inside: [GROCERY.door[1] - 0.5, GROCERY.z[0] + 1.0] },
  { id: 'pharmacy-door', shop: 'pharmacy', outside: [PHARMACY.door[1] - 0.5, PHARMACY.z[1] + 1.35], inside: [PHARMACY.door[1] - 0.5, PHARMACY.z[1] - 1.0] },
  { id: 'laundry-door', shop: 'laundry', outside: [LAUNDRY.door[1] - 0.5, LAUNDRY.z[0] - 1.35], inside: [LAUNDRY.door[1] - 0.5, LAUNDRY.z[0] + 1.0] },
  // Glass that was pushed apart, and that nobody can shut.
  { id: 'tilia-front', shop: 'tilia', outside: [TILIA.x[0] - 1.6, (TILIA.gap[0] + TILIA.gap[1]) / 2], inside: [TILIA.x[0] + 1.1, (TILIA.gap[0] + TILIA.gap[1]) / 2] },
] as const satisfies readonly { id: string; shop: Floor; outside: Spot; inside: Spot }[];
export type Gate = (typeof GATES)[number];

export interface Step { at: Spot; /** Set when the way to this point leads through a door. */ gate?: Gate; }

/** The door between whose posts somebody stands. */
export const doorwayOf = ([x, z]: Spot): Gate | undefined => GATES.find(({ outside: [a, b], inside: [c, d] }) => {
  const long = Math.hypot(c - a, d - b), along = ((x - a) * (c - a) + (z - b) * (d - b)) / long;
  return along > 0.25 && along < long - 0.25 && Math.abs((x - a) * (d - b) - (z - b) * (c - a)) / long < 0.5;
});
export function floorOf([x, z]: Spot): Floor {
  if (x > TILIA.x[0] - 0.16 && x < TILIA.x[1] + 0.07 && z > TILIA.z[0] && z < TILIA.z[1]) return 'tilia';
  const street = streetAt(x, z);
  if (street === 'avenue' || street === 'park') return 'north';
  if (x < STREET.west) return z > FRONT + 0.1 && x > LAUNDRY.x[0] && x < LAUNDRY.x[1] ? 'laundry' : 'block';
  if (z > FRONT + 0.1 && x > GROCERY.x[0] && x < GROCERY.x[1]) return 'grocery';
  if (z < PHARMACY.z[1] && x > PHARMACY.x[0] && x < PHARMACY.x[1]) return 'pharmacy';
  return 'street';
}

/** Where people can walk in the district, found by trying: a body has to fit there. It does not change during a run. */
export class Ways {
  /** 0 blocked, 1 beside something, 2 in the open. Only places that can be reached count. */
  private readonly cells: Uint8Array;
  readonly spots: Record<Floor, Spot[]> = { street: [], grocery: [], pharmacy: [], block: [], laundry: [], north: [], tilia: [] };
  private readonly columns: number;
  private readonly rows: number;
  private readonly corner: Spot;
  /** Places against a wall or a car, where one can sit or lean, and the way they face. */
  readonly rests: { at: Spot; yaw: number; /** Metres to what is behind. */ back: number }[] = [];
  /** From each cell to those beside it, and what the step costs. Not across a corner. */
  private readonly links: [to: number, cost: number][][] = [];
  private readonly doors: { gate: Gate; outside: number; inside: number }[];

  constructor(physics: Physics, readonly quarter: Quarter = 'street') {
    const { x: [x0, x1], z: [z0, z1], from, closed } = AREAS[quarter], COLUMNS = this.columns = Math.floor((x1 - x0) / CELL), ROWS = this.rows = Math.floor((z1 - z0) / CELL);
    this.corner = [x0, z0];
    this.cells = new Uint8Array(COLUMNS * ROWS);
    const free = new Uint8Array(COLUMNS * ROWS);
    for (let row = 0; row < ROWS; row++) for (let column = 0; column < COLUMNS; column++) {
      const [x, z] = this.spot(row * COLUMNS + column), floor = floorOf([x, z]);
      if (floor === quarter && closed(x, z)) continue;
      // Stops a little above the kerb, so its edge does not count as a wall.
      if (physics.isClear([x, 0.98, z], [0.5, 1.42, 0.5], 0)) free[row * COLUMNS + column] = 1;
    }
    this.doors = GATES.filter(({ shop }) => quarterOf(shop) === quarter).map((gate) => ({ gate, outside: this.near(gate.outside, free, quarter), inside: this.near(gate.inside, free, gate.shop) }));
    // Everything that can be reached from the middle of the street.
    const open = [this.near(from, free, quarter)], seen = new Set(open);
    for (let at = open.pop(); at !== undefined; at = open.pop()) {
      this.cells[at] = this.around(at).every(([to]) => free[to]) ? 2 : 1;
      const next = this.around(at).map(([to]) => to).concat(this.doors.flatMap((door) => (door.outside === at ? [door.inside] : door.inside === at ? [door.outside] : [])));
      for (const to of next) if (free[to] && !seen.has(to) && (floorOf(this.spot(to)) === floorOf(this.spot(at)) || this.doors.some((door) => door.outside === at || door.inside === at))) { seen.add(to); open.push(to); }
    }
    this.cells.forEach((kind, i) => { if (kind === 2) { const spot = this.spot(i); this.spots[floorOf(spot)].push(spot); } });
    this.cells.forEach((kind, i) => {
      const { cells } = this, floor = kind && floorOf(this.spot(i));
      this.links.push(!kind ? [] : this.around(i).filter(([to, long]) => {
        if (!cells[to] || floorOf(this.spot(to)) !== floor) return false;
        const dc = (to % COLUMNS) - (i % COLUMNS), dr = Math.floor(to / COLUMNS) - Math.floor(i / COLUMNS);
        return long === 1 || (cells[i + dc]! > 0 && cells[i + dr * COLUMNS]! > 0);
        // Rather in the open than along things.
      }).map(([to, long]) => [to, long * (cells[to] === 2 ? 1 : 1.7)]));
    });
    for (const { outside, inside } of this.doors) { this.links[outside]!.push([inside, 6]); this.links[inside]!.push([outside, 6]); }
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i] === 1) {
      const spot = this.spot(i), [x, z] = spot;
      if (floorOf(spot) !== quarter || (quarter === 'street' && z < -24.4 && Math.abs(x) < 9)) continue;
      for (const [yaw, dx, dz] of [[0, 0, 1], [Math.PI, 0, -1], [Math.PI / 2, 1, 0], [-Math.PI / 2, -1, 0]] as const) {
        // Something tall behind the back over its whole width, and room for the legs in front.
        const wall = [-0.25, 0, 0.25].every((s) => !physics.isOpen([x + dz * s, 0.75, z + dx * s], [x + dx * 0.55 + dz * s, 0.75, z + dz * 0.55 + dx * s]));
        if (wall && physics.isClear([x - dx * 0.55, 0.98, z - dz * 0.55], [0.5, 1.42, 0.5], 0)) {
          let back = 0;
          while (back < 0.55 && physics.isOpen([x, 0.75, z], [x + dx * (back + 0.05), 0.75, z + dz * (back + 0.05)])) back += 0.05;
          this.rests.push({ at: spot, yaw, back });
          break;
        }
      }
    }
  }

  private spot(i: number): Spot { const { columns: COLUMNS, corner: [X0, Z0] } = this; return [X0 + ((i % COLUMNS) + 0.5) * CELL, Z0 + (Math.floor(i / COLUMNS) + 0.5) * CELL]; }
  private index([x, z]: Spot): number {
    const { columns: COLUMNS, rows: ROWS, corner: [X0, Z0] } = this, column = Math.floor((x - X0) / CELL), row = Math.floor((z - Z0) / CELL);
    return column < 0 || row < 0 || column >= COLUMNS || row >= ROWS ? -1 : row * COLUMNS + column;
  }

  private around(i: number): [to: number, cost: number][] {
    const { columns: COLUMNS, rows: ROWS } = this, column = i % COLUMNS, row = Math.floor(i / COLUMNS), out: [number, number][] = [];
    for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) {
      if (!r && !c) continue;
      const x = column + c, y = row + r;
      if (x >= 0 && y >= 0 && x < COLUMNS && y < ROWS) out.push([y * COLUMNS + x, r && c ? Math.SQRT2 : 1]);
    }
    return out;
  }

  private near(spot: Spot, free: Uint8Array, floor?: Floor): number {
    let best = -1, least = Infinity;
    free.forEach((ok, i) => {
      if (!ok) return;
      const at = this.spot(i), d = (at[0] - spot[0]) ** 2 + (at[1] - spot[1]) ** 2;
      if (d < least && (!floor || floorOf(at) === floor)) { least = d; best = i; }
    });
    return best;
  }

  /** How far somebody who sits here can lean back. */
  behind(at: Spot): number { return Math.max(0, (this.rests.find((rest) => Math.hypot(rest.at[0] - at[0], rest.at[1] - at[1]) < 0.3)?.back ?? 0.17) - 0.17); }

  /** True when a person can stand there. */
  free(spot: Spot): boolean { return (this.cells[this.index(spot)] ?? 0) > 0; }

  /** True when one can walk there in a straight line, on the same floor. */
  straight(from: Spot, to: Spot): boolean {
    if (floorOf(from) !== floorOf(to)) return false;
    const far = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.ceil(far / 0.15);
    const x = (to[0] - from[0]) / n, z = (to[1] - from[1]) / n, sx = (-z * n * 0.14) / (far || 1), sz = (x * n * 0.14) / (far || 1);
    for (let i = 1; i < n; i++) {
      const a = from[0] + x * i, b = from[1] + z * i;
      // Room for the shoulders as well.
      if (!this.free([a, b]) || !this.free([a + sx, b + sz]) || !this.free([a - sx, b - sz])) return false;
    }
    return true;
  }

  /** The way from one place to another, or null when there is none. */
  find(from: Spot, to: Spot): Step[] | null {
    const start = this.near(from, this.cells, floorOf(from)), goal = this.near(to, this.cells, floorOf(to));
    if (start < 0 || goal < 0) return null;
    const { cells: open, columns: COLUMNS, corner: [X0, Z0] } = this, cost = new Float32Array(open.length).fill(Infinity), came = new Int32Array(open.length).fill(-1), heap: [number, number][] = [[0, start]], done = new Uint8Array(open.length), [gx, gz] = this.spot(goal);
    cost[start] = 0;
    const far = (i: number) => { const x = X0 + ((i % COLUMNS) + 0.5) * CELL - gx, z = Z0 + (Math.floor(i / COLUMNS) + 0.5) * CELL - gz; return Math.sqrt(x * x + z * z) / CELL; };
    while (heap.length) {
      const at = pop(heap)[1];
      if (at === goal) break;
      if (done[at]) continue;
      done[at] = 1;
      for (const [to_, long] of this.links[at]!) {
        const total = cost[at]! + long;
        if (total >= cost[to_]!) continue;
        cost[to_] = total; came[to_] = at;
        push(heap, [total + far(to_), to_]);
      }
    }
    if (goal !== start && came[goal]! < 0) return null;
    const cells = [goal];
    while (cells[0] !== start) cells.unshift(came[cells[0]!]!);
    const steps: Step[] = [];
    let last: Spot = from;
    for (let i = 0; i < cells.length; i++) {
      const at = this.spot(cells[i]!), door = this.doors.find((d) => i > 0 && ((d.outside === cells[i] && d.inside === cells[i - 1]) || (d.inside === cells[i] && d.outside === cells[i - 1])));
      if (door) {
        // Straight through the middle of the doorway, not from cell to cell.
        const inwards = door.inside === cells[i];
        steps.push({ at: inwards ? door.gate.outside : door.gate.inside }, { at: inwards ? door.gate.inside : door.gate.outside, gate: door.gate });
        last = steps.at(-1)!.at;
        continue;
      }
      // Corners are cut wherever the straight way is free.
      const next = cells[i + 1];
      if (next !== undefined && !this.doors.some((d) => (d.outside === cells[i] && d.inside === next) || (d.inside === cells[i] && d.outside === next)) && this.straight(last, this.spot(next))) continue;
      steps.push({ at });
      last = at;
    }
    return steps;
  }
}

function push(heap: [number, number][], one: [number, number]): void {
  let i = heap.push(one) - 1;
  while (i) { const up = (i - 1) >> 1; if (heap[up]![0] <= one[0]) break; heap[i] = heap[up]!; i = up; }
  heap[i] = one;
}
function pop(heap: [number, number][]): [number, number] {
  const top = heap[0]!, last = heap.pop()!;
  if (!heap.length) return top;
  let i = 0;
  for (;;) {
    let next = 2 * i + 1;
    if (next >= heap.length) break;
    if (next + 1 < heap.length && heap[next + 1]![0] < heap[next]![0]) next++;
    if (heap[next]![0] >= last[0]) break;
    heap[i] = heap[next]!; i = next;
  }
  heap[i] = last;
  return top;
}
