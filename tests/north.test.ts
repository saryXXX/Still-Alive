import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { LEVELS, choicesFor, createProfile } from '../src/balance/difficulty';
import { ITEMS, type ItemKind } from '../src/balance/items';
import { PEOPLE as P } from '../src/balance/people';
import { FIXED_STEP } from '../src/core/GameLoop';
import { Run } from '../src/core/Run';
import { streetAt } from '../src/geo/places';
import { en } from '../src/i18n/en';
import { AREAS, floorOf, quarterOf } from '../src/people/Ways';
import { NO_INPUT } from '../src/player/PlayerController';
import { SAVE_VERSION } from '../src/save/RunState';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { BACK_GATE, NORTH, NORTH_GAP, PARK, STREET } from '../src/world/district/layout';
import { stockNorth } from '../src/world/district/loot';
import { run as shared } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false }, light = () => createRoomLight(new THREE.Vector3(...O)), OURS = /-[np]-/;
const made: Run[] = [];
type State = ReturnType<Run['save']>;
const load = (state: State): Run => { const one = Run.from(JSON.parse(JSON.stringify(state)), plainMaterials(), light()); made.push(one); return one; };
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const stand = (run: Run, x: number, z: number) => { run.player.stand([x, 0.2, z]); run.update(FIXED_STEP, NO_INPUT, 0, 0); };
const take = (run: Run, kind: ItemKind) => { run.belongings.stock('belt', kind); run.belongings.hold(run.belongings.store('belt').stacks.find((one) => one.kind === kind)!.x); };
const stacks = (run: Run, where = OURS) => [...run.belongings.byPlace()].filter(([id]) => where.test(id)).flatMap(([, all]) => all), amount = (run: Run, where = OURS) => stacks(run, where).reduce((n, { count }) => n + count, 0);
const empty = (run: Run) => { while (amount(run)) for (const [place, all] of [...run.belongings.byPlace()]) if (OURS.test(place)) for (const { uid } of [...all]) run.belongings.lose(uid); };
/** Walks through points of the world and says where it got stuck. */
function route(run: Run, points: readonly (readonly [number, number])[]): string {
  for (const [x, z] of points) {
    let there = false;
    for (let i = 0; i < 60 * 14 && !there; i++) { const { x: px, z: pz } = run.player.position; there = Math.hypot(x - px, z - pz) < 0.16; if (!there) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1 }, Math.atan2(-(x - px), -(z - pz)), 0); }
    if (!there) { const { x: px, z: pz } = run.player.position; return `not at ${x} ${z}, but at ${px.toFixed(2)} ${pz.toFixed(2)}`; }
  }
  return '';
}
const GATE = (BACK_GATE.x[0] + BACK_GATE.x[1]) / 2, GAP = (NORTH_GAP.x[0] + NORTH_GAP.x[1]) / 2;

describe('the ways in', () => {
  it('holds the back gate with a chain, whatever somebody pushes', () => {
    const gate = shared.district.block.backGate;
    stand(shared, GATE, -49.5);
    expect(gate.use(shared.player)).toEqual({ say: en.yard.chained });
    expect(route(shared, [[GATE, -53]])).toContain('not at');
    // Nor does anybody get over or through the wall beside it.
    for (const x of [-38, -33, -29]) { stand(shared, x, -47.5); expect(route(shared, [[x, -53.5]]), String(x)).toContain('not at'); }
  });

  it.each(['boltCutters', 'crowbar'] as const)('gives way to the %s, and everybody hears it', (tool) => {
    const run = load(shared.save(LOOK)), gate = run.district.block.backGate, heard: string[] = [];
    run.bus.on('broken', ({ how }) => { heard.push(how); });
    stand(run, GATE, -50.4);
    take(run, tool);
    expect(gate.verb).toBe(tool === 'crowbar' ? en.verbs.pry : en.verbs.cut);
    gate.use(run.player);
    expect([gate.whole, heard]).toEqual([false, [tool === 'crowbar' ? 'force' : 'chain']]);
    gate.update(5, run.player as never);
    expect(route(run, [[GATE, -53]])).toBe('');
    expect(run.here).toBe('park');
    expect(load(run.save(LOOK)).district.block.backGate.whole).toBe(false);
  });

  it('leaves the avenue shut until the day the line is given up', () => {
    const run = load(shared.save(LOOK));
    stand(run, GAP, -29);
    expect(route(run, [[GAP, -34]])).toContain('not at');
    run.district.wire.giveUp();
    stand(run, GAP, -29);
    expect(route(run, [[GAP, -34], [GAP, -44]])).toBe('');
    expect(run.here).toBe('avenue');
    for (const x of [-9, -2, 8]) { stand(run, x, -29); expect(route(run, [[x, -34]]), String(x)).toContain('not at'); }
  });
});

describe('the loop', () => {
  it('walks from the courtyard through the park and the lane, down the avenue and back into the first street', () => {
    const run = load(shared.save(LOOK)), gate = run.district.block.backGate;
    run.district.wire.giveUp();
    gate.state = 1; gate.update(5, run.player as never);
    stand(run, GATE, -49.5);
    expect(route(run, [[GATE, -53.4], [-33.2, -57.5], [-32.2, NORTH.edge], [-32.6, -70], [-31, -72.4], [-15, -72.4], [-11.4, -72.4]])).toBe('');
    expect(run.here).toBe('avenue');
    expect(route(run, [[-10.4, -67], [-6.5, -62], [-6, -50], [GAP, -41], [GAP, -28]])).toBe('');
    expect(run.here).toBe('street');
    // The short way, through the iron gate and over the square.
    stand(run, -8, -47);
    expect(route(run, [[-13.2, -51.6], [-24.4, -52.4], [-28, -53.3], [-31.6, -53.4]])).toBe('');
    expect(run.here).toBe('park');
  });

  it('ends at concrete, and says why', () => {
    for (const [id, x, z, to] of [['barrier-north', 4, -99, [4, -106]], ['barrier-side-1', 37, -46.4, [42, -46.4]], ['barrier-side-2', 37, -73.6, [42, -73.6]]] as const) {
      stand(shared, x, z);
      expect(route(shared, [to]), id).toContain('not at');
      const said = shared.district.thing(id)!.use(shared.player) as { say: string };
      expect(said.say.length).toBeGreaterThan(40);
    }
    // Walls and houses all around.
    for (const [x, z, a, c] of [[-38, -70, -42, -70], [-33, -91, -33, -95], [12, -60, 17, -60], [20, -42, 20, -36], [-20, -43, -20, -38], [-31, -60, -24, -60], [34, -54, 34, -60], [20, -78, 20, -83], [-12, -98, -17, -98]] as const) { stand(shared, x, z); expect(route(shared, [[a, c]]), `${x} ${z}`).toContain('not at'); }
  });

  it('has a name for every corner, and grass that sounds like grass', () => {
    for (const [x, z, name] of [[0, -50, 'avenue'], [30, -46, 'avenue'], [-20, -47, 'park'], [-33, -60, 'park'], [-33, -45, 'block'], [0, -35, 'street'], [-27, -53, 'park'], [-31, -51.4, 'block']] as const) expect(streetAt(x, z), `${x} ${z}`).toBe(name);
    const at = (x: number, z: number) => shared.district.floorAt([x - O[0], 0.16 - O[1], z - O[2]]);
    expect([at(-37, -66), at(-33.2, -58.5), at(-20, -50), at(5, -60), at(-1.2, -60), at(-25, -72)]).toEqual(['stepSoft', 'stepStone', 'stepStone', 'stepStone', 'stepSoft', 'stepStone']);
  });
});

describe('who lives there', () => {
  it('can reach the park, the square, the avenue and both side streets', () => {
    const ways = shared.people.waysIn('north'), { from, exits } = AREAS.north;
    for (const goal of [[-33, -58], [-33.5, -86], [-18, -50], [35, -46.4], [35, -73.6], [4, -100], ...exits] as const) expect(ways.find(from, goal)?.length, String(goal)).toBeGreaterThan(0);
    expect(ways.rests.length).toBeGreaterThan(6);
    for (const spot of ways.spots.north) expect(quarterOf(floorOf(spot))).toBe('north');
  });

  it('is three to five people by day, who stay on their side', () => {
    const run = load({ ...shared.save(LOOK), minutes: 3 * 1440 + 13 * 60 }), { people } = run, seen: number[] = [];
    Object.assign(run.sky, { rain: 0, snow: 0, storm: 0 });
    stand(run, 30, -46);
    for (let i = 0; i < 60; i++) {
      (run.clock as unknown as { total: number }).total += 5;
      for (let k = 0; k < 4; k++) people.update(0.25);
      const there = people.all.filter((one) => quarterOf(one.on) === 'north');
      seen.push(there.length);
      for (const one of there) expect(one.life.at[2]).toBeLessThan(NORTH.seam);
    }
    expect(Math.max(...seen)).toBeLessThanOrEqual(P.north.most);
    expect(Math.max(...seen)).toBeGreaterThanOrEqual(3);
  });
});

describe('what lies there', () => {
  it.each(LEVELS)('has something to find on %s, and less food than the market', (level) => {
    const run = new Run(createProfile(choicesFor(level)), plainMaterials(), light(), 9); made.push(run);
    const kcal = (where: RegExp) => stacks(run, where).reduce((n, { kind, count }) => n + (ITEMS[kind].food?.kcal ?? 0) * count, 0);
    expect(stacks(run).length).toBeGreaterThan(5);
    expect(kcal(OURS)).toBeLessThan(kcal(/^grocery-/));
  });

  it('holds more on easier levels, and forgets no car and no suitcase', () => {
    const used = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6]) { empty(shared); stockNorth(shared.belongings, createProfile(choicesFor('story')).values, seed); for (const [id, all] of shared.belongings.byPlace()) if (OURS.test(id) && all.length) used.add(id); }
    const all = [...['hatch', 'saloon', 'estate', 'limousine', 'van', 'coupe'].flatMap((name) => [`boot-n-${name}`, `car-n-${name}`]), ...[1, 2, 3, 4, 5].map((i) => `luggage-n-${i}`), ...[1, 2, 3].map((i) => `luggage-p-${i}`)];
    expect([...used].sort()).toEqual(all.sort());
    const of = (level: (typeof LEVELS)[number]) => [1, 2, 3, 4].reduce((n, seed) => { empty(shared); stockNorth(shared.belongings, createProfile(choicesFor(level)).values, seed); return n + amount(shared); }, 0);
    expect(of('story')).toBeGreaterThan(of('stillAlive'));
  });

  it('stays taken after saving and loading, also twice', () => {
    empty(shared);
    const once = load(shared.save(LOOK)), twice = load(once.save(LOOK));
    expect([amount(once), amount(twice)]).toEqual([0, 0]);
  });

  it.each([[2, false], [40, true]] as const)('reaches a run from version 22 as it is on day %i', (day, open) => {
    empty(shared);
    const old = JSON.parse(JSON.stringify(shared.save(LOOK))) as Record<string, unknown> & { things: Record<string, number> };
    Object.assign(old, { version: 22, minutes: (day - 1) * 1440 + 700 });
    delete old.north; delete old.things['park-gate'];
    old.things['wire-west'] = open ? 99 : 0;
    const run = load(old as never), got = amount(run), saved = run.save(LOOK);
    expect([saved.version, saved.north, run.district.block.backGate.whole]).toEqual([SAVE_VERSION, true, true]);
    expect(got).toBeGreaterThan(open ? 0 : 8);
    expect(amount(load(saved))).toBe(got);
    stand(run, GAP, STREET.north + 2);
    expect(route(run, [[GAP, STREET.north - 3]]) === '').toBe(open);
  });
});

it('draws only what can be seen from there', () => {
  const { places } = shared.district as unknown as { places: Record<'street' | 'block' | 'avenue' | 'park', { visible: boolean }> }, from = (x: number, z: number) => { stand(shared, x, z); shared.district.look(shared.at, 0); return (['street', 'block', 'avenue', 'park'] as const).filter((name) => places[name].visible); };
  expect(from(0, -50)).toEqual(['street', 'block', 'avenue', 'park']);
  expect(from(0, -90)).toEqual(['street', 'avenue', 'park']);
  expect(from(-33, PARK.z[0] + 6)).toEqual(['block', 'avenue', 'park']);
  expect(from(36, -46)).toEqual(['street', 'avenue', 'park']);
  expect(from(-34, -40)).toEqual(['street', 'block', 'park']);
  expect(from(-70, -12)).toEqual(['street', 'block', 'avenue']);
});
