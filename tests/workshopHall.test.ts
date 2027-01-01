import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { LEVELS, choicesFor, createProfile } from '../src/balance/difficulty';
import { RECIPES, RECIPE_IDS, type RecipeId } from '../src/balance/crafting';
import { ITEMS, type ItemKind } from '../src/balance/items';
import { FIXED_STEP } from '../src/core/GameLoop';
import { Run } from '../src/core/Run';
import { en } from '../src/i18n/en';
import { NO_INPUT } from '../src/player/PlayerController';
import { SAVE_VERSION } from '../src/save/RunState';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import type { Padlocked, Roller } from '../src/world/apartment/interactables';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { GARAGE } from '../src/world/district/layout';
import { stockGarage, takenByOthers } from '../src/world/district/loot';
import type { DistrictPlace } from '../src/world/district/Place';
import { run as shared } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false }, light = () => createRoomLight(new THREE.Vector3(...O)), OURS = /^garage-|-garage$/;
const made: Run[] = [];
type State = ReturnType<Run['save']>;
const load = (state: State): Run => { const one = Run.from(JSON.parse(JSON.stringify(state)), plainMaterials(), light()); made.push(one); return one; };
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const stand = (run: Run, x: number, z: number) => { run.player.stand([x, 0.2, z]); run.update(FIXED_STEP, NO_INPUT, 0, 0); };
const places = (run: Run) => (run.district as unknown as { places: Record<'garage' | 'street' | 'avenue' | 'park' | 'block', DistrictPlace> }).places;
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
const ROLLER = (GARAGE.roller[0] + GARAGE.roller[1]) / 2, GATE = (GARAGE.split + GARAGE.gate[1]) / 2, DOOR = (GARAGE.door[0] + GARAGE.door[1]) / 2;
const shut = (run: Run, ...ids: string[]) => { for (const id of ids) { const t = run.district.thing(id)!; t.state = 0; t.update?.(5, run.player as never); } };
const bench = (run: Run) => stand(run, 20.2, GARAGE.z[0] + 1.15);

describe('ways into the workshop', () => {
  it('keeps the gate chained until somebody cuts it, and then leads through the yard into the hall', () => {
    const gate = shared.district.avenue.yardGate as Padlocked;
    stand(shared, GATE, -78.2);
    expect(gate.use(shared.player)).toEqual({ say: en.garage.chained });
    expect(route(shared, [[GATE, -81.4]])).toContain('not at');
    take(shared, 'boltCutters');
    expect(gate.verb).toBe(en.verbs.cut);
    gate.use(shared.player); gate.use(shared.player); open(shared, 'garage-gate');
    expect(gate.whole).toBe(false);
    stand(shared, GATE, -78.2);
    expect(route(shared, [[GATE, -81.9], [33, -85.5], [28.4, DOOR]])).toBe('');
    open(shared, 'garage-door');
    expect(route(shared, [[25.4, DOOR]])).toBe('');
    expect(shared.here).toBe('garage');
    // And back out the same way.
    expect(route(shared, [[28.4, DOOR]])).toBe('');
    expect(shared.here).toBe('avenue');
  });

  it('can be walked around the lift, along the bench, the racks and the desk', () => {
    stand(shared, 21.5, -82);
    expect(route(shared, [[21.5, -87], [21.5, GARAGE.z[0] + 1.15], [19.3, GARAGE.z[0] + 1.15], [23.0, GARAGE.z[0] + 1.1], [25.3, -89.6], [25.3, -87.9]])).toBe('');
    stand(shared, 20.2, -82);
    expect(route(shared, [[20.2, -86.6], [17.5, -87.3], [20.2, -87], [20.2, -82], [17.5, -81.6]])).toBe('');
    stand(shared, 23, -82);
    expect(route(shared, [[25.5, -82.1], [25.2, -84.7]])).toBe('');
  });

  it('opens its roller door from inside, and from the street only for a crowbar at one of its ends', () => {
    const run = load(shared.save(LOOK)), roller = run.district.thing('garage-roller') as Roller, heard: string[] = [], alarms: string[] = [];
    run.bus.on('sound', ({ name }) => { heard.push(name); }); run.bus.on('broken', ({ how }) => { alarms.push(how); });
    expect(roller.free).toBe(false);
    stand(run, ROLLER, -78.6);
    expect(roller.use(run.player)).toEqual({ say: en.garage.rollerLocked });
    expect(route(run, [[ROLLER, -81]])).toContain('not at');
    take(run, 'crowbar');
    expect(roller.grip(run.player.position)).toBeNull();
    stand(run, GARAGE.roller[0] + 0.2, -78.6);
    expect(roller.grip(run.player.position)).not.toBeNull();
    expect(roller.use(run.player)).toEqual({ say: en.pried });
    expect([alarms, heard.includes('burst')]).toEqual([['force'], true]);
    roller.update(5, run.player as never);
    stand(run, ROLLER, -78.4);
    expect(route(run, [[ROLLER, -81.5]])).toBe('');
    expect(run.here).toBe('garage');
    // Shut again, it keeps people out, and stays broken after loading.
    roller.use(run.player); roller.update(5, run.player as never);
    expect(route(run, [[ROLLER, -78.4]])).toContain('not at');
    const again = load(run.save(LOOK)).district.thing('garage-roller') as Roller;
    expect([again.free, again.open]).toEqual([true, false]);
  });

  it('never comes down on anybody', () => {
    const roller = shared.district.thing('garage-roller') as Roller;
    stand(shared, ROLLER, -81); roller.use(shared.player); roller.update(5, shared.player as never);
    expect([roller.free, roller.open]).toEqual([true, true]);
    stand(shared, ROLLER, GARAGE.z[1] + 0.25);
    roller.use(shared.player);
    for (let i = 0; i < 300; i++) shared.update(FIXED_STEP, NO_INPUT, 0, 0);
    expect(roller.openness).toBeGreaterThan(0.6);
    // It runs up again, and can be shut from further in.
    stand(shared, ROLLER, -82); roller.update(5, shared.player as never);
    expect(roller.open).toBe(true);
    roller.use(shared.player); for (let i = 0; i < 300; i++) shared.update(FIXED_STEP, NO_INPUT, 0, 0);
    expect(roller.openness).toBeLessThan(0.01);
  });

  it('says why the rest stays as it is', () => {
    const say = (id: string) => shared.district.thing(id)!.use(shared.player);
    expect(['garage-jammed', 'garage-nailed', 'garage-lift', 'garage-compressor'].map(say)).toEqual([en.garage.jammed, en.garage.nailed, en.garage.lift, en.garage.compressor].map((text) => ({ say: text })));
  });

  it('is drawn for those who can look in, and is only a dark opening for everybody else', () => {
    const { garage, street, block } = places(shared), { farGarage } = shared.district.avenue, look = (x: number, z: number) => { stand(shared, x, z); shared.district.look(shared.at, 0); return garage.visible; };
    shut(shared, 'garage-roller', 'garage-door');
    expect([look(ROLLER, -76), look(30, -85)]).toEqual([false, false]);
    open(shared, 'garage-roller');
    expect([look(ROLLER, -76), farGarage.visible, look(5, -58), farGarage.visible, look(30, -85)]).toEqual([true, false, false, true, false]);
    open(shared, 'garage-door');
    expect(look(30, -85)).toBe(true);
    expect(look(21.5, -86)).toBe(true);
    expect([street.visible, block.visible]).toEqual([false, false]);
  });
});

describe('the bench in the workshop', () => {
  it('makes everything that the one at home makes, with what lies on it', () => {
    const run = load(shared.save(LOOK)), { workshop } = run, here: RecipeId[] = RECIPE_IDS.filter((id) => 'bench' in RECIPES[id]);
    expect(here.length).toBeGreaterThan(0);
    stand(run, 22, -84);
    expect(workshop.atBench).toBe(false);
    for (const id of here) expect(workshop.outlook({ id })!.bench, id).toBe(false);
    const [x, y, z] = run.district.stairs.benchAt;
    run.player.stand([x + O[0] + 0.8, y + O[1] + 0.02, z + O[2]]); run.update(FIXED_STEP, NO_INPUT, 0, 0);
    const home = here.map((id) => workshop.outlook({ id })!.bench);
    bench(run);
    expect([workshop.atBench, run.here]).toEqual([true, 'garage']);
    expect(here.map((id) => workshop.outlook({ id })!.bench)).toEqual(home);
    for (const { uid } of [...run.belongings.store('garage-bench').stacks]) run.belongings.lose(uid);
    run.belongings.stock('garage-bench', 'planks', 4); run.belongings.stock('garage-bench', 'planks', 4); run.belongings.stock('garage-bench', 'nails', 1); run.belongings.stock('garage-bench', 'hammer'); run.belongings.stock('garage-bench', 'saw');
    expect(workshop.outlook({ id: 'crate' })).toMatchObject({ bench: true, ready: true });
    expect(workshop.begin({ id: 'crate' })).toBe(true);
    expect(run.workOn(RECIPES.crate.minutes + 1)).toBe('done');
  });

  it('can be used along its whole length, and is never packed up', () => {
    const { workshop } = shared;
    for (const x of [GARAGE.bench[0] + 0.2, 20, 21.5, GARAGE.bench[1]]) { stand(shared, x, GARAGE.z[0] + 1.15); expect(workshop.atBench, `${x}`).toBe(true); }
    expect([workshop.isBench('garage-bench'), workshop.packs('garage-bench')]).toEqual([true, false]);
    workshop.meant = 'garage-bench';
    expect(workshop.benchFor('packUp')).toBeNull();
    workshop.meant = null;
  });
});

describe('what lies in the workshop', () => {
  it.each(LEVELS)('is tools and hardly any food on %s, and every thing has a place', (level) => {
    const run = new Run(createProfile(choicesFor(level)), plainMaterials(), light(), 5); made.push(run);
    const known = new Set(run.district.sites.flatMap((s) => s.things).map((t) => t.storage).filter(Boolean));
    for (const [id] of run.belongings.byPlace()) if (OURS.test(id)) expect(known.has(id) || run.belongings.store(id).width > 0, id).toBe(true);
    expect(amount(run)).toBeGreaterThan(5);
    // Less than the old market alone, by far: Linden does not become easier to live in.
    expect(kcal(run, OURS)).toBeLessThan(kcal(run, /^grocery-/) * 0.12);
  });

  it('is less on harder levels', () => {
    const of = LEVELS.map((level) => { let n = 0; for (let seed = 1; seed <= 8; seed++) { empty(shared); stockGarage(shared.belongings, createProfile(choicesFor(level)).values, seed); n += stacks(shared).length; } return n; });
    for (let i = 1; i < of.length; i++) expect(of[i]!, LEVELS[i]).toBeLessThan(of[i - 1]!);
  });

  it('is left alone while everything is shut, and goes to others once it is open', () => {
    empty(shared); stockGarage(shared.belongings, createProfile(choicesFor('survivor')).values, 3);
    open(shared, 'garage-roller');
    const all = amount(shared), { opened } = shared.district;
    expect(opened).toContain('garage');
    for (let hour = 1; hour <= 240; hour++) takenByOthers(shared.belongings, 1, 3, hour, 'bedroom');
    expect(amount(shared)).toBe(all);
    for (let hour = 1; hour <= 24 * 20; hour++) takenByOthers(shared.belongings, 1, 3, hour, 'bedroom', opened);
    expect(amount(shared)).toBeLessThan(all);
    // Nobody opened anything in a new run.
    const fresh = new Run(createProfile(choicesFor('survivor')), plainMaterials(), light(), 5); made.push(fresh);
    expect(fresh.district.opened).not.toContain('garage');
  });

  it('stays taken after saving and loading, also twice', () => {
    empty(shared);
    const once = load(shared.save(LOOK)), twice = load(once.save(LOOK));
    expect([amount(once), amount(twice)]).toEqual([0, 0]);
  });

  it('reaches a run from version 24 whole, for it was locked', () => {
    const old = JSON.parse(JSON.stringify(shared.save(LOOK))) as Record<string, unknown> & { air: Record<string, number> };
    Object.assign(old, { version: 24, minutes: 39 * 1440 + 700 });
    delete old.garage; delete old.air.garage;
    const run = load(old as never), got = amount(run), saved = run.save(LOOK);
    expect([saved.version, saved.garage]).toEqual([SAVE_VERSION, true]);
    expect(got).toBeGreaterThan(5);
    expect(amount(load(saved))).toBe(got);
  });
});
