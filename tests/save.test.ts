import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { Run } from '../src/core/Run';
import { SAVE_VERSION, SaveError, readState, type RunState } from '../src/save/RunState';
import { Lamp, Openable } from '../src/world/apartment/interactables';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { run, thing, wait, walkTo } from './apartmentHelpers';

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
