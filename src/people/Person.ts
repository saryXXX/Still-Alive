import { PEOPLE as P } from '../balance/people';
import { TRUST, type TrustReason } from '../balance/trust';
import { en } from '../i18n/en';
import type { ItemKind } from '../balance/items';
import { seeded } from '../core/random';
import type { Vec3 } from '../physics/Physics';
import { lineSeconds, type Spoken } from '../story/broadcast';
import { Interactable, type Openable, type Touch, type UseResult } from '../world/apartment/interactables';
import { AREAS, doorwayOf, floorOf, quarterOf, type Floor, type Gate, type Spot, type Step, type Ways } from './Ways';

export type Mood = 'asks' | 'wary' | 'lost';
export type Wish = 'water' | 'food' | 'medicine';
export type LineName = keyof typeof en.people.lines;
export type Voice = 'm' | 'f';
export const DOINGS = ['walk', 'stand', 'search', 'sit', 'ask', 'watch', 'leave'] as const;
export type Doing = (typeof DOINGS)[number];

/** Who someone is. Follows from the seed and their number, so it is never saved. */
export interface Traits {
  voice: Voice; mood: Mood; wish: Wish;
  /** 0 healthy. How strongly they breathe out the disease. */
  ill: number;
  /** 0 to 1: how weak they look and move. Tiredness and age do that as well. */
  weak: number;
  errands: number;
  /** For whatever draws them. */
  look: number;
}

export function traitsOf(seed: number, id: number): Traits {
  const random = seeded((seed ^ Math.imul(id + 1, 0x9e3779b1)) >>> 0), pick = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)]!;
  const between = ([a, b]: readonly [number, number]) => a + (b - a) * random();
  const ill = random() < P.ill ? between(P.strength) : 0;
  return {
    voice: random() < 0.5 ? 'm' : 'f', mood: pick(['asks', 'asks', 'wary', 'wary', 'lost']), wish: pick(['water', 'food', 'medicine']), ill,
    // Somebody healthy can look worse than somebody ill.
    weak: Math.min(1, Math.max(0, ill * 0.75 + (random() - 0.35) * 0.6)), errands: Math.round(between(P.errands)), look: Math.floor(random() * 2 ** 31),
  };
}

/** What has to be saved about somebody. Places are in the world, seconds are real ones. */
export interface PersonState { id: number; at: Vec3; yaw: number; doing: Doing; left: number; goal: Spot | null; errands: number; given: boolean; asked: number; cough: number; }

/** What a person can know and do. */
export interface Surroundings {
  readonly ways: Ways;
  /** Feet of the player, or null while they are somewhere else. */
  readonly player: Vec3 | null;
  /** They hold something that could hurt somebody. */
  readonly armed: boolean;
  /** How far one can see now. */
  readonly sight: number;
  sees(from: Vec3, to: Vec3): boolean;
  door(id: string): Openable | undefined;
  /** Nobody else is about to go through this door. */
  clear(gate: Gate, who: Person): boolean;
  floor(at: Spot, near: number): number;
  random(): number;
  /** Share of the errands that lead indoors. */
  readonly indoors: number;
  /** The player could see this place well enough to notice someone vanish. */
  watched(at: Vec3): boolean;
  noise(name: 'cough' | 'stepStone' | 'cloth', at: Vec3, gain: number): void;
  /** What they say about the district, if it is true. */
  hint(): LineName;
}

const turnTo = (from: number, to: number, most: number): number => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-most, Math.min(most, d));
};
const yawTo = (from: Vec3 | Spot, to: Vec3 | Spot): number => Math.atan2(from[0] - to[0], from.at(-1)! - to.at(-1)!);
const flat = (at: Vec3): Spot => [at[0], at[2]];
const apart = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Somebody in the district: walks, rests, searches, coughs, notices the player and may ask for help. Never attacks. */
export class Person extends Interactable {
  life: PersonState;
  readonly traits: Traits;
  way: Step[] = [];
  speaking: Spoken | null = null;
  private saying: { id: string; text: string; seconds: number } | null = null;
  private said = 0;
  /** Seconds since the last cough began. */
  sinceCough = 99;
  /** Metres per second right now, and how far they have come. For the legs. */
  speed = 0;
  walked = 0;
  /** Looks at the player. */
  looking = false;
  private stride = 0;
  private stuck = 0;
  private thinking = 0;
  private quiet = 0;
  /** What the player would give, if anything. */
  offer: ItemKind | null = null;
  give: (person: Person) => boolean = () => false;
  /** What they think of the player, -100 to 100. Whoever knows everybody keeps it up to date. */
  trust = 0;
  /** The player did something that they mind. */
  minds: (why: TrustReason) => void = () => {};
  /** What they share with somebody they trust, and what it was. */
  shares: () => ItemKind | null = () => null;
  private readonly minded = new Map<TrustReason, number>();
  private lived = 0;
  /** Seconds since the player last gave them a reason to think differently. */
  sinceChange = 99;

  /** Told once somebody trusts the player. Until then they are a stranger. */
  get known(): string | null { const { names } = en.people, all = names[this.traits.voice]; return this.trust >= TRUST.friendly ? all[this.traits.look % all.length]! : null; }
  override get label(): string { return this.known ?? super.label; }

  /** The same thing only counts once in a while. */
  mind(why: TrustReason): void {
    if (this.lived - (this.minded.get(why) ?? -99) < 40) return;
    this.minded.set(why, this.lived);
    this.minds(why);
  }

  /** How they behave now: whoever distrusts the player keeps away, and whoever likes them does not. */
  get mood(): Mood { const { mood } = this.traits; return this.trust <= TRUST.avoids ? 'wary' : mood === 'wary' && this.trust >= TRUST.friendly ? 'lost' : mood; }

  constructor(seed: number, state: PersonState) {
    super(`person-${state.id}`, 'stranger');
    this.traits = traitsOf(seed, state.id);
    this.life = state;
  }

  // ---------------------------------------------------------------- the player speaks to them

  get waiting(): boolean { return this.life.doing === 'ask' && !this.life.given && this.speed < 0.1; }
  /** Still needs something. What the player did not have at first can be given later as well, whatever they are doing by then. */
  get needy(): boolean { return this.mood === 'asks' && !this.life.given; }
  override get touch(): Touch | null { return null; }
  get verb(): string { return this.needy && this.offer ? en.people.give[this.traits.wish] : en.verbs.talkTo; }
  use(): UseResult {
    const { traits, life } = this;
    // Giving works at once, also in the middle of their sentence, and long after they asked.
    if (this.needy) {
      const stopped = life.doing === 'ask';
      if (this.give(this)) { this.way = []; Object.assign(life, { doing: 'ask', left: 9, given: true }); this.say('thanks'); return null; }
      // Spoken to again, they stop and wait once more.
      if (!stopped) { this.way = []; Object.assign(life, { doing: 'ask', left: P.waits }); this.say(askFor(traits.wish)); }
      return { say: en.people.nothing[traits.wish] };
    }
    if (this.saying) return null;
    const present = this.trust >= TRUST.shares ? this.shares() : null;
    if (present) { this.say(life.given ? 'thanks' : 'fine'); return { say: en.people.present(this.label, en.items[present].name) }; }
    this.say(life.given ? 'thanks' : this.mood === 'wary' ? 'back' : traits.weak > 0.5 ? 'fine' : life.id % 2 ? 'sister' : 'buses');
    this.quiet = 25;
    return null;
  }

  say(line: LineName): void {
    const id = `street-${this.traits.voice}-${line}`;
    this.saying = { id, text: en.people.lines[line], seconds: lineSeconds(id) };
    this.said = 0;
  }

  // ---------------------------------------------------------------- living

  get spot(): Spot { return flat(this.life.at); }
  get on(): Floor { return floorOf(this.spot); }

  live(seconds: number, world: Surroundings): void {
    const { life: s, traits } = this;
    this.sinceCough += seconds;
    this.sinceChange += seconds;
    this.lived += seconds;
    this.quiet -= seconds;
    s.asked -= seconds;
    this.talk(seconds, world);
    if ((s.cough -= seconds) <= 0) {
      const [well, weakest] = P.cough, every = well * (weakest / well) ** Math.min(1, traits.ill ? 0.35 + traits.ill * 0.65 : traits.weak * 0.5);
      s.cough = every * (0.5 + world.random());
      this.sinceCough = 0;
      world.noise('cough', s.at, 1);
    }
    if ((this.thinking -= seconds) <= 0) { this.thinking = 0.2 + world.random() * 0.1; this.notice(world); }
    s.left -= seconds;
    if (s.doing === 'ask') this.plead(world);
    else if (s.left <= 0 && !this.way.length) this.decide(world);
    this.move(seconds, world);
  }

  private talk(seconds: number, world: Surroundings): void {
    const { saying } = this;
    if (!saying) { this.speaking = null; return; }
    if (this.said >= saying.seconds + 0.5) {
      const thanked = saying.id.endsWith('-thanks') && this.life.doing === 'ask';
      this.saying = this.speaking = null;
      if (thanked) this.say(world.hint());
      return;
    }
    this.speaking = this.said < saying.seconds ? { id: saying.id, into: this.said, text: saying.text } : null;
    this.said += seconds;
  }

  private notice(world: Surroundings): void {
    const { life: s, traits, mood } = this, { player } = world;
    this.looking = false;
    if (!player || floorOf(flat(player)) !== this.on || Math.abs(player[1] - s.at[1]) > 1.5) return;
    const far = apart(flat(player), this.spot);
    if (far > world.sight) return;
    // Out of the corner of the eye only what is close.
    const aside = Math.abs(Math.atan2(Math.sin(yawTo(s.at, player) - s.yaw), Math.cos(yawTo(s.at, player) - s.yaw)));
    if (aside > 1.4 && far > 3) return;
    if (!world.sees([s.at[0], s.at[1] + 1.5, s.at[2]], [player[0], player[1] + 1.4, player[2]])) return;
    this.looking = far < (mood === 'lost' ? 2.6 : P.wary);
    if (world.armed && far < TRUST.near.armed) {
      this.mind('armed');
      if (this.quiet <= 0) { this.quiet = 16; this.say('back'); }
      if (s.doing !== 'sit' && far < 3.4 && !this.way.length) { Object.assign(s, { doing: 'watch', left: 4 }); this.backOff(world, flat(player)); }
      return;
    }
    if (s.doing === 'ask' || s.doing === 'leave') return;
    if (mood === 'asks' && !s.given && s.asked <= 0) {
      Object.assign(s, { doing: 'ask', left: P.waits + far / 0.8 });
      this.way = [];
      this.say(askFor(traits.wish));
    } else if (mood === 'wary' && far < P.wary && s.doing !== 'sit') {
      if (far < P.tooClose) {
        if (this.quiet <= 0) { this.quiet = 22; this.say('back'); }
        // They have said it, and somebody comes closer all the same.
        else if (far < TRUST.near.crowded && this.quiet < 20) this.mind('crowded');
        if (!this.way.length || s.doing === 'watch') this.backOff(world, flat(player));
      } else if (s.doing !== 'watch' && this.quiet <= 0) { this.way = []; Object.assign(s, { doing: 'watch', left: 4 + world.random() * 4 }); this.quiet = 14; }
    }
  }

  /** Away from the player, to wherever is farthest within a few steps. */
  private backOff(world: Surroundings, player: Spot): void {
    const near = world.ways.spots[this.on].filter((spot) => { const d = apart(spot, this.spot); return d > 3 && d < 8; });
    let best: Spot | null = null, most = apart(player, this.spot);
    for (let i = 0; i < 14 && near.length; i++) {
      const spot = near[Math.floor(world.random() * near.length)]!, d = apart(spot, player);
      if (d > most && world.ways.straight(this.spot, spot)) { most = d; best = spot; }
    }
    if (best) this.go(world, best, 'walk');
  }

  private plead(world: Surroundings): void {
    // Out of the doorway first.
    if (this.letting > 0) return;
    const { life: s } = this, { player } = world;
    if (s.given || s.left <= 0 || !player || floorOf(flat(player)) !== this.on) {
      // They have seen that there was something to give.
      if (!s.given && s.left <= 0 && this.offer && player && apart(flat(player), this.spot) < 4) this.mind('refused');
      if (!s.given && this.saying === null && player && apart(flat(player), this.spot) < 4) this.say('sorry');
      if (s.given && s.left > 0) return;
      if (this.saying && s.given) return;
      s.asked = P.again;
      this.way = [];
      return this.decide(world);
    }
    const to = flat(player), far = apart(to, this.spot);
    if (far <= P.asks + 0.15) { this.way = []; return; }
    // Comes closer, but only as far as one stands to talk.
    if (far < P.asks + 0.7 && !this.way.length) return;
    const k = P.asks / far, goal: Spot = [to[0] + (this.spot[0] - to[0]) * k, to[1] + (this.spot[1] - to[1]) * k];
    if (this.way.length && apart(this.way.at(-1)!.at, goal) < 0.5) return;
    this.way = world.ways.straight(this.spot, goal) ? [{ at: goal }] : world.ways.find(this.spot, goal) ?? [];
  }

  private decide(world: Surroundings): void {
    const { life: s, traits } = this, { ways, random } = world, pick = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)]!;
    if (s.doing === 'walk') {
      // Arrived: something to do here.
      const rest = ways.rests.find(({ at }) => apart(at, this.spot) < 0.3);
      if (rest) { s.yaw = rest.yaw; Object.assign(s, { doing: 'sit', left: 40 + random() * 80 }); return; }
      Object.assign(s, quarterOf(this.on) === this.on ? { doing: 'stand', left: 4 + random() * 10 } : { doing: 'search', left: 14 + random() * 26 });
      return;
    }
    // Whoever has just asked stays a while, so that there is time to fetch it.
    if ((!this.needy || s.asked <= 0) && --s.errands < 0) {
      const exit = [...AREAS[quarterOf(this.on)].exits].sort((a, b) => apart(a, this.spot) - apart(b, this.spot))[Math.floor(random() * 2)]!;
      return this.go(world, exit, 'leave');
    }
    if (random() < 0.12 + traits.weak * 0.45 && ways.rests.length) {
      const near = ways.rests.filter(({ at }) => apart(at, this.spot) < 16 && !(world.player && apart(at, flat(world.player)) < 2));
      if (near.length) return this.go(world, pick(near).at, 'walk');
    }
    const floor: Floor = this.on === 'block' ? (random() < world.indoors * P.beyond.indoors ? 'laundry' : 'block') : this.on === 'laundry' ? 'block' : this.on === 'north' ? (random() < world.indoors * P.north.indoors ? 'tilia' : 'north') : this.on === 'tilia' ? (random() < P.north.stays ? 'tilia' : 'north') : this.on !== 'street' ? 'street' : random() < world.indoors ? pick(['grocery', 'grocery', 'pharmacy']) : 'street';
    this.go(world, pick(ways.spots[floor]), 'walk');
  }

  private go(world: Surroundings, goal: Spot, doing: Doing): void {
    this.way = world.ways.find(this.spot, goal) ?? [];
    Object.assign(this.life, { doing, goal, left: 0 });
    this.stuck = 0;
  }
  /** After loading: takes up the way again. */
  resume(world: Surroundings): void { const { goal, doing } = this.life; if (goal && (doing === 'walk' || doing === 'leave')) this.way = world.ways.find(this.spot, goal) ?? []; }

  /** How long the player has stood before them in a doorway, and how much longer they let them go first. */
  private facing = 0;
  private letting = 0;
  private move(seconds: number, world: Surroundings): void {
    const { life: s, traits, way } = this, next = way[0], { player } = world;
    let wanted = 0;
    this.letting -= seconds;
    const post = player && this.letting < 0 && Math.hypot(player[0] - s.at[0], player[2] - s.at[2]) < P.doorway.near && doorwayOf(this.spot);
    if (post && player) {
      // In a doorway nobody can step aside, whatever they stopped for. They go to the end away from the player, who passes first.
      if ((this.facing += seconds) > P.doorway.after) { const from: Spot = [player[0], player[2]]; this.facing = 0; this.letting = P.doorway.wait; way.unshift({ at: apart(post.outside, from) > apart(post.inside, from) ? post.outside : post.inside }); return; }
    } else this.facing = 0;
    if (this.letting > 0 && next?.gate) { this.speed *= Math.exp(-8 * seconds); return; }
    if (next) {
      const far = apart(next.at, this.spot), door = next.gate && world.door(next.gate.id);
      if (door && door.openness < 0.95 && far > 1) {
        // Opens the door and waits until it stands open.
        if (!door.open) door.use({ position: { x: s.at[0], y: s.at[1], z: s.at[2] }, nudge() {}, carry() {} });
        // Somebody holds it shut: then something else.
        if ((this.stuck += seconds) > 8) { this.stuck = 0; this.way = []; Object.assign(s, { doing: 'stand', left: 3 }); }
      } else {
        const aim = yawTo(s.at, [next.at[0], 0, next.at[1]]), off = Math.abs(Math.atan2(Math.sin(aim - s.yaw), Math.cos(aim - s.yaw)));
        s.yaw = turnTo(s.yaw, aim, seconds * 4);
        wanted = (P.walk[0] + (P.walk[1] - P.walk[0]) * traits.weak) * (off > 1 ? 0.15 : 1) * (this.sinceCough < 1.4 ? 0.35 : 1) * (way.length === 1 ? Math.min(1, 0.35 + far) : 1);
        this.speed += (wanted - this.speed) * (1 - Math.exp(-6 * seconds));
        const step = Math.min(far, this.speed * seconds);
        if (far > 1e-6) { const x = s.at[0] + ((next.at[0] - s.at[0]) / far) * step, z = s.at[2] + ((next.at[1] - s.at[2]) / far) * step; s.at = [x, world.floor([x, z], s.at[1]), z]; }
        this.walked += step;
        if (far - step < 0.05) {
          way.shift(); this.stuck = 0;
          // Shuts it behind them, unless somebody is in the way. The warm air stays in, and so does the rest.
          if (door?.open && next.gate && world.clear(next.gate, this)) door.use({ position: { x: s.at[0], y: s.at[1], z: s.at[2] }, nudge() {}, carry() {} });
        }
        if ((this.stride += step) > 0.62) { this.stride = 0; world.noise('stepStone', s.at, 0.32 + 0.2 * traits.weak); }
        // Held up by somebody for long: looks for another way.
        this.stuck += seconds;
        if (this.stuck > 12 + far * 3) { this.stuck = 0; this.way = s.goal ? world.ways.find(this.spot, s.goal) ?? [] : []; }
      }
    }
    if (!wanted) this.speed *= Math.exp(-8 * seconds);
    if (!next && player && (s.doing === 'ask' || s.doing === 'watch')) s.yaw = turnTo(s.yaw, yawTo(s.at, player), seconds * 3);
  }

  /** Makes room, as far as there is any. */
  shift(x: number, z: number, ways: Ways): void {
    const { at } = this.life;
    if (this.life.doing !== 'sit' && ways.free([at[0] + x, at[2] + z])) this.life.at = [at[0] + x, at[1], at[2] + z];
  }
}

const askFor = (wish: Wish): LineName => (wish === 'water' ? 'askWater' : wish === 'food' ? 'askFood' : 'askMedicine');
