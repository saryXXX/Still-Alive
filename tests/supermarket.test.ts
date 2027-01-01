import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { LEVELS, choicesFor, createProfile } from '../src/balance/difficulty';
import { ITEMS, type ItemKind } from '../src/balance/items';
import { FIXED_STEP } from '../src/core/GameLoop';
import { Run } from '../src/core/Run';
import { en } from '../src/i18n/en';
import { NO_INPUT } from '../src/player/PlayerController';
import { SAVE_VERSION } from '../src/save/RunState';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import type { Padlocked } from '../src/world/apartment/interactables';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { DEPOT, TILIA } from '../src/world/district/layout';
import { stockTilia, takenByOthers } from '../src/world/district/loot';
import type { DistrictPlace } from '../src/world/district/Place';
import { run as shared } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false }, light = () => createRoomLight(new THREE.Vector3(...O)), OURS = /^(tilia|depot)-/, CAGE = /^depot-store-/;
const made: Run[] = [];
type State = ReturnType<Run['save']>;
const load = (state: State): Run => { const one = Run.from(JSON.parse(JSON.stringify(state)), plainMaterials(), light()); made.push(one); return one; };
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const stand = (run: Run, x: number, z: number) => { run.player.stand([x, 0.2, z]); run.update(FIXED_STEP, NO_INPUT, 0, 0); };
const places = (run: Run) => (run.district as unknown as { places: Record<'tilia' | 'depot' | 'street' | 'avenue' | 'grocery' | 'pharmacy', DistrictPlace> }).places;
const open = (run: Run, ...ids: string[]) => { for (const id of ids) { const t = run.district.thing(id)!; t.state = 1; t.update?.(5, run.player as never); } };
const take = (run: Run, kind: ItemKind) => { run.belongings.stock('belt', kind); run.belongings.hold(run.belongings.store('belt').stacks.find((one) => one.kind === kind)!.x); };
const stacks = (run: Run, where = OURS) => [...run.belongings.byPlace()].filter(([id]) => where.test(id)).flatMap(([, all]) => all), amount = (run: Run, where = OURS) => stacks(run, where).reduce((n, { count }) => n + count, 0);
const empty = (run: Run) => { while (amount(run)) for (const [place, all] of [...run.belongings.byPlace()]) if (OURS.test(place)) for (const { uid } of [...all]) run.belongings.lose(uid); };
/** Everything that can be eaten or drunk there, with all its portions. */
const kcal = (run: Run, where: RegExp) => stacks(run, where).reduce((n, { kind, count }) => { const { food, drink, portions = 1 } = ITEMS[kind]; return n + ((food?.kcal ?? 0) + (drink?.kcal ?? 0)) * portions * count; }, 0);
/** Walks through points of the world and says where it got stuck. */
function route(run: Run, points: readonly (readonly [number, number])[], crouch = false): string {
  for (const [x, z] of points) {
    let there = false;
    for (let i = 0; i < 60 * 16 && !there; i++) { const { x: px, z: pz } = run.player.position; there = Math.hypot(x - px, z - pz) < 0.14; if (!there) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1, crouch }, Math.atan2(-(x - px), -(z - pz)), 0); }
    if (!there) { const { x: px, z: pz } = run.player.position; return `not at ${x} ${z}, but at ${px.toFixed(2)} ${pz.toFixed(2)}`; }
  }
  return '';
}
const GAP = (TILIA.gap[0] + TILIA.gap[1]) / 2, RAMP = (DEPOT.ramp[0] + DEPOT.ramp[1]) / 2;

describe('the supermarket', () => {
  it('can be walked from the avenue between the tills, through every aisle and along every wall', () => {
    stand(shared, 12.5, GAP);
    expect(route(shared, [[15.9, GAP]])).toBe('');
    expect(shared.here).toBe('tilia');
    expect(route(shared, [[19.9, -59.1], [27.4, -59.15], [27.5, -61.95], [22.8, -61.95], [19.95, -62.2]])).toBe('');
    expect(route(shared, [[19.95, -65.1], [21.2, -65.5], [23.5, -65.5], [27.5, -65.3]])).toBe('');
    stand(shared, 20.2, -56.6);
    expect(route(shared, [[27, -56.6], [26.9, -54.4], [20.2, -54.3]])).toBe('');
    // Behind the counter, and to where somebody sat at the tills.
    stand(shared, 19.9, -65.2);
    expect(route(shared, [[20.1, -66.8], [15.9, -66.85]])).toBe('');
    stand(shared, 20, -62.7);
    expect(route(shared, [[18.7, -62.75], [16.2, -62.75]])).toBe('');
  });

  it('lets somebody who crouches in under the steel door, and nobody who stands', () => {
    stand(shared, RAMP, DEPOT.z[1] + 1.4);
    expect(route(shared, [[RAMP, DEPOT.z[1] - 1]])).toContain('not at');
    stand(shared, RAMP, DEPOT.z[1] + 1.4);
    expect(route(shared, [[RAMP, DEPOT.z[1] - 1]], true)).toBe('');
    expect(shared.here).toBe('depot');
    open(shared, 'tilia-store-door');
    expect(route(shared, [[31.2, -59.15], [27.4, -59.15]])).toBe('');
    expect(shared.here).toBe('tilia');
    stand(shared, 33, -62.3);
    expect(route(shared, [[33.7, -64.4], [33.7, -62.3], [37.4, -62.3], [37.4, -59], [33, -58.6]])).toBe('');
  });

  it('opens what opens, and says why the rest does not', () => {
    const { tilia, depot } = places(shared), all = [...tilia.things, ...depot.things], say = (id: string) => all.find((one) => one.id === id)!.use(shared.player);
    for (const id of ['tilia-bare-1-north', 'tilia-bare-3-south']) expect(say(id)).toEqual({ say: en.tilia.bare });
    expect([say('tilia-cold'), say('tilia-register-2'), say('depot-cold-room'), say('depot-shutter')]).toEqual([{ say: en.tilia.cold }, { say: en.tilia.till }, { say: en.tilia.coldRoom }, { say: en.tilia.shutter }]);
    expect(all.filter(({ id }) => id.startsWith('tilia-shelf-')).length).toBe(12);
    for (const note of ['tiliaNotice', 'tiliaNote', 'depotNote'] as const) expect(en.notes[note].body).toBeTruthy();
  });

  it('keeps its cage shut until somebody brings a crowbar, and remembers it', () => {
    const door = shared.district.thing('depot-cage') as Padlocked, into = [36.95, DEPOT.cage.z - 0.9] as const, heard: string[] = [];
    shared.bus.on('sound', ({ name }) => { heard.push(name); });
    stand(shared, into[0], DEPOT.cage.z + 1);
    expect(door.use(shared.player)).toEqual({ say: en.tilia.cage });
    expect(route(shared, [into])).toContain('not at');
    take(shared, 'crowbar');
    expect(door.verb).toBe(en.verbs.pry);
    door.use(shared.player); door.update(5, shared.player as never);
    expect(heard).toContain('burst');
    stand(shared, into[0], DEPOT.cage.z + 1);
    expect(route(shared, [into])).toBe('');
    const again = load(shared.save(LOOK));
    stand(again, into[0], DEPOT.cage.z + 1);
    expect(route(again, [into])).toBe('');
  });

  it('is drawn for those who can look in, and is only a dark opening for everybody else', () => {
    const { tilia, depot, street, grocery, pharmacy } = places(shared), { farTilia, farDepot } = shared.district.avenue, { farGrocery, farPharmacy } = shared.district.street;
    shared.district.thing('tilia-store-door')!.state = 0; shared.district.thing('tilia-store-door')!.update?.(5, shared.player as never);
    for (const [x, z, shop, store] of [[5, -58, true, false], [-9, -58, false, false], [32, -50, false, true], [16, -58.8, true, false], [32.5, -58.5, false, true], [5, -90, false, false]] as const) {
      stand(shared, x, z); shared.district.look(shared.at, 0);
      expect([tilia.visible, depot.visible], `${x} ${z}`).toEqual([shop, store]);
      if (shared.here === 'avenue') expect([farTilia.visible, farDepot.visible]).toEqual([!shop, !store]);
    }
    stand(shared, 24, -59.1); shared.district.look(shared.at, 0);
    expect(street.visible).toBe(false);
    // The shops of the first street turn into fronts.
    for (const [x, z, far] of [[-50, -8, true], [-36, -8, false], [0, -8, false]] as const) { stand(shared, x, z); shared.district.look(shared.at, 0); expect([farGrocery.visible, farPharmacy.visible, grocery.visible, pharmacy.visible], `${x}`).toEqual([far, far, !far, !far]); }
  });

  it('has people who look for food in there, and whose coughs stay in the room', () => {
    const { people } = shared, ways = people.waysIn('north'), goal = ways.find([5, -58], [24, -59.2]);
    expect(goal?.some(({ gate }) => gate?.id === 'tilia-front')).toBe(true);
    const before = shared.contagion.air.tilia;
    shared.contagion.breatheOut('tilia', 0.5);
    expect(shared.contagion.air.tilia).toBeGreaterThan(before);
  });
});

describe('what lies there', () => {
  it.each(LEVELS)('is the most food in Linden on %s, and every thing has a place', (level) => {
    const run = new Run(createProfile(choicesFor(level)), plainMaterials(), light(), 5); made.push(run);
    const known = new Set(run.district.sites.flatMap((s) => s.things).map((t) => t.storage).filter(Boolean));
    for (const [id] of run.belongings.byPlace()) if (OURS.test(id)) expect(known.has(id), id).toBe(true);
    const here = kcal(run, OURS), market = kcal(run, /^grocery-/);
    expect(here).toBeGreaterThan(market);
    expect(here).toBeLessThan(market * 1.6);
  });

  it('is less on harder levels', () => {
    const of = LEVELS.map((level) => [1, 2, 3, 4, 5, 6].reduce((n, seed) => { empty(shared); stockTilia(shared.belongings, createProfile(choicesFor(level)).values, seed); return n + kcal(shared, OURS) / 6; }, 0));
    for (let i = 1; i < of.length; i++) expect(of[i]!, LEVELS[i]).toBeLessThan(of[i - 1]!);
  });

  it('goes little by little to others, who never get into the cage', () => {
    empty(shared); stockTilia(shared.belongings, createProfile(choicesFor('survivor')).values, 3);
    const [all, caged] = [amount(shared), amount(shared, CAGE)];
    for (let hour = 1; hour <= 24 * 15; hour++) takenByOthers(shared.belongings, 1, 3, hour, 'bedroom');
    expect(amount(shared)).toBeLessThan(all * 0.9);
    expect(amount(shared, CAGE)).toBe(caged);
  });

  it('stays taken after saving and loading, also twice', () => {
    empty(shared);
    const once = load(shared.save(LOOK)), twice = load(once.save(LOOK));
    expect([amount(once), amount(twice)]).toEqual([0, 0]);
  });

  it.each([[2, false], [40, true]] as const)('reaches a run from version 23 as it is on day %i', (day, less) => {
    const old = JSON.parse(JSON.stringify(shared.save(LOOK))) as Record<string, unknown> & { air: Record<string, number> }, fresh = amount(shared), bare = load(shared.save(LOOK));
    empty(bare);
    Object.assign(old, { version: 23, belongings: bare.belongings.save(), minutes: (day - 1) * 1440 + 700 });
    delete old.tilia; delete old.air.tilia; delete old.air.depot;
    const run = load(old as never), got = amount(run), saved = run.save(LOOK);
    expect([saved.version, saved.tilia]).toEqual([SAVE_VERSION, true]);
    expect(got).toBeGreaterThan(0);
    if (less) expect(got).toBeLessThan(fresh);
    expect(amount(load(saved))).toBe(got);
  });
});
