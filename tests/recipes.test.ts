import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { COOKING, HOB, KNOWN, LEARNED, recipeOf, type DishId } from '../src/balance/cooking';
import { LEVELS, choicesFor, createProfile } from '../src/balance/difficulty';
import { CARDS, ITEMS, type ItemKind } from '../src/balance/items';
import { Run } from '../src/core/Run';
import { dishState, isHot, weightOf } from '../src/inventory/Store';
import { SAVE_VERSION, readState } from '../src/save/RunState';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { takenByOthers } from '../src/world/district/loot';
import { LOOKS } from '../src/world/items/looks';
import { run as shared } from './apartmentHelpers';

const made: Run[] = [];
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const light = () => createRoomLight(new THREE.Vector3(...O));
const LOOK = { yaw: 0, pitch: 0, crouch: false };
const load = (state: unknown): Run => { const one = Run.from(state, plainMaterials(), light()); made.push(one); return one; };
/** The player at the stove with a backpack that holds exactly this. Nothing in the kitchen can be cooked. */
function atStove(...kinds: ItemKind[]): Run {
  const run = load(shared.save(LOOK)), { belongings } = run;
  run.player.stand([9.35 + O[0], O[1] + 0.02, 0.9 + O[2]]);
  for (const { uid, kind } of [...belongings.all()]) if ((ITEMS[kind].food || ITEMS[kind].boxes) && !ITEMS[kind].cooks) belongings.lose(uid);
  belongings.wearPack();
  for (const kind of kinds) expect(belongings.stock(belongings.pack!.id, kind), kind).toBe(true);
  return run;
}
const cook = (run: Run, id: DishId, picks: number[] = []) => { expect(run.kitchen.begin({ id, amount: 1, picks }), id).toBe(true); while (run.kitchen.current) run.cookOn(1); return run.kitchen.dish!; };
const pass = (run: Run, minutes: number) => { for (let i = 0; i < minutes; i++) run.kitchen.pass(1); };
const mine = (run: Run, kind: ItemKind) => run.belongings.pack!.stacks.filter((stack) => stack.kind === kind);

describe('dishes', () => {
  it.each<[DishId, ItemKind[], number, number, number]>([
    ['tomatoSoup', ['tomatoes', 'onion'], 2, 67.5, 325], ['beanStew', ['beans', 'tomatoes', 'onion'], 2, 257.5, 260], ['riceBeans', ['rice', 'beans'], 3, 360, 620 / 3],
    ['lentilStew', ['lentils', 'carrot', 'onion'], 2, 385, 475], ['pasta', ['pasta', 'tomatoes'], 2, 395, 150], ['fried', ['potato', 'potato', 'potato', 'onion'], 2, 195, 0],
  ])('%s gives what the plan says', (id, kinds, portions, kcal, ml) => {
    const run = atStove(...kinds);
    run.cookbook.learn(id, 'card');
    const { gives, ready } = run.kitchen.outlook({ id, amount: 1 });
    expect(ready, id).toBe(true);
    expect([gives.portions, gives.kcal, gives.ml], id).toEqual([portions, expect.closeTo(kcal, 5), expect.closeTo(ml, 5)]);
    const dish = cook(run, id);
    expect([dish.left, dish.kcal], id).toEqual([portions, gives.kcal]);
    expect(mine(run, kinds[0]!).reduce((sum, { left }) => sum + (left ?? 0), 0), id).toBe(['rice', 'lentils', 'pasta'].includes(kinds[0]!) ? 3 : 0);
  });

  it('nobody cooks what they do not know', () => {
    const run = atStove('beans', 'tomatoes', 'onion');
    expect(run.kitchen.begin({ id: 'beanStew', amount: 1 })).toBe(false);
    run.cookbook.learn('beanStew', 'card');
    expect(run.kitchen.begin({ id: 'beanStew', amount: 1 })).toBe(true);
  });

  it('a leftover stew takes two to four things of the player\u2019s choice, and only the tools they need', () => {
    const run = atStove('potato', 'cheese', 'rice', 'beans'), { kitchen } = run, uid = (kind: ItemKind) => mine(run, kind)[0]!.uid;
    expect(kitchen.outlook({ id: 'leftovers', amount: 1 }).takes[0]!.chosen).toHaveLength(2);
    const only = kitchen.outlook({ id: 'leftovers', amount: 1, picks: [uid('rice'), uid('rice')] });
    expect([only.tools, only.gives.kcal]).toEqual([[], 350]);
    const all = kitchen.outlook({ id: 'leftovers', amount: 1, picks: ['potato', 'cheese', 'rice', 'beans', 'rice'].map((kind) => uid(kind as ItemKind)) });
    expect(all.takes[0]!.chosen.map(({ kind }) => kind)).toEqual(['potato', 'cheese', 'rice', 'beans']);
    expect(all.tools.map(({ work }) => work)).toEqual(['opener', 'blade']);
    expect(cook(run, 'leftovers', all.takes[0]!.chosen.map((one) => one.uid)).kcal).toBeCloseTo((115 + 270 + 350 + 380) / 2, 5);
    expect(run.cookbook.unknown).toEqual(LEARNED);
  });

  it('potatoes are fried in the pan, which lies beside the stove, and the pot makes room', () => {
    const run = atStove('potato', 'potato', 'potato', 'onion'), { belongings } = run, pot = run.kitchen.pot!;
    run.cookbook.learn('fried', 'card');
    expect(pot.kind).toBe('pot');
    cook(run, 'fried');
    expect([run.kitchen.pot!.kind, belongings.find(pot.uid) !== null, pot.dish]).toEqual(['pan', true, undefined]);
    pass(run, 21);
    const { uid } = run.kitchen.pot!;
    expect(belongings.mealRefusal(uid)).toBeNull();
    // Nobody fights with their dinner.
    expect(belongings.sling(uid)).toBe('notEmpty');
    while (run.kitchen.dish) belongings.consume(uid);
    expect(belongings.mealRefusal(uid)).toBe('notFood');
    expect(typeof belongings.sling(uid)).toBe('number');
  });

  it('without a pan there are no fried potatoes', () => {
    const run = atStove('potato', 'potato', 'potato', 'onion');
    for (const { uid, kind } of [...run.belongings.all()]) if (kind === 'pan') run.belongings.lose(uid);
    expect(run.kitchen.outlook({ id: 'fried', amount: 1 })).toMatchObject({ ready: false, pot: 'none' });
  });
});

describe('the recipe book', () => {
  it('has a card for each dish that has to be learned, with a shape of its own', () => {
    expect(CARDS.map((kind) => ITEMS[kind].teaches).sort()).toEqual([...LEARNED].sort());
    for (const kind of [...CARDS, 'rice', 'pasta', 'lentils', 'foodBox'] as ItemKind[]) for (const side of LOOKS[kind].size) expect(side, kind).toBeGreaterThan(0.001);
  });

  it('learns once, also by trying, and tells it', () => {
    const run = atStove('rice', 'beans'), told: unknown[] = [];
    run.bus.on('recipe:learned', (one) => told.push(one));
    const [rice, beans] = (['rice', 'beans'] as const).map((kind) => mine(run, kind)[0]!.uid);
    cook(run, 'leftovers', [rice!, rice!, beans!]);
    expect(told).toEqual([{ id: 'riceBeans', how: 'tried' }]);
    expect([run.cookbook.learn('riceBeans', 'card'), run.cookbook.learn('pasta', 'card'), told.length]).toEqual([false, true, 2]);
    // Too much of one thing is another dish, and nobody fries in a pot.
    run.cookbook.tried(['pasta', 'tomatoes']); run.cookbook.tried(['potato', 'potato', 'potato', 'onion']); run.cookbook.tried(['lentils', 'lentils', 'onion']);
    expect(told).toHaveLength(2);
  });

  it('stays through a save, and somebody new begins again with the first dishes', () => {
    const run = atStove();
    run.cookbook.learn('pasta', 'card');
    const again = load(JSON.parse(JSON.stringify(run.save(LOOK))));
    expect(again.cookbook.knows('pasta')).toBe(true);
    again.cookbook.forget();
    expect(again.cookbook.dishes.every((id) => KNOWN.includes(id))).toBe(true);
    const broken = { ...JSON.parse(JSON.stringify(run.save(LOOK))) as object, recipes: ['cake'] };
    expect(() => readState(broken)).toThrow();
  });

  it('every dish can be learned and cooked from the first day, on every difficulty, and nobody takes the cards', () => {
    for (const level of LEVELS) for (const seed of [3, 11]) {
      const one = new Run(createProfile(choicesFor(level)), plainMaterials(), light(), seed); made.push(one);
      const all = () => new Set([...one.belongings.all()].map(({ kind }) => kind));
      for (const kind of [...CARDS, 'rice', 'pasta', 'lentils', 'foodBox', 'beans', 'tomatoes', 'onion', 'potato', 'pan', 'pot'] as ItemKind[]) expect(all().has(kind), `${kind} ${level} ${seed}`).toBe(true);
      for (const id of LEARNED) for (const { any, need } of recipeOf(id).takes) {
        const there = [...one.belongings.all()].filter(({ kind }) => any.includes(kind)).reduce((sum, { count, left }) => sum + (left ?? count), 0);
        expect(there, `${id} ${level} ${any[0]}`).toBeGreaterThanOrEqual(need);
      }
      for (let hour = 0; hour < 1500; hour++) takenByOthers(one.belongings, 3, seed, hour, 'bedroom', ['teo', 'flat2b']);
      for (const kind of CARDS) expect(all().has(kind), `${kind} taken`).toBe(true);
    }
  }, 120000);

  it('there is about as much to eat in the city as before', () => {
    // Measured in version 0.34.0, with the same two seeds.
    const BEFORE = [50580, 38648, 31145, 24810];
    let all = 0;
    LEVELS.forEach((level, i) => {
      let sum = 0;
      for (const seed of [1, 2]) {
        const one = new Run(createProfile(choicesFor(level)), plainMaterials(), light(), seed); made.push(one);
        // The street behind the west barrier, number 17, the avenue and the park came later, with food of their own, and the supermarket.
        for (const { kind, count, left } of [...one.belongings.byPlace()].flatMap(([id, stacks]) => (/-[wnp]-|^flat[12]|-17-|-s4-|^tilia-|^depot-|^garage-/.test(id) ? [] : stacks))) { const { food, drink, portions } = ITEMS[kind]; sum += ((food?.kcal ?? drink?.kcal ?? 0) * (portions ? (count - 1) * portions + left! : count)) / 2; }
      }
      all += sum;
      expect(sum / BEFORE[i]!, level).toBeGreaterThan(0.9);
      expect(sum / BEFORE[i]!, level).toBeLessThan(1.03);
    });
    expect(all).toBeLessThanOrEqual(BEFORE.reduce((a, b) => a + b));
  }, 120000);

  it('an older save gets the new things once, and the player keeps everything', () => {
    const { pantry: _, recipes: __, ...old } = JSON.parse(JSON.stringify(shared.save(LOOK))) as Record<string, unknown> & { belongings: { stores: Record<string, { kind: ItemKind }[]> } };
    old.version = 17;
    const fresh = (kind: ItemKind) => !!ITEMS[kind].teaches || ['rice', 'pasta', 'lentils', 'foodBox'].includes(kind);
    for (const [id, stacks] of Object.entries(old.belongings.stores)) old.belongings.stores[id] = stacks.filter(({ kind }) => !fresh(kind));
    const run = load(old), count = (one: Run) => [...one.belongings.all()].filter(({ kind }) => fresh(kind)).length;
    expect(count(run)).toBeGreaterThan(9);
    expect(run.cookbook.dishes).toEqual(expect.arrayContaining([...KNOWN]));
    const saved = run.save(LOOK);
    expect([saved.version, saved.pantry, saved.recipes]).toEqual([SAVE_VERSION, true, []]);
    expect(count(load(JSON.parse(JSON.stringify(saved))))).toBe(count(run));
  });
});

describe('food boxes', () => {
  it('keep two portions, as hot and as old as they were, and can be used again', () => {
    const run = atStove('rice', 'beans', 'foodBox', 'foodBox'), { belongings } = run;
    run.cookbook.learn('riceBeans', 'card');
    const dish = cook(run, 'riceBeans');
    expect(run.kitchen.boxUp()).toBe(0);
    pass(run, 21);
    run.kitchen.pot!.age = 5;
    expect([run.kitchen.boxUp(), dish.left, run.kitchen.boxUp(), run.kitchen.pot!.dish]).toEqual([2, 1, 1, undefined]);
    expect(run.kitchen.boxUp()).toBe(0);
    const [box, second] = mine(run, 'foodBox');
    expect([box!.dish!.left, box!.age, isHot(box!.dish!), dishState(box!.dish!)]).toEqual([2, 5, true, 'done']);
    pass(run, COOKING.cold + 1);
    expect([box!.dish!.id, isHot(box!.dish!)]).toEqual(['riceBeans', false]);
    const again = load(JSON.parse(JSON.stringify(run.save(LOOK)))), { uid } = box!;
    expect(again.belongings.find(uid)!.stack.dish).toEqual(box!.dish);
    expect(belongings.consume(uid)).toMatchObject({ kcal: dish.kcal, hot: false });
    belongings.consume(uid);
    expect([belongings.mealRefusal(uid), belongings.find(uid)!.stack.age]).toEqual(['empty', undefined]);
    for (let hour = 0; hour < COOKING.keeps + 1; hour++) belongings.pass(1);
    expect(belongings.mealRefusal(second!.uid)).toBe('spoiled');
  });

  it('stay good for days in the fridge', () => {
    const run = atStove('oats', 'foodBox'), { belongings } = run;
    cook(run, 'porridge');
    pass(run, 11);
    run.kitchen.boxUp();
    const box = mine(run, 'foodBox')[0]!;
    expect(typeof belongings.send(box.uid, [belongings.store('fridge-door')])).toBe('number');
    const hours = belongings.goodFor(box.uid);
    for (let hour = 0; hour < 5 * 24; hour++) belongings.pass(1);
    expect(belongings.mealRefusal(box.uid), String(hours)).toBeNull();
    expect(run.kitchen.place).toBe(HOB);
  });
});

it('a boxed meal weighs what it is, and nothing is lost on the way', () => {
  const run = atStove('rice', 'beans', 'foodBox'), { belongings } = run;
  run.cookbook.learn('riceBeans', 'card');
  cook(run, 'riceBeans');
  pass(run, 21);
  const all = () => [...belongings.all()].reduce((sum, stack) => sum + weightOf(stack), 0), before = all();
  run.kitchen.boxUp();
  expect(before).toBeGreaterThan(1);
  expect(all()).toBeCloseTo(before, 6);
});
