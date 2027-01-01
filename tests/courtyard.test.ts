import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { LEVELS, choicesFor, createProfile } from '../src/balance/difficulty';
import { ITEMS, type ItemKind } from '../src/balance/items';
import { FIXED_STEP } from '../src/core/GameLoop';
import { Run } from '../src/core/Run';
import { en } from '../src/i18n/en';
import type { Person } from '../src/people/Person';
import { GATES } from '../src/people/Ways';
import { NO_INPUT } from '../src/player/PlayerController';
import { SAVE_VERSION } from '../src/save/RunState';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import type { Padlocked } from '../src/world/apartment/interactables';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { SHED, YARD } from '../src/world/district/layout';
import { stockCourtyard } from '../src/world/district/loot';
import type { DistrictPlace } from '../src/world/district/Place';
import { run as shared } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false }, light = () => createRoomLight(new THREE.Vector3(...O)), OURS = /^(laundry|shed)-|^luggage-w-[67]$/;
const made: Run[] = [];
type State = ReturnType<Run['save']>;
const load = (state: State): Run => { const one = Run.from(JSON.parse(JSON.stringify(state)), plainMaterials(), light()); made.push(one); return one; };
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const stand = (run: Run, x: number, z: number) => { run.player.stand([x, 0.2, z]); run.update(FIXED_STEP, NO_INPUT, 0, 0); };
const places = (run: Run) => (run.district as unknown as { places: Record<'laundry' | 'shed' | 'block', DistrictPlace> }).places;
const open = (run: Run, ...ids: string[]) => { for (const id of ids) { const t = run.district.thing(id)!; t.state = 1; t.update?.(5, run.player as never); } };
const take = (run: Run, kind: ItemKind) => { run.belongings.stock('belt', kind); run.belongings.hold(run.belongings.store('belt').stacks.find((one) => one.kind === kind)!.x); };
const stacks = (run: Run, where = OURS) => [...run.belongings.byPlace()].filter(([id]) => where.test(id)).flatMap(([, all]) => all), amount = (run: Run, where = OURS) => stacks(run, where).reduce((n, { count }) => n + count, 0);
const empty = (run: Run) => { while (amount(run)) for (const [place, all] of [...run.belongings.byPlace()]) if (OURS.test(place)) for (const { uid } of [...all]) run.belongings.lose(uid); };
/** Walks through points of the world and says where it got stuck. */
function route(run: Run, points: readonly (readonly [number, number])[]): string {
  for (const [x, z] of points) {
    let there = false;
    for (let i = 0; i < 60 * 12 && !there; i++) { const { x: px, z: pz } = run.player.position; there = Math.hypot(x - px, z - pz) < 0.14; if (!there) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1 }, Math.atan2(-(x - px), -(z - pz)), 0); }
    if (!there) { const { x: px, z: pz } = run.player.position; return `not at ${x} ${z}, but at ${px.toFixed(2)} ${pz.toFixed(2)}`; }
  }
  return '';
}
const SHED_IN = [(SHED.door[0] + SHED.door[1]) / 2, SHED.z[1] - 1.1] as const, GATE = (YARD.gate[0] + YARD.gate[1]) / 2;

describe('the launderette', () => {
  it('can be walked from the pavement past the machines and the counter into the back room', () => {
    open(shared, 'laundry-door', 'laundry-store-door');
    stand(shared, -39.6, -1.6);
    expect(route(shared, [[-39.6, 1.2]])).toBe('');
    expect(shared.here).toBe('laundry');
    expect(route(shared, [[-41.5, 1.7], [-43.5, 1.7], [-43.5, 5.0], [-41.5, 5.0], [-41.4, 1.7], [-39.6, 1.7], [-39.6, 5.3], [-38.2, 5.3]])).toBe('');
    expect(route(shared, [[-39.15, 5.5], [-39.15, 7.6]])).toBe('');
    expect(shared.here).toBe('laundry');
  });

  it('gives water, opens what opens, and says why the rest does not', () => {
    const { things } = places(shared).laundry, machines = things.filter(({ id }) => /laundry-(washer|dryer)-/.test(id)), stuck = things.filter(({ id }) => id.startsWith('laundry-stuck-'));
    expect([machines.length, stuck.length]).toEqual([8, 4]);
    for (const one of machines) expect(one.storage, one.id).toBe(one.id);
    for (const one of stuck) expect(one.use(shared.player)).toEqual({ say: en.laundry.stuck });
    expect(things.find(({ id }) => id === 'laundry-coins')!.use(shared.player)).toEqual({ say: en.laundry.coins });
    expect(things.some(({ id }) => id === 'laundry-tap')).toBe(true);
    expect(en.notes.laundryNote).toBeTruthy();
  });
});

describe('a resident in the doorway', () => {
  it.each(['out', 'in'] as const)('lets the player go %s first', (way) => {
    const gate = GATES.find(({ id }) => id === 'laundry-door')!, x = gate.outside[0], out = way === 'out', people = shared.people as unknown as { add(state: Person['life']): Person };
    open(shared, 'laundry-door');
    stand(shared, x, out ? 1.3 : -1.6);
    shared.people.all.splice(0);
    Object.assign(shared.people as unknown as { until: number }, { until: 1e9 });
    // They are already between the posts, on their way to where the player comes from.
    const goal = out ? gate.inside : gate.outside, one = people.add({ id: 900, at: [x, 0.18, out ? -0.5 : 0.1], yaw: 0, doing: 'walk', left: 60, goal: [...goal], errands: 5, given: false, asked: 0, cough: 999 });
    one.way = [{ at: goal, gate }];
    stand(shared, x, out ? 0.5 : -0.9);
    expect(route(shared, [[x, out ? -2.4 : 1.9]])).toBe('');
  });
});

describe('the courtyard', () => {
  it('opens at the gate, and nowhere else', () => {
    stand(shared, GATE, -27.4);
    expect(route(shared, [[GATE, -30]])).toContain('not at');
    for (const x of [-40, -37.5, -31, -28]) { stand(shared, x, -27.4); expect(route(shared, [[x, -30]]), String(x)).toContain('not at'); }
    open(shared, 'courtyard-gate');
    stand(shared, GATE, -27.4);
    expect(route(shared, [[GATE, -30], [-34.9, -46.4]])).toBe('');
    expect(shared.here).toBe('block');
    // Walls on three sides.
    for (const [x, z] of [[-43, -40], [-25, -38], [-30, -54]] as const) { stand(shared, -32.2, -42); expect(route(shared, [[x, z]]), `${x} ${z}`).toContain('not at'); }
  });

  it.each(['boltCutters', 'crowbar'] as const)('has a shed that gives way to the %s, and stays open in the save', (tool) => {
    const door = shared.district.thing('shed-door') as Padlocked, heard: string[] = [];
    stand(shared, SHED_IN[0], SHED.z[1] + 0.9);
    shared.bus.on('sound', ({ name }) => { heard.push(name); });
    expect(door.use(shared.player)).toEqual({ say: en.yard.locked });
    expect(route(shared, [SHED_IN])).toContain('not at');
    expect([door.whole, shared.district.opened]).toEqual([true, []]);
    take(shared, tool);
    const before = shared.belongings.inHand!.left;
    expect(door.verb).toBe(tool === 'crowbar' ? en.verbs.pry : en.verbs.cut);
    door.use(shared.player);
    expect([door.whole, shared.district.opened]).toEqual([false, ['shed']]);
    expect(heard.includes('burst')).toBe(tool === 'crowbar');
    if (tool === 'boltCutters') expect(shared.belongings.inHand?.left ?? 0).toBeLessThan(before ?? Infinity);
    door.update(5, shared.player as never);
    stand(shared, SHED_IN[0], SHED.z[1] + 0.9);
    expect(route(shared, [SHED_IN])).toBe('');
    expect(shared.here).toBe('shed');
    const again = load(shared.save(LOOK));
    expect((again.district.thing('shed-door') as Padlocked).whole).toBe(false);
  });

  it('gives way to blows as well', () => {
    const door = shared.district.thing('shed-door') as Padlocked;
    let blows = 0;
    while (door.whole && blows < 200) { door.struck(12, shared.player); blows++; }
    expect(door.whole).toBe(false);
    expect(blows).toBeGreaterThan(2);
  });

  it('shows the inside only to those who could see it, and a front to everybody else', () => {
    const { laundry, shed } = places(shared), { farWash, farShed } = shared.district.block;
    for (const [x, z, wash, hut] of [[-40, -5, true, false], [-40, 3, true, false], [-34.5, -18, true, true], [-34, -40, true, true], [10, -6, false, false]] as const) {
      stand(shared, x, z); shared.district.look(shared.at, 0);
      expect([laundry.visible, shed.visible], `${x} ${z}`).toEqual([wash, hut]);
      expect([farWash.visible, farShed.visible]).toEqual([!wash, !hut]);
    }
  });
});

describe('what lies there', () => {
  it.each(LEVELS)('has a place for everything on %s, hardly any of it food', (level) => {
    const kcal = (run: Run, where: RegExp) => stacks(run, where).reduce((n, { kind, count }) => n + (ITEMS[kind].food?.kcal ?? 0) * count, 0);
    const run = new Run(createProfile(choicesFor(level)), plainMaterials(), light(), 5); made.push(run);
    const known = new Set(run.district.sites.flatMap((s) => s.things).map((t) => t.storage).filter(Boolean));
    for (const [id] of run.belongings.byPlace()) if (OURS.test(id)) expect(known.has(id), id).toBe(true);
    const kinds = stacks(run).map(({ kind }) => kind);
    for (const kind of ['soap', 'cloth', 'planks', 'nails', 'hammer'] as const) expect(kinds, kind).toContain(kind);
    expect(kcal(run, OURS)).toBeLessThan(kcal(run, /^grocery-/) / 3);
  });

  it('holds more on easier levels', () => {
    const of = (level: (typeof LEVELS)[number]) => [1, 2, 3, 4].reduce((n, seed) => { empty(shared); stockCourtyard(shared.belongings, createProfile(choicesFor(level)).values, seed); return n + amount(shared); }, 0);
    expect(of('story')).toBeGreaterThan(of('stillAlive'));
  });

  it('stays taken after saving and loading, also twice', () => {
    empty(shared);
    const once = load(shared.save(LOOK)), twice = load(once.save(LOOK));
    expect([amount(once), amount(twice)]).toEqual([0, 0]);
  });

  it.each([[2, false], [40, true]] as const)('reaches a run from version 21 as it is on day %i', (day, less) => {
    const old = JSON.parse(JSON.stringify(shared.save(LOOK))) as Record<string, unknown> & { air: Record<string, number> }, fresh = amount(shared, /^laundry-/), bare = load(shared.save(LOOK));
    empty(bare);
    Object.assign(old, { version: 21, belongings: bare.belongings.save(), minutes: (day - 1) * 1440 + 700 });
    delete old.courtyard; delete old.air.laundry; delete old.air.shed;
    const run = load(old as never), got = amount(run), saved = run.save(LOOK);
    expect([saved.version, saved.courtyard]).toEqual([SAVE_VERSION, true]);
    if (less) expect(amount(run, /^laundry-/)).toBeLessThan(fresh);
    // Nobody got into the shed.
    expect(stacks(run, /^shed-/).map(({ kind }) => kind)).toContain('planks');
    expect(amount(load(saved))).toBe(got);
  });
});
