import { describe, expect, it } from 'vitest';
import { LEVELS, SETTINGS, choicesFor, createProfile } from '../src/balance/difficulty';
import { NEEDS, SLEEP, STAMINA } from '../src/balance/needs';
import { EventBus } from '../src/core/EventBus';
import { Needs, stateOf } from '../src/player/Needs';

const HOUR = 60, DAY = 24 * HOUR;
const rates = LEVELS.map((level) => createProfile(choicesFor(level)).values.needsRate);
/** Hours until something happens, at most 90 days. */
const hoursUntil = (needs: Needs, done: () => boolean, each: () => void = () => needs.pass(HOUR, 'awake')) => {
  for (let h = 1; h < 24 * 90; h++) { each(); if (done()) return h; }
  return Infinity;
};

describe('hunger, thirst and tiredness', () => {
  it('go down with time, faster on harder levels, and the setting is shown to players', () => {
    expect(SETTINGS.needsRate.status).toBe('active');
    const left = rates.map((rate) => { const n = new Needs(rate); n.pass(6 * HOUR, 'awake'); return [n.food, n.water, n.rest]; });
    for (let i = 1; i < left.length; i++) for (let k = 0; k < 3; k++) expect(left[i]![k]).toBeLessThan(left[i - 1]![k]!);
  });

  it('do not depend on the size of the time steps', () => {
    const once = new Needs(1), often = new Needs(1);
    once.pass(3 * DAY, 'awake');
    for (let i = 0; i < 3 * DAY; i++) often.pass(1, 'awake');
    for (const key of ['food', 'water', 'rest', 'health'] as const) expect(once[key]).toBeCloseTo(often[key], 1);
  });

  it('are used up faster by running and slower by sleeping', () => {
    const [still, fast, bed] = (['awake', 'running', 'asleep'] as const).map((how) => { const n = new Needs(1); n.pass(2 * HOUR, how); return n; });
    for (const key of ['food', 'water'] as const) {
      expect(fast![key]).toBeLessThan(still![key]);
      expect(bed![key]).toBeGreaterThan(still![key]);
    }
    expect(bed!.rest).toBeGreaterThan(still!.rest);
  });

  it('are met by eating and drinking, and never above full', () => {
    const n = new Needs(1);
    n.take({ kcal: 240, ml: 300 });
    expect(n.food).toBeCloseTo(NEEDS.start.food + 0.1);
    expect(n.water).toBeCloseTo(NEEDS.start.water + 0.1);
    n.take({ kcal: 99999, ml: 99999 });
    expect([n.food, n.water]).toEqual([1, 1]);
  });

  it('warn once for each step down', () => {
    const bus = new EventBus(), seen: string[] = [];
    bus.on('player:need', ({ need, state }) => seen.push(`${need} ${state}`));
    const n = new Needs(1, bus);
    n.pass(2 * DAY, 'awake');
    for (const need of ['food', 'water', 'rest']) expect(seen.filter((s) => s.startsWith(need))).toEqual(['low', 'critical', 'empty'].map((s) => `${need} ${s}`));
    expect([stateOf(1), stateOf(0.2), stateOf(0.05), stateOf(0)]).toEqual(['fine', 'low', 'critical', 'empty']);
  });
});

describe('health', () => {
  it('kills by thirst within days and by hunger much later, sooner on harder levels', () => {
    const thirst = rates.map((rate) => { const n = new Needs(rate); const h = hoursUntil(n, () => n.died !== null); expect(n.died).toBe('thirst'); return h / 24; });
    const hunger = rates.map((rate) => { const n = new Needs(rate); const h = hoursUntil(n, () => n.died !== null, () => { n.take({ kcal: 0, ml: 500 }); n.pass(HOUR, 'awake'); }); expect(n.died).toBe('hunger'); return h / 24; });
    for (const days of [thirst, hunger]) for (let i = 1; i < 4; i++) expect(days[i]).toBeLessThan(days[i - 1]!);
    expect(thirst[3]).toBeGreaterThan(2);
    expect(thirst[0]).toBeLessThan(4);
    hunger.forEach((days, i) => expect(days).toBeGreaterThan(thirst[i]! * 2));
  });

  it('comes back when the body is cared for, faster asleep, and not while something is low', () => {
    const heal = (how: 'awake' | 'asleep', food: number) => { const n = new Needs(1); Object.assign(n, { health: 0.4, food, water: 0.9 }); n.pass(4 * HOUR, how); return n.health; };
    expect(heal('awake', 0.9)).toBeGreaterThan(0.4);
    expect(heal('asleep', 0.9)).toBeGreaterThan(heal('awake', 0.9));
    expect(heal('awake', 0.2)).toBe(0.4);
  });

  it('reports a death once, and nothing changes after it', () => {
    const bus = new EventBus(); let deaths = 0;
    bus.on('player:died', () => deaths++);
    const n = new Needs(1.5, bus);
    n.pass(20 * DAY, 'awake'); n.pass(DAY, 'awake');
    expect(deaths).toBe(1);
    expect(n.health).toBe(0);
  });
});

describe('breath', () => {
  it('runs out, forces a walk, and returns', () => {
    const n = new Needs(1);
    for (let i = 0; i < STAMINA.runSeconds * 60 + 5; i++) n.breathe(1 / 60, true);
    expect([n.stamina, n.winded]).toEqual([0, true]);
    for (let i = 0; i < 60; i++) n.breathe(1 / 60, false);
    expect(n.winded).toBe(true);
    for (let i = 0; i < 60 * 12; i++) n.breathe(1 / 60, false);
    expect(n.winded).toBe(false);
    expect(n.stamina).toBeCloseTo(n.mostStamina);
  });

  it('is shorter, and steps are slower, for a weak body', () => {
    const well = new Needs(1), weak = new Needs(1);
    weak.water = 0;
    expect(well.pace).toBe(1);
    expect(weak.pace).toBeCloseTo(STAMINA.slowest);
    expect(weak.mostStamina).toBeCloseTo(STAMINA.weakest);
    // Even the weakest player can still get their breath back.
    expect(STAMINA.weakest).toBeGreaterThan(STAMINA.again);
  });
});

it('a steady life is possible on every level: sleep every night, eat and drink enough', () => {
  rates.forEach((rate, i) => {
    const n = new Needs(rate);
    const slept: number[] = [];
    for (let day = 0; day < 30; day++) {
      const hours = Math.min(n.hoursToRest, SLEEP.longestHours);
      slept.push(hours);
      n.pass(hours * HOUR, 'asleep');
      for (let h = hours; h < 24; h += 2) { n.take({ kcal: 300 * rate, ml: 450 * rate }); n.pass(Math.min(2, 24 - h) * HOUR, 'awake'); }
    }
    expect(n.died, LEVELS[i]).toBeNull();
    expect(n.health, LEVELS[i]).toBe(1);
    expect(n.rest).toBeGreaterThan(NEEDS.critical);
    expect(slept.at(-1), `${LEVELS[i]} ${slept.at(-1)}`).toBeLessThanOrEqual(10);
  });
});
