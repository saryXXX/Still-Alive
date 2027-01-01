import type { Source } from '../core/Contagion';
import { PEOPLE as P } from '../balance/people';
import { CARDS, ITEMS, type ItemKind } from '../balance/items';
import { TRUST, type TrustReason } from '../balance/trust';
import type { Run } from '../core/Run';
import { seeded } from '../core/random';
import { LAYER, type Vec3 } from '../physics/Physics';
import type { Alert, Openable } from '../world/apartment/interactables';
import { APARTMENT_ORIGIN as O } from '../world/apartment/Apartment';
import { Person, traitsOf, type LineName, type PersonState, type Surroundings, type Traits, type Wish } from './Person';
import { AREAS, QUARTERS, Ways, floorOf, quarterOf, type Quarter, type Spot } from './Ways';

/** Somebody the player has met: what they think of the player, when that last changed in clock minutes, and the day of their last present. */
export interface Acquaintance { id: number; trust: number; met: number; gift: number; }
export interface PeopleState { next: number; dice: number; until: number; here: PersonState[]; known: Acquaintance[]; /** What the street says about the player. */ standing: number; }

/** What people share with somebody they trust. Little things that help. */
const PRESENTS: readonly ItemKind[] = ['beans', 'bandage', 'water', 'batteries', 'apricots', 'candle', 'sardines', 'soap', 'jerky', 'mask'];

/** Items that help with each wish, the most fitting first. */
const HELPS: Record<Wish, readonly ItemKind[]> = {
  water: ['water', 'jug', 'canister'], medicine: ['painkillers'],
  food: ['pear', 'apple', 'orange', 'tomato', 'pepper', 'carrot', 'sardines', 'bread', 'crackers', 'beans', 'tomatoes', 'jerky', 'chocolate', 'apricots', 'cereal', 'cheese', 'jam'],
};

/** The same streets for every run, so they are explored once. */
const explored: Partial<Record<Quarter, Ways>> = {};
/** Everybody who is in the district now. They come and go at its ends, never where the player sees it. */
export class People {
  readonly all: Person[] = [];
  private next = 0;
  private dice: number;
  /** Clock minutes until the next one may come. */
  private until = 0;
  /** The same behind the barriers. */
  private readonly untilThere = { block: 0, north: 0 };
  private seen = -1;
  private readonly bodies = new Map<Person, ReturnType<Run['physics']['addMovingBody']>>();
  private rest = 0;

  private readonly known = new Map<number, Acquaintance>();
  standing = 0;

  constructor(private readonly run: Run) {
    this.dice = (run.seed ^ 0x6a09e667) >>> 0;
    run.bus.on('broken', ({ at, how }) => this.overhear(at, how));
    run.bus.on('player:cough', () => {
      const player = this.down;
      if (!player || run.belongings.wears('face')) return;
      for (const one of this.all) if (one.on === floorOf([player[0], player[2]]) && Math.hypot(one.life.at[0] - player[0], one.life.at[2] - player[2]) < TRUST.near.coughed) one.mind('coughed');
    });
  }

  /** Whoever hears it or sees it remembers. */
  private overhear(at: Vec3, how: Alert): void {
    const [sure, far] = TRUST.notices[how];
    if (this.down) for (const one of this.all) {
      const [x, y, z] = one.life.at, away = Math.hypot(x - at[0], z - at[2]);
      if (away < sure || (away < far && this.run.physics.isOpen([x, y + 1.55, z], this.run.eye))) one.mind('broke');
    }
  }

  /** What somebody thinks of the player: from what happened between them, or else from what the street says. */
  trustOf(id: number): number { return this.known.get(id)?.trust ?? this.standing; }

  /** Something happened between them. Others hear about it. */
  private judge(person: Person, why: TrustReason): void {
    const { values } = this.run.difficulty, base = TRUST.changes[why], change = base * (base > 0 ? values.trustGain : values.trustLoss), { id } = person.life;
    const before = this.trustOf(id), trust = Math.min(100, Math.max(-100, before + change)), met = Math.floor(this.run.clock.totalMinutes);
    this.known.set(id, { gift: -1, ...this.known.get(id), id, trust, met });
    // Whoever was met longest ago is forgotten first.
    if (this.known.size > TRUST.remembers) this.known.delete([...this.known.values()].sort((a, b) => a.met - b.met)[0]!.id);
    this.standing = Math.min(TRUST.mostTalk, Math.max(-TRUST.mostTalk, this.standing + change * TRUST.talk));
    person.trust = trust; person.sinceChange = 0;
    for (const one of this.all) one.trust = this.trustOf(one.life.id);
    this.run.bus.emit('person:trust', { person, change: trust - before, why });
  }

  /** Something small out of their own bag, once in a while. */
  private present(person: Person): ItemKind | null {
    const { belongings, clock } = this.run, known = this.known.get(person.life.id);
    if (!known || (known.gift >= 0 && clock.day - known.gift < TRUST.giftDays)) return null;
    // Now and then a recipe that the player has not seen yet.
    const { cookbook } = this.run, cards = CARDS.filter((card) => !cookbook.knows(ITEMS[card].teaches!) && !belongings.within([]).some((stack) => stack.kind === card));
    const from = cards.length && this.random() < TRUST.sharesRecipe ? cards : PRESENTS, kind = from[Math.floor(this.random() * from.length)]!;
    if (belongings.weight + ITEMS[kind].weight > belongings.most) return null;
    const bag = belongings.bags.find((store) => store.findFree(kind));
    if (!bag || !belongings.stock(bag.id, kind)) return null;
    known.gift = clock.day;
    return kind;
  }

  /** Nobody knows whoever comes next. */
  forget(): void { this.known.clear(); this.standing = 0; for (const one of this.all) one.trust = 0; }

  private readonly random = (): number => { this.dice = (this.dice + 0x6d2b79f5) >>> 0; return seeded(this.dice)(); };

  waysIn(quarter: Quarter): Ways { return explored[quarter] ??= new Ways(this.run.physics, quarter); }
  get ways(): Ways { return this.waysIn('street'); }
  prepare(): void { for (const quarter of QUARTERS) this.waysIn(quarter); }
  /** Everybody who lives in one part. */
  private of(quarter: Quarter): Person[] { return this.all.filter((one) => quarterOf(one.on) === quarter); }

  /** How many should be about behind a barrier. By day hardly ever nobody. */
  wantedIn(quarter: Quarter): number {
    if (quarter === 'street') return this.wanted;
    const { most, share, least } = quarter === 'north' ? P.north : P.beyond, { wanted } = this; return Math.min(most, Math.max(wanted >= P.least ? least : 0, wanted * share));
  }

  /** How many should be about at this hour. */
  get wanted(): number {
    const { clock, contagion, sky, difficulty: { values } } = this.run, { hours } = clock;
    const day = hours < 5.5 || hours > 22.5 ? 0.15 : Math.min(1, 0.4 + 0.6 * Math.sin((Math.PI * (hours - 5.5)) / 17));
    const weather = 1 - 0.65 * Math.max(sky.storm, sky.snow * 0.7, sky.rain * 0.45);
    const least = day > 0.55 && weather > 0.6 ? P.least : 0;
    return Math.min(P.most, Math.max(least, P.busiest * values.infectedPeople * (0.45 + 0.55 * contagion.level(clock.totalMinutes)) * day * weather));
  }

  save(): PeopleState { return { next: this.next, dice: this.dice, until: this.until, here: this.all.map(({ life }) => ({ ...life })), known: [...this.known.values()].map((one) => ({ ...one })), standing: this.standing }; }
  restore(saved: PeopleState): void {
    Object.assign(this, { next: saved.next, dice: saved.dice, until: saved.until, standing: saved.standing });
    for (const one of saved.known) this.known.set(one.id, { ...one });
    for (const state of saved.here) this.add({ ...state });
    this.seen = this.run.clock.totalMinutes;
    for (const quarter of QUARTERS) { const here = this.of(quarter); if (here.length) { const world = this.surroundings(quarter); for (const one of here) one.resume(world); } }
  }

  private add(state: PersonState): Person {
    const { physics } = this.run, person = new Person(this.run.seed, state), body = physics.addMovingBody(state.at);
    person.give = (one) => this.hand(one);
    person.trust = this.trustOf(state.id);
    person.minds = (why) => this.judge(person, why);
    person.shares = () => this.present(person);
    physics.addBox([-0.24, 0, -0.24], [0.24, 1.72, 0.24], LAYER.touch, { thing: person }, body);
    this.bodies.set(person, body);
    this.all.push(person);
    this.place(person);
    return person;
  }
  private remove(person: Person): void {
    this.all.splice(this.all.indexOf(person), 1);
    this.run.physics.world.removeRigidBody(this.bodies.get(person)!);
    this.bodies.delete(person);
  }
  private place(person: Person): void {
    const [x, y, z] = person.life.at;
    this.bodies.get(person)!.setTranslation({ x, y, z }, true);
    person.at = [x - O[0], y - O[1] + 1.3, z - O[2]];
  }

  /** Number of whoever comes next. Now and then the ones in between stay away, so that there is somebody who needs medicine. */
  private nextId(quarter: Quarter): number {
    // Somebody the player knows comes by again.
    const now = this.run.clock.totalMinutes, back = [...this.known.values()].filter(({ id, met }) => now - met > TRUST.needsAgain * 60 && !this.all.some(({ life }) => life.id === id));
    if (back.length && this.random() < TRUST.returns) return back[Math.floor(this.random() * back.length)]!.id;
    const { seed } = this.run, sick = ({ mood, wish }: Traits) => mood === 'asks' && wish === 'medicine';
    if (!this.of(quarter).some((one) => one.needy && sick(one.traits)) && (this.next === 0 || this.random() < P.sick)) while (!sick(traitsOf(seed, this.next))) this.next++;
    return this.next++;
  }

  private newcomer(spot: Spot): Person {
    const id = this.nextId(quarterOf(floorOf(spot))), at: Vec3 = [spot[0], this.floor(spot, 0.2), spot[1]];
    const person = this.add({ id, at, yaw: this.random() * 6.28, doing: 'stand', left: 0, goal: null, errands: 0, given: false, asked: 0, cough: 3 + this.random() * 20 });
    person.life.errands = person.traits.errands;
    return person;
  }

  private floor([x, z]: Spot, near: number): number { return this.run.physics.floorBelow([x, near + 0.7, z], 1.6) ?? near; }

  /** The player is on the same ground: in the street or in a shop. */
  private get down(): Vec3 | null {
    const { x, y, z } = this.run.player.position;
    return y < 3 && this.run.here !== 'stairs' && this.run.here !== 'stairs17' && this.run.here !== 'stairs4' ? [x, y, z] : null;
  }

  private watched(at: Vec3): boolean {
    const { eye, here, physics } = this.run;
    if (here === 'stairs' || here === 'hall' || here === 'bathroom') return false;
    const far = Math.hypot(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]);
    return far < P.unseen && physics.isOpen(eye, [at[0], at[1] + 1.3, at[2]]);
  }

  private surroundings(quarter: Quarter): Surroundings {
    const { run } = this, { sky, clock } = run, dark = Math.min(1, Math.max(0, Math.abs(clock.hours - 13) - 6.5));
    const fog = sky.name === 'fog' ? 1 : 0;
    return {
      ways: this.waysIn(quarter), player: this.down, armed: !!run.belongings.inHand && !!ITEMS[run.belongings.inHand.kind].weapon, random: this.random, sees: (from, to) => run.physics.isOpen(from, to),
      sight: (P.sees + (P.night - P.sees) * dark) * (1 - fog) + P.fog * fog,
      door: (id) => run.district.thing(id) as Openable | undefined,
      clear: ({ outside, inside }, who) => {
        const x = (outside[0] + inside[0]) / 2, z = (outside[1] + inside[1]) / 2, down = this.down;
        return !this.all.some(({ life: { at } }) => at !== who.life.at && Math.hypot(at[0] - x, at[2] - z) < 2) && !(down && Math.hypot(down[0] - x, down[2] - z) < 2.4);
      }, floor: (at, near) => this.floor(at, near),
      indoors: P.indoors[0] + (P.indoors[1] - P.indoors[0]) * Math.max(sky.rain, sky.snow, sky.storm),
      watched: (at) => this.watched(at),
      noise: (name, at, gain) => {
        // Nine floors up, or behind the door of the house, nobody hears them.
        if (!this.down) return;
        const place: Vec3 = [at[0] - O[0], at[1] - O[1] + (name === 'cough' ? 1.5 : 0.1), at[2] - O[2]];
        run.bus.emit('sound', { name, at: place, gain });
        if (name === 'cough') run.bus.emit('person:cough', { at: place });
      },
      hint: () => this.hint(quarter),
    };
  }

  /** Something true about what is left. */
  private hint(quarter: Quarter): LineName {
    const left = { grocery: 0, pharmacy: 0, car: 0 };
    for (const [id, stacks] of this.run.belongings.byPlace()) {
      // Nobody in the street knows what is behind the barrier.
      const kind = id.split('-')[0] as keyof typeof left;
      if (quarter === 'north' && id.startsWith('tilia-')) left.grocery += stacks.length;
      if (kind in left && (!id.includes('-w-') || quarter === 'block') && (!id.includes('-n-') || quarter === 'north')) left[kind] += stacks.length;
    }
    const best = (Object.entries(left) as [keyof typeof left, number][]).sort((a, b) => b[1] - a[1])[0]!;
    return best[1] < 2 ? 'hintNone' : best[0] === 'grocery' ? 'hintMarket' : best[0] === 'pharmacy' ? 'hintPharmacy' : 'hintCars';
  }

  /** What the player carries that would help with this, or null. */
  private offerFor(wish: Wish): number | null {
    const { belongings } = this.run;
    for (const kind of HELPS[wish]) for (const store of belongings.along) for (const stack of store.stacks) if (stack.kind === kind && stack.left !== 0 && belongings.isGood(stack.uid)) return stack.uid;
    return null;
  }
  private hand(person: Person): boolean {
    const uid = this.offerFor(person.traits.wish);
    if (uid === null) return false;
    this.run.belongings.handOver(uid);
    this.judge(person, person.traits.wish === 'medicine' ? 'healed' : 'helped');
    return true;
  }

  update(seconds: number): void {
    const { clock } = this.run, now = clock.totalMinutes;
    // Hours have passed at once: others are about now.
    if (this.seen < 0 || now - this.seen > 45) this.scatter();
    this.seen = now;
    const near = this.down !== null;
    // From far away a few looks each second are enough.
    this.rest += seconds;
    if (!near && this.rest < 0.1) return;
    const step = this.rest;
    this.rest = 0;
    this.comeAndGo(now);
    if (!this.all.length) return;
    for (const quarter of QUARTERS) {
      const here = this.of(quarter);
      if (!here.length) continue;
      const world = this.surroundings(quarter);
      for (const person of here) {
        person.live(step, world);
        person.offer = person.needy && this.offerFor(person.traits.wish) !== null ? 'water' : null;
      }
      this.keepApart(here, world);
    }
    this.breathe(step);
    for (const person of this.all) this.place(person);
  }

  /** A fresh set of people, spread over the district. */
  private scatter(): void {
    for (const person of [...this.all]) this.remove(person);
    this.until = this.untilThere.block = this.untilThere.north = 0;
    for (const quarter of QUARTERS) this.spread(quarter);
  }
  private spread(quarter: Quarter): void {
    const { spots } = this.waysIn(quarter), n = Math.floor(this.wantedIn(quarter) + this.random());
    for (let i = 0; i < n; i++) for (let tries = 0; tries < 20; tries++) {
      const from = quarter === 'north' ? (this.random() < 0.6 ? spots.north : spots.tilia) : quarter === 'block' ? (this.random() < 0.8 ? spots.block : spots.laundry) : this.random() < 0.75 ? spots.street : this.random() < 0.6 ? spots.grocery : spots.pharmacy, spot = from[Math.floor(this.random() * from.length)]!;
      const { x, z } = this.run.player.position;
      if (this.watched([spot[0], 0.2, spot[1]]) || (this.down && Math.hypot(x - spot[0], z - spot[1]) < 10)) continue;
      this.newcomer(spot);
      break;
    }
  }

  private comeAndGo(now: number): void {
    for (const person of [...this.all]) if (person.life.doing === 'leave' && !person.way.length && !person.speaking) {
      if (!this.watched(person.life.at)) this.remove(person); else { person.life.doing = 'stand'; person.life.left = 6; person.life.errands = 1; }
    }
    if (now >= this.until && this.of('street').length < Math.round(this.wanted)) { this.until = now + 8 + this.random() * 30; this.come('street'); }
    for (const quarter of ['block', 'north'] as const) if (now >= this.untilThere[quarter] && this.of(quarter).length < Math.round(this.wantedIn(quarter))) { this.untilThere[quarter] = now + 10 + this.random() * 40; this.come(quarter); }
  }
  private come(quarter: Quarter): void {
    const { exits, from } = AREAS[quarter], exit = exits[Math.floor(this.random() * exits.length)]!, spot = this.waysIn(quarter).find(from, exit)?.at(-1)?.at;
    if (spot && !this.watched([spot[0], 0.2, spot[1]])) this.newcomer(spot);
  }

  private keepApart(all: readonly Person[], { ways }: Surroundings): void {
    const { run } = this;
    for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length; k++) {
      const a = all[i]!, b = all[k]!, x = a.life.at[0] - b.life.at[0], z = a.life.at[2] - b.life.at[2], far = Math.hypot(x, z) || 0.01;
      if (far > 0.65) continue;
      const push = ((0.65 - far) / far) * 0.1;
      a.shift(x * push, z * push, ways); b.shift(-x * push, -z * push, ways);
    }
    const player = this.down;
    if (!player) return;
    for (const person of all) {
      const { at } = person.life, x = player[0] - at[0], z = player[2] - at[2], far = Math.hypot(x, z) || 0.01;
      if (far > 0.5 || Math.abs(player[1] - at[1]) > 1.6) continue;
      const push = (0.5 - far) / far;
      // Both make room, so nobody can be locked in.
      person.shift(-x * push * 0.35, -z * push * 0.35, ways);
      run.player.nudge(x * push * 0.4, z * push * 0.4);
    }
  }

  /** The ill leave some of it in the air of a room. */
  private breathe(seconds: number): void {
    const hours = (seconds * this.run.clock.minutesPerSecond) / 60;
    for (const { traits, on, sinceCough } of this.all) if (traits.ill && on !== 'north' && quarterOf(on) !== on) {
      this.run.contagion.breatheOut(on, traits.ill * (P.leaves.perHour * hours + (sinceCough < seconds ? P.leaves.cough : 0)));
    }
  }

  /** Where it comes from right now, near the player, in apartment coordinates. */
  get sources(): Source[] {
    const player = this.down;
    // A wall stands between the store or the workshop and everybody else.
    if (!player || this.run.here === 'depot' || this.run.here === 'garage') return [];
    const floor = floorOf([player[0], player[2]]);
    return this.all.filter((one) => one.traits.ill && one.on === floor).map(({ traits, sinceCough, life: { at } }) => ({
      at: [at[0] - O[0], player[1] - O[1], at[2] - O[2]], strength: traits.ill * P.close * (sinceCough < P.coughing.seconds ? P.coughing.times : 1),
    }));
  }

  /** Whoever speaks closest to the player, for sound and captions. */
  get speaker(): Person | null {
    const player = this.down;
    if (!player) return null;
    let best: Person | null = null, least = 12;
    for (const one of this.all) { const far = Math.hypot(one.life.at[0] - player[0], one.life.at[2] - player[2]); if (one.speaking && far < least) { least = far; best = one; } }
    return best;
  }
}
