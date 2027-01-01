import { describe, expect, it } from 'vitest';
import { MOVEMENT } from '../src/balance/movement';
import { DISTRICTS, NEIGHBOURHOODS, REGIONS, WORLD, areaAt } from '../src/geo/areas';
import { groundAt } from '../src/geo/ground';
import { LINES, STEP, WAYS, isRiver, isRoad, nearest } from '../src/geo/lines';
import { CLOSED, OUTSIDE, PLACES, districtAt } from '../src/geo/places';
import { Sectors } from '../src/geo/sectors';
import { FRONT, GROCERY, HOME, PHARMACY, STAIRS } from '../src/world/district/layout';
import { readState } from '../src/save/RunState';
import { run } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false };

/** As it was written before places became data (0.35.0). */
function before([x, y, z]: readonly [number, number, number]): string | null {
  const within = (v: number, [a, b]: readonly [number, number]) => v >= a && v <= b, up = y > -1;
  if (up && x < 10.55) return null;
  const X = x + HOME[0], Y = y + HOME[1], Z = z + HOME[2];
  if (up && z < 4.35) return 'teo';
  if (within(x, [STAIRS.x[0] - 0.1, STAIRS.x[1]]) && z >= 4.35) return 'stairs';
  if (Y < 5 && within(x, [STAIRS.x[0] - 0.1, STAIRS.landing + 0.1]) && Z > FRONT) return 'stairs';
  if (Y < 5 && within(x, [STAIRS.x[0] - 2.75, STAIRS.x[0]]) && Z > FRONT + 0.15) return 'stairs';
  if (Y < 5 && within(X, GROCERY.x) && Z > FRONT + 0.1) return 'grocery';
  if (Y < 5 && within(X, PHARMACY.x) && Z < PHARMACY.z[1]) return 'pharmacy';
  return 'street';
}

describe('the places of today as data', () => {
  it('are where they always were', () => {
    const wrong: string[] = [];
    let seen = 0;
    const look = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
      for (let x = x0; x < x1; x += 0.37) for (let y = y0; y < y1; y += 0.41) for (let z = z0; z < z1; z += 0.37) { seen++; const at = [x, y, z] as const, now = districtAt(at), then = before(at); if (now !== then && wrong.length < 5) wrong.push(`${at.map((v) => v.toFixed(2))}: ${then} became ${now}`); }
    };
    // The street with both shops, the whole staircase, and the two flats.
    look(-14, 27, -29.6, -26, -34.7, 9.3); look(7.9, 16.7, -29.6, 2.6, -0.2, 7.8); look(-0.3, 17.9, -0.9, 2.7, -0.2, 7.3);
    expect(wrong).toEqual([]);
    expect(seen).toBeGreaterThan(100_000);
  });

  it('have an address in the world that fits where they stand', () => {
    expect(new Set(OUTSIDE.map((name) => PLACES[name].id)).size).toBe(OUTSIDE.length);
    for (const name of OUTSIDE) for (const { min, max } of PLACES[name].rooms) {
      const area = areaAt([(min[0] + max[0]) / 2, (min[2] + max[2]) / 2])!;
      expect(PLACES[name].id.startsWith(`${area.neighbourhood}.`), name).toBe(true);
    }
    expect(CLOSED).toEqual(['stairs', 'teo', 'grocery', 'pharmacy', 'stairs17', 'flat1a', 'flat2b', 'laundry', 'shed', 'tilia', 'depot', 'garage', 'stairs4', 'flat11', 'flat22']);
  });
});

describe('the world', () => {
  it('has regions, districts and neighbourhoods that belong together', () => {
    expect(NEIGHBOURHOODS.length).toBe(15);
    for (const { id, district, at } of NEIGHBOURHOODS) {
      const home = DISTRICTS.find((one) => one.id === district)!;
      expect(areaAt(at), id).toEqual({ region: home.region, district, neighbourhood: id });
    }
    for (const { id } of REGIONS) expect(DISTRICTS.some(({ region }) => region === id), id).toBe(true);
    expect(areaAt([-3650, 0])).toBeNull();
  });

  it('has roads that meet, and the coast is most of a day away', () => {
    const roads = LINES.filter((one) => isRoad(one) && one.kind !== 'rail'), joined = new Set(['west-road']);
    for (let i = 0; i < roads.length; i++) for (const road of roads) if (!joined.has(road.id)) {
      if (WAYS.get(road.id)!.some(({ x, z }) => { const other = nearest(x, z, ({ id }) => joined.has(id)); return other && other.off < 3; })) joined.add(road.id);
    }
    expect(roads.filter(({ id }) => !joined.has(id)).map(({ id }) => id)).toEqual([]);
    for (const { id, at } of NEIGHBOURHOODS) expect(roads.some((road) => WAYS.get(road.id)!.some(({ x, z }) => Math.hypot(x - at[0], z - at[1]) < 200)), id).toBe(true);
    const minutes = WAYS.get('west-road')!.filter(({ x }) => x < 0 && x > -2985).length * STEP / MOVEMENT.walk / 60;
    expect(minutes).toBeGreaterThan(24); expect(minutes).toBeLessThan(32);
  });

  it('has ground that can be walked: level in the street, gentle on every road, below the banks in the river', () => {
    for (let x = -29; x <= 31; x += 3) for (let z = -40; z <= 10; z += 3) expect(Math.abs(groundAt(x, z))).toBeLessThan(1e-6);
    for (const [id, points] of WAYS) if (id !== 'river') points.slice(1).forEach((point, i) => expect(Math.abs(groundAt(point.x, point.z) - groundAt(points[i]!.x, points[i]!.z)) / STEP, `${id} ${i}`).toBeLessThan(0.2));
    const deep = WAYS.get('river')!.filter(({ x, z }) => { const road = nearest(x, z, isRoad); return !road || road.off > 60; });
    for (const { x, z, rx, rz } of deep) expect(groundAt(x, z), `${x} ${z}`).toBeLessThan(Math.max(groundAt(x + rx * 62, z + rz * 62), groundAt(x - rx * 62, z - rz * 62)));
    expect(nearest(-1480, -58, isRiver)!.off).toBeLessThan(25);
  });
});

describe.each([64, 96, 128])('sectors of %i m', (size) => {
  const sectors = new Sectors(7, size);
  it('cover the world once, each with an address of its own', () => {
    const all = [...sectors.all()];
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
    for (const [x, z] of [[WORLD.west, WORLD.north], [WORLD.east, WORLD.south], [0, 0], [-1500.5, 33.1]] as const) {
      const one = sectors.at(x, z)!;
      expect(x >= one.x && x < one.x + size && z >= one.z && z < one.z + size).toBe(true);
      expect(sectors.far(one, x, z)).toBe(0);
    }
    expect(sectors.at(WORLD.west - 2 * size, 0)).toBeNull();
    // The player's street lies well within one of them.
    if (size === 128) expect(new Set([[-19, -20], [21, -20], [0, 9]].map(([x, z]) => sectors.at(x!, z!)!.id)).size).toBe(1);
  });

  it('own every piece of road once, and lines go on where they stop', () => {
    const all = [...sectors.all()], pieces = all.flatMap((one) => sectors.lines(one));
    expect(pieces.length).toBe([...WAYS.values()].reduce((n, points) => n + points.length - 1, 0));
    expect(new Set(pieces).size).toBe(pieces.length);
    const ends = new Map<string, number>();
    for (const one of all) for (const { line, x, z } of sectors.crossings(one)) { const key = `${line} ${x} ${z}`; ends.set(key, (ends.get(key) ?? 0) + 1); }
    expect(ends.size).toBeGreaterThan(50);
    // Each crossing is known on both sides, at exactly the same spot.
    expect([...ends.values()].every((n) => n === 2)).toBe(true);
  });

  it('get the same seed in the same world, and another one elsewhere', () => {
    const again = new Sectors(7, size), other = new Sectors(8, size), seeds = [...sectors.all()].map(({ seed }) => seed);
    expect([...again.all()].map(({ seed }) => seed)).toEqual(seeds);
    expect(new Set(seeds).size).toBe(seeds.length);
    expect([...other.all()].filter(({ seed }, i) => seed === seeds[i]).length).toBe(0);
  });
});

describe('saves', () => {
  it('remember the rules of their world, take in old ones, and reach the coast', () => {
    const saved = JSON.parse(JSON.stringify(run.save(LOOK))), { world, ...old } = saved;
    expect(world).toEqual({ rules: 1 });
    expect(readState({ ...old, version: 18 }).world).toEqual({ rules: 1 });
    expect(readState({ ...saved, player: { ...saved.player, at: [-3000, 5, 100] } }).player.at[0]).toBe(-3000);
    expect(() => readState({ ...saved, world: { rules: 99 } })).toThrow();
  });
});
