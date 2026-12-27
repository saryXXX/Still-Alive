import { AGEING, CARRY, ITEMS, STAYS_COLD, type Climate, type ItemKind } from '../balance/items';
import type { Vec3 } from '../physics/Physics';
import { SaveError, type BelongingsState } from '../save/RunState';
import { Store, freshness, infoOf, roomOnStack, weightOf, type Spot, type Stack } from './Store';

/** An item lying somewhere outside any container. */
export interface Loose { readonly stack: Stack; readonly at: Vec3; readonly turn: number; }
export type Refusal = 'noRoom' | 'tooHeavy';
export type MealRefusal = 'needsOpener' | 'spoiled' | 'empty' | 'notFood';
/** Which place changed. `null` means values such as freshness changed everywhere. */
type Listener = (place: string | null) => void;

export const GROUND = 'ground';
export interface Meal { kind: ItemKind; drink: boolean; kcal: number; ml: number; }

/**
 * Every item in the world and where it is. Each stack is in exactly one place:
 * a store or the ground. Items only move through this class, so none is ever copied or lost.
 */
export class Belongings {
  readonly pockets = new Store('pockets', ...CARRY.pockets);
  pack: Store | null = null;
  readonly loose = new Map<number, Loose>();
  private readonly stores = new Map<string, Store>([[this.pockets.id, this.pockets]]);
  private readonly listeners = new Set<Listener>();
  private nextUid = 1;
  /** Hours since the power went out, or null while it is on. */
  private unpowered: number | null = null;
  /** How fast food goes bad in a room now: 1 at a normal temperature. */
  spoiling = 1;

  addStore(store: Store): Store {
    if (this.stores.has(store.id) || store.id === GROUND) throw new Error(`Two stores share the id ${store.id}`);
    this.stores.set(store.id, store);
    return store;
  }

  store(id: string): Store {
    const store = this.stores.get(id);
    if (!store) throw new Error(`No store called ${id}`);
    return store;
  }

  wearPack(): void {
    if (this.pack) return;
    this.pack = this.addStore(new Store('pack', ...CARRY.pack));
    this.tell('pack');
  }

  listen(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get carried(): Store[] { return this.pack ? [this.pack, this.pockets] : [this.pockets]; }
  get weight(): number { return this.carried.reduce((sum, store) => sum + store.weight, 0); }
  get overloaded(): boolean { return this.weight > CARRY.comfortable; }

  /** Share of normal walking speed at the current weight. */
  get pace(): number {
    const over = (this.weight - CARRY.comfortable) / (CARRY.most - CARRY.comfortable);
    return 1 - (1 - CARRY.slowest) * Math.min(1, Math.max(0, over));
  }

  isCarried(place: string): boolean { return this.carried.some((store) => store.id === place); }

  /** Where a stack is, or null when it no longer exists. */
  find(uid: number): { stack: Stack; place: string } | null {
    for (const store of this.stores.values()) {
      const stack = store.stacks.find((s) => s.uid === uid);
      if (stack) return { stack, place: store.id };
    }
    const loose = this.loose.get(uid);
    return loose ? { stack: loose.stack, place: GROUND } : null;
  }

  /** All stacks everywhere. */
  *all(): Generator<Stack> {
    for (const store of this.stores.values()) yield* store.stacks;
    for (const { stack } of this.loose.values()) yield stack;
  }

  /** Every container with what is in it. */
  *byPlace(): Generator<[string, readonly Stack[]]> { for (const { id, stacks } of this.stores.values()) yield [id, stacks]; }

  // ---------------------------------------------------------------- creating, only while the world is set up

  /** Puts a new item in a store. Returns false when it does not fit. */
  stock(place: string, kind: ItemKind, count = 1, age = 0, spot?: Spot): boolean {
    const store = this.store(place);
    const free = spot && store.isFree(kind, spot) ? spot : store.findFree(kind);
    if (!free) return false;
    store.stacks.push(this.create(kind, count, age, free));
    this.tell(place);
    return true;
  }

  lay(kind: ItemKind, at: Vec3, turn = 0, count = 1, age = 0): void {
    const stack = this.create(kind, count, age, { x: 0, y: 0, turned: false });
    this.loose.set(stack.uid, { stack, at, turn });
    this.tell(GROUND);
  }

  private create(kind: ItemKind, count: number, age: number, spot: Spot): Stack {
    const { portions, stack = 1, keeps } = ITEMS[kind];
    if (!Number.isInteger(count) || count < 1 || count > stack) throw new RangeError(`${count} x ${kind} is not a valid stack`);
    return { uid: this.nextUid++, kind, count, ...(portions && { left: portions }), ...(keeps && { age }), ...spot };
  }

  // ---------------------------------------------------------------- moving

  /** True when at least one of the stack could go there. */
  canPlace(uid: number, to: string, spot: Spot): boolean {
    const found = this.find(uid);
    if (!found || !this.stores.has(to)) return false;
    const { stack, place } = found;
    if (this.liftable(stack, place, to) < 1) return false;
    const store = this.store(to);
    const there = store.at(spot.x, spot.y);
    return store.isFree(stack.kind, spot, stack) || (!!there && roomOnStack(stack, there) > 0);
  }

  /**
   * Moves up to `count` to an exact spot, or onto a stack of the same kind there.
   * What does not fit stays where it was.
   */
  place(uid: number, to: string, spot: Spot, count = Infinity): number | Refusal {
    const found = this.find(uid);
    if (!found) return 'noRoom';
    const { stack, place } = found;
    const store = this.store(to);
    const wanted = Math.min(Math.floor(count), stack.count);
    const amount = Math.min(wanted, this.liftable(stack, place, to));
    if (wanted < 1) return 'noRoom';
    if (amount < 1) return 'tooHeavy';
    const there = store.at(spot.x, spot.y);
    const onto = there ? Math.min(amount, roomOnStack(stack, there)) : 0;
    if (there && onto > 0) {
      there.count += onto;
      this.reduce(stack, place, onto);
      this.tell(to);
      return onto;
    }
    const whole = amount === stack.count;
    // Part of a stack cannot overlap the part that stays behind.
    if (!store.isFree(stack.kind, spot, whole ? stack : undefined)) return 'noRoom';
    const { x, y, turned } = spot;
    if (whole) {
      this.detach(stack, place);
      Object.assign(stack, { x, y, turned });
      store.stacks.push(stack);
    } else {
      stack.count -= amount;
      store.stacks.push({ ...stack, uid: this.nextUid++, count: amount, x, y, turned });
    }
    this.tell(place);
    if (to !== place) this.tell(to);
    return amount;
  }

  /** Moves as many as possible to the first of these stores with room: onto started stacks first, then to free cells. */
  send(uid: number, to: readonly Store[], count = Infinity): number | Refusal {
    let moved = 0;
    let refusal: Refusal = 'noRoom';
    const step = (store: Store, spot: Spot): void => {
      const result = this.place(uid, store.id, spot, count - moved);
      if (typeof result === 'number') moved += result; else refusal = result;
    };
    for (const store of to) for (const other of [...store.stacks]) {
      const stack = this.find(uid)?.stack;
      if (!stack || moved >= count) return moved;
      if (roomOnStack(stack, other)) step(store, other);
    }
    for (const store of to) {
      const found = this.find(uid);
      if (!found || moved >= count) return moved;
      const spot = found.place === store.id && count === Infinity ? null : store.findFree(found.stack.kind);
      if (!spot) continue;
      const before = moved;
      step(store, spot);
      if (moved > before) return moved;
    }
    return moved || refusal;
  }

  /** Picks something up into the backpack, or the pockets. */
  take(uid: number): number | Refusal { return this.send(uid, this.carried); }

  /** Separates one item from its stack, in the same store. */
  split(uid: number): number | Refusal {
    const found = this.find(uid);
    if (!found || found.place === GROUND || found.stack.count < 2) return 'noRoom';
    const spot = this.store(found.place).findFree(found.stack.kind);
    return spot ? this.place(uid, found.place, spot, 1) : 'noRoom';
  }

  drop(uid: number, at: Vec3, turn: number): boolean {
    const found = this.find(uid);
    if (!found) return false;
    this.detach(found.stack, found.place);
    Object.assign(found.stack, { x: 0, y: 0, turned: false });
    this.loose.set(uid, { stack: found.stack, at, turn });
    this.tell(found.place);
    if (found.place !== GROUND) this.tell(GROUND);
    return true;
  }

  /** How many can be lifted before the player carries too much. Moving within what is carried is always possible. */
  private liftable(stack: Stack, from: string, to: string): number {
    if (!this.isCarried(to) || this.isCarried(from)) return stack.count;
    return Math.min(stack.count, Math.floor((CARRY.most - this.weight + 1e-9) / weightOf(stack, 1)));
  }

  /** True while somebody else takes things, which the player does not hear. */
  unheard = false;

  /** One of a stack is gone for good, because somebody else took it. */
  lose(uid: number): void {
    const found = this.find(uid);
    if (!found) return;
    this.unheard = true;
    this.reduce(found.stack, found.place, 1);
    this.unheard = false;
  }

  // ---------------------------------------------------------------- using

  /** Why this cannot be eaten or drunk now, or null when it can. */
  mealRefusal(uid: number): MealRefusal | null {
    const found = this.find(uid);
    if (!found) return 'notFood';
    const { stack, place } = found;
    const { food, drink, tin } = infoOf(stack);
    if (!food && !drink) return 'notFood';
    if (stack.left === 0) return 'empty';
    if (freshness(stack) === 'spoiled') return 'spoiled';
    const near = [...this.carried, ...(place === GROUND || this.isCarried(place) ? [] : [this.store(place)])];
    if (tin && !near.some((store) => store.stacks.some((s) => infoOf(s).opensTins))) return 'needsOpener';
    return null;
  }

  /** Eats or drinks one portion. */
  consume(uid: number): Meal | MealRefusal {
    const refusal = this.mealRefusal(uid);
    if (refusal) return refusal;
    const { stack, place } = this.find(uid)!;
    const info = infoOf(stack);
    const { kcal = 0, ml = 0 } = info.drink ?? info.food!;
    if (stack.left && (stack.left > 1 || info.empty !== undefined)) stack.left--;
    else this.reduce(stack, place, 1);
    this.tell(place);
    return { kind: stack.kind, drink: !!info.drink, kcal, ml };
  }

  /** Somebody else could eat or drink this now. */
  isGood(uid: number): boolean { const found = this.find(uid); return !!found && freshness(found.stack) !== 'spoiled'; }

  /** Gives it to somebody: a glass out of a bottle, otherwise one whole piece. */
  handOver(uid: number): void {
    const { stack, place } = this.find(uid)!;
    if (infoOf(stack).empty !== undefined && stack.left) stack.left--;
    else this.reduce(stack, place, 1);
    this.tell(place);
  }

  /** Fridges and freezers start to warm up. */
  cutPower(): void {
    this.unpowered ??= 0;
    this.tell(null);
  }

  get powered(): boolean { return this.unpowered === null; }

  /** How many hours this food stays good where it is now. `Infinity` when it never goes bad there, null when it is not food that could. */
  goodFor(uid: number): number | null {
    const found = this.find(uid);
    if (!found || !(infoOf(found.stack).food || infoOf(found.stack).drink?.kcal)) return null;
    const { stack, place } = found;
    const { keeps } = infoOf(stack);
    if (!keeps) return Infinity;
    const left = Math.max(0, keeps - (stack.age ?? 0));
    const climate = place === GROUND ? 'room' : this.store(place).climate;
    const { spoiling } = this, rate = climate === 'room' ? spoiling : AGEING[climate];
    if (this.unpowered === null) return left / rate;
    const cold = Math.max(0, STAYS_COLD[climate] - this.unpowered);
    return left <= cold * rate ? left / rate : cold + (left - cold * rate) / spoiling;
  }

  /** Fills carried bottles and canisters, as far as the player can carry the weight. Returns millilitres. */
  refill(): number {
    let ml = 0;
    for (const store of this.carried) for (const stack of store.stacks) {
      const { drink, portions = 0, empty, weight } = infoOf(stack);
      if (!drink || empty === undefined) continue;
      const each = (weight - empty) / portions;
      const add = Math.min(portions - stack.left!, Math.floor((CARRY.most - this.weight + 1e-9) / each));
      if (add < 1) continue;
      stack.left! += add;
      ml += add * drink.ml;
      this.tell(store.id);
    }
    return ml;
  }

  get canRefill(): boolean {
    return this.carried.some((store) => store.stacks.some((stack) => infoOf(stack).empty !== undefined && stack.left! < infoOf(stack).portions!));
  }

  /** Food ages everywhere, more slowly in the cold. */
  pass(hours: number): void {
    const grow = (stack: Stack, rate: number) => { if (stack.age !== undefined) stack.age += hours * rate; };
    const rate = (climate: Climate) => (climate === 'room' || (this.unpowered !== null && this.unpowered >= STAYS_COLD[climate]) ? this.spoiling : AGEING[climate]);
    for (const store of this.stores.values()) for (const stack of store.stacks) grow(stack, rate(store.climate));
    for (const { stack } of this.loose.values()) grow(stack, this.spoiling);
    if (this.unpowered !== null) this.unpowered += hours;
    this.tell(null);
  }

  // ---------------------------------------------------------------- saving

  save(): BelongingsState {
    return {
      nextUid: this.nextUid, unpowered: this.unpowered, pack: this.pack !== null,
      stores: Object.fromEntries([...this.stores.values()].filter((s) => s.stacks.length).map((s) => [s.id, s.stacks.map((one) => ({ ...one }))])),
      loose: [...this.loose.values()].map(({ stack, at, turn }) => ({ stack: { ...stack }, at, turn })),
    };
  }

  /** Fills an empty world from a save. Anything that does not fit the rules is refused as damaged. */
  restore({ nextUid, unpowered, pack, stores, loose }: BelongingsState): void {
    if (pack) this.wearPack();
    const seen = new Set<number>();
    const claim = ({ uid, kind }: Stack) => {
      if (seen.has(uid) || uid >= nextUid) throw new SaveError('damaged', `Item ${uid} (${kind}) is there twice`);
      seen.add(uid);
    };
    for (const [id, stacks] of Object.entries(stores)) {
      const store = this.stores.get(id);
      if (!store) throw new SaveError('damaged', `No place called ${id}`);
      for (const stack of stacks) {
        claim(stack);
        if (!store.isFree(stack.kind, stack)) throw new SaveError('damaged', `${stack.kind} does not fit in ${id}`);
        store.stacks.push({ ...stack });
      }
    }
    for (const { stack, at, turn } of loose) { claim(stack); this.loose.set(stack.uid, { stack: { ...stack }, at, turn }); }
    this.nextUid = nextUid;
    this.unpowered = unpowered;
    for (const id of [...this.stores.keys(), GROUND]) this.tell(id);
  }

  /** Everything carried goes into this store: the backpack's grid first, the pockets below it. The backpack comes off. */
  layDown(to: Store): void {
    const { pack, pockets } = this;
    const below = CARRY.pack[1];
    for (const [from, down] of [[pack, 0], [pockets, below]] as const) for (const stack of from?.stacks.splice(0) ?? []) to.stacks.push(Object.assign(stack, { y: stack.y + down }));
    if (pack) this.stores.delete(pack.id);
    this.pack = null;
    this.tell(null);
  }

  // ----------------------------------------------------------------

  private reduce(stack: Stack, place: string, amount: number): void {
    stack.count -= amount;
    if (stack.count <= 0) this.detach(stack, place);
    this.tell(place);
  }

  private detach(stack: Stack, place: string): void {
    if (place === GROUND) this.loose.delete(stack.uid);
    else {
      const { stacks } = this.store(place);
      stacks.splice(stacks.indexOf(stack), 1);
    }
  }

  private tell(place: string | null): void { for (const listener of [...this.listeners]) listener(place); }
}
