import type { Passage, Place } from '../audio/hearing';
import { AIR, CITY, EXPOSURE, SHUT_IN } from '../balance/disease';
import { CLOSED, isOpen, type Closed } from '../geo/places';
import type { Vec3 } from '../physics/Physics';
import { seeded } from './random';
import { seasonAt, type Conditions } from './Weather';

/** Places whose air is kept apart. The rooms of the flat share theirs. */
export type AirRoom = 'home' | Closed;
export const ROOMS: readonly AirRoom[] = ['home', ...CLOSED];
const VISITED = Object.keys(AIR.visits) as (keyof typeof AIR.visits)[];
export type AirState = Record<AirRoom, number>;

export const airRoom = (place: Place): AirRoom | 'street' =>
  isOpen(place) || place === 'outside' ? 'street' : (ROOMS as readonly string[]).includes(place) ? (place as AirRoom) : 'home';

/** Someone who breathes out the disease, and how much. */
export interface Source { at: Vec3; strength: number; }
export interface Around { minutes: number; sky: Conditions; degrees: number; passages: readonly Passage[]; here: Place; }

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Where the disease is in the city: in the air of rooms, behind doors, and in people. The player never sees any of these numbers.
 * Who came by follows from the seed and the hour. Only the air itself has to be saved, because open doors change it.
 */
export class Contagion {
  air: AirState = { home: 0, stairs: 0.12, grocery: 0.2, pharmacy: 0.3, teo: AIR.teo, ...AIR.seventeen, ...AIR.courtyard, ...AIR.supermarket, ...AIR.workshop, ...AIR.four };
  private readonly silent: number[];

  /** `people` multiplies how many are ill. `shutIn` are the doors with a cloth on the handle. */
  constructor(private readonly seed: number, private readonly people: number, private readonly shutIn: readonly Vec3[] = []) {
    const random = seeded(seed ^ 0x3c6ef372);
    this.silent = shutIn.map(() => mix(SHUT_IN.until[0], SHUT_IN.until[1], random()));
  }

  /** Share of the city that is ill, 0 to 1, before the difficulty. */
  level(minutes: number): number {
    const day = minutes / 1440, { start, peak, later, fades, wave, days, season } = CITY;
    const course = day < peak ? mix(start, 1, day / peak) : mix(later, 1, Math.exp(-(day - peak) / fades));
    return clamp(course * season[seasonAt(minutes)] * (1 + wave * Math.sin((day / days) * 2 * Math.PI + (this.seed % 7))));
  }

  /** How much someone ill leaves in the air of a place during this hour, 0 when nobody comes. */
  visit(place: keyof typeof AIR.visits, hour: number, sky: Pick<Conditions, 'rain' | 'snow' | 'storm'>): number {
    const random = seeded((this.seed ^ Math.imul(hour + 1, 0x9e3779b1) ^ Math.imul(place.length * 31 + place.charCodeAt(0), 0x85ebca6b)) >>> 0);
    const night = hour % 24 < 6 ? 0.35 : 1, crowd = 1 + AIR.shelter * Math.max(sky.rain, sky.snow, sky.storm);
    return random() < AIR.visits[place] * this.people * this.level(hour * 60) * crowd * night ? AIR.leaves * mix(0.35, 1, random()) : 0;
  }

  /** Lets the air move for some game minutes. */
  pass(minutes: number, around: Around): void {
    for (let left = minutes; left > 1e-9; left -= 5) this.step(Math.min(5, left), around);
  }

  private step(minutes: number, { minutes: now, sky, degrees, passages, here }: Around): void {
    const hours = minutes / 60, { air } = this, next = { ...air }, inside = airRoom(here);
    const weather = mix(1, AIR.frost, clamp((6 - sky.temperature) / 8)) * mix(1, AIR.heat, clamp((degrees - 25) / 5));
    for (const room of ROOMS) next[room] -= air[room] * (1 - Math.exp(-AIR.renewed[room] * weather * hours));
    for (const { rooms: [a, b], open } of passages) {
      const one = airRoom(a), other = airRoom(b);
      if (one === other || open <= 0.02) continue;
      if (one === 'street' || other === 'street') {
        const room = (one === 'street' ? other : one) as AirRoom;
        next[room] -= air[room] * (1 - Math.exp(-open * AIR.door.street * (1 + AIR.wind * sky.wind) * hours));
        continue;
      }
      const flow = (air[one] - air[other]) * (1 - Math.exp(-open * AIR.door.inside * hours));
      next[one] -= flow / AIR.size[one];
      next[other] += flow / AIR.size[other];
    }
    // Nobody walks in on the player unseen.
    for (const place of VISITED) if (inside !== place) next[place] += this.visit(place, Math.floor(now / 60), sky) * hours * (1 - air[place]);
    for (const room of ROOMS) this.air[room] = clamp(next[room]);
  }

  /** Someone ill breathes or coughs in this room. `amount` is what it adds to the air. */
  breatheOut(place: Place, amount: number): void {
    const room = airRoom(place);
    if (room !== 'street') this.air[room] = clamp(this.air[room] + (amount / AIR.size[room]) * (1 - this.air[room]));
  }

  /** Doors behind which someone still coughs. */
  behindDoors(minutes: number): Vec3[] {
    const day = minutes / 1440 + 1;
    return this.shutIn.filter((_, i) => day < this.silent[i]!);
  }

  /** What the player breathes at this spot: 0 to 1 from the air of the place, and more right beside somebody ill. */
  breathed(place: Place, at: Vec3, minutes: number, sky: Conditions, people: readonly Source[] = []): number {
    const room = airRoom(place), outside = room === 'street';
    let clean = 1 - (outside ? AIR.street * Math.min(1, this.people) * this.level(minutes) * (1 - 0.6 * sky.rain) : this.air[room]);
    const near = (source: Vec3, strength: number, half: number) => strength / (1 + ((source[0] - at[0]) ** 2 + (source[1] - at[1]) ** 2 + (source[2] - at[2]) ** 2) / half ** 2);
    if (place === 'stairs') for (const door of this.behindDoors(minutes)) clean *= 1 - near(door, SHUT_IN.strength, SHUT_IN.half);
    // Wind and rain carry it off at once under the open sky.
    let close = 0;
    for (const one of people) close += near(one.at, one.strength * (outside ? 0.55 * (1 - 0.5 * sky.wind) * (1 - 0.3 * sky.rain) : 1), 1.7);
    return clamp(1 - clean) + close;
  }
}

/** What season, body and difficulty make of the same air. Never nothing, never everything. */
export const susceptibility = (minutes: number, infectionRisk: number, weakness: number): number =>
  Math.min(EXPOSURE.most, Math.max(EXPOSURE.least, EXPOSURE.season[seasonAt(minutes)] * infectionRisk * (1 + EXPOSURE.weakness * weakness)));
