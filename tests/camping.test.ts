import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CLOUDY, FIRE } from '../src/balance/cooking';
import { LEVELS, choicesFor, createProfile } from '../src/balance/difficulty';
import { ITEMS, type ItemKind } from '../src/balance/items';
import { CUT_HOUR } from '../src/balance/time';
import { Run } from '../src/core/Run';
import { inside } from '../src/inventory/Belongings';
import { dishState } from '../src/inventory/Store';
import type { Vec3 } from '../src/physics/Physics';
import { SAVE_VERSION, readState } from '../src/save/RunState';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { ItemThing } from '../src/world/items/ItemViews';
import { MealPrep } from '../src/world/items/cooking';
import { CAMP, FIREWOOD, FireLay } from '../src/world/items/campfire';
import { run as shared } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false }, STREET: Vec3 = [2, 0.1, -8], light = () => createRoomLight(new THREE.Vector3(...O));
const made: Run[] = [];
const load = (state: unknown): Run => { const one = Run.from(JSON.parse(JSON.stringify(state)), plainMaterials(), light()); made.push(one); return one; };
let run: Run;
const calm = (one: Run, sky: Partial<Run['sky']> = {}) => { const at = one.weather.at.bind(one.weather); one.weather.at = (minutes) => ({ ...at(minutes), wind: 0.1, rain: 0, snow: 0, ...sky }); one.sky = one.weather.at(one.clock.totalMinutes); };
beforeEach(() => {
  run = load(shared.save(LOOK));
  calm(run);
  const { belongings } = run;
  belongings.wearPack();
  for (const { uid } of [...belongings.pack!.stacks]) belongings.lose(uid);
  // The flat can cook without being told, so only what a test gives it is there.
  for (const kind of ['matches', 'planks', 'gas', 'campStove'] as const) for (const { uid } of [...belongings.all()].filter((one) => one.kind === kind)) belongings.lose(uid);
});
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const give = (kind: ItemKind, count = 1) => { for (let i = 0; i < count; i++) expect(run.belongings.stock(run.belongings.pack!.id, kind), kind).toBeTruthy(); };
const stand = (at: Vec3) => { run.player.stand(at); run.update(1 / 60, { forward: 0, right: 0, run: false, crouch: false, jump: false } as never, 0, -0.9); };
const pass = (minutes: number) => { for (let i = 0; i < minutes; i++) { run.kitchen.pass(1); (run as unknown as { burnCandles(m: number): void }).burnCandles(1); } };
/** A small stove in the living room, with the player beside it. */
function camp(): number {
  give('campStove'); give('pot'); give('water', 2);
  stand([6.5 + O[0], O[1] + 0.02, 3.2 + O[2]]);
  const { uid } = [...run.belongings.pack!.stacks].find(({ kind }) => kind === 'campStove')!;
  expect(run.drop(uid, 0, -0.9)).toBe(true);
  run.kitchen.place = inside(uid);
  return uid;
}
function fire(): number {
  give('planks', 6); give('matches'); give('pot'); give('water', 2);
  stand(STREET);
  const spot = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ turn: (i * Math.PI) / 4, ...run.aimFire((i * Math.PI) / 4, -0.9) })).find(({ no }) => !no)!;
  run.workshop.plan = spot;
  expect(run.workshop.begin({ id: 'fire' })).toBe(true);
  while (run.workshop.current) run.workOn(1);
  const uid = run.workshop.laid!;
  run.kitchen.place = inside(uid);
  return uid;
}
function boil(): void {
  expect(run.kitchen.begin({ id: 'water', amount: 1 })).toBe(true);
  while (run.kitchen.current) run.kitchen.work(1);
}
const stackOf = (uid: number) => run.belongings.find(uid)!.stack;

describe('the camping stove', () => {
  it('boils a litre in 6 minutes without power, and uses its gas', () => {
    const uid = camp();
    run.utilities.power = false;
    expect(run.kitchen.outlook({ id: 'water', amount: 1 })).toMatchObject({ ready: true, heat: 6, fuel: 90, water: { from: 'bottles' } });
    boil();
    const { dish } = run.kitchen;
    expect(stackOf(uid).lit).toBe(true);
    pass(5); expect(dishState(dish!)).toBe('raw');
    pass(1); expect(dishState(dish!)).toBe('done');
    expect(stackOf(uid).left).toBe(84);
  });

  it('goes out when the gas is gone, and takes a new cartridge by itself', () => {
    const uid = camp(), out: string[] = [];
    run.bus.on('heat:out', ({ kind, why }) => out.push(`${kind} ${why}`));
    stackOf(uid).left = 3;
    boil(); pass(4);
    expect([stackOf(uid).left, stackOf(uid).lit, dishState(run.kitchen.dish!), out]).toEqual([0, undefined, 'raw', ['camp burned']]);
    expect([run.kitchen.works, run.kitchen.turn(true)]).toEqual([false, false]);
    give('gas', 2);
    expect(run.kitchen.fuel).toBe(180);
    expect(run.kitchen.turn(true)).toBe(true);
    expect([stackOf(uid).left, run.belongings.amount('gas', [])]).toEqual([90, 1]);
    pass(4); expect(dishState(run.kitchen.dish!)).toBe('done');
  });

  it('is packed up with its gas, but not with a pot on it', () => {
    const uid = camp(), { belongings } = run;
    boil(); pass(2);
    expect(belongings.take(uid)).toBe('notEmpty');
    const { uid: pot } = run.kitchen.pot!;
    expect(new ItemThing(stackOf(pot), inside(uid), belongings).use()).toEqual({ cook: inside(uid) });
    belongings.drop(pot, [5, 0, 3], 0); pass(1);
    expect(stackOf(uid).lit).toBeUndefined();
    const { left } = stackOf(uid);
    expect(belongings.take(uid)).toBe(1);
    expect([...belongings.pack!.stacks].find(({ kind }) => kind === 'campStove')!.left).toBe(left);
  });

  it('takes nothing but a pot, and finds room for the hands on the floor', () => {
    const uid = camp(), { belongings } = run;
    expect(belongings.stock(inside(uid), 'beans')).toBeFalsy();
    const spot = run.mealSpot(run.kitchen.heat!);
    expect(spot).not.toBeNull();
    expect(spot!.at[1]).toBeCloseTo(belongings.loose.get(uid)!.at[1] - 0.905, 3);
  });
});

describe('the small fire', () => {
  it('takes 2 boards and a match, burns 40 minutes, and boils a litre in 10', () => {
    const uid = fire(), { belongings } = run;
    expect([stackOf(uid).left, stackOf(uid).lit, belongings.amount('planks', []), belongings.matches]).toEqual([FIRE.boards * FIRE.perBoard, undefined, 4, ITEMS.matches.portions]);
    expect(run.kitchen.outlook({ id: 'water', amount: 1 })).toMatchObject({ ready: false, power: false });
    expect(run.kindle(uid)).not.toBe('blownOut');
    expect(belongings.matches).toBe(ITEMS.matches.portions! - 1);
    expect(run.kitchen.outlook({ id: 'water', amount: 1 })).toMatchObject({ ready: true, heat: 10 });
    boil(); pass(9); expect(dishState(run.kitchen.dish!)).toBe('raw');
    pass(1); expect(dishState(run.kitchen.dish!)).toBe('done');
    expect(stackOf(uid).left).toBe(30);
    expect(belongings.feed(uid)).toBe(true);
    expect([stackOf(uid).left, belongings.amount('planks', [])]).toEqual([50, 3]);
    pass(50);
    expect([stackOf(uid).left, stackOf(uid).lit]).toEqual([0, undefined]);
    // The ashes stay, and can be used again.
    expect(run.kindle(uid)).toBe('wrongPlace');
    expect(belongings.feed(uid)).toBe(true);
    run.kindle(uid); expect(stackOf(uid).lit).toBe(true);
  });

  it('is put out by rain, snow and strong wind, and cannot be lit in them', () => {
    const uid = fire(), out: string[] = [];
    run.bus.on('heat:out', ({ why }) => out.push(why));
    for (const sky of [{ rain: 0.5 }, { snow: 0.6 }, { wind: 0.8 }]) {
      calm(run); run.kindle(uid); expect(stackOf(uid).lit).toBe(true);
      calm(run, sky);
      (run as unknown as { burnCandles(m: number): void }).burnCandles(1);
      expect(stackOf(uid).lit, JSON.stringify(sky)).toBeUndefined();
      expect(run.kindle(uid)).toBe('blownOut');
      expect(run.aimFire(0, -0.9).no).toBe('weather');
    }
    expect(out).toEqual(['weather', 'weather', 'weather']);
  });

  it('is never made in the house, and cannot be carried away', () => {
    give('planks', 2); give('matches');
    stand([5 + O[0], O[1] + 0.02, 2.2 + O[2]]);
    expect([run.workshop.outlook({ id: 'fire' })!.floor, run.aimFire(0, -0.9).no]).toEqual(['notOutside', 'notOutside']);
    expect(run.workshop.begin({ id: 'fire' })).toBe(false);
    const uid = fire();
    expect(typeof run.belongings.take(uid)).toBe('string');
    expect(run.belongings.clearFire(uid)).toBe(true);
    expect(run.belongings.loose.has(uid)).toBe(false);
  });

  it('is the same after a save, with the pot on it', () => {
    const uid = fire(); run.kindle(uid); boil(); pass(3);
    const again = load(run.save(LOOK));
    again.kitchen.place = inside(uid);
    expect(again.belongings.find(uid)!.stack).toMatchObject({ kind: 'campfire', left: 37, lit: true });
    expect(again.kitchen.dish).toEqual(run.kitchen.dish);
  });

  it('is laid by hand: every piece is held while it moves', () => {
    const make = () => new THREE.Group(), lay = new FireLay(make), { pieces } = lay as unknown as { pieces: THREE.Group[] }, before = pieces.map(() => new THREE.Vector3());
    for (let i = 0; i <= 1200; i++) {
      const p = i / 1200; lay.pose(p);
      const hands = lay.hands(p), eye = new THREE.Vector3(...lay.stance().eye);
      for (const { at } of hands) expect(at.distanceTo(eye)).toBeLessThan(0.86);
      pieces.forEach((one, n) => { if (i && one.position.distanceTo(before[n]!) > 0.0005) expect(Math.min(...hands.map(({ at }) => at.distanceTo(one.position))), `${n} at ${p}`).toBeLessThan(0.06); before[n]!.copy(one.position); });
    }
  });
});

describe('cloudy water', () => {
  const cloud = () => { run.clock.advanceMinutes(((createProfile(run.difficulty.choices).values.waterOff - 1 - CLOUDY.days) * 24 + CUT_HOUR.water) * 60 + 5 - run.clock.totalMinutes); };
  it('runs from the tap in the last 3 days, and stays in the bottles', () => {
    expect(run.utilities.cloudy).toBe(false);
    cloud();
    expect([run.utilities.water, run.utilities.cloudy]).toEqual([true, true]);
    const { belongings } = run;
    give('jug');
    const jug = [...belongings.pack!.stacks].find(({ kind }) => kind === 'jug')!;
    if (jug.left) jug.left = 0;
    belongings.refill(jug.uid, 1, run.utilities.cloudy);
    expect([jug.left, jug.cloudy]).toEqual([1, true]);
    expect(readState(JSON.parse(JSON.stringify(run.save(LOOK)))).belongings).toBeTruthy();
    expect(belongings.consume(jug.uid)).toMatchObject({ cloudy: true });
    expect(jug.cloudy).toBeUndefined();
  });

  it('upsets the stomach 1 time in 4, hours later and for a day, and only makes thirsty', () => {
    let ill = 0;
    for (let i = 0; i < 2000; i++) { run.needs.upset = 0; (run as unknown as { swallow(meal: object): void }).swallow({ kind: 'water', drink: true, kcal: 0, ml: 1, cloudy: true }); if (run.needs.upset) ill++; }
    expect(ill / 2000).toBeGreaterThan(0.2); expect(ill / 2000).toBeLessThan(0.3);
    run.needs.upset = 0; run.needs.sicken();
    expect(run.needs.queasy).toBe(false);
    run.needs.upset = CLOUDY.lasts; expect(run.needs.queasy).toBe(true);
  });

  it('is safe once it has boiled, and fills clean bottles', () => {
    const uid = camp(), { belongings } = run;
    for (const one of belongings.pack!.stacks) if (one.kind === 'water') one.cloudy = true;
    boil(); pass(6);
    expect(belongings.consume(run.kitchen.pot!.uid)).not.toHaveProperty('cloudy');
    const empty = belongings.pack!.stacks.find((one) => one.kind === 'water' && !one.left)!;
    expect(empty.cloudy).toBeUndefined();
    const ml = belongings.bottle(run.kitchen.pot!.uid);
    expect(ml).toBeGreaterThan(0);
    expect([empty.left! > 0, empty.cloudy]).toEqual([true, undefined]);
    expect(uid).toBeGreaterThan(0);
  });
});

describe('what is found', () => {
  it('every new game has a camping stove with gas, and harder levels have fewer cartridges', () => {
    const gas = LEVELS.map((level) => {
      const one = new Run(createProfile(choicesFor(level)), plainMaterials(), light(), 7); made.push(one);
      const all = [...one.belongings.all()];
      expect(all.filter(({ kind }) => kind === 'campStove'), level).toHaveLength(1);
      return all.filter(({ kind }) => kind === 'gas').reduce((n, { count }) => n + count, 0);
    });
    console.log(`Gas cartridges: ${gas.map((n) => n.toFixed(1)).join(', ')}`);
    expect(gas[3]).toBeGreaterThanOrEqual(1);
    expect(gas[0]).toBeGreaterThan(gas[3]!);
  });

  it('an old save gets them once', () => {
    const old = JSON.parse(JSON.stringify(run.save(LOOK))) as Record<string, unknown>;
    delete old.camping; delete (old.needs as Record<string, unknown>).upset; old.version = 16;
    const now = load(old), stoves = (one: Run) => [...one.belongings.all()].filter(({ kind }) => kind === 'campStove').length;
    expect(stoves(now)).toBe(1);
    const saved = now.save(LOOK);
    expect([saved.version, saved.camping]).toEqual([SAVE_VERSION, true]);
    expect(stoves(load(saved))).toBe(1);
  });
});

it('the hands reach everything at a small stove and at a fire', () => {
  const make = () => new THREE.Group();
  for (const on of [{ rise: CAMP.size[1], knob: [0, -0.041, 0.062] as Vec3, low: true }, { rise: CAMP.size[1], knob: [0.05, -0.041, 0.03] as Vec3, low: false }, { rise: FIREWOOD[1], knob: null, low: true }]) for (const used of [[], ['carrot', 'potato', 'onion', 'stock']] as ItemKind[][]) {
    const prep = new MealPrep(make, make, { fare: { id: used.length ? 'soup' : 'water', of: used, state: 'raw' }, used, from: 'bottles', ml: 800, on, brings: true });
    let last: THREE.Vector3[] | null = null;
    for (let i = 0; i <= 800; i++) {
      const p = i / 800; prep.pose(p);
      const eye = new THREE.Vector3(...prep.stance(p).eye), now = prep.hands(p).map(({ at }) => at.clone());
      now.forEach((at, h) => { expect(at.distanceTo(eye), `${p} hand ${h}`).toBeLessThan(0.86); if (last) expect(at.distanceTo(last[h]!), `${p} hand ${h} jumps`).toBeLessThan(0.1); });
      last = now;
    }
  }
});
