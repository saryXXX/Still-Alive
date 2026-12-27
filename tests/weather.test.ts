import { describe, expect, it } from 'vitest';
import { CALENDAR, SEASONS, YEAR } from '../src/balance/climate';
import { LEVELS, SETTINGS, choicesFor, createProfile } from '../src/balance/difficulty';
import { Weather, daylightAt, partOfSeason, seasonAt, spoiling, type Conditions } from '../src/core/Weather';
import { Needs } from '../src/player/Needs';
import { asEquinox, dayLightAt, throughWeather } from '../src/world/dayLight';

const DAY = 1440, SEEDS = [1, 77, 4242, 991234];
const severities = LEVELS.map((level) => createProfile(choicesFor(level)).values.severeWeather);
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

/** Every half hour of a year, sorted by season. */
function year(weather: Weather) {
  const all = Object.fromEntries(SEASONS.map((s) => [s, [] as Conditions[]])) as Record<(typeof SEASONS)[number], Conditions[]>;
  for (let m = 0; m < YEAR * DAY; m += 30) all[seasonAt(m)].push(weather.at(m));
  return all;
}
const share = (list: Conditions[], names: string[]) => list.filter((c) => names.includes(c.name)).length / list.length;

describe('a simulated year', () => {
  it('starts in early autumn and gives every season twelve days', () => {
    expect([seasonAt(0), partOfSeason(0)]).toEqual(['autumn', 0]);
    expect(SEASONS.map((_, i) => seasonAt((i * CALENDAR.season + 1) * DAY))).toEqual(['autumn', 'winter', 'spring', 'summer']);
    expect(seasonAt(YEAR * DAY)).toBe('autumn');
  });

  it('has short days in winter and long ones in summer, and the first morning as it always was', () => {
    const long = (day: number) => { const { rise, set } = daylightAt(day * DAY); return set - rise; };
    expect(daylightAt(0)).toEqual({ rise: 6.5, set: 19.5 });
    expect(long(18)).toBeLessThan(10);
    expect(long(42)).toBeGreaterThan(16);
  });

  it.each(severities.map((severe, i) => [LEVELS[i], severe] as const))('is believable: %s', (_, severe) => {
    const years = SEEDS.map((seed) => year(new Weather(seed, severe)));
    const all = Object.fromEntries(SEASONS.map((s) => [s, years.flatMap((y) => y[s])])) as ReturnType<typeof year>;
    const warm = SEASONS.map((s) => mean(all[s].map((c) => c.temperature)));
    const [autumn, winter, spring, summer] = warm as [number, number, number, number];
    expect(winter).toBeLessThan(Math.min(autumn, spring) - 3);
    expect(summer).toBeGreaterThan(Math.max(autumn, spring) + 6);
    expect(Math.abs(winter)).toBeLessThan(5);
    // Autumn is wet, snow belongs to the cold half, and great heat to summer.
    expect(share(all.autumn, ['rain', 'storm', 'fog', 'wind'])).toBeGreaterThan(0.25);
    expect(share(all.winter, ['snow', 'snowstorm'])).toBeGreaterThan(0.08);
    expect(share(all.summer, ['snow', 'snowstorm'])).toBe(0);
    for (const s of ['autumn', 'winter', 'spring'] as const) expect(share(all[s], ['heat'])).toBe(0);
    expect(share(all.summer, ['heat'])).toBeGreaterThan(0.02);
    expect(share(all.summer, ['heat'])).toBeLessThan(0.35);
    for (const s of SEASONS) {
      const storms = share(all[s], ['storm', 'snowstorm']);
      expect(storms).toBeLessThan(0.3);
      // Nobody is locked in: most of every season allows going out.
      expect(share(all[s], ['clear', 'overcast', 'rain', 'snow', 'fog', 'wind'])).toBeGreaterThan(0.6);
      for (const c of all[s]) for (const key of ['cloud', 'rain', 'snow', 'fog', 'wind', 'thunder', 'storm', 'wet', 'cover'] as const) {
        if (!(c[key] >= 0 && c[key] <= 1)) throw new Error(`${s} ${key} ${c[key]}`);
      }
    }
  });

  it('storms more on harder levels', () => {
    expect(SETTINGS.severeWeather.status).toBe('active');
    const storms = severities.map((severe) => mean(Array.from({ length: 6 }, (_, seed) => mean(Object.values(year(new Weather(seed, severe))).map((l) => mean(l.map((c) => c.storm)))))));
    expect(storms.at(-1)).toBeGreaterThan(storms[0]!);
  });

  it('never jumps: what falls and blows changes over minutes', () => {
    const weather = new Weather(5, 1);
    let before = weather.at(0);
    for (let m = 1; m < 20 * DAY; m++) {
      const now = weather.at(m);
      for (const key of ['rain', 'snow', 'fog', 'cloud'] as const) if (Math.abs(now[key] - before[key]) > 0.1) throw new Error(`${key} at ${m}`);
      if (Math.abs(now.temperature - before.temperature) > 0.5) throw new Error(`temperature at ${m}`);
      before = now;
    }
  });
});

describe('the weather of a run', () => {
  it('follows from its seed alone, whatever was asked before', () => {
    const one = new Weather(9, 1), other = new Weather(9, 1);
    for (let m = 0; m < 30 * DAY; m += 47) one.at(m);
    expect(one.at(29.5 * DAY)).toEqual(other.at(29.5 * DAY));
    expect(new Weather(10, 1).at(29.5 * DAY)).not.toEqual(other.at(29.5 * DAY));
  });

  it('can be foreseen, though not always', () => {
    let right = 0, wrong = 0, missed = 0;
    for (const seed of SEEDS) {
      const weather = new Weather(seed, 1);
      for (let index = 0, m = 0; m < YEAR * DAY; m = weather.spellAt(m).to + 1, index++) {
        const next = weather.spellAt(m), look = m - 61;
        if (look < 0) continue;
        const said = weather.outlook(look, 6);
        if (!said) missed++; else if (said.name === weather.at((next.from + next.to) / 2).name) right++; else wrong++;
      }
    }
    expect(right).toBeGreaterThan((wrong + missed) * 1.5);
    expect(wrong + missed).toBeGreaterThan(0);
  });

  it('keeps a heated house warm, and lets it cool once the power is gone', () => {
    const weather = new Weather(3, 1), winter = 16.3 * DAY;
    expect(weather.indoors(winter, null)).toBeGreaterThan(17);
    expect(weather.indoors(winter, 100)).toBeLessThan(weather.indoors(winter, 4));
    expect(weather.indoors(winter, 100)).toBeGreaterThan(weather.temperature(winter));
    expect(spoiling(20)).toBe(1);
    expect(spoiling(32)).toBeGreaterThan(1.5);
    expect(spoiling(6)).toBeLessThan(0.7);
  });
});

describe('cold, wet and heat', () => {
  const outside = (degrees: number, rain = 0, wind = 0.2) => ({ degrees, wind, rain, snow: 0, sheltered: false, bed: false });
  const after = (hours: number, air: Needs['air'], how: 'awake' | 'walking' = 'walking') => { const n = new Needs(1); Object.assign(n, { food: 1, water: 1, rest: 1, air }); for (let i = 0; i < hours * 6; i++) n.pass(10, how); return n; };

  it('soaks clothes in the rain and dries them indoors', () => {
    const n = after(1, outside(9, 0.8));
    expect(n.wet).toBeGreaterThan(0.6);
    n.air = { degrees: 20, wind: 0, rain: 0, snow: 0, sheltered: true, bed: false };
    n.pass(180, 'awake');
    expect(n.wet).toBe(0);
  });

  it('chills faster when wet, and a mild day does no harm', () => {
    expect(after(2, outside(5, 0.8)).warmth).toBeLessThan(after(2, outside(5)).warmth);
    expect(after(6, outside(16)).warmth).toBeGreaterThan(0.9);
  });

  it('can kill by cold, but not within the time of a short trip', () => {
    const n = after(2, outside(-6, 0, 0.8), 'awake');
    expect(n.died).toBeNull();
    for (let h = 0; h < 48 && !n.died; h++) { n.take({ kcal: 200, ml: 200 }); n.pass(60, 'awake'); }
    expect(n.died).toBe('cold');
  });

  it('makes hot days cost water and breath', () => {
    const hot = after(6, outside(35, 0, 0)), mild = after(6, outside(18, 0, 0));
    expect(hot.water).toBeLessThan(mild.water);
    expect(hot.mostStamina).toBeLessThan(mild.mostStamina);
    expect(hot.warmth).toBe(1);
  });
});

describe('light', () => {
  it('is that of an equinox on the first day, and dimmer under clouds', () => {
    for (const h of [0, 5, 6.5, 12, 19.5, 23]) expect(asEquinox(h, { rise: 6.5, set: 19.5 })).toBeCloseTo(h, 6);
    expect(asEquinox(8, { rise: 8, set: 17 })).toBeCloseTo(6.5);
    const noon = dayLightAt(12), dull = throughWeather(noon, { cloud: 1, fog: 0, storm: 1, cover: 0, name: 'storm' });
    expect(dull.sun[0]).toBeLessThan(noon.sun[0] * 0.3);
    expect(dull.ambient[1]).toBeLessThan(noon.ambient[1]);
    const lit = throughWeather(dayLightAt(1), { cloud: 1, fog: 0, storm: 1, cover: 0, name: 'storm' }, 1);
    expect(lit.horizon[2]).toBeGreaterThan(0.4);
  });
});
