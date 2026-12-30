import { seeded } from '../core/random';
import { NEIGHBOURHOODS } from '../geo/areas';
import { groundAt } from '../geo/ground';
import { nearest } from '../geo/lines';
import type { Sector } from '../geo/sectors';
import type { RegionId } from '../geo/types';

/** Grey stand-ins for the loading test, as many and as heavy as real places will be. The real ones come with W2. */
export interface Block { id: string; x: number; z: number; w: number; d: number; h: number; /** Height of the ground below it. */ y: number; roof: boolean; }
export interface Crate { id: string; x: number; y: number; z: number; }
export interface Plan { blocks: Block[]; crates: Crate[]; trees: { x: number; y: number; z: number; h: number }[]; }

/** Side of a plot. Sectors of 64, 96 and 128 m can all be divided by it. */
const PLOT = 32;
/** Share of plots with a house, sizes and heights from and to, and trees for each plot. */
const LOOK: Record<RegionId, { built: number; side: [number, number]; high: [number, number]; trees: number }> = {
  city: { built: 0.92, side: [20, 27], high: [12, 40], trees: 0.3 }, industry: { built: 0.7, side: [22, 28], high: [7, 15], trees: 0.2 }, quarantine: { built: 0.25, side: [10, 26], high: [3, 7], trees: 0.3 },
  suburbs: { built: 0.75, side: [9, 13], high: [5, 8], trees: 2 }, coast: { built: 0.7, side: [9, 15], high: [5, 10], trees: 1 }, countryside: { built: 0.75, side: [9, 16], high: [5, 9], trees: 0.8 }, wilderness: { built: 0, side: [9, 9], high: [4, 4], trees: 5 },
};

export function planOf(sector: Sector): Plan {
  const plan: Plan = { blocks: [], crates: [], trees: [] };
  if (!sector.area) return plan;
  const random = seeded(sector.seed), { region, neighbourhood } = sector.area, look = LOOK[region], n = sector.size / PLOT, between = ([a, b]: [number, number]) => a + (b - a) * random();
  const clear = (x: number, z: number, half: number) => { const line = nearest(x, z, () => true); return !line || line.off > line.point.line.width / 2 + half; };
  // Outside of towns nearly nobody lives.
  const home = NEIGHBOURHOODS.find(({ id }) => id === neighbourhood), alone = region === 'city' || region === 'industry' || home ? 1 : region === 'suburbs' ? 0.6 : 0.03;
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const x = sector.x + (i + 0.5) * PLOT, z = sector.z + (k + 0.5) * PLOT, w = between(look.side), d = between(look.side), h = between(look.high), stands = random() < look.built * alone;
    if (stands && clear(x, z, Math.hypot(w, d) / 2 + 1)) {
      const y = Math.min(...[[-w, -d], [w, -d], [-w, d], [w, d]].map(([a, b]) => groundAt(x + a! / 2, z + b! / 2)));
      if (y > 0.3 || region === 'city' || region === 'industry' || region === 'suburbs') plan.blocks.push({ id: `block-${i}-${k}`, x, z, w, d, h, y: y - 0.3, roof: h < 11 });
    }
    for (let t = random() + look.trees; t >= 1; t--) {
      const tx = x + (random() - 0.5) * PLOT, tz = z + (random() - 0.5) * PLOT, th = 5 + random() * 8, y = groundAt(tx, tz);
      if (y > 0.3 - Number(region !== 'coast') && clear(tx, tz, 2) && !plan.blocks.some((b) => Math.abs(b.x - tx) < b.w / 2 + 1 && Math.abs(b.z - tz) < b.d / 2 + 1)) plan.trees.push({ x: tx, y, z: tz, h: th });
    }
  }
  // Something to pick up beside every third house.
  plan.blocks.forEach(({ x, z, w }, i) => { if (i % 3 === 0) { const cx = x + w / 2 + 0.9; plan.crates.push({ id: `crate-${i}`, x: cx, y: groundAt(cx, z), z }); } });
  return plan;
}
