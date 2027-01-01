import { describe, expect, it } from 'vitest';
import { PEOPLE as P } from '../src/balance/people';
import { FIXED_STEP } from '../src/core/GameLoop';
import type { Vec3 } from '../src/physics/Physics';
import { AREAS, floorOf, quarterOf } from '../src/people/Ways';
import { NO_INPUT } from '../src/player/PlayerController';
import { markOf, packShell } from '../src/stream/pack';
import marks from '../src/world/district/block.json';
import { ALL_PARTS, BLOCK, HOUSES, SHELTER } from '../src/world/district/layout';
import { middleFor } from '../src/world/sun';
import { run } from './apartmentHelpers';

/** Walks along these points of the world. Returns how far the player got when stuck. */
function follow(points: readonly (readonly [number, number])[]): boolean {
  for (const [x, z] of points) {
    let near = false;
    for (let i = 0; i < 60 * 30 && !near; i++) {
      const p = run.player.position;
      near = Math.hypot(x - p.x, z - p.z) < 0.15;
      if (!near) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1, run: true }, Math.atan2(-(x - p.x), -(z - p.z)), 0);
    }
    if (!near) return false;
  }
  return true;
}

describe('the street behind the west barrier', () => {
  it.each(ALL_PARTS.map((sector) => [sector]))('has the file for %s that belongs to this code', (sector) => {
    expect(markOf(packShell(sector)), 'run node tools/pack-block.mjs').toEqual((marks as Record<string, unknown>)[sector]);
  });

  it('can be walked from the barrier to its far end, and no further', () => {
    const ways = run.people.waysIn('block'), way = ways.find([-23, -14], [BLOCK.end + 1.6, -12])!;
    expect(way).not.toBeNull();
    run.player.stand([-23, 0.02, -14]);
    expect(follow(way.map(({ at }) => at))).toBe(true);
    expect(run.here).toBe('block');
    for (let i = 0; i < 240; i++) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1, jump: i % 40 < 3 }, Math.PI / 2, 0);
    expect(run.player.position.x).toBeGreaterThan(BLOCK.end - 0.2);
  });

  it('has houses that nobody walks into', () => {
    for (const [x, z, yaw] of [[-45, -2, Math.PI], [-70, -2, Math.PI], [-34, -2, Math.PI], [-45, -26.8, 0], [-70, -23.5, 0], [-34, -27, 0]] as const) {
      run.player.stand([x, 0.2, z]);
      for (let i = 0; i < 150; i++) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1 }, yaw, 0);
      expect(run.player.position.z, `${x} ${z}`).toBeLessThan(0.05);
      expect(run.player.position.z, `${x} ${z}`).toBeGreaterThan(HOUSES[22].front - 0.1);
    }
  });

  it('keeps rain off at the bus stop', () => {
    Object.assign(run.sky, { rain: 1 });
    const rain = (at: Vec3) => { run.player.stand(at); return run.air.rain; };
    expect(rain([(SHELTER.x[0] + SHELTER.x[1]) / 2, 0.2, -4])).toBe(0);
    expect(rain([-45, 0.02, -10])).toBeGreaterThan(0);
  });

  it('is lit by a map of shadows that follows in large steps', () => {
    expect([10, -12, -30, -50, -80].map((x) => middleFor(x, -14, [1, -14])[0])).toEqual([1, 1, -28, -58, -58]);
    // And north, along the avenue and through the park.
    expect([-20, -50, -75, -100].map((z) => middleFor(0, z, [1, -14])[1])).toEqual([-14, -49, -80, -80]);
    expect(middleFor(-33, -60, [-28, -14])).toEqual([-26, -62]);
    // Going back and forth at one place changes nothing.
    expect([middleFor(-15, -14, [1, -14])[0], middleFor(-15, -14, [-28, -14])[0]]).toEqual([1, -28]);
  });
});

describe('those who live there', () => {
  it('find their way to every end, and stay in their street', () => {
    const { people } = run, ways = people.waysIn('block');
    for (const exit of AREAS.block.exits) expect(ways.find(AREAS.block.from, exit), String(exit)).not.toBeNull();
    expect(ways.spots.block.length).toBeGreaterThan(2500);
    expect(ways.spots.street).toHaveLength(0);
    expect(people.ways.spots.block).toHaveLength(0);
    expect(ways.rests.length).toBeGreaterThan(5);
  });

  it('are about by day, never in the way of those here', () => {
    const { people } = run;
    Object.assign(run.clock, { total: 1440 + 12 * 60 });
    run.player.stand([-45, 0.02, -12]);
    const seen = new Set<number>(), before = people.wanted;
    for (let i = 0; i < 60 * 40; i++) {
      run.update(FIXED_STEP, NO_INPUT, 0, 0);
      const there = people.all.filter((one) => quarterOf(one.on) === 'block');
      seen.add(there.length);
      for (const one of there) expect(quarterOf(floorOf([one.life.at[0], one.life.at[2]]))).toBe('block');
      if (i % 30 === 0) for (const one of there) expect(run.physics.isClear([one.life.at[0], one.life.at[1] + 1, one.life.at[2]], [0.1, 1.2, 0.1], 0), String(one.life.at)).toBe(true);
    }
    expect(Math.max(...seen)).toBeLessThanOrEqual(P.beyond.most);
    if (before >= P.least) expect(Math.max(...seen)).toBeGreaterThan(0);
  });
});
