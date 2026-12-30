import type { Line, LineKind, Spot } from './types';

const line = (id: string, kind: LineKind, width: number, ...through: Spot[]): Line => ({ id, kind, width, through });

/** Roads, the railway and the river. Wide enough for buses wherever a bus would go. */
export const LINES: readonly Line[] = [
  // The street in front of the player's house is part of the main road.
  line('west-road', 'main', 12, [-3080, 100], [-2900, 105], [-2600, 80], [-2200, 30], [-1800, -30], [-1480, -58], [-1200, -36], [-900, -14], [-450, -14.5], [-60, -14.5], [60, -14.5], [440, 12], [950, 40]),
  line('ring-road', 'highway', 18, [-560, -700], [-400, -830], [-150, -890], [120, -860], [320, -740], [418, -600], [430, -300], [436, 0], [440, 300], [425, 480], [250, 600], [0, 640], [-300, 610], [-560, 480], [-562, 200], [-560, -14], [-560, -350], [-560, -700]),
  line('avenue-north', 'street', 10, [-1.25, -14.5], [-1.25, -120], [0, -300], [0, -500]),
  line('station-road', 'street', 10, [110, -10], [110, 120], [110, 260], [110, 480]),
  line('north-street', 'street', 10, [-430, -300], [0, -300], [430, -300]),
  line('market-street', 'street', 10, [-562, 260], [-200, 260], [110, 260], [439, 260]),
  line('belt-road', 'street', 9, [-900, -500], [-900, -14], [-900, 500]),
  line('works-road', 'street', 12, [700, -350], [700, 26], [700, 560]),
  line('camp-road', 'street', 9, [700, -350], [706, -600], [720, -1100]),
  line('farm-road', 'lane', 5, [-560, -700], [-590, -880], [-600, -1050], [-580, -1500], [-560, -1950]),
  line('ranger-road', 'lane', 4.5, [-1660, -48], [-1720, -330], [-1960, -620], [-2220, -950], [-2350, -1300]),
  line('ashfield-road', 'lane', 5, [-2300, 42], [-2280, 300], [-2250, 560]),
  line('coast-road', 'street', 8, [-3000, -480], [-2975, -200], [-2962, 102], [-2975, 330], [-2990, 560]),
  line('railway', 'rail', 6, [1100, 330], [700, 352], [300, 380], [-300, 415], [-900, 400], [-1500, 330], [-2100, 285], [-2600, 300], [-2960, 300]),
  line('river', 'river', 44, [-1010, -1330], [-1080, -1080], [-1290, -840], [-1410, -520], [-1470, -200], [-1500, 40], [-1680, 260], [-2000, 440], [-2500, 545], [-2900, 600], [-3275, 640]),
];

/** Metres between two points of a line once it is drawn. */
export const STEP = 4;
export interface Point { readonly line: Line; readonly i: number; readonly x: number; readonly z: number; /** Points to the right of the way, one metre long. */ readonly rx: number; readonly rz: number; }

/** A smooth way through all given spots, with even steps. */
function smooth(line: Line): Point[] {
  const p = line.through, fine: Spot[] = [], at = (i: number): Spot => p[Math.min(p.length - 1, Math.max(0, i))]!;
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], long = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.ceil(long);
    // Tangents as long as this piece, however far away the neighbours are. Otherwise the way would swing out.
    const way = (from: Spot, to: Spot): Spot => { const l = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1; return [((to[0] - from[0]) / l) * long, ((to[1] - from[1]) / l) * long]; };
    const m = way(a, c), k = way(b, d);
    for (let s = 0; s < n; s++) {
      const t = s / n, tt = t * t, ttt = tt * t, h = [2 * ttt - 3 * tt + 1, ttt - 2 * tt + t, -2 * ttt + 3 * tt, ttt - tt] as const;
      fine.push([h[0] * b[0] + h[1] * m[0] + h[2] * c[0] + h[3] * k[0], h[0] * b[1] + h[1] * m[1] + h[2] * c[1] + h[3] * k[1]]);
    }
  }
  fine.push(p.at(-1)!);
  let long = 0;
  const far = fine.map(([x, z], i) => (i ? (long += Math.hypot(x - fine[i - 1]![0], z - fine[i - 1]![1])) : 0)), count = Math.max(1, Math.round(long / STEP)), spots: Spot[] = [];
  for (let i = 0, k = 0; i <= count; i++) {
    const want = (long * i) / count;
    while (k < fine.length - 2 && far[k + 1]! < want) k++;
    const t = Math.min(1, (want - far[k]!) / (far[k + 1]! - far[k]! || 1)), [ax, az] = fine[k]!, [bx, bz] = fine[k + 1]!;
    spots.push([ax + (bx - ax) * t, az + (bz - az) * t]);
  }
  return spots.map(([x, z], i) => {
    const [ax, az] = spots[Math.max(0, i - 1)]!, [bx, bz] = spots[Math.min(spots.length - 1, i + 1)]!, l = Math.hypot(bx - ax, bz - az) || 1;
    return { line, i, x, z, rx: -(bz - az) / l, rz: (bx - ax) / l };
  });
}
export const WAYS: ReadonlyMap<string, readonly Point[]> = new Map(LINES.map((one) => [one.id, smooth(one)]));

const CELL = 64, key = (cx: number, cz: number) => cx * 4096 + cz;
const cells = new Map<number, Point[]>();
for (const points of WAYS.values()) for (const point of points) {
  const k = key(Math.floor(point.x / CELL), Math.floor(point.z / CELL)), there = cells.get(k);
  if (there) there.push(point); else cells.set(k, [point]);
}

export interface Near { point: Point; /** Metres from the middle of the line. */ off: number; /** The nearest spot on it. */ x: number; z: number; }
/** The nearest of the lines that `wanted` allows, no further away than a cell of 64 m. */
export function nearest(x: number, z: number, wanted: (line: Line) => boolean): Near | null {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  let best: Point | null = null, least = CELL * CELL;
  for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const point of cells.get(key(cx + i, cz + k)) ?? []) {
    const far = (point.x - x) ** 2 + (point.z - z) ** 2;
    if (far < least && wanted(point.line)) { least = far; best = point; }
  }
  if (!best) return null;
  // Between two points, not only at them.
  const along = Math.min(STEP, Math.max(-STEP, (x - best.x) * best.rz - (z - best.z) * best.rx)), points = WAYS.get(best.line.id)!;
  const end = (best.i === 0 && along < 0) || (best.i === points.length - 1 && along > 0), t = end ? 0 : along, nx = best.x + best.rz * t, nz = best.z - best.rx * t;
  return { point: best, off: Math.hypot(x - nx, z - nz), x: nx, z: nz };
}
export const isRoad = ({ kind }: Line): boolean => kind !== 'river';
export const isRiver = ({ kind }: Line): boolean => kind === 'river';
