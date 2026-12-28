import { describe, expect, it } from 'vitest';
import { ITEMS } from '../src/balance/items';
import { LEVELS, choicesFor, createProfile } from '../src/balance/difficulty';
import { TIME } from '../src/balance/time';
import { EventBus } from '../src/core/EventBus';
import { GameClock } from '../src/core/GameClock';
import { Utilities } from '../src/core/Utilities';
import { Belongings } from '../src/inventory/Belongings';
import type { Stack } from '../src/inventory/Store';
import { Store, freshness } from '../src/inventory/Store';
import { Lamp, Tap } from '../src/world/apartment/interactables';
import { dayLightAt } from '../src/world/dayLight';
import { lookAt, run, thing, wait, walkTo } from './apartmentHelpers';

const goTo = (day: number, hour: number) => run.clock.advanceMinutes(((day - 1) * 24 + hour) * 60 - run.clock.totalMinutes);

describe('power and water', () => {
  it('stop on the day set by the difficulty, once, and never come back', () => {
    const expected = [[90, 100], [60, 70], [30, 40], [10, 10]];
    LEVELS.forEach((level, i) => {
      const bus = new EventBus(), clock = new GameClock(TIME, bus);
      const seen: string[] = [];
      const city = new Utilities(clock, bus, createProfile(choicesFor(level)).values);
      bus.on('city:cut', ({ what }) => seen.push(`${what} ${Math.floor(clock.totalMinutes / 1440) + 1}`));
      for (let hour = 0; hour < 24 * 120; hour++) clock.advanceMinutes(60);
      expect(seen, level).toEqual([`power ${expected[i]![0]}`, `water ${expected[i]![1]}`]);
      expect([city.power, city.water]).toEqual([false, false]);
    });
  });

  it('take the lamps and the taps with them', () => {
    const lamp = thing('bedroom-light') as Lamp, tap = thing('kitchen-tap') as Tap;
    const night = dayLightAt(0);
    if (!lamp.on) lamp.use();
    run.apartment.relight(night, '00:00');
    goTo(60, 19.5);
    expect([lamp.on, tap.dry]).toEqual([true, false]);
    goTo(60, 20.1);
    expect([lamp.on, tap.dry]).toEqual([false, false]);
    expect(lamp.use()).toEqual({ say: expect.any(String) });
    expect(lamp.on).toBe(false);
    goTo(70, 22.1);
    expect(tap.use()).toEqual({ say: expect.any(String) });
  });

  it('gives drinking water at both taps while it runs', () => {
    thing('bedroom-door').use(run.player); wait(1);
    walkTo(3.25, 3.7); walkTo(3.25, 5.1); walkTo(5.62, 5.1);
    thing('living-door').use(run.player); wait(1);
    walkTo(5.62, 3.3); walkTo(7.4, 2.7); walkTo(9, 2.3); walkTo(9.45, 1.2);
    expect(lookAt(9.5, 1.15, 0.12)).toBe('kitchen-tap');
    const result = run.use();
    expect(result && 'sip' in result).toBe(true);
    run.sip();
    expect(run.today).toEqual({ kcal: 0, ml: 250 });
    expect(run.canFill).toBe(false);
    expect(run.fill()).toBe(0);
    run.belongings.wearPack?.();
    run.belongings.stock('pockets', 'water', 1);
    const bottle = run.belongings.store('pockets').stacks.at(-1)!;
    bottle.left = 1;
    expect(run.canFill).toBe(true);
    expect(run.fill()).toBe((ITEMS.water.portions! - 1) * ITEMS.water.drink!.ml);
    expect(bottle.left).toBe(ITEMS.water.portions);
    expect(run.canFill).toBe(false);
    bottle.left = 0;
    goTo(70, 23);
    expect(run.canFill).toBe(false);
  }, 20_000);
});

describe('expiry', () => {
  const setUp = () => {
    const mine = new Belongings();
    for (const climate of ['room', 'fridge', 'freezer'] as const) mine.addStore(new Store(climate, 6, 6, { climate }));
    return { mine, put: (place: string, kind: Parameters<Belongings['stock']>[1]) => { mine.stock(place, kind, 1); return mine.store(place).stacks.at(-1)!; } };
  };

  it('depends on where the food lies, and tins, jerky and dried fruit never go bad', () => {
    const { mine, put } = setUp();
    const { keeps } = ITEMS.milk;
    expect(mine.goodFor(put('room', 'milk').uid)).toBe(keeps);
    expect(mine.goodFor(put('fridge', 'milk').uid)).toBe(keeps! * 5);
    expect(mine.goodFor(put('freezer', 'peas').uid)).toBe(Infinity);
    for (const kind of ['beans', 'sardines', 'tomatoes', 'jerky', 'apricots'] as const) {
      const stack = put('room', kind);
      expect(mine.goodFor(stack.uid), kind).toBe(Infinity);
    }
    expect(mine.goodFor(put('room', 'candle').uid)).toBeNull();
    mine.pass(24 * 365);
    for (const { stacks } of [mine.store('room')]) for (const s of stacks) if (['beans', 'jerky', 'apricots'].includes(s.kind)) expect(freshness(s)).toBeNull();
    for (const kind of ['milk', 'bread', 'cheese', 'apple', 'pear', 'orange', 'carrot', 'tomato', 'pepper', 'peas'] as const) expect(ITEMS[kind].keeps, kind).toBeGreaterThan(0);
  });

  it('is told correctly, hour by hour, also after the power is cut', () => {
    for (const cut of [null, 0, 3, 20]) for (const [place, kind] of [['room', 'bread'], ['fridge', 'milk'], ['freezer', 'peas'], ['fridge', 'tomato']] as const) {
      const { mine, put } = setUp();
      const { uid } = put(place, kind);
      for (let hour = 0; hour < (cut ?? 0); hour++) mine.pass(1);
      if (cut !== null) mine.cutPower();
      const told = mine.goodFor(uid)!;
      if (told === Infinity) { expect([cut, place]).toEqual([null, 'freezer']); continue; }
      let hours = 0;
      while (freshness(mine.find(uid)!.stack) !== 'spoiled') { mine.pass(1); hours++; }
      expect(Math.abs(hours - told), `${kind} in ${place}, cut ${cut}`).toBeLessThanOrEqual(1);
    }
  });
});

it('fills bottles only as far as the player can carry', () => {
  const mine = new Belongings();
  mine.wearPack();
  mine.stock('pack', 'canister', 1);
  const canister = mine.store('pack').stacks[0]!;
  canister.left = 0;
  mine.stock('pack', 'canister', 1);
  // Tins on top, until a full canister would be too heavy.
  for (let i = 0; i < 80 && mine.most - mine.weight > 2.5; i++) mine.stock(i % 2 ? 'pack' : 'pockets', 'beans', 1);
  const ml = mine.refill();
  expect(ml).toBeGreaterThan(0);
  expect(mine.weight).toBeLessThanOrEqual(mine.most + 1e-6);
  expect(canister.left, `carrying ${mine.weight} kg`).toBeLessThan(ITEMS.canister.portions!);
});

it('fills one portion at a time, and only what is asked for', () => {
  const mine = new Belongings();
  mine.wearPack();
  mine.stock('pack', 'jug', 1); mine.stock('pack', 'water', 1);
  const [jug, bottle] = mine.store('pack').stacks as [Stack, Stack];
  jug.left = 0; bottle.left = 1;
  expect([mine.roomIn(jug), mine.roomIn(bottle)]).toEqual([6, 3]);
  expect(mine.refill(bottle.uid, 1)).toBe(250);
  expect([jug.left, bottle.left, mine.roomIn(bottle)]).toEqual([0, 2, 2]);
  for (let i = 0; i < 6; i++) mine.refill(jug.uid, 1);
  expect([jug.left, mine.roomIn(jug), mine.refill(jug.uid, 1)]).toEqual([6, 0, 0]);
});
