import { beforeEach, describe, expect, it } from 'vitest';
import { ITEMS, ITEM_KINDS, type ItemKind } from '../src/balance/items';
import { seeded } from '../src/core/random';
import { en } from '../src/i18n/en';
import { Belongings, GROUND } from '../src/inventory/Belongings';
import { Store, freshness, sizeOf, weightOf, portionsIn } from '../src/inventory/Store';

let mine: Belongings, shelf: Store, fridge: Store;
beforeEach(() => {
  mine = new Belongings();
  shelf = mine.addStore(new Store('shelf', 5, 6, { shelfRows: 3 }));
  fridge = mine.addStore(new Store('fridge', 5, 4, { climate: 'fridge' }));
});

const tally = () => {
  const total: Partial<Record<ItemKind, number>> = {};
  for (const { kind, count } of mine.all()) total[kind] = (total[kind] ?? 0) + count;
  return total;
};
const put = (place: string, kind: ItemKind, count = 1) => { mine.stock(place, kind, count); return mine.store(place).stacks.at(-1)!; };
/** Fails when stacks overlap, leave the grid, are too large, or share an id. */
function check(): void {
  const ids = [...mine.all()].map((s) => s.uid);
  expect(new Set(ids).size).toBe(ids.length);
  for (const store of [...mine.carried, shelf, fridge]) {
    const cells = new Set<string>();
    for (const stack of store.stacks) {
      const [w, h] = sizeOf(stack.kind, stack.turned);
      expect(store.isFree(stack.kind, stack, stack), `${stack.kind} in ${store.id}`).toBe(true);
      for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
        const cell = `${stack.x + x},${stack.y + y}`;
        expect(cells.has(cell)).toBe(false);
        cells.add(cell);
      }
    }
  }
  for (const { kind, count } of mine.all()) {
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(ITEMS[kind].stack ?? 1);
  }
  expect(mine.weight).toBeLessThanOrEqual(mine.most + 1e-6);
}

describe('item data', () => {
  it('is complete, and only identical things share a stack', () => {
    for (const kind of ITEM_KINDS) {
      const info = ITEMS[kind];
      expect(en.items[kind].name, kind).toBeTruthy();
      expect(en.items[kind].about, kind).toBeTruthy();
      // A worn tool weighs what a new one does. Everything else gets lighter as it is used up.
      if (info.wears) expect(info.empty, kind).toBe(info.weight); else expect(info.weight, kind).toBeGreaterThan(info.empty ?? 0);
      // Drinks, and food that goes bad within weeks, differ from each other. Dry packets keep for months.
      if (info.drink || (info.keeps ?? Infinity) < 2000) expect(info.stack ?? 1, kind).toBe(1);
      expect(new Store('pack', ...ITEMS.backpack.holds!).findFree(kind), kind).not.toBeNull();
    }
  });
});

describe('moving items', () => {
  it('moves between every pair of places without copying or losing any', () => {
    mine.wearPack();
    const places = ['pockets', 'pack', 'shelf', 'fridge', GROUND];
    for (const from of places) for (const to of places) {
      const before = tally();
      if (from === GROUND) mine.lay('sardines', [0, 0, 0], 0, 3); else mine.stock(from, 'sardines', 3);
      const uid = Math.max(...[...mine.all()].map((s) => s.uid));
      if (to === GROUND) expect(mine.drop(uid, [1, 0, 1], 0)).toBe(true);
      else expect(mine.place(uid, to, mine.store(to).findFree('sardines')!), `${from} to ${to}`).toBe(3);
      expect(mine.find(uid)!.place).toBe(to);
      expect(tally().sardines).toBe((before.sardines ?? 0) + 3);
      check();
      for (const place of places) if (place !== GROUND) mine.store(place).stacks.length = 0;
      mine.loose.clear();
    }
  });

  it('refuses a full grid and leaves everything as it was', () => {
    for (let i = 0; i < 8; i++) mine.stock('pockets', 'apple');
    const beans = put('shelf', 'beans');
    expect(mine.take(beans.uid)).toBe('noRoom');
    expect(mine.find(beans.uid)!.place).toBe('shelf');
    check();
  });

  it('fills started stacks first and leaves the rest behind', () => {
    put('pockets', 'sardines', ITEMS.sardines.stack! - 1);
    for (let i = 0; i < 7; i++) mine.stock('pockets', 'apple');
    const more = put('shelf', 'sardines', 4);
    expect(mine.take(more.uid)).toBe(1);
    expect(more.count).toBe(3);
    expect(mine.find(more.uid)!.place).toBe('shelf');
    expect(tally().sardines).toBe(ITEMS.sardines.stack! + 3);
    check();
  });

  it('splits and joins stacks', () => {
    const four = put('shelf', 'sardines', 4);
    expect(mine.split(four.uid)).toBe(1);
    expect(shelf.stacks.map((s) => s.count).sort()).toEqual([1, 3]);
    const one = shelf.stacks.find((s) => s.count === 1)!;
    expect(mine.place(one.uid, 'shelf', four)).toBe(1);
    expect(shelf.stacks).toHaveLength(1);
    expect(four.count).toBe(4);
    expect(mine.split(put('shelf', 'apple').uid)).toBe('noRoom');
    check();
  });

  it('turns an item in place and never lets it leave the grid or cross a shelf', () => {
    const bread = put('shelf', 'bread');
    expect(mine.place(bread.uid, 'shelf', { x: 0, y: 0, turned: true })).toBe(1);
    expect(mine.place(bread.uid, 'shelf', { x: 0, y: 2, turned: true })).toBe('noRoom');
    expect(mine.place(bread.uid, 'shelf', { x: 4, y: 0, turned: false })).toBe('noRoom');
    expect(mine.place(bread.uid, 'shelf', { x: -1, y: 0, turned: false })).toBe('noRoom');
    expect(bread).toMatchObject({ x: 0, y: 0, turned: true });
  });

  it('stops at the weight limit, but always allows moving what is already carried', () => {
    mine.wearPack();
    for (let i = 0; i < 6; i++) mine.stock('pack', 'canister');
    expect(mine.overloaded).toBe(true);
    expect(mine.pace).toBeLessThan(1);
    const another = put('shelf', 'canister');
    expect(mine.take(another.uid)).toBe('tooHeavy');
    const carried = mine.pack!.stacks[0]!;
    expect(mine.place(carried.uid, 'pack', carried)).toBe(1);
    expect(mine.drop(carried.uid, [0, 0, 0], 0)).toBe(true);
    expect(mine.take(another.uid)).toBe(1);
    check();
  });

  it('lifts only the part of a stack that is light enough', () => {
    mine.wearPack();
    for (let i = 0; i < 6; i++) mine.stock('pack', 'canister');
    mine.stock('pack', 'painkillers');
    mine.stock('pack', 'soap', 3); mine.stock('pack', 'opener'); mine.stock('pack', 'cleaner');
    // 32.45 of 33 kg carried, without the backpack itself: one tin of 0.48 kg fits, two do not.
    const tins = put('shelf', 'beans', 2);
    expect(mine.take(tins.uid)).toBe(1);
    expect(tins.count).toBe(1);
    check();
  });

  it('survives thousands of random moves', () => {
    const random = seeded(7);
    const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
    mine.wearPack();
    for (const kind of ITEM_KINDS) mine.stock(pick(['shelf', 'fridge', 'pack']), kind, ITEMS[kind].stack ?? 1) || mine.lay(kind, [0, 0, 0]);
    for (const stack of mine.all()) if (['crackers', 'cereal', 'chocolate'].includes(stack.kind)) stack.left = 2;
    const start = tally(), portions = () => [...mine.all()].reduce((sum, stack) => sum + portionsIn(stack), 0), eaten = portions();
    for (let i = 0; i < 6000; i++) {
      const stack = pick([...mine.all()]);
      // The backpack may lie somewhere with everything in it, and is put on again now and then.
      const place = pick(['pockets', mine.pack ? 'pack' : 'pockets', 'shelf', 'fridge']);
      if (!mine.pack && random() < 0.1) mine.wear([...mine.all()].find(({ kind }) => kind === 'backpack')!.uid);
      const spot = { x: Math.floor(random() * 7) - 1, y: Math.floor(random() * 8) - 1, turned: random() < 0.5 };
      const act = random();
      if (act < 0.45) mine.place(stack.uid, place, spot, random() < 0.3 ? 1 + Math.floor(random() * 3) : undefined);
      else if (act < 0.6) mine.take(stack.uid);
      else if (act < 0.75) mine.send(stack.uid, [mine.store(place)]);
      else if (act < 0.85) mine.split(stack.uid);
      else mine.drop(stack.uid, [0, 0, 0], 0);
      if (i % 50 === 0) check();
    }
    check();
    expect(tally()).toEqual(start);
    expect(portions()).toBe(eaten);
  });
});

describe('eating and drinking', () => {
  it('uses up portions, gets lighter, and keeps the empty bottle', () => {
    const water = put('pockets', 'water');
    const full = weightOf(water);
    expect(mine.consume(water.uid)).toEqual({ kind: 'water', drink: true, kcal: 0, ml: 250 });
    expect(weightOf(water)).toBeLessThan(full);
    for (let i = 0; i < 3; i++) mine.consume(water.uid);
    expect(mine.consume(water.uid)).toBe('empty');
    expect(weightOf(water)).toBeCloseTo(0.04);
    expect(mine.find(water.uid)).not.toBeNull();
  });

  it('finishes food completely', () => {
    const sardines = put('pockets', 'sardines', 2);
    mine.consume(sardines.uid); expect(sardines.count).toBe(1);
    mine.consume(sardines.uid); expect(mine.find(sardines.uid)).toBeNull();
    const cheese = put('fridge', 'cheese');
    for (let i = 0; i < 3; i++) expect(mine.consume(cheese.uid)).toMatchObject({ kcal: 270 });
    expect(mine.find(cheese.uid)).toBeNull();
    expect(mine.consume(put('pockets', 'soap').uid)).toBe('notFood');
  });

  it('needs an opener for tins, carried or in the same drawer', () => {
    const beans = put('shelf', 'beans');
    expect(mine.consume(beans.uid)).toBe('needsOpener');
    put('fridge', 'opener');
    expect(mine.consume(beans.uid)).toBe('needsOpener');
    put('shelf', 'knife');
    expect(mine.consume(beans.uid)).toMatchObject({ kcal: 380 });
  });

  it('spoils in time, five times slower in the fridge', () => {
    const warm = put('shelf', 'milk'), cold = put('fridge', 'milk'), tin = put('shelf', 'beans');
    expect(freshness(warm)).toBe('fresh');
    mine.pass(30); expect(freshness(warm)).toBe('stale');
    mine.pass(10); expect(freshness(warm)).toBe('spoiled');
    expect(freshness(cold)).toBe('fresh');
    expect(mine.consume(warm.uid)).toBe('spoiled');
    mine.pass(170); expect(freshness(cold)).toBe('spoiled');
    expect(freshness(tin)).toBeNull();
  });
});
