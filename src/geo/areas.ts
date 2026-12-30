import type { District, Neighbourhood, Region, RegionId, Spot } from './types';

/** Outer edges of the world. The map to scale is docs/world-map.svg. */
export const WORLD = { west: -3700, east: 1200, north: -2050, south: 1000 } as const;

const loot = (food: number, medicine: number, tools: number, fuel: number, clothes: number, nature: number) => ({ food, medicine, tools, fuel, clothes, nature });

/** Earlier ones win where two borders touch. */
export const REGIONS: readonly Region[] = [
  { id: 'city', border: [[-450, -800], [350, -900], [420, -450], [420, 560], [-450, 650]], people: 9000, outbreak: 1, resources: loot(0.8, 0.8, 0.4, 0.4, 1, 0) },
  { id: 'industry', border: [[420, -450], [1150, -450], [1150, 700], [420, 560]], people: 900, outbreak: 0.6, resources: loot(0.2, 0.1, 1, 0.9, 0.3, 0) },
  { id: 'quarantine', border: [[350, -1750], [1150, -1750], [1150, -450], [420, -450], [350, -900]], people: 300, outbreak: 0.9, resources: loot(0.4, 1, 0.5, 0.6, 0.6, 0.1) },
  { id: 'suburbs', border: [[-1250, -820], [-450, -800], [-450, 650], [-1250, 650]], people: 2600, outbreak: 0.7, resources: loot(0.7, 0.4, 0.6, 0.5, 0.8, 0.2) },
  { id: 'coast', border: [[-3180, -650], [-2750, -900], [-2700, 900], [-3150, 900]], people: 1200, outbreak: 0.5, resources: loot(0.5, 0.5, 0.4, 0.3, 0.6, 0.6) },
  { id: 'wilderness', border: [[-2900, -2050], [350, -2050], [350, -900], [-450, -800], [-1250, -820], [-2750, -900]], people: 6, outbreak: 0.1, resources: loot(0.1, 0.1, 0.1, 0.1, 0.1, 1) },
  { id: 'countryside', border: null, people: 60, outbreak: 0.3, resources: loot(0.6, 0.1, 0.5, 0.4, 0.3, 0.8) },
];

/** Every region has at least one district, so nothing has to ask whether there is one. */
export const DISTRICTS: readonly District[] = [
  { id: 'city.centre', region: 'city' }, { id: 'city.north', region: 'city' }, { id: 'city.south', region: 'city' },
  { id: 'industry.works', region: 'industry' }, { id: 'industry.rail', region: 'industry' },
  { id: 'suburbs.belt', region: 'suburbs' }, { id: 'countryside.valley', region: 'countryside' }, { id: 'wilderness.reservoir', region: 'wilderness' },
  { id: 'quarantine.camp', region: 'quarantine' }, { id: 'coast.shore', region: 'coast' },
];

const near = (id: string, district: string, at: Spot, radius: number): Neighbourhood => ({ id, district, at, radius });
export const NEIGHBOURHOODS: readonly Neighbourhood[] = [
  near('city.linden', 'city.centre', [0, 0], 210), near('city.old-town', 'city.north', [-190, -430], 210), near('city.kestrel-square', 'city.north', [170, -440], 190),
  near('city.medical-quarter', 'city.centre', [230, -180], 170), near('city.market-cross', 'city.south', [-260, 200], 190), near('city.station-quarter', 'city.south', [150, 440], 210),
  near('industry.foundry-row', 'industry.works', [640, -150], 260), near('industry.rail-yard', 'industry.rail', [760, 250], 280),
  near('suburbs.orchard-rise', 'suburbs.belt', [-900, -470], 260), near('suburbs.westbrook', 'suburbs.belt', [-900, -150], 220), near('suburbs.ring-road-park', 'suburbs.belt', [-900, 270], 270),
  near('countryside.millbridge', 'countryside.valley', [-1660, -70], 140), near('countryside.ashfield', 'countryside.valley', [-2250, 460], 130),
  near('coast.cliff-road', 'coast.shore', [-2975, -60], 230), near('coast.harbour', 'coast.shore', [-2990, 460], 190),
];

/** The edge of the sea, from north to south. West of it is water. */
export const SHORE: readonly Spot[] = [[-2990, -2050], [-3060, -1500], [-3180, -1000], [-3220, -600], [-3255, -300], [-3300, 150], [-3262, 500], [-3290, 1000]];
export const RESERVOIR = { at: [-930, -1520] as Spot, radius: [320, 230] as const };

export function shoreAt(z: number): number {
  for (let i = 1; i < SHORE.length; i++) {
    const [x0, z0] = SHORE[i - 1]!, [x1, z1] = SHORE[i]!;
    if (z <= z1 || i === SHORE.length - 1) return x0 + (x1 - x0) * Math.min(1, Math.max(0, (z - z0) / (z1 - z0)));
  }
  return SHORE[0]![0];
}

export function inside([x, z]: Spot, border: readonly Spot[]): boolean {
  let within = false;
  for (let i = 0, j = border.length - 1; i < border.length; j = i++) {
    const [ax, az] = border[i]!, [bx, bz] = border[j]!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) within = !within;
  }
  return within;
}

/** The region of a spot, or null in the sea. */
export function regionAt(at: Spot): Region | null {
  if (at[0] < shoreAt(at[1])) return null;
  return REGIONS.find(({ border }) => !border || inside(at, border))!;
}

/** The nearest neighbourhood whose houses reach this spot. */
export function neighbourhoodAt([x, z]: Spot): Neighbourhood | null {
  let best: Neighbourhood | null = null, least = 1;
  for (const one of NEIGHBOURHOODS) {
    const share = Math.hypot(x - one.at[0], z - one.at[1]) / one.radius;
    if (share < least) { least = share; best = one; }
  }
  return best;
}

export interface Area { region: RegionId; district: string; neighbourhood: string | null; }
/** World, region, district, neighbourhood. Null in the sea. */
export function areaAt(at: Spot): Area | null {
  const region = regionAt(at);
  if (!region) return null;
  const neighbourhood = neighbourhoodAt(at), own = neighbourhood && DISTRICTS.find(({ id }) => id === neighbourhood.district)!;
  if (own && own.region === region.id) return { region: region.id, district: own.id, neighbourhood: neighbourhood!.id };
  return { region: region.id, district: DISTRICTS.find((one) => one.region === region.id)!.id, neighbourhood: null };
}
