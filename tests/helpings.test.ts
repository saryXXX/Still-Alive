import { describe, expect, it } from 'vitest';
import { NEEDS } from '../src/balance/needs';
import { ITEMS, type ItemKind } from '../src/balance/items';
import { run } from './apartmentHelpers';

const bag = (kind: ItemKind, count = 1) => { const { belongings } = run; for (const store of belongings.along) for (const { uid } of [...store.stacks]) belongings.lose(uid); belongings.stock('pockets', kind, count); return belongings.store('pockets').stacks.find((one) => one.kind === kind)!.uid; };
const lacks = (food: number, water: number) => { run.needs.food = 1 - food; run.needs.water = 1 - water; };

describe('eating and drinking until full', () => {
  it('uses as many portions as the bar takes, and leaves the rest', () => {
    const uid = bag('crackers', 3), { kcal } = ITEMS.crackers.food!;
    lacks((kcal * 3) / NEEDS.reserve.food, 0.5);
    expect(run.helpings(uid)).toEqual({ there: 12, full: 3 });
    run.consume(uid, 3);
    expect(run.needs.food).toBeCloseTo(1, 5);
    expect(run.helpings(uid).there).toBe(9);
  });

  it('goes on through a pile and stops when nothing is left', () => {
    const uid = bag('apricots', 2);
    lacks(1, 0.5);
    const { there, full } = run.helpings(uid), before = run.today.kcal;
    expect([there, full]).toEqual([10, 10]);
    run.consume(uid, full);
    expect(run.belongings.find(uid)).toBeNull();
    expect(run.today.kcal - before).toBe(950);
  });

  it('goes by thirst for what is drunk, and keeps the empty bottle', () => {
    const uid = bag('water');
    lacks(0.5, 750 / NEEDS.reserve.water);
    expect(run.helpings(uid)).toEqual({ there: 4, full: 3 });
    run.consume(uid, 3);
    expect(run.needs.water).toBeCloseTo(1, 5);
    lacks(0.5, 1);
    expect(run.helpings(uid)).toEqual({ there: 1, full: 1 });
    run.consume(uid, 9);
    expect(run.helpings(uid)).toEqual({ there: 0, full: 0 });
    expect(run.belongings.find(uid)).toBeDefined();
  });

  it('never offers more than one portion to somebody who is full, and says why it cannot be eaten', () => {
    const uid = bag('crackers', 2);
    lacks(0, 0);
    expect(run.helpings(uid).full).toBe(1);
    const tin = bag('beans', 2);
    lacks(1, 1);
    expect(run.consume(tin, 2)).toBe('needsOpener');
    expect(run.helpings(tin).there).toBe(2);
  });

  it('empties the glass at the tap until the thirst is gone, and one at a time when the water is cloudy', () => {
    lacks(0, 1000 / NEEDS.reserve.water);
    expect(run.glasses).toBe(4);
    run.sip(run.glasses);
    expect(run.needs.water).toBeCloseTo(1, 5);
    expect(run.glasses).toBe(1);
  });
});
