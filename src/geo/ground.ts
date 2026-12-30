import { GROUND } from '../balance/world';
import { RESERVOIR, REGIONS, inside, shoreAt } from './areas';
import { isRiver, isRoad, nearest } from './lines';

const ease = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
const dice = (x: number, z: number): number => { let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
/** Soft random hills, 0 to 1. */
function noise(x: number, z: number): number {
  const i = Math.floor(x), k = Math.floor(z), u = ease(x - i), v = ease(z - k);
  return (dice(i, k) * (1 - u) + dice(i + 1, k) * u) * (1 - v) + (dice(i, k + 1) * (1 - u) + dice(i + 1, k + 1) * u) * v;
}
const flat = REGIONS.filter(({ id }) => id === 'city' || id === 'industry' || id === 'suburbs').map(({ border }) => border!);
/** Metres to the built-up middle of the world, in which the ground is level. 0 inside. */
function fromTown(x: number, z: number): number {
  if (flat.some((border) => inside([x, z], border))) return 0;
  return Math.hypot(Math.max(-1250 - x, 0, x - 1150), Math.max(-820 - z, 0, z - 560));
}

/** The land before anybody built a road on it. The street in front of the player's house is at 0. */
export function land(x: number, z: number): number {
  const hills = ease(fromTown(x, z) / 700), north = 1 + 0.8 * ease((-z - 700) / 900);
  let y = hills * north * GROUND.hills * (0.72 * noise(x / 420 + 7, z / 420 + 3) + 0.28 * noise(x / 130, z / 130 + 11) - 0.18);
  const shore = x - shoreAt(z);
  y = y * ease(shore / 420) + 3 * ease(shore / 60) - 3 * ease(-shore / 80) - 3 * (1 - hills) * ease(shore / 60);
  const lake = Math.hypot((x - RESERVOIR.at[0]) / RESERVOIR.radius[0], (z - RESERVOIR.at[1]) / RESERVOIR.radius[1]);
  return y + (9 - y) * ease((1.5 - lake) / 0.5) - 6 * ease((1 - lake) / 0.3);
}

/** The land with the river cut into it, as if no road crossed. */
export function bedAt(x: number, z: number): number {
  const river = nearest(x, z, isRiver), y = land(x, z);
  return river ? y - (GROUND.river + Math.max(0, land(river.x, river.z)) * 0.5) * ease(1 - (river.off - river.point.line.width / 2) / GROUND.bank) : y;
}

/** Height of the ground. Roads lie level from side to side, and cross the river on a dam or a bridge. */
export function groundAt(x: number, z: number): number {
  const road = nearest(x, z, isRoad), y = bedAt(x, z);
  if (!road) return y;
  const edge = road.point.line.width / 2 + 3;
  return road.off > edge + 22 ? y : y + (land(road.x, road.z) - y) * ease(1 - (road.off - edge) / 22);
}
