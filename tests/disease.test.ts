import { describe, expect, it } from 'vitest';
import { EXPOSURE, ILLNESS } from '../src/balance/disease';
import { Contagion, susceptibility, type Around as Air } from '../src/core/Contagion';
import { EventBus } from '../src/core/EventBus';
import { Weather } from '../src/core/Weather';
import { en } from '../src/i18n/en';
import { Illness, SIGNS, type Around } from '../src/player/Illness';
import { Needs } from '../src/player/Needs';

const RULES = { recoveryChance: 0.4, symptomNoise: 0 };
const well: Around = { air: 0, susceptible: 1, activity: 'awake', care: 1, chilled: false };
const people = (n: number, rules = RULES) => Array.from({ length: n }, (_, i) => new Illness(rules, undefined, i * 7919 + 3));
const ill = (stage = 0, rules = RULES, seed = 5) => {
  const one = new Illness(rules, undefined, seed);
  Object.assign(one.state, { stage, waiting: 0 });
  return one;
};

describe('catching it', () => {
  it('exposure is a risk, never a certainty: the same hour of bad air infects some and not others', () => {
    const all = people(600);
    for (const one of all) one.pass(2, { ...well, air: 0.6 });
    const share = all.filter((one) => one.infected).length / all.length;
    expect(share).toBeGreaterThan(0.06);
    expect(share).toBeLessThan(0.35);
  });

  it('nobody catches it from clean air, however cold, wet and worn out they are', () => {
    const all = people(200);
    for (const one of all) one.pass(24 * 20, { ...well, care: 0, chilled: true, susceptible: 2.5 });
    expect(all.some((one) => one.infected)).toBe(false);
  });

  it('longer, thicker air and heavier breathing all raise the risk', () => {
    const share = (hours: number, around: Partial<Around>) => { const all = people(800); for (const one of all) one.pass(hours, { ...well, ...around }); return all.filter((one) => one.infected).length / 800; };
    const usual = share(2, { air: 0.4 });
    expect(share(6, { air: 0.4 })).toBeGreaterThan(usual);
    expect(share(2, { air: 0.9 })).toBeGreaterThan(usual);
    expect(share(2, { air: 0.4, activity: 'running' })).toBeGreaterThan(usual);
    expect(share(2, { air: 0.4, susceptible: 2.5 })).toBeLessThan(1);
  });

  it('climate, body and difficulty together stay within their limits', () => {
    for (const minutes of [0, 14 * 1440, 26 * 1440, 40 * 1440]) for (const risk of [0.5, 1, 1.3, 1.6]) for (const weak of [0, 1]) {
      const one = susceptibility(minutes, risk, weak);
      expect(one).toBeGreaterThanOrEqual(EXPOSURE.least);
      expect(one).toBeLessThanOrEqual(EXPOSURE.most);
    }
    expect(susceptibility(14 * 1440, 1, 0)).toBeGreaterThan(susceptibility(40 * 1440, 1, 0));
  });
});

describe('being ill', () => {
  it('nothing is felt for many hours after catching it', () => {
    for (const one of people(100)) {
      one.pass(400, { ...well, air: 1, susceptible: 2.5 });
      const fresh = new Illness(RULES, undefined, 9);
      Object.assign(fresh.state, { luck: 0.0001 });
      fresh.pass(0.25, { ...well, air: 1 });
      expect(fresh.infected).toBe(true);
      fresh.pass(ILLNESS.incubation[0] - 1, well);
      expect(fresh.signs).toEqual([]);
      expect(fresh.severity).toBe(0);
      break;
    }
  });

  it('goes through its stages one after another and can end either way', () => {
    const ends = { better: 0, worse: 0 };
    for (let seed = 0; seed < 200; seed++) {
      const one = ill(0, RULES, seed + 1);
      let last = 0;
      for (let hour = 0; hour < 400 && one.infected && one.severity < 4; hour++) {
        one.pass(1, well);
        expect(Math.abs(one.severity - last)).toBeLessThan(0.3);
        last = one.severity;
      }
      ends[one.infected ? 'worse' : 'better']++;
    }
    expect(ends.better / 200).toBeGreaterThan(0.28);
    expect(ends.better / 200).toBeLessThan(0.52);
  });

  it('care decides a lot, and never everything', () => {
    const survive = (care: number, recoveryChance: number) => {
      let n = 0;
      for (let seed = 0; seed < 300; seed++) { const one = ill(0, { recoveryChance, symptomNoise: 0 }, seed + 1); one.pass(300, { ...well, care }); if (!one.infected || one.state.turned === 'better') n++; }
      return n / 300;
    };
    expect(survive(1, 0.6)).toBeGreaterThan(survive(0.2, 0.6) + 0.2);
    expect(survive(1, 0.6)).toBeLessThan(0.75);
    expect(survive(1, 0.08)).toBeGreaterThan(0);
  });

  it('weakens the body step by step, and kills in the end without naming a disease', () => {
    const bus = new EventBus(), needs = new Needs(1, bus);
    let cause = '';
    bus.on('player:died', (event) => { cause = event.cause; });
    const one = ill(2);
    one.state.turned = 'worse';
    needs.burden = one;
    const pace = needs.pace, most = needs.mostStamina;
    let hours = 0;
    for (; hours < 100 && !needs.died; hours++) { one.pass(1, well); Object.assign(needs, { food: 0.8, water: 0.8, rest: 0.8 }); needs.pass(60, 'awake'); }
    expect(hours).toBeGreaterThan(18);
    expect(hours).toBeLessThan(60);
    expect(cause).toBe('illness');
    expect(needs.pace).toBeLessThan(pace * 0.6);
    expect(needs.mostStamina).toBeLessThan(most);
    expect(one.canRun).toBe(false);
  });

  it('whoever recovers is well again, and can still catch it', () => {
    const one = ill(1.5);
    one.state.turned = 'better';
    one.pass(200, well);
    expect(one.infected).toBe(false);
    expect(one.state.recovered).toBe(1);
    one.pass(600, { ...well, air: 1, susceptible: 2 });
    expect(one.state.stage !== null || one.state.recovered > 1).toBe(true);
  });

  it('after going back to the last waking it can still turn', () => {
    const one = ill(3.4);
    one.state.turned = 'worse';
    Illness.secondChance(one.state);
    expect(one.state.turned).toBeNull();
    expect(one.severity).toBeLessThan(ILLNESS.crisis);
  });
});

describe('what the player learns', () => {
  it('a bad day feels like the beginning of the disease, and more often on the harder levels', () => {
    const alarms = (symptomNoise: number) => {
      let n = 0;
      for (const one of people(60, { recoveryChance: 0.4, symptomNoise })) for (let day = 0; day < 20; day++) { one.pass(24, well); if (one.signs.length) n++; }
      return n;
    };
    expect(alarms(0)).toBe(0);
    expect(alarms(0.45)).toBeGreaterThan(alarms(0.15));
    const bad = new Illness(RULES), real = ill(0.8);
    bad.state.bad = 10;
    expect(bad.signs).toEqual(real.signs);
    // An ordinary bad day does no lasting harm.
    expect(bad.harm).toBe(0);
  });

  it('no text says what it is, or that it was caught', () => {
    const texts = [...SIGNS.flatMap((sign) => en.feelings[sign]), ...en.signAdvice, ...en.stale, en.died.causes.illness, en.condition.states.unwell, en.condition.states.sick, en.condition.states.collapsing];
    for (const text of texts) expect(text).not.toMatch(/infect|virus|disease|contagi|caught|exposed|pandemic|stage|flu\b/i);
  });
});

describe('air', () => {
  const weather = new Weather(1, 1), minutes = 30 * 60, sky = weather.at(minutes);
  const around = (extra: Partial<Air> = {}): Air => ({ minutes, sky, degrees: 20, passages: [], here: 'grocery', ...extra });

  it('clears slowly with everything shut, and fast through a door to the street', () => {
    const shut = new Contagion(1, 0), open = new Contagion(1, 0);
    shut.air.grocery = open.air.grocery = 0.8;
    shut.pass(60, around());
    open.pass(60, around({ passages: [{ rooms: ['street', 'grocery'], open: 1 }] }));
    expect(shut.air.grocery).toBeGreaterThan(0.5);
    expect(open.air.grocery).toBeLessThan(0.1);
  });

  it('frost keeps it in and heat drives it out', () => {
    const left = (temperature: number, degrees: number) => { const one = new Contagion(1, 0); one.air.grocery = 0.8; one.pass(120, around({ sky: { ...sky, temperature }, degrees })); return one.air.grocery; };
    expect(left(-8, 15)).toBeGreaterThan(left(12, 20));
    expect(left(32, 30)).toBeLessThan(left(12, 20));
  });

  it('comes from next door into the flat only through open doors', () => {
    const home = (open: number) => { const one = new Contagion(1, 0); one.pass(120, around({ here: 'bedroom', passages: [{ rooms: ['teo', 'stairs'], open }, { rooms: ['stairs', 'hall'], open }] })); return one.air.home; };
    expect(home(0)).toBe(0);
    expect(home(1)).toBeGreaterThan(0.05);
  });

  it('is worse next to someone ill, and hardly there under the open sky', () => {
    const one = new Contagion(1, 1), man = [{ at: [0, 1, 0] as const, strength: 0.6 }];
    one.air.grocery = 0;
    const near = one.breathed('grocery', [0.8, 1, 0], minutes, sky, man), far = one.breathed('grocery', [6, 1, 0], minutes, sky, man);
    expect(near).toBeGreaterThan(far * 4);
    expect(one.breathed('street', [0.8, 1, 0], minutes, sky, man)).toBeLessThan(near);
    expect(one.breathed('street', [60, 1, 0], minutes, sky)).toBeLessThan(0.03);
  });

  it('rises and falls in the city over days, and winter is worse than summer', () => {
    const one = new Contagion(1, 1), levels = Array.from({ length: 48 }, (_, day) => one.level(day * 1440));
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(0.2);
    const mean = (from: number) => levels.slice(from, from + 12).reduce((a, b) => a + b) / 12;
    expect(mean(12)).toBeGreaterThan(mean(36));
    for (const level of levels) { expect(level).toBeGreaterThan(0); expect(level).toBeLessThanOrEqual(1); }
  });
});

/** A person who goes out once a day: down the stairs, through one shop, and back. */
function lives(infectionRisk: number, peopleIll: number, days: number, count: number) {
  let caught = 0, exposedOnly = 0;
  for (let seed = 1; seed <= count; seed++) {
    const weather = new Weather(seed, 1), air = new Contagion(seed, peopleIll), body = new Illness(RULES, undefined, seed * 31);
    let breathed = 0;
    for (let day = 0; day < days && !body.infected; day++) {
      const go = (from: number, minutes: number, here: 'stairs' | 'grocery' | 'bedroom') => {
        const now = day * 1440 + from, sky = weather.at(now);
        air.pass(minutes, { minutes: now, sky, degrees: 20, passages: [], here });
        const a = here === 'bedroom' ? air.air.home : air.air[here];
        breathed += a;
        body.pass(minutes / 60, { ...well, air: a, activity: 'walking', susceptible: susceptibility(now, infectionRisk, 0.2) });
      };
      go(0, 600, 'bedroom'); go(600, 25, 'stairs'); go(625, 110, 'grocery'); go(735, 30, 'stairs'); go(765, 675, 'bedroom');
    }
    if (body.infected) caught++; else if (breathed > 0) exposedOnly++;
  }
  return { caught: caught / count, exposedOnly: exposedOnly / count };
}

describe('two weeks with a trip every day', () => {
  it('leaves many exposed but healthy, and the harder the level the fewer', () => {
    const story = lives(0.5, 0.5, 14, 70), survivor = lives(1, 1, 14, 70), alive = lives(1.6, 1.6, 14, 70);
    expect(survivor.exposedOnly).toBeGreaterThan(0.25);
    expect(survivor.caught).toBeGreaterThan(0.2);
    expect(story.caught).toBeLessThan(survivor.caught);
    expect(alive.caught).toBeGreaterThan(survivor.caught);
    expect(alive.caught).toBeLessThan(1);
  }, 60_000);
});
