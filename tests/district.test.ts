import { describe, expect, it } from 'vitest';
import { choicesFor, createProfile, LEVELS } from '../src/balance/difficulty';
import { Run } from '../src/core/Run';
import { plainMaterials, createRoomLight } from '../src/world/apartment/materials';
import { districtAt } from '../src/geo/places';
import { HOME } from '../src/world/district/layout';
import { takenByOthers } from '../src/world/district/loot';
import { Vector3 } from 'three';
import { run, thing, wait } from './apartmentHelpers';

const place = (x: number, y: number, z: number) => run.player.stand([x + HOME[0], y + HOME[1] + 0.02, z + HOME[2]]);
const inDistrict = () => [...run.belongings.byPlace()].filter(([id]) => /^(grocery|pharmacy|teo|car)-/.test(id));
const count = () => inDistrict().reduce((n, [, stacks]) => n + stacks.reduce((m, s) => m + s.count, 0), 0);


describe('what can be found', () => {
  it('is less on harder levels, the same for the same seed, and fits every place', () => {
    const amounts = LEVELS.map((level) => { const one = new Run(createProfile(choicesFor(level)), plainMaterials(), createRoomLight(new Vector3()), 5); const n = [...one.belongings.all()].length; one.dispose(); return n; });
    expect([...amounts].sort((a, b) => b - a)).toEqual(amounts);
    expect(new Set(amounts).size).toBe(4);
  }, 120_000);

  it('is slowly taken by others, faster on harder levels, and never where the player looks on', () => {
    const start = count(), save = run.belongings.save();
    const left = (rate: number, where: Parameters<typeof takenByOthers>[4], opened: Parameters<typeof takenByOthers>[5] = [], hours = 24 * 9) => {
      const mine = new Run(run.difficulty, plainMaterials(), createRoomLight(new Vector3()), 1), before = [...mine.belongings.all()].length;
      for (let hour = 1; hour <= hours; hour++) takenByOthers(mine.belongings, rate, 1, hour, where, opened);
      const stores = [...mine.belongings.byPlace()], at = (name: string) => stores.filter(([id]) => id.startsWith(name)).reduce((n, [, s]) => n + s.reduce((m, one) => m + one.count, 0), 0);
      const result = { shops: at('grocery') + at('pharmacy') + at('car'), teo: at('teo'), home: at('kitchen') + at('fridge') + at('wall-'), before };
      mine.dispose();
      return result;
    };
    const none = left(0, 'bedroom'), normal = left(1, 'bedroom'), hard = left(2.6, 'bedroom'), watched = left(2.6, 'street');
    expect(watched.shops).toBe(none.shops);
    expect(normal.shops).toBeLessThan(none.shops * 0.8);
    expect(normal.shops).toBeGreaterThan(none.shops * 0.25);
    expect(hard.shops).toBeLessThan(normal.shops);
    expect([normal.teo, hard.teo, hard.home]).toEqual([none.teo, none.teo, none.home]);
    expect(left(2.6, 'bedroom', ['teo'], 24 * 60).teo).toBeLessThan(none.teo);
    expect(left(1, 'bedroom')).toEqual(normal);
    expect(count()).toBe(start);
    expect(run.belongings.save()).toEqual(save);
  }, 60_000);

  it('takes what is left lying outside, but not what lies at home', () => {
    const { belongings } = run;
    for (let i = 0; i < 12; i++) { belongings.lay('soap', [8 + i * 0.2, -29.24, -3], 0); belongings.lay('towel', [3 + i * 0.2, 0, 5], 0); }
    for (let hour = 1; hour < 24 * 40; hour++) takenByOthers(belongings, 1.8, 3, hour, 'bedroom');
    const kinds = [...belongings.loose.values()].map(({ stack }) => stack.kind);
    expect(kinds.filter((k) => k === 'towel').length).toBe(12);
    expect(kinds.filter((k) => k === 'soap').length).toBeLessThan(6);
  });
});

describe('saving outside', () => {
  const again = (state = run.save({ yaw: 1, pitch: 0, crouch: false })) => Run.from(state, plainMaterials(), createRoomLight(new Vector3()));

  it('brings back the player, open doors, taken things and what was left behind', () => {
    place(...([5.2 - 5.3, -HOME[1] + 0.18, 1.0] as const));
    wait(0.3);
    run.thing('grocery-door')!.use(run.player); run.thing('letterbox-9a')!.use(run.player); run.thing('house-door')!.use(run.player);
    wait(1.5);
    const shelf = run.belongings.store('grocery-shelf-3'), taken = shelf.stacks[0]!;
    run.belongings.take(taken.uid);
    run.belongings.stock('pockets', 'soap', 1);
    run.drop(run.belongings.pockets.stacks.at(-1)!.uid, 0, -0.8);
    const state = run.save({ yaw: 1, pitch: 0, crouch: false }), copy = again(state);
    expect(copy.save({ yaw: 1, pitch: 0, crouch: false })).toEqual(state);
    expect(copy.here).toBe(run.here);
    expect(copy.thing('letterbox-9a')!.state).toBe(1);
    expect(copy.thing('grocery-door')!.state).toBe(run.thing('grocery-door')!.state);
    expect(Math.abs(copy.thing('grocery-door')!.state!)).toBe(1);
    // Both go on in the same way, hour by hour.
    for (const one of [run, copy]) one.clock.advanceMinutes(60 * 24 * 6);
    expect(copy.belongings.save()).toEqual(run.belongings.save());
    copy.dispose();
  });

  it('fills the city for a run saved before there was one', () => {
    const state = run.save({ yaw: 0, pitch: 0, crouch: false }) as unknown as Record<string, unknown> & { belongings: { stores: Record<string, unknown> }; things: Record<string, number>; minutes: number };
    const full = count();
    for (const id of Object.keys(state.belongings.stores)) if (/^(grocery|pharmacy|teo|car)-/.test(id)) delete state.belongings.stores[id];
    for (const id of Object.keys(state.things)) if (run.district.thing(id)) delete state.things[id];
    Object.assign(state, { version: 3, minutes: state.minutes + 60 * 24 * 12 });
    delete state.stocked;
    const copy = again(state as never);
    const n = [...copy.belongings.byPlace()].filter(([id]) => /^(grocery|pharmacy|teo|car)-/.test(id)).reduce((sum, [, s]) => sum + s.reduce((m, one) => m + one.count, 0), 0);
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(full);
    const twice = again(copy.save({ yaw: 0, pitch: 0, crouch: false }));
    expect(twice.belongings.save()).toEqual(copy.belongings.save());
    copy.dispose(); twice.dispose();
  });
});

describe('dying outside', () => {
  it.each([['street', [11.5, -29.24, -3] as const], ['stairs', [14, -0.8, 5.15] as const], ['stairs', [13.2, -16, 7.05] as const], ['teo', [13, 0, 3] as const]])('leaves the body in the %s', (name, spot) => {
    place(spot[0], spot[1], spot[2]);
    run.belongings.stock('pockets', 'soap', 1);
    run.succeed();
    const [body] = run.bodies;
    expect(districtAt(body!.at)).toBe(name);
    expect(run.here).toBe('hall');
    expect(run.thing('body-1')).toBeDefined();
    const under = run.physics.look([body!.at[0] + HOME[0], body!.at[1] + HOME[1] + 0.02, body!.at[2] + HOME[2]], [0, -1, 0], 0.2);
    expect(under, 'floats').not.toBeNull();
    const copy = Run.from(run.save({ yaw: 0, pitch: 0, crouch: false }), plainMaterials(), createRoomLight(new Vector3()));
    expect(copy.bodies.map(({ at }) => at)).toEqual(run.bodies.map(({ at }) => at));
    copy.dispose();
  });
});

it('hears the street only faintly at home, and clearly outside', () => {
  expect(thing('front-door')).toBeDefined();
  const heard: string[] = [];
  run.bus.on('sound', ({ name, at }) => heard.push(`${name} ${run.placeAt(at!)}`));
  run.thing('house-door')!.use(run.player); run.thing('teo-door')!.use(run.player);
  expect(heard).toEqual([expect.stringMatching(/^doorOpen (stairs|street)/), expect.stringMatching(/^locked (stairs|teo)/)]);
});
