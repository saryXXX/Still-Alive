import { BODY, CALENDAR, GROUND, HOUSE, LASTS, ODDS, SEASONS, SKIES, SPOILING, TEMPERATURE, WEATHER, YEAR, type Season, type Sky } from '../balance/climate';
import { MINUTES_PER_DAY } from './GameClock';
import { seeded } from './random';

/** One stretch of the same weather. Times are clock minutes. */
export interface Spell { readonly index: number; readonly sky: Sky; readonly from: number; readonly to: number; /** 0 mild to 1 hard. */ readonly strength: number; /** What falls is snow. */ readonly frozen: boolean; readonly luck: number; }
/** What a player would call it. */
export type WeatherName = Exclude<Sky, 'overcast'> | 'overcast' | 'snow' | 'snowstorm';

/** The weather at one moment. Everything but the temperatures runs from 0 to 1. */
export interface Conditions {
  name: WeatherName;
  cloud: number; rain: number; snow: number; fog: number; wind: number;
  /** Thunder and lightning. */
  thunder: number;
  /** How far this is a storm, with rain or with snow. */
  storm: number;
  temperature: number;
  /** Water and snow lying on the ground. */
  wet: number; cover: number;
}
export interface Outlook { name: WeatherName; hours: number; }

type Channels = Pick<Conditions, 'cloud' | 'rain' | 'snow' | 'fog' | 'wind' | 'thunder' | 'storm'>;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const clamp = (v: number): number => Math.min(1, Math.max(0, v));

const dayOfYear = (minutes: number): number => (minutes / MINUTES_PER_DAY) % YEAR;
export const seasonAt = (minutes: number): Season => SEASONS[Math.floor(dayOfYear(minutes) / CALENDAR.season)]!;
/** 0 at the beginning, 1 in the middle and 2 at the end of a season. */
export const partOfSeason = (minutes: number): 0 | 1 | 2 => Math.floor(((dayOfYear(minutes) % CALENDAR.season) / CALENDAR.season) * 3) as 0 | 1 | 2;
/** Hours at which the sun rises and sets on this day. */
export function daylightAt(minutes: number): { rise: number; set: number } {
  const half = (CALENDAR.daylight - CALENDAR.swing * Math.sin((Math.floor(dayOfYear(minutes)) / YEAR) * 2 * Math.PI)) / 2;
  return { rise: CALENDAR.noon - half, set: CALENDAR.noon + half };
}

/** The chances of this day, blended between the middles of two seasons. */
function oddsAt(minutes: number, severe: number): [Sky, number][] {
  const at = dayOfYear(minutes) / CALENDAR.season - 0.5, i = Math.floor(at), t = at - i;
  const a = ODDS[SEASONS[(i + 4) % 4]!], b = ODDS[SEASONS[(i + 1) % 4]!];
  return SKIES.map((sky) => [sky, lerp(a[sky], b[sky], t) * (sky === 'storm' || sky === 'heat' ? severe : 1)]);
}

function channels({ sky, strength: s, frozen }: Spell): Channels {
  const none: Channels = { cloud: 0, rain: 0, snow: 0, fog: 0, wind: 0.12, thunder: 0, storm: 0 };
  const falls = (amount: number) => (frozen ? { snow: amount } : { rain: amount });
  switch (sky) {
    case 'clear': return { ...none, cloud: 0.35 * s, wind: 0.05 + 0.15 * s };
    case 'heat': return { ...none, cloud: 0.1 * s, wind: 0.04 };
    case 'overcast': return { ...none, cloud: 0.75 + 0.25 * s };
    case 'rain': return { ...none, cloud: 0.95, ...falls(0.25 + 0.5 * s), wind: 0.15 + 0.2 * s };
    case 'fog': return { ...none, cloud: 0.6, fog: 0.55 + 0.45 * s, wind: 0.02 };
    case 'wind': return { ...none, cloud: 0.3 + 0.5 * s, wind: 0.55 + 0.3 * s };
    case 'storm': return { cloud: 1, rain: 0, snow: 0, ...falls(0.8 + 0.2 * s), fog: frozen ? 0.3 : 0.06, wind: 0.8 + 0.2 * s, thunder: frozen ? 0 : 0.6 + 0.4 * s, storm: 1 };
  }
}

/**
 * The weather of a whole run. It follows from the seed and the difficulty alone, so any moment can be asked for,
 * a loaded run gets the same weather, and nothing here has to be saved.
 */
export class Weather {
  private readonly spells: Spell[] = [];
  private readonly random: () => number;
  private readonly moods: number[] = [];
  private readonly moody: () => number;
  /** Ground at the start of every hour. */
  private readonly ground: { wet: number; cover: number }[] = [{ wet: GROUND.start, cover: 0 }];

  /** `severe` multiplies how often storms and heatwaves come. */
  constructor(seed: number, private readonly severe: number) {
    this.random = seeded(seed ^ 0x5eaf00d);
    this.moody = seeded(seed ^ 0x1ce1ce);
  }

  spellAt(minutes: number): Spell {
    while (!this.spells.length || this.spells.at(-1)!.to <= minutes) this.spells.push(this.next());
    let low = 0, high = this.spells.length - 1;
    while (low < high) { const middle = (low + high) >> 1; if (this.spells[middle]!.to <= minutes) low = middle + 1; else high = middle; }
    return this.spells[low]!;
  }

  private next(): Spell {
    const { random } = this, last = this.spells.at(-1), from = last?.to ?? 0;
    let sky: Sky = 'clear', hours: number = WEATHER.first;
    if (last) {
      // Never the same twice, no storm on the heels of another, and none while the player is still finding their feet.
      const hold = from < WEATHER.calm * 60;
      const odds = oddsAt(from, this.severe).filter(([one]) => one !== last.sky && !(hold && (one === 'storm' || one === 'heat')));
      let left = random() * odds.reduce((sum, [, odd]) => sum + odd, 0);
      sky = odds.find(([, odd]) => (left -= odd) < 0)?.[0] ?? 'overcast';
      hours = lerp(...LASTS[sky], random());
    }
    const strength = last ? random() : 0.3, to = from + Math.round(hours * 60);
    const frozen = (sky === 'rain' || sky === 'storm') && this.average((from + to) / 2) + TEMPERATURE.sky[sky] / 2 < TEMPERATURE.snow;
    return { index: this.spells.length, sky, from, to, strength, frozen, luck: random() };
  }

  private mood(i: number): number {
    while (this.moods.length <= i) this.moods.push(this.moody() * 2 - 1);
    return this.moods[i]!;
  }

  /** Average temperature around this day, without the hour and the sky. */
  average(minutes: number): number {
    const day = minutes / MINUTES_PER_DAY, at = day / TEMPERATURE.moodDays, i = Math.floor(at);
    return TEMPERATURE.mean - TEMPERATURE.season * Math.cos(((day - TEMPERATURE.coldest) / YEAR) * 2 * Math.PI) + TEMPERATURE.mood * lerp(this.mood(i), this.mood(i + 1), smooth(at - i));
  }

  /** The spell of this moment, and the one it is still turning from. */
  private turning(minutes: number): { now: Spell; before: Spell; share: number } {
    const now = this.spellAt(minutes), before = this.spells[now.index - 1] ?? now;
    return { now, before, share: smooth((minutes - now.from) / WEATHER.turning) };
  }

  temperature(minutes: number): number {
    const { now, before, share } = this.turning(minutes), hour = (minutes % MINUTES_PER_DAY) / 60;
    const cloud = lerp(channels(before).cloud, channels(now).cloud, share);
    const swing = TEMPERATURE.day * Math.cos(((hour - TEMPERATURE.warmest) / 24) * 2 * Math.PI) * (1 - 0.5 * cloud);
    // A heatwave takes a night to build up.
    const sky = ({ sky: one, from }: Spell) => TEMPERATURE.sky[one] * (one === 'heat' ? smooth((minutes - from) / 600) : 1);
    return this.average(minutes) + swing + lerp(sky(before), sky(now), share);
  }

  /** Degrees in a home. `off` is how many hours ago the heating stopped, or null while it runs. */
  indoors(minutes: number, off: number | null): number {
    const { now, before, share } = this.turning(minutes);
    const heat = lerp(before.sky === 'heat' ? 1 : 0, now.sky === 'heat' ? smooth((minutes - now.from) / 600) : 0, share) * TEMPERATURE.sky.heat * HOUSE.heat;
    const cold = Math.max(HOUSE.least, this.average(minutes) + HOUSE.keeps + heat), heated = Math.max(HOUSE.heated, cold);
    return off === null ? heated : cold + (heated - cold) * Math.exp(-Math.max(0, off) / HOUSE.cools);
  }

  private lying(minutes: number): { wet: number; cover: number } {
    const { ground } = this, at = minutes / 60, i = Math.floor(at);
    while (ground.length <= i + 1) {
      const hour = ground.length - 1, middle = hour * 60 + 30, { wet, cover } = ground[hour]!, { rain, snow, wind } = this.falling(middle), warm = this.temperature(middle);
      const melt = Math.min(cover, Math.max(0, warm) * GROUND.melting + rain * GROUND.rainMelts);
      ground.push({
        cover: clamp(cover + snow * GROUND.snowing - melt),
        wet: clamp(wet + rain * GROUND.wetting + melt * 3 - (rain > 0.05 ? 0 : GROUND.drying * (1 + wind) + Math.max(0, warm) * GROUND.dryingWarm)),
      });
    }
    const a = ground[i]!, b = ground[i + 1]!, t = at - i;
    return { wet: lerp(a.wet, b.wet, t), cover: lerp(a.cover, b.cover, t) };
  }

  private falling(minutes: number): Channels {
    const { now, before, share } = this.turning(minutes), a = channels(before), b = channels(now);
    return Object.fromEntries((Object.keys(b) as (keyof Channels)[]).map((key) => [key, lerp(a[key], b[key], share)])) as unknown as Channels;
  }

  at(minutes: number): Conditions {
    return { name: nameOf(this.spellAt(minutes)), ...this.falling(minutes), temperature: this.temperature(minutes), ...this.lying(minutes) };
  }

  /** The next change that shows itself. Severe weather shows `warning` hours ahead, everything else a few hours. Signs can mislead. */
  outlook(minutes: number, warning: number): Outlook | null {
    for (let spell = this.spellAt(this.spellAt(minutes).to); ; spell = this.spellAt(spell.to)) {
      const hours = (spell.from - minutes) / 60, severe = spell.sky === 'storm' || spell.sky === 'heat';
      if (hours > Math.max(warning, WEATHER.ahead)) return null;
      if (severe ? spell.luck < WEATHER.unseen || hours > warning : hours > WEATHER.ahead) continue;
      const looks = !severe && spell.sky !== 'clear' && spell.sky !== 'fog' && spell.luck < WEATHER.falseAlarm;
      return { name: looks ? (spell.frozen ? 'snowstorm' : 'storm') : nameOf(spell), hours };
    }
  }
}

export function nameOf({ sky, frozen }: Pick<Spell, 'sky' | 'frozen'>): WeatherName {
  return frozen ? (sky === 'storm' ? 'snowstorm' : 'snow') : sky;
}

/** How fast food goes bad at this temperature, compared with a normal room. */
export const spoiling = (degrees: number): number => Math.min(SPOILING.most, Math.max(SPOILING.least, 2 ** ((degrees - SPOILING.at) / SPOILING.twice)));

/** What the air around the player does to them. */
export interface Air { /** Felt before clothes and movement. */ degrees: number; wind: number; rain: number; snow: number; sheltered: boolean; bed: boolean; }
export const ROOM_AIR: Air = { degrees: 20, wind: 0, rain: 0, snow: 0, sheltered: true, bed: false };

/** Temperature as the skin feels it. */
export function felt(air: Air, wet: number, activity: 'awake' | 'walking' | 'running' | 'asleep'): number {
  const { degrees, wind, bed } = air;
  const moving = activity === 'running' ? BODY.running : activity === 'walking' ? BODY.walking : 0;
  // Wind and wet clothes help in the heat, but never chill there.
  const chill = clamp((26 - degrees) / 10);
  return degrees + moving * (degrees > 26 ? 0.5 : 1) + (BODY.wet * wet + BODY.wind * wind) * chill + (bed && degrees < BODY.warm ? BODY.bed : 0);
}
