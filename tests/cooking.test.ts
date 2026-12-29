import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { COOKING, DISH_IDS, HOB, LEARNED, VEGETABLES, recipeOf, type DishId } from '../src/balance/cooking';
import { ITEMS, type ItemKind } from '../src/balance/items';
import { Run } from '../src/core/Run';
import { dishState, freshness, isHot, weightOf, type Dish } from '../src/inventory/Store';
import { SAVE_VERSION, readState } from '../src/save/RunState';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { ItemThing } from '../src/world/items/ItemViews';
import { MealPrep } from '../src/world/items/cooking';
import { LOOKS } from '../src/world/items/looks';
import { run as shared } from './apartmentHelpers';

const made: Run[] = [];
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const keep = (one: Run): Run => { made.push(one); return one; };
const light = () => createRoomLight(new THREE.Vector3(...O));
const load = (state: unknown): Run => keep(Run.from(state, plainMaterials(), light()));
const LOOK = { yaw: 0, pitch: 0, crouch: false };
/** A new run with the player at the stove and everything for each dish. */
function atStove(): Run {
  const run = load(shared.save(LOOK)), { belongings } = run;
  run.player.stand([9.35 + O[0], O[1] + 0.02, 0.9 + O[2]]);
  const pot = run.kitchen.pot!;
  if (pot.dish) belongings.pourAway(pot.uid);
  belongings.wearPack();
  for (const kind of ['oats', 'stock', 'potato', 'onion', 'carrot', 'beans', 'knife', 'tomatoes', 'rice', 'lentils', 'pasta', 'potato', 'potato'] as const) belongings.stock(belongings.pack!.id, kind);
  for (const id of LEARNED) run.cookbook.learn(id, 'card');
  return run;
}
function cook(run: Run, id: DishId, amount: 1 | 2 = 1): Dish {
  expect(run.kitchen.begin({ id, amount }), id).toBe(true);
  let how = null;
  while (run.kitchen.current) how = run.cookOn(1);
  expect(how).toBe('done');
  return run.kitchen.dish!;
}
const energy = (run: Run) => [...run.belongings.all()].reduce((sum, { kind, count, left, dish }) => {
  const { food, drink, portions = 1 } = ITEMS[kind];
  return sum + ((food?.kcal ?? drink?.kcal ?? 0) * (left === undefined ? count * portions : (count - 1) * portions + left)) + (dish ? dish.left * dish.kcal : 0);
}, 0);
const pass = (run: Run, minutes: number) => { for (let i = 0; i < minutes; i++) run.kitchen.pass(1); };

const USED: Record<DishId, ItemKind[][]> = {
  water: [[]], tin: [['beans', 'tomatoes']], porridge: [['oats']], soup: [['carrot', 'potato', 'onion', 'stock'], ['peas', 'peas', 'peas', 'stock']], tomatoSoup: [['tomatoes', 'onion']], beanStew: [['beans', 'tomatoes', 'onion']],
  riceBeans: [['rice', 'rice', 'beans']], lentilStew: [['lentils', 'lentils', 'carrot', 'pepper']], pasta: [['pasta', 'pasta', 'tomatoes']], fried: [['potato', 'potato', 'potato', 'onion']],
  leftovers: [['cheese', 'rice', 'beans', 'carrot'], ['rice', 'pasta', 'lentils', 'peas'], ['beans', 'tomatoes', 'jerky', 'tomato']],
};

describe('cooking', () => {
  // One test for each, as a new city takes a slow computer several seconds.
  it.each(DISH_IDS)('%s gives exactly what went into it, and uses the time it says', (id) => {
    const run = atStove(), before = energy(run), from = run.clock.totalMinutes, look = run.kitchen.outlook({ id, amount: 1 });
    expect(look.ready, id).toBe(true);
    const dish = cook(run, id);
    expect(run.clock.totalMinutes - from, id).toBeCloseTo(recipeOf(id).prepare, 4);
    expect(energy(run), id).toBeCloseTo(before, 5);
    expect([dish.left, dish.kcal, dish.ml], id).toEqual([look.gives.portions, look.gives.kcal, look.gives.ml]);
    expect(run.kitchen.hob.on).toBe(true);
  });

  it('nothing is used up when it is left before it is in the pot', () => {
    const run = atStove(), before = JSON.stringify([...run.belongings.all()].map(({ kind, count, left }) => [kind, count, left]));
    run.kitchen.begin({ id: 'soup', amount: 1 });
    run.cookOn(3);
    run.kitchen.stop();
    expect(JSON.stringify([...run.belongings.all()].map(({ kind, count, left }) => [kind, count, left]))).toBe(before);
    expect([run.kitchen.dish, run.kitchen.hob.on]).toEqual([null, false]);
  });

  it('cooks by itself, burns, and is ruined in the end', () => {
    const run = atStove(), dish = cook(run, 'soup'), told: string[] = [];
    run.bus.on('dish', ({ state }) => told.push(state));
    const { uid } = run.kitchen.pot!;
    expect(run.belongings.mealRefusal(uid)).toBe('notCooked');
    pass(run, 26);
    expect([dishState(dish), isHot(dish), run.belongings.mealRefusal(uid)]).toEqual(['done', true, null]);
    pass(run, COOKING.burns);
    expect(dishState(dish)).toBe('burnt');
    const before = run.needs.warmth = 0.5, meal = run.belongings.consume(uid);
    expect(meal).toMatchObject({ kcal: dish.kcal / 2, ml: dish.ml, hot: true });
    run.needs.take(meal as { kcal: number; ml: number; hot: boolean });
    expect(run.needs.warmth).toBeCloseTo(before + COOKING.warms, 5);
    pass(run, COOKING.ruined);
    expect(run.belongings.mealRefusal(uid)).toBe('ruined');
    expect(told).toEqual(['done', 'burnt', 'ruined']);
  });

  it('water boils away instead of burning', () => {
    const run = atStove(), dish = cook(run, 'water'), { uid } = run.kitchen.pot!;
    pass(run, 9);
    expect(dishState(dish)).toBe('done');
    pass(run, COOKING.burns);
    expect(run.belongings.consume(uid)).toMatchObject({ kcal: 0, ml: 125, drink: true });
    pass(run, COOKING.ruined);
    expect(run.kitchen.pot!.dish).toBeUndefined();
  });

  it('a meal off the heat gets cold, keeps for a while, and can be warmed again without burning', () => {
    const run = atStove(), dish = cook(run, 'porridge'), pot = run.kitchen.pot!;
    pass(run, 20);
    run.kitchen.hob.on = false;
    pass(run, COOKING.cold + 1);
    expect([dishState(dish), isHot(dish)]).toEqual(['done', false]);
    run.kitchen.hob.on = true;
    pass(run, 6);
    expect([dishState(dish), isHot(dish)]).toEqual(['done', true]);
    run.kitchen.hob.on = false;
    for (let hour = 0; hour < COOKING.keeps; hour++) { expect(freshness(pot), `${hour}`).not.toBe('spoiled'); run.belongings.pass(1); }
    for (let hour = 0; hour < 12; hour++) run.belongings.pass(1);
    expect(run.belongings.mealRefusal(pot.uid)).toBe('spoiled');
  });

  it('the stove goes off when the pot is taken away', () => {
    const run = atStove(), { belongings } = run;
    cook(run, 'porridge');
    expect(typeof belongings.drop(run.kitchen.pot!.uid, [0, 0, 0], 0)).not.toBe('string');
    pass(run, 1);
    expect([run.kitchen.pot, run.kitchen.hob.on]).toEqual([null, false]);
    expect(belongings.dishes[0]!.stack.dish.heated).toBeLessThan(1);
  });

  it('stands still when the power goes, and nothing new can be begun', () => {
    const run = atStove(), dish = cook(run, 'tin');
    run.utilities.power = false;
    pass(run, 30);
    expect(dishState(dish)).toBe('raw');
    run.belongings.pourAway(run.kitchen.pot!.uid);
    expect(run.kitchen.outlook({ id: 'water', amount: 1 }).ready).toBe(false);
  });

  it('goes on after a save exactly where it was', () => {
    const run = atStove();
    cook(run, 'soup');
    pass(run, 7);
    const again = load(JSON.parse(JSON.stringify(run.save(LOOK))));
    expect(again.kitchen.dish).toEqual(run.kitchen.dish);
    expect(again.kitchen.hob.on).toBe(true);
    expect(again.kitchen.untilDone).toBeCloseTo(run.kitchen.untilDone!, 6);
  });

  it('a damaged pot in a save is refused', () => {
    const run = atStove();
    cook(run, 'soup');
    for (const wrong of [{ id: 'cake' }, { left: 0 }, { heated: -1 }, { of: ['plutonium'] }, { cool: 99 }]) {
      const state = JSON.parse(JSON.stringify(run.save(LOOK))) as { belongings: { stores: Record<string, { dish?: object }[]> } };
      Object.assign(state.belongings.stores[HOB]![0]!.dish!, wrong);
      expect(() => readState(state), JSON.stringify(wrong)).toThrow();
    }
  });

  it('takes what goes bad first, never what has gone bad, and what the player picks', () => {
    const run = atStove(), { belongings, kitchen } = run, bag = belongings.pack!;
    const old = bag.stacks.find(({ kind }) => kind === 'carrot')!;
    old.age = ITEMS.carrot.keeps! * 0.95;
    expect(kitchen.outlook({ id: 'soup', amount: 1 }).takes[0]!.chosen[0]!.uid).toBe(old.uid);
    old.age = ITEMS.carrot.keeps! * 2;
    expect(kitchen.outlook({ id: 'soup', amount: 1 }).takes[0]!.units.some(({ uid }) => uid === old.uid)).toBe(false);
    const onion = bag.stacks.find(({ kind }) => kind === 'onion')!;
    expect(kitchen.outlook({ id: 'soup', amount: 1, picks: [onion.uid] }).takes[0]!.chosen[0]!.uid).toBe(onion.uid);
  });

  it('uses bottles when the tap is dry, and leaves the empty bottles', () => {
    const run = atStove(), { belongings, kitchen } = run;
    run.utilities.water = false;
    for (let i = 0; i < 2; i++) belongings.stock(belongings.pack!.id, 'water');
    const count = () => [...belongings.all()].filter(({ kind }) => kind === 'water').length, before = count(), look = kitchen.outlook({ id: 'water', amount: 1 });
    expect(look.water).toMatchObject({ need: 4, from: 'bottles' });
    cook(run, 'water');
    expect(count()).toBe(before);
    expect(kitchen.outlook({ id: 'water', amount: 1 }).water!.have).toBe(look.water!.have - 4);
  });

  it('only a pot goes on the stove, one at a time, and it weighs what is in it', () => {
    const run = atStove(), { belongings } = run, pot = run.kitchen.pot!, empty = weightOf(pot);
    expect(belongings.stock(HOB, 'beans')).toBe(false);
    expect(belongings.stock(HOB, 'pot')).toBe(false);
    cook(run, 'water');
    expect(weightOf(pot)).toBeCloseTo(empty + 1, 6);
    expect(run.kitchen.outlook({ id: 'soup', amount: 1 }).pot).toBe('full');
  });

  it('raw food is refused, and everything new has a shape and a name', () => {
    const run = atStove(), { belongings } = run;
    for (const kind of ['oats', 'potato', 'onion', 'stock'] as const) expect(belongings.mealRefusal(belongings.pack!.stacks.find((one) => one.kind === kind)!.uid), kind).toBe('raw');
    for (const kind of ['pot', 'oats', 'potato', 'onion', 'stock'] as ItemKind[]) for (const side of LOOKS[kind].size) expect(side, kind).toBeGreaterThan(0.005);
    expect(VEGETABLES.every((kind) => ITEMS[kind].food)).toBe(true);
    // On the stove the pot is for cooking. Everywhere else it is picked up.
    expect(new ItemThing(run.kitchen.pot!, HOB, belongings).use()).toEqual({ cook: HOB });
  });

  it('an old save gets the kitchen once, and every level can cook from the first day', () => {
    const { kitchen: _, ...old } = JSON.parse(JSON.stringify(shared.save(LOOK))) as Record<string, unknown> & { belongings: { stores: Record<string, { kind: string }[]> } };
    old.version = 15;
    for (const [id, stacks] of Object.entries(old.belongings.stores)) old.belongings.stores[id] = stacks.filter(({ kind }) => !['pot', 'oats', 'potato', 'onion', 'stock'].includes(kind));
    delete old.belongings.stores[HOB];
    const run = load(old);
    expect(run.kitchen.pot?.kind).toBe('pot');
    const saved = run.save(LOOK);
    expect([saved.version, saved.kitchen]).toEqual([SAVE_VERSION, true]);
    const pots = (one: Run) => [...one.belongings.all()].filter(({ kind }) => kind === 'pot').length;
    expect(pots(load(JSON.parse(JSON.stringify(saved))))).toBe(pots(run));
  });

  it('the hands reach everything they work on, for every dish', () => {
    const make = (): THREE.Group => new THREE.Group();
    for (const id of DISH_IDS) for (const used of USED[id]) {
      const prep = new MealPrep(make, make, { fare: { id, of: used as ItemKind[], state: 'raw' }, used: used as ItemKind[], from: recipeOf(id).water ? 'tap' : null, ml: 800 });
      expect(prep.seconds, id).toBeGreaterThan(3);
      expect(prep.seconds, id).toBeLessThan(24);
      let last: THREE.Vector3[] | null = null, eyes: THREE.Vector3 | null = null;
      for (let i = 0; i <= 600; i++) {
        const p = i / 600;
        prep.pose(p);
        const hands = prep.hands(p), eye = new THREE.Vector3(...prep.stance(p).eye);
        const now = hands.map(({ at }) => at.clone());
        now.forEach((at, h) => {
          expect(at.distanceTo(eye), `${id} ${p} hand ${h}`).toBeLessThan(0.86);
          if (last) expect(at.distanceTo(last[h]!), `${id} ${p} hand ${h} jumps`).toBeLessThan((3.4 * prep.seconds) / 600);
        });
        if (eyes) expect(eye.distanceTo(eyes), `${id} ${p} eyes jump`).toBeLessThan((1.25 * prep.seconds) / 600);
        last = now; eyes = eye;
      }
    }
  });
});
