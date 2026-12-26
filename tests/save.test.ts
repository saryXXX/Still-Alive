import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { SECOND_CHANCE } from '../src/balance/needs';
import { LEVELS, choicesFor, createProfile, withChoice, type Level } from '../src/balance/difficulty';
import { Run } from '../src/core/Run';
import { SaveBook, type SaveFiles, type SaveRecord } from '../src/save/SaveBook';
import { SAVE_VERSION, SaveError, readState, type RunState } from '../src/save/RunState';
import { Lamp, Openable } from '../src/world/apartment/interactables';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { here, lookAt, run, thing, wait, walkTo } from './apartmentHelpers';

const LOOK = { yaw: 0.7, pitch: -0.2, crouch: false };
const made: Run[] = [];
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const load = (state: unknown): Run => { const one = Run.from(state, plainMaterials(), createRoomLight(new THREE.Vector3(...O))); made.push(one); return one; };
const throughText = (state: RunState): unknown => JSON.parse(JSON.stringify(state));
const reasonOf = (work: () => unknown) => { try { work(); } catch (error) { return error instanceof SaveError ? error.reason : `other: ${String(error)}`; } return 'none'; };

/** Uses the home for a while, so there is something to lose. */
function live(): void {
  const { belongings } = run;
  thing('bedroom-door').use(run.player); thing('fridge-door').use(run.player); thing('kitchen-drawer-3').use(run.player); thing('bedroom-curtains').use(run.player);
  (thing('bedside-lamp') as Lamp).use();
  thing('backpack').use(run.player);
  wait(1.5);
  const loose = [...belongings.loose.keys()];
  belongings.take(loose[0]!);
  belongings.take(belongings.store('kitchen-cupboard-1').stacks[0]!.uid);
  belongings.stock('pockets', 'apple', 1);
  run.consume(belongings.store('pockets').stacks.at(-1)!.uid);
  run.drop(loose[0]!, 0.4, -0.9);
  run.sip();
  walkTo(3.2, 3.2);
  run.clock.advanceMinutes(200);
  Object.assign(run.needs, { health: 0.71, rest: 0.33 });
}

describe('a saved run', () => {
  it('comes back exactly, and goes on exactly the same', () => {
    live();
    const state = run.save(LOOK);
    const back = load(throughText(state));
    expect(back.save(LOOK)).toEqual(state);
    for (const one of [run, back]) { one.sleep(6); while (one.sleeping) one.sleepOn(7); }
    const [a, b] = [run.save(LOOK), back.save(LOOK)];
    expect(b).toEqual(a);
    expect(back.apartment.things.filter((t) => t instanceof Openable && t.open).map((t) => t.id).sort())
      .toEqual(run.apartment.things.filter((t) => t instanceof Openable && t.open).map((t) => t.id).sort());
  }, 20_000);

  it('never copies or loses an item', () => {
    live();
    const count = (one: Run) => [...one.belongings.all()].map((s) => `${s.uid} ${s.kind} ${s.count} ${s.left ?? ''}`).sort();
    const back = load(run.save(LOOK));
    expect(count(back)).toEqual(count(run));
    back.belongings.stock('pockets', 'matches', 1);
    expect(new Set([...back.belongings.all()].map((s) => s.uid)).size).toBe([...back.belongings.all()].length);
  });

  it('is not changed by what happens after saving', () => {
    const state = run.save(LOOK), before = JSON.stringify(state);
    live();
    expect(JSON.stringify(state)).toBe(before);
  });

  it('keeps the city dark and dry after the cuts, without telling it again', () => {
    run.clock.advanceMinutes(75 * 24 * 60);
    const back = load(run.save(LOOK));
    let told = 0;
    back.bus.on('city:cut', () => told++);
    back.clock.advanceMinutes(3 * 24 * 60);
    expect(told).toBe(0);
    expect((back.apartment.things.find((t) => t.id === 'kitchen-tap') as unknown as { dry: boolean }).dry).toBe(true);
    const lamp = back.apartment.things.find((t) => t.id === 'bedroom-light') as Lamp;
    lamp.use(); lamp.use();
    expect(lamp.on).toBe(false);
    expect(back.belongings.powered).toBe(false);
  });

  it('can be made in the middle of the night', () => {
    run.sleep(8); run.sleepOn(100);
    const back = load(run.save(LOOK));
    while (back.sleeping) back.sleepOn(9);
    expect(back.clock.totalMinutes - run.clock.totalMinutes).toBeCloseTo(380);
  });

  it('keeps room doors open to the side they were opened', () => {
    walkTo(3.25, 3.7);
    thing('bedroom-door').use(run.player); wait(1);
    const back = load(run.save(LOOK));
    expect(back.apartment.things.find((t) => t.id === 'bedroom-door')!.state).toBe(thing('bedroom-door').state);
    expect(thing('bedroom-door').state).not.toBe(0);
  });
});

describe('a damaged save', () => {
  it('is refused with a reason, whatever is broken', () => {
    live();
    const good = run.save(LOOK);
    const broken: Record<string, (s: any) => unknown> = {
      nothing: () => undefined, text: () => 'hello', list: () => [], empty: () => ({}),
      'no version': (s) => { delete s.version; return s; },
      'time is text': (s) => { s.minutes = '12'; return s; },
      'time is missing': (s) => { delete s.minutes; return s; },
      'not a number': (s) => { s.needs.food = NaN; return s; },
      'too healthy': (s) => { s.needs.health = 7; return s; },
      'already dead': (s) => { s.needs.health = 0; return s; },
      'unknown item': (s) => { s.belongings.loose[0].stack.kind = 'rifle'; return s; },
      'item called constructor': (s) => { s.belongings.loose[0].stack.kind = 'constructor'; return s; },
      'too many in a stack': (s) => { s.belongings.loose[0].stack.count = 99; return s; },
      'same item twice': (s) => { s.belongings.loose.push(s.belongings.loose[0]); return s; },
      'items on top of each other': (s) => { const [id] = Object.keys(s.belongings.stores); const [one] = s.belongings.stores[id!]; s.belongings.stores[id!].push({ ...one, uid: s.belongings.nextUid++ }); return s; },
      'unknown cupboard': (s) => { s.belongings.stores.attic = []; return s; },
      'position missing': (s) => { s.player.at = [1, 2]; return s; },
      'impossible difficulty': (s) => { s.choices.death = 9; return s; },
      'rules that do not fit': (s) => { s.choices.death = 3; s.choices.saving = 0; return s; },
      'bodies are gone': (s) => { delete s.bodies; return s; },
    };
    for (const [name, damage] of Object.entries(broken)) {
      const state = damage(structuredClone(good));
      expect(reasonOf(() => load(state)), name).toBe('damaged');
    }
    expect(reasonOf(() => load(good))).toBe('none');
  }, 30_000);

  it('from a newer version says so', () => {
    expect(reasonOf(() => readState({ ...run.save(LOOK), version: SAVE_VERSION + 1 }))).toBe('newer');
  });
});

// ---------------------------------------------------------------- rules

function memory(): SaveFiles & { records: Map<string, SaveRecord>; broken: boolean } {
  const records = new Map<string, SaveRecord>();
  const files = {
    records, broken: false,
    all: () => Promise.resolve([...records.values()].map((r) => structuredClone(r))),
    change: async (put: readonly SaveRecord[], remove: readonly string[]) => {
      await Promise.resolve();
      if (files.broken) throw new Error('full');
      for (const r of put) records.set(r.id, structuredClone(r));
      for (const id of remove) records.delete(id);
    },
  };
  return files;
}
const stateOn = (level: Level | ReturnType<typeof choicesFor>, id = 'a'): RunState =>
  ({ ...run.save(LOOK), run: id, choices: typeof level === 'string' ? choicesFor(level) : level });
const book = () => { const files = memory(); let clock = 1000; return { files, saves: new SaveBook(files, () => clock++) }; };

describe('death', () => {
  it('Story: every save of the run can be loaded, and none is lost', async () => {
    const { saves } = book();
    const state = stateOn('story');
    await saves.keep(state, 'current', 'sleep');
    await saves.keep({ ...state, minutes: 900 }, 'manual');
    await saves.keep({ ...state, minutes: 1500 }, 'manual');
    await saves.keep({ ...state, minutes: 1600 }, 'current');
    await saves.died('a', createProfile(state.choices));
    const entries = await saves.entries();
    expect(entries.map((e) => e.slot)).toEqual(['current', 'manual', 'manual', 'sleep']);
    expect((await saves.load(entries[2]!.id)).minutes).toBe(900);
  });

  it('Survivor: back to the last waking, also when the page is closed on the death screen', async () => {
    const { saves } = book();
    const state = stateOn('survivor');
    const asleep = { ...state, minutes: 2000, needs: { ...state.needs, health: 0.05, water: 0, food: 0.9 } };
    await saves.keep(asleep, 'current', 'sleep');
    await saves.keep({ ...state, minutes: 2600 }, 'current');
    expect((await saves.entries())[0]!.slot).toBe('current');
    await saves.died('a', createProfile(state.choices));
    const [only, ...more] = await saves.entries();
    expect(more).toEqual([]);
    expect((await saves.load(only!.id)).minutes).toBe(2000);
    const back = await saves.lastSleep('a');
    expect(back.needs).toMatchObject({ health: SECOND_CHANCE.health, water: SECOND_CHANCE.water, food: 0.9 });
  });

  it('Harsh: the world goes on with someone new, and the old saves are gone', async () => {
    const { saves } = book();
    const state = stateOn('harsh');
    await saves.keep(state, 'current', 'sleep');
    const successor = { ...state, survivor: 2, minutes: 9000 };
    await saves.died('a', createProfile(state.choices), successor);
    const entries = await saves.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]!.summary!.survivor).toBe(2);
    expect((await saves.lastSleep('a')).minutes).toBe(9000);
  });

  it('Still Alive: nothing of the run is left, and other runs are untouched', async () => {
    const { saves } = book();
    await saves.keep(stateOn('stillAlive'), 'current', 'sleep');
    await saves.keep(stateOn('survivor', 'b'), 'current');
    // A save still being written when the player dies must not bring them back.
    void saves.keep(stateOn('stillAlive'), 'current');
    await saves.died('a', createProfile(choicesFor('stillAlive')));
    expect((await saves.entries()).map((e) => e.run)).toEqual(['b']);
  });

  it('follows the death rule of a custom difficulty, not the level', async () => {
    const { saves } = book();
    const choices = withChoice(choicesFor('story'), 'death', 3);
    await saves.keep(stateOn(choices), 'current', 'sleep');
    await saves.died('a', createProfile(choices));
    expect(await saves.entries()).toEqual([]);
  });
});

describe('the list of saves', () => {
  it('shows one row for a run without free loading, and deletes all of it', async () => {
    const { saves, files } = book();
    await saves.keep(stateOn('harsh'), 'current', 'sleep');
    const [entry, ...more] = await saves.entries();
    expect(more).toEqual([]);
    await saves.remove(entry!);
    expect(files.records.size).toBe(0);
  });

  it('survives a broken record, which can be deleted', async () => {
    const { saves, files } = book();
    await saves.keep(stateOn('survivor', 'b'), 'current');
    files.records.set('x:current', { id: 'x:current', run: 'x', slot: 'current', savedAt: 5, state: { junk: true } } as unknown as SaveRecord);
    const entries = await saves.entries();
    const broken = entries.find((e) => e.run === 'x')!;
    expect(broken.summary).toBeNull();
    await expect(saves.load(broken.id)).rejects.toBeInstanceOf(SaveError);
    await saves.remove(broken);
    expect((await saves.entries()).map((e) => e.run)).toEqual(['b']);
  });

  it('reports a refused write, keeps the old save, and works again later', async () => {
    const { saves, files } = book();
    const state = stateOn('survivor');
    await saves.keep(state, 'current');
    files.broken = true;
    await expect(saves.keep({ ...state, minutes: 5000 }, 'current')).rejects.toThrow('full');
    files.broken = false;
    expect((await saves.load('a:current')).minutes).toBe(state.minutes);
    await saves.keep({ ...state, minutes: 5000 }, 'current');
    expect((await saves.load('a:current')).minutes).toBe(5000);
  });
});

describe('the next survivor', () => {
  it('finds the body, everything that was carried, and the world as it was', () => {
    live();
    const { belongings } = run;
    const all = [...belongings.all()].map((s) => s.uid).sort((a, b) => a - b);
    const carried = belongings.carried.flatMap((s) => s.stacks.map((x) => x.uid)).sort((a, b) => a - b);
    expect(carried.length).toBeGreaterThan(0);
    const before = run.clock.totalMinutes, open = thing('fridge-door').state;
    Object.assign(run.needs, { water: 0, health: 1e-7 });
    wait(1);
    expect(run.needs.died).toBe('thirst');
    run.succeed();
    expect(run.needs.died).toBeNull();
    expect(run.needs.health).toBe(1);
    expect(run.clock.hours).toBeCloseTo(7);
    expect(run.clock.totalMinutes - before).toBeGreaterThanOrEqual(12 * 60);
    expect(run.clock.totalMinutes - before).toBeLessThan(37 * 60);
    expect([...belongings.all()].map((s) => s.uid).sort((a, b) => a - b)).toEqual(all);
    expect(belongings.store('body-1').stacks.map((s) => s.uid).sort((a, b) => a - b)).toEqual(carried);
    expect([belongings.pack, belongings.pockets.stacks.length]).toEqual([null, 0]);
    expect(thing('fridge-door').state).toBe(open);
    // Survives a reload, and the backpack on the hook does not come back.
    const back = load(run.save(LOOK));
    expect(back.save(LOOK)).toEqual(run.save(LOOK));
    expect(thing('backpack').state).toBe(1);
    // The next one can wear the backpack, once.
    const body = thing('body-1');
    expect(body.use(run.player)).toEqual({ say: expect.any(String) });
    expect(belongings.pack).not.toBeNull();
    expect(body.use(run.player)).toEqual({ search: true });
    expect(typeof belongings.take(carried[0]!)).toBe('number');
  }, 20_000);

  it('comes in at the front door with room to walk, and can die there too', () => {
    for (let n = 1; n <= 3; n++) {
      run.succeed();
      wait(0.5);
      expect(run.survivor).toBe(n + 1);
      const [x, z] = here();
      expect(Math.hypot(x - 9.75, z - 5.02), `${x} ${z}`).toBeLessThan(0.1);
      expect(walkTo(8.8, 5.05)).toBe(true);
    }
    expect(run.apartment.bodies).toHaveLength(3);
  });

  it('leaves the body on free floor in reach, in every room', () => {
    for (const id of ['bedroom-door', 'living-door', 'bathroom-door']) thing(id).use(run.player);
    wait(1);
    for (const [x, z] of [[2.62, 2.5], [5.62, 3.3], [9, 2.2], [1.3, 5.5], [8.5, 5.1]] as const) {
      run.player.stand([x + O[0], O[1] + 0.02, z + O[2]]);
      run.succeed();
      const { at, turn, thing: body } = run.apartment.bodies.at(-1)!;
      expect(Math.hypot(at[0] - x, at[2] - z), `${x}, ${z}`).toBeLessThan(2.1);
      expect(run.physics.isClear([at[0] + O[0], O[1] + 0.3, at[2] + O[2]], [0.72, 0.4, 1.86], turn), `room at ${x}, ${z}`).toBe(true);
      run.player.stand([x + O[0], O[1] + 0.02, z + O[2]]);
      expect(lookAt(at[0], 0.15, at[2]), `${x}, ${z}`).toBe(body.id);
    }
  });
});

it('every level has a death rule and a saving rule that work', () => {
  for (const level of LEVELS) expect(createProfile(choicesFor(level)).values).toMatchObject({ death: expect.any(String), saving: expect.any(String) });
});
