import { FIRE, GLASS, ONE_POT } from '../balance/cooking';
import { AGEING, CARRY, ITEMS, holdsMeal, isVessel, STAYS_COLD, WEAR_SLOTS, type Climate, type ItemKind, type WearSlot } from '../balance/items';
import type { Vec3 } from '../physics/Physics';
import { SaveError, type BelongingsState } from '../save/RunState';
import { type Dish, dishState, isHot, keepsOf, portionOf, Slots, Store, freshness, unitsIn, infoOf, isOpened, portionsIn, roomOnStack, sizeOf, under, weightOf, type Spot, type Stack } from './Store';

/** An item lying somewhere outside any container. */
export interface Loose { readonly stack: Stack; readonly at: Vec3; readonly turn: number; }
export type Refusal = 'noRoom' | 'tooHeavy' | 'wrongPlace' | 'notEmpty' | 'fullBag';
/** Why something did not catch fire. */
export type FlameRefusal = Refusal | 'noMatches' | 'blownOut';
export type MealRefusal = 'needsOpener' | 'spoiled' | 'empty' | 'notFood' | 'raw' | 'notCooked' | 'ruined';
/** Which place changed. `null` means values such as freshness changed everywhere. */
type Listener = (place: string | null) => void;

export const GROUND = 'ground';
/** What is worn there: `wear-head`, `wear-back` and so on. */
export const wearing = (slot: WearSlot): string => `wear-${slot}`;
/** The room that a bag or a vest brings while it is worn there. */
const BAGS: Partial<Record<WearSlot, string>> = { back: 'pack', shoulder: 'satchel', waist: 'pouch', vest: 'vest' };
const slotOf = (place: string): WearSlot | null => (place.startsWith('wear-') ? (place.slice(5) as WearSlot) : null);
/** What lies in a bag that nobody wears. It goes wherever the bag goes. */
export const inside = (bag: number): string => `in-${bag}`;
/** Which bag this place is in, or null. */
export const bagOf = (place: string): number | null => (place.startsWith('in-') ? Number(place.slice(3)) : null);
/** Columns of what lies beside somebody who died. */
export const BODY = { width: 9, rows: 60, least: 9 } as const;
export interface Meal { kind: ItemKind; drink: boolean; kcal: number; ml: number; /** Water that was not safe. */ cloudy?: boolean; /** Straight from the heat. */ hot?: boolean; }

/**
 * Every item in the world and where it is. Each stack is in exactly one place:
 * a store or the ground. Items only move through this class, so none is ever copied or lost.
 */
export class Belongings {
  readonly pockets = new Store('pockets', ...CARRY.pockets);
  /** One thing for each part of the body. */
  readonly worn = Object.fromEntries(WEAR_SLOTS.map((slot) => [slot, new Slots(wearing(slot), 1, (kind) => ITEMS[kind].worn === slot)])) as Record<WearSlot, Slots>;
  /** Tools within reach of the hand, one to a place. */
  readonly belt = new Slots('belt', CARRY.belt, (kind) => !!ITEMS[kind].tool);
  /** Place on the belt whose tool is in the hand. */
  private held: number | null = null;
  readonly loose = new Map<number, Loose>();
  private readonly stores = new Map<string, Store>([this.pockets, this.belt, ...Object.values(this.worn)].map((store) => [store.id, store]));
  private readonly listeners = new Set<Listener>();
  /** Whose things are in the pack, the satchel, the vest and the pouch now. */
  private readonly packed = new Map<WearSlot, Stack>();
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
    const bag = bagOf(id), store = this.stores.get(id) ?? (bag === null ? null : this.unpack(bag));
    if (!store) throw new Error(`No store called ${id}`);
    return store;
  }

  /** The room in a bag that nobody wears, made when it is first needed. */
  private unpack(bag: number, stack = this.find(bag)?.stack): Store | null {
    const known = this.stores.get(inside(bag)), { holds, heats } = stack ? infoOf(stack) : {};
    // On a small stove or a fire stands a pot, and nothing else.
    if (heats) return known ?? this.addStore(new Store(inside(bag), ...ONE_POT, { accepts: isVessel }));
    return known ?? (holds ? this.addStore(new Store(inside(bag), ...holds)) : null);
  }

  /** What is in a bag that nobody wears. */
  contents(bag: number): readonly Stack[] { return this.stores.get(inside(bag))?.stacks ?? []; }
  /** Kilograms with everything in it. */
  heft(stack: Stack, count = stack.count): number { return weightOf(stack, count) + this.contents(stack.uid).reduce((sum, one) => sum + weightOf(one), 0); }
  /** Whether a bag could be opened: nobody wears it, and it is in no other bag. */
  opens(uid: number): boolean { const found = this.find(uid); return !!found && !!infoOf(found.stack).holds && !slotOf(found.place) && bagOf(found.place) === null && found.place !== GROUND; }

  get pack(): Store | null { return this.stores.get('pack') ?? null; }

  /** The backpack from the hook in the hall. */
  wearPack(): void { if (!this.pack) this.stock(wearing('back'), 'backpack'); }

  /** What is worn there. */
  wears(slot: WearSlot): Stack | null { return this.worn[slot].stacks[0] ?? null; }

  /** Adds up what everything worn gives. */
  private sum(of: 'warm' | 'eases'): number { return WEAR_SLOTS.reduce((sum, slot) => sum + (this.info(slot)?.[of] ?? 0), 0); }
  /** What several layers let through together. */
  private through(of: 'dry' | 'filters' | 'grip'): number { return WEAR_SLOTS.reduce((share, slot) => share * (1 - (this.info(slot)?.[of] ?? 0)), 1); }
  private info(slot: WearSlot) { const stack = this.wears(slot); return stack && infoOf(stack); }
  /** Degrees warmer. */
  get warmth(): number { return this.sum('warm'); }
  /** Share of the rain, of the bad air and of the effort of climbing that is left. */
  get wetThrough(): number { return this.through('dry'); }
  get airThrough(): number { return this.through('filters'); }
  get climbing(): number { return this.through('grip'); }

  // ---------------------------------------------------------------- the belt and the hand

  /** The tool in the hand. */
  get inHand(): Stack | null { return this.held === null ? null : this.belt.at(this.held, 0) ?? null; }
  get heldPlace(): number | null { return this.inHand ? this.held : null; }

  /** Takes the tool from this place on the belt, or puts it back when it is in the hand already. An empty place empties the hand. */
  hold(place: number | null): Stack | null {
    this.held = place === null || place === this.heldPlace || !this.belt.at(place, 0) ? null : place;
    this.tell(this.belt.id);
    return this.inHand;
  }

  /** The next tool along the belt, with empty hands between the last and the first. */
  holdNext(step: 1 | -1): Stack | null {
    const places: (number | null)[] = [null, ...this.belt.stacks.map(({ x }) => x).sort((a, b) => a - b)];
    const now = places.indexOf(this.heldPlace), next = places[(now + step + places.length) % places.length]!;
    if (next !== this.heldPlace) this.hold(next);
    return this.inHand;
  }

  /** Minutes of light left in the torch in the hand. */
  get light(): number { const stack = this.inHand; return stack && infoOf(stack).shines ? stack.left ?? 0 : 0; }

  /** The torch burns. */
  burn(minutes: number): void {
    const stack = this.inHand;
    if (!stack || !this.light) return;
    stack.left = Math.max(0, stack.left! - minutes);
    if (stack.left === 0 || stack.left % 5 === 0) this.tell(this.belt.id);
  }

  /** A torch among what is carried that these batteries would help, the one in the hand first. */
  torchFor(uid: number): Stack | null {
    if (this.find(uid)?.stack.kind !== 'batteries') return null;
    const all = [this.inHand, ...this.along.flatMap((store) => store.stacks)].filter((stack) => !!stack && !!infoOf(stack).shines) as Stack[];
    return all.find((stack) => stack.left! < infoOf(stack).portions!) ?? null;
  }

  /** New batteries for the torch. */
  reload(uid: number): boolean {
    const torch = this.torchFor(uid), found = this.find(uid);
    if (!torch || !found) return false;
    torch.left = infoOf(torch).portions!;
    this.reduce(found.stack, found.place, 1);
    this.tell(null);
    return true;
  }

  // ---------------------------------------------------------------- open flames

  private readonly flames = new Set<Stack>();
  /** Everything that burns now. */
  get burning(): Stack[] { return [...this.flames]; }

  /** Matches that are carried. */
  get matches(): number { return this.along.flatMap(({ stacks }) => stacks).reduce((sum, stack) => sum + (stack.kind === 'matches' ? portionsIn(stack) : 0), 0); }

  /**
   * Lights a candle with one match. One that is packed away comes into the hand for it. Where the flame does not hold, the match is used up all the same.
   */
  kindle(uid: number, holds = true): Stack | FlameRefusal {
    const found = this.find(uid);
    if (!found || !(infoOf(found.stack).burns || (infoOf(found.stack).heats === 'fire' && found.stack.left))) return 'wrongPlace';
    if (found.stack.lit) return found.stack;
    if (!this.matches) return 'noMatches';
    let { stack } = found;
    if (found.place !== GROUND) {
      if (found.place !== this.belt.id) {
        const onBelt = this.belt.stacks.find(({ kind }) => kind === stack.kind);
        const result = onBelt ? 1 : this.send(uid, [this.belt], 1);
        if (typeof result !== 'number') return result;
        stack = this.belt.stacks.find(({ kind }) => kind === stack.kind)!;
      }
      this.held = stack.x;
      if (stack.lit) return stack;
    }
    this.strikeMatch();
    if (holds) { stack.lit = true; this.flames.add(stack); }
    this.tell(found.place === GROUND ? GROUND : null);
    return holds ? stack : 'blownOut';
  }

  /** The box that is open already comes first. */
  private strikeMatch(): void {
    const boxes = this.along.flatMap((store) => store.stacks.filter(({ kind }) => kind === 'matches').map((stack) => ({ stack, place: store.id })));
    const { stack, place } = boxes.find((box) => isOpened(box.stack)) ?? boxes[0]!;
    if (stack.left! > 1) stack.left!--;
    else { this.reduce(stack, place, 1); stack.left = infoOf(stack).portions!; }
  }

  // ---------------------------------------------------------------- small stoves and fires

  /** Lights a small stove where it stands. An empty cartridge is changed for a full one within reach. */
  ignite(uid: number, near: readonly string[] = []): boolean {
    const stack = this.loose.get(uid)?.stack;
    if (!stack || infoOf(stack).heats !== 'camp') return false;
    if (!stack.left) { if (!this.spend('gas', 1, near)) return false; stack.left = infoOf(stack).portions!; }
    stack.lit = true;
    this.flames.add(stack);
    this.tell(GROUND);
    return true;
  }
  /** A fire that has been laid and not lit yet. */
  layFire(at: Vec3, turn: number): number {
    this.lay('campfire', at, turn);
    const uid = this.nextUid - 1;
    this.loose.get(uid)!.stack.left = FIRE.boards * FIRE.perBoard;
    return uid;
  }
  /** One more board, as long as there is room for it. */
  feed(uid: number): boolean {
    const stack = this.loose.get(uid)?.stack;
    if (!stack || !this.canFeed(uid) || !this.spend('planks', 1, [])) return false;
    stack.left! += FIRE.perBoard;
    this.tell(GROUND);
    return true;
  }
  canFeed(uid: number): boolean {
    const stack = this.loose.get(uid)?.stack;
    return !!stack && infoOf(stack).heats === 'fire' && stack.left! + FIRE.perBoard <= infoOf(stack).portions! && this.amount('planks', []) > 0;
  }
  /** Takes a fire apart that is out. Boards that have not burned are left over. */
  clearFire(uid: number): boolean {
    const loose = this.loose.get(uid);
    if (!loose || infoOf(loose.stack).heats !== 'fire' || loose.stack.lit || this.contents(uid).length) return false;
    const boards = Math.floor(loose.stack.left! / FIRE.perBoard);
    this.reduce(loose.stack, GROUND, 1);
    if (boards) this.receive('planks', boards, () => ({ at: loose.at, turn: loose.turn }));
    return true;
  }

  snuff(uid: number): boolean {
    const stack = this.find(uid)?.stack;
    if (!stack?.lit) return false;
    this.putOut(stack);
    this.tell(null);
    return true;
  }

  private putOut(stack: Stack): void { delete stack.lit; this.flames.delete(stack); }

  /** Every flame burns down. Returns those of which nothing is left. */
  burnDown(minutes: number): Stack[] {
    const over: Stack[] = [];
    for (const stack of this.burning) {
      const { place } = this.find(stack.uid)!, portions = infoOf(stack).portions!, before = stack.left!;
      if (before > minutes) {
        stack.left = before - minutes;
        // Seen, and shown on the belt, in steps.
        if (infoOf(stack).heats ? Math.ceil(before / FIRE.perBoard) !== Math.ceil(stack.left / FIRE.perBoard) : Math.floor(before / 24) !== Math.floor(stack.left / 24)) this.tell(place);
        continue;
      }
      over.push(stack);
      this.putOut(stack);
      if (infoOf(stack).heats) { stack.left = 0; this.tell(place); continue; }
      stack.left = portions;
      this.reduce(stack, place, 1);
    }
    return over;
  }

  /** Puts down only one of what is in the hand, burning if it burns. */
  setDown(at: Vec3, turn: number): boolean {
    const stack = this.inHand;
    if (!stack) return false;
    if (stack.count === 1) return this.drop(stack.uid, at, turn);
    const one: Stack = { ...stack, uid: this.nextUid++, count: 1, x: 0, y: 0 }, { portions } = infoOf(stack);
    if (stack.lit) { this.putOut(stack); this.flames.add(one); }
    stack.count--;
    if (portions) stack.left = portions;
    this.loose.set(one.uid, { stack: one, at, turn });
    this.tell(this.belt.id);
    this.tell(GROUND);
    return true;
  }

  /** From where it stands into the hand, without putting it out. Null when the belt has no room. */
  pickUp(uid: number): Stack | null {
    const found = this.find(uid), spot = found && this.belt.findFree(found.stack.kind);
    if (!found || found.place !== GROUND || !spot || found.stack.dish || this.liftable(found.stack, GROUND, this.belt.id) < found.stack.count) return null;
    this.held = spot.x;
    this.detach(found.stack, GROUND);
    this.belt.stacks.push(Object.assign(found.stack, spot));
    this.tell(GROUND);
    this.tell(this.belt.id);
    return found.stack;
  }

  listen(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Everything with room for things, the largest first. */
  get bags(): Store[] { return [...['pack', 'satchel', 'vest', 'pouch'].flatMap((id) => this.stores.get(id) ?? []), this.pockets]; }
  /** Everything the player has with them. */
  get carried(): Store[] { return [...this.bags, this.belt, ...Object.values(this.worn)]; }
  /** The same, and what is in bags that are only carried along. */
  get along(): Store[] { return this.carried.flatMap((store) => [store, ...store.stacks.flatMap(({ uid }) => this.stores.get(inside(uid)) ?? [])]); }
  /** Kilograms that change nothing. */
  get comfortable(): number { return CARRY.comfortable + this.sum('eases'); }
  get most(): number { return CARRY.most + this.sum('eases'); }
  /** Kilograms on the shoulders and in the pockets. What is worn does not count, only what is in it. */
  get weight(): number { return this.along.reduce((sum, store) => sum + (slotOf(store.id) ? 0 : store.weight), 0); }
  get overloaded(): boolean { return this.weight > this.comfortable; }

  /** From 0 where weight begins to matter up to 1 with the most. */
  private get over(): number { return Math.min(1, Math.max(0, (this.weight - this.comfortable) / (this.most - this.comfortable))); }
  /** How heavy it looks: nothing up to the comfortable weight, then at once a little. */
  get burden(): number { return this.overloaded ? 0.35 + 0.65 * this.over : 0; }
  /** Share of normal walking speed at the current weight. */
  get pace(): number { return 1 - (1 - CARRY.slowest) * this.over; }
  /** How much breath running takes at the current weight. 1 is normal. */
  get effort(): number { const [first, last] = CARRY.breath; return this.overloaded ? first + (last - first) * this.over : 1; }

  isCarried(place: string): boolean {
    const bag = bagOf(place);
    return bag === null ? this.carried.some((store) => store.id === place) : this.carried.some(({ stacks }) => stacks.some(({ uid }) => uid === bag));
  }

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
    this.open(place);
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
    if (!found || !(this.stores.has(to) || (bagOf(to) !== null && this.unpack(bagOf(to)!)))) return false;
    const { stack, place } = found;
    if (this.barred(stack, to)) return false;
    if (place === to && slotOf(to)) return true;
    if (this.liftable(stack, place, to) < 1) return false;
    const store = this.store(to);
    const there = store.at(spot.x, spot.y);
    if (there && roomOnStack(stack, there) > 0) return true;
    if (store.isFree(stack.kind, spot, stack)) return !this.stuck(place, to);
    return this.exchange(stack, place, store, spot, false) === true;
  }

  /** Bags go into another bag only when they are empty, never into themselves, and only one deep. */
  private barred(stack: Stack, to: string): boolean {
    const bag = bagOf(to);
    if (bag === null) return false;
    const place = this.find(bag)?.place;
    return bag === stack.uid || !place || bagOf(place) !== null || this.isFull(stack);
  }
  /** Something is in it, whether it is worn or not. */
  private isFull({ uid, kind }: Stack): boolean {
    return !!this.ownRoom({ uid, kind })?.stacks.length || this.contents(uid).length > 0;
  }
  /** The room it gives while it is worn. */
  private ownRoom({ uid, kind }: Pick<Stack, 'uid' | 'kind'>): Store | undefined { const slot = ITEMS[kind].worn; return slot && this.packed.get(slot)?.uid === uid ? this.stores.get(BAGS[slot] ?? '') : undefined; }

  /** Why something worn cannot go there, or null. A bag takes along what is in it, but never goes into itself. */
  private stuck(from: string, to: string): Refusal | null {
    const slot = slotOf(from);
    if (!slot || to === from) return null;
    if (slot === 'belt') return this.belt.stacks.some(({ x }) => x >= CARRY.belt) ? 'notEmpty' : null;
    const bag = this.stores.get(BAGS[slot] ?? '');
    return bag && to === bag.id ? 'noRoom' : null;
  }

  /** The room of what is worn on this part of the body follows what is there now. */
  private open(place: string): void {
    const slot = slotOf(place);
    if (!slot) return;
    const info = this.info(slot);
    if (slot === 'belt') { this.belt.width = info?.belt ?? CARRY.belt; return; }
    const id = BAGS[slot];
    if (!id) return;
    const bag = this.stores.get(id), worn = this.wears(slot), now = worn?.uid, was = this.packed.get(slot), size = info?.holds;
    if (now === was?.uid && bag) return;
    // Into an empty bag that is large enough, everything moves over. Otherwise it stays in the bag it was in.
    const mine = bag?.stacks.splice(0) ?? [], theirs = now === undefined ? [] : this.stores.get(inside(now))?.stacks.splice(0) ?? [];
    const over = !!size && !theirs.length && this.fits(mine, size);
    if (!worn) this.packed.delete(slot); else this.packed.set(slot, worn);
    if (mine.length && !over && was) this.unpack(was.uid, was)!.stacks.push(...mine);
    if (now !== undefined) this.stores.delete(inside(now));
    if (!size) { this.stores.delete(id); return; }
    const [width, height] = size, store = bag ?? this.addStore(new Store(id, width, height));
    Object.assign(store, { width, height, shelfRows: height });
    store.stacks.push(...theirs, ...(over ? mine : []));
  }

  private fits(stacks: readonly Stack[], size: readonly [number, number]): boolean {
    const other = new Store('', ...size);
    return stacks.every((stack) => other.isFree(stack.kind, stack));
  }

  /** True when everything in the bag keeps its place in a bag of this size. */
  private keeps(slot: WearSlot, kind: ItemKind): boolean {
    if (slot === 'belt') return this.belt.stacks.every(({ x }) => x < (ITEMS[kind].belt ?? CARRY.belt));
    const bag = this.stores.get(BAGS[slot] ?? ''), size = ITEMS[kind].holds;
    if (!bag?.stacks.length) return true;
    return !!size && this.fits(bag.stacks, size);
  }

  /**
   * Two things change places. What lies there goes where the other came from, on its side if need be.
   * Without `really` it only says whether it would work.
   */
  private exchange(stack: Stack, place: string, store: Store, spot: Spot, really = true): true | Refusal {
    const [other, ...more] = under(store, stack.kind, spot);
    if (place === GROUND) return 'noRoom';
    const from = this.store(place);
    if (store.accepts && !store.accepts(stack.kind)) return 'wrongPlace';
    if (!other || other === stack || more.length) return 'noRoom';
    if (this.barred(stack, store.id) || this.barred(other, place)) return 'wrongPlace';
    const mine = this.isCarried(store.id), was = this.isCarried(place), into = mine ? store.id : place;
    const load = (one: Stack) => this.burdenOf(one, into) + (this.ownRoom(one)?.weight ?? 0);
    const heavier = mine === was ? 0 : (load(stack) - load(other)) * (mine ? 1 : -1);
    if (heavier > 0 && this.weight + heavier > this.most + 1e-9) return 'tooHeavy';
    for (const [at, comes, from] of [[store.id, stack, place], [place, other, store.id]] as const) {
      const slot = slotOf(at);
      if (!slot || place === store.id) continue;
      // Out of the bag that is worn, into its place: then what is in there has to move over.
      if (BAGS[slot] === from && this.contents(comes.uid).length) return 'noRoom';
      if ((slot === 'belt' || BAGS[slot] === from) && !this.keeps(slot, comes.kind)) return 'notEmpty';
    }
    // A smaller bag comes, and what lay in its place goes into it.
    const slot = slotOf(store.id), size = slot && BAGS[slot] === place ? ITEMS[stack.kind].holds : undefined, room = size && new Store('', ...size);
    const old = { x: stack.x, y: stack.y, turned: stack.turned }, there = { x: other.x, y: other.y, turned: other.turned };
    const pull = (list: Stack[], one: Stack) => { list.splice(list.indexOf(one), 1); };
    pull(from.stacks, stack); pull(store.stacks, other);
    let works = store.isFree(stack.kind, spot);
    if (works) {
      Object.assign(stack, { x: spot.x, y: spot.y, turned: store instanceof Slots ? false : spot.turned });
      store.stacks.push(stack);
      const back = [old.turned, !old.turned].map((turned) => ({ x: old.x, y: old.y, turned })).find((one) => from.isFree(other.kind, from instanceof Slots ? { ...one, turned: false } : one) && (!room || room.isFree(other.kind, one)));
      works = !!back;
      if (back) { Object.assign(other, back, from instanceof Slots && { turned: false }); from.stacks.push(other); }
      if (!back || !really) { pull(store.stacks, stack); if (back) pull(from.stacks, other); }
    }
    if (!works || !really) {
      Object.assign(stack, old); Object.assign(other, there);
      from.stacks.push(stack); store.stacks.push(other);
      return works || 'noRoom';
    }
    this.open(place); this.open(store.id);
    this.tell(place);
    if (store.id !== place) this.tell(store.id);
    return true;
  }

  /**
   * Moves up to `count` to an exact spot, or onto a stack of the same kind there.
   * What does not fit stays where it was.
   */
  place(uid: number, to: string, spot: Spot, count = Infinity): number | Refusal {
    const found = this.find(uid);
    if (!found) return 'noRoom';
    const { stack, place } = found;
    // A stove is not lifted with a pot on it.
    if (infoOf(stack).heats && this.contents(uid).length) return 'notEmpty';
    const store = this.store(to);
    // Nobody carries a meal on the belt.
    if (stack.dish && store instanceof Slots) return 'notEmpty';
    const wanted = Math.min(Math.floor(count), stack.count);
    const amount = Math.min(wanted, this.liftable(stack, place, to));
    if (wanted < 1) return 'noRoom';
    // It is worn there already.
    if (place === to && slotOf(to)) return stack.count;
    if (this.barred(stack, to)) return bagOf(to) === stack.uid ? 'noRoom' : 'fullBag';
    if (store.accepts && !store.accepts(stack.kind)) return 'wrongPlace';
    if (amount < 1 && !under(store, stack.kind, spot).size) return 'tooHeavy';
    const there = store.at(spot.x, spot.y);
    const onto = there ? Math.min(amount, roomOnStack(stack, there)) : 0;
    if (there && onto > 0) {
      there.count += onto;
      // The open one comes along with the last of them. A pile is as old as the oldest in it.
      if (onto === stack.count && isOpened(stack)) there.left = stack.left;
      if (stack.age !== undefined) there.age = Math.max(there.age ?? 0, stack.age);
      this.reduce(stack, place, onto);
      this.tell(to);
      return onto;
    }
    const whole = amount === stack.count;
    // Part of a stack cannot overlap the part that stays behind.
    if (!store.isFree(stack.kind, spot, whole ? stack : undefined)) {
      const swapped = wanted === stack.count ? this.exchange(stack, place, store, spot) : 'noRoom';
      return swapped === true ? stack.count : swapped;
    }
    const back = this.stuck(place, to);
    if (back) return back;
    const { x, y, turned } = spot;
    if (whole) {
      this.detach(stack, place);
      Object.assign(stack, { x, y, turned });
      store.stacks.push(stack);
      this.open(to);
    } else {
      stack.count -= amount;
      const { portions } = infoOf(stack);
      const { lit: _, ...part } = stack;
      store.stacks.push({ ...part, uid: this.nextUid++, count: amount, x, y, turned, ...(portions && { left: portions }) });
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
      if (store.accepts && !store.accepts(found.stack.kind)) refusal = 'wrongPlace';
      const spot = found.place === store.id && count === Infinity ? null : store.findFree(found.stack.kind);
      if (!spot) continue;
      const before = moved;
      step(store, spot);
      if (moved > before) return moved;
    }
    return moved || refusal;
  }

  /** Whether at least one of it would go into that bag. */
  contentsFit(uid: number, bag: number): boolean {
    const found = this.find(uid);
    if (!found || !this.opens(bag) || this.barred(found.stack, inside(bag)) || this.liftable(found.stack, found.place, inside(bag)) < 1) return false;
    const store = this.store(inside(bag));
    return !!store.findFree(found.stack.kind) || store.stacks.some((one) => roomOnStack(found.stack, one) > 0);
  }

  /** Puts something into a bag that nobody wears. */
  packInto(uid: number, bag: number, count = Infinity): number | Refusal { return this.opens(bag) ? this.send(uid, [this.store(inside(bag))], count) : 'wrongPlace'; }

  /** Picks something up into the backpack, another bag, or the pockets. */
  take(uid: number): number | Refusal { return this.send(uid, this.bags); }

  /** Takes everything out of a container that fits and can be carried. Heavy things last, so that they do not keep out the rest. */
  takeAll(from: string): { taken: number; left: number; refusal: Refusal | null } {
    let taken = 0, refusal: Refusal | null = null;
    const all = [...this.store(from).stacks].sort((a, b) => this.heft(a) - this.heft(b));
    for (const { uid, count } of all) {
      const result = this.take(uid);
      if (typeof result === 'number') { taken += result; if (result < count) refusal = 'tooHeavy'; } else refusal = result;
    }
    return { taken, left: this.store(from).stacks.length, refusal };
  }

  /** Puts something on, from wherever it is. What was worn there goes to where this came from, or into a bag. */
  wear(uid: number): number | Refusal {
    const found = this.find(uid), slot = found && infoOf(found.stack).worn;
    if (!found || !slot) return 'wrongPlace';
    const to = wearing(slot), spot = { x: 0, y: 0, turned: false };
    const direct = this.place(uid, to, spot);
    if (typeof direct === 'number' || !this.wears(slot) || direct === 'tooHeavy') return direct;
    // It does not fit where the new one was: into any bag, then once more.
    const old = this.wears(slot)!;
    if (this.stuck(to, '')) return 'notEmpty';
    const away = this.send(old.uid, this.bags.filter((bag) => bag.id !== BAGS[slot]));
    return typeof away === 'number' ? this.place(uid, to, spot) : away;
  }

  /** Takes off what is worn, or a tool off the belt. */
  takeOff(uid: number): number | Refusal {
    const found = this.find(uid);
    if (!found) return 'noRoom';
    const slot = slotOf(found.place), back = this.stuck(found.place, '');
    return back ?? this.send(uid, this.bags.filter((bag) => !slot || bag.id !== BAGS[slot]));
  }

  /** Hangs a tool on the first free place of the belt. */
  sling(uid: number): number | Refusal {
    const found = this.find(uid);
    if (!found || !infoOf(found.stack).tool) return 'wrongPlace';
    return found.place === this.belt.id ? 1 : this.send(uid, [this.belt]);
  }

  /** Separates one item from its stack, in the same store. */
  split(uid: number): number | Refusal {
    const found = this.find(uid);
    if (!found || found.place === GROUND || found.stack.count < 2) return 'noRoom';
    const spot = this.store(found.place).findFree(found.stack.kind);
    return spot ? this.place(uid, found.place, spot, 1) : 'noRoom';
  }

  drop(uid: number, at: Vec3, turn: number): boolean {
    const found = this.find(uid);
    if (!found || this.stuck(found.place, GROUND)) return false;
    this.detach(found.stack, found.place);
    Object.assign(found.stack, { x: 0, y: 0, turned: false });
    this.loose.set(uid, { stack: found.stack, at, turn });
    this.tell(found.place);
    if (found.place !== GROUND) this.tell(GROUND);
    return true;
  }

  /** Kilograms this adds in a place the player carries: on the body only what is in it. */
  private burdenOf(stack: Stack, to: string, count = stack.count): number { return this.heft(stack, count) - (slotOf(to) ? weightOf(stack, count) : 0); }

  /** How many can be lifted before the player carries too much. Moving within what is carried is always possible. */
  private liftable(stack: Stack, from: string, to: string): number {
    if (infoOf(stack).stands) return 0;
    if (!this.isCarried(to) || this.isCarried(from)) return stack.count;
    const each = this.burdenOf(stack, to, 1);
    return each > 0 ? Math.min(stack.count, Math.floor((this.most - this.weight + 1e-9) / each)) : stack.count;
  }

  // ---------------------------------------------------------------- making and repairing

  /** Everything within reach of the hands except the clothes on the body: what is carried, and what lies in these places. */
  within(near: readonly string[]): Stack[] { return this.reachable(near).flatMap(({ stacks }) => stacks); }
  private reachable(near: readonly string[]): Store[] { return [...this.along.filter(({ id }) => !slotOf(id)), ...near.map((id) => this.store(id))]; }

  /** How much of it could be used up. Bags and boxes count only when they are empty. */
  amount(kind: ItemKind, near: readonly string[]): number { return this.usable(kind, near).reduce((sum, { stack }) => sum + unitsIn(stack), 0); }
  private usable(kind: ItemKind, near: readonly string[]): { stack: Stack; place: string }[] {
    // Furniture is reached where it stands.
    const all = ITEMS[kind].stands ? [...this.loose.values()].filter(({ stack }) => near.includes(inside(stack.uid))).map(({ stack }) => ({ stack, place: GROUND }))
      : this.reachable(near).flatMap((store) => store.stacks.map((stack) => ({ stack, place: store.id })));
    return all.filter(({ stack }) => stack.kind === kind && !this.contents(stack.uid).length);
  }

  /** Uses up exactly this much: what has been begun first, and what is carried before what lies there. Nothing at all when there is too little. */
  spend(kind: ItemKind, amount: number, near: readonly string[]): boolean {
    if (this.amount(kind, near) < amount) return false;
    // Things that wear out are used up as they are, however worn.
    const all = this.usable(kind, near);
    all.sort((a, b) => (a.stack.left ?? 0) - (b.stack.left ?? 0));
    let left = amount;
    for (const { stack, place } of all) {
      if (!left) break;
      const { wears, portions: many = 1 } = infoOf(stack), portions = wears ? 1 : many, had = unitsIn(stack), take = Math.min(left, had), rest = had - take;
      left -= take;
      if (!rest) { this.reduce(stack, place, stack.count); continue; }
      stack.count = Math.ceil(rest / portions);
      if (portions > 1) stack.left = rest - (stack.count - 1) * portions;
      this.tell(place);
    }
    return true;
  }

  /** Takes uses out of a tool of this kind, the most worn one that still works. */
  wearDown(kind: ItemKind, uses: number, near: readonly string[] = [], not: number | null = null): void {
    const [tool] = this.within(near).filter((stack) => stack.kind === kind && infoOf(stack).wears && stack.uid !== not && stack.left! > 0).sort((a, b) => a.left! - b.left!);
    if (tool) this.wearOut(tool.uid, uses);
  }
  /** Returns true when this was its last use. */
  wearOut(uid: number, uses: number): boolean {
    const found = this.find(uid);
    if (!found || !infoOf(found.stack).wears || !found.stack.left) return false;
    found.stack.left = Math.max(0, found.stack.left - uses);
    this.tell(found.place);
    return found.stack.left === 0;
  }
  /** As good as new. */
  mend(uid: number): void {
    const found = this.find(uid);
    if (!found || !infoOf(found.stack).wears) return;
    found.stack.left = infoOf(found.stack).portions!;
    this.tell(found.place);
  }

  /** What was just made goes onto a pile, into a bag, or to the ground where there is no room or it is too heavy. */
  receive(kind: ItemKind, count: number, beside: (i: number) => { at: Vec3; turn: number }): void {
    for (let i = 0, piles = 0; i < count; i++) {
      const light = !ITEMS[kind].stands && this.weight + ITEMS[kind].weight <= this.most + 1e-9;
      const onto = light && this.bags.flatMap((store) => store.stacks.map((stack) => ({ stack, place: store.id }))).find(({ stack }) => stack.kind === kind && !isOpened(stack) && stack.count < (ITEMS[kind].stack ?? 1));
      if (onto) { onto.stack.count++; this.tell(onto.place); continue; }
      const store = light && this.bags.find((one) => one.findFree(kind));
      if (store) { store.stacks.push(this.create(kind, 1, 0, store.findFree(kind)!)); this.tell(store.id); continue; }
      const { at, turn } = beside(piles++);
      this.lay(kind, at, turn, Math.min(count - i, ITEMS[kind].stack ?? 1));
      i += Math.min(count - i, ITEMS[kind].stack ?? 1) - 1;
    }
  }

  /** What lay on a piece of furniture comes down to the floor when that is gone. */
  settle(uids: readonly number[], floor: number): void {
    for (const uid of uids) { const one = this.loose.get(uid); if (one) this.loose.set(uid, { ...one, at: [one.at[0], floor, one.at[2]] }); }
    if (uids.length) this.tell(GROUND);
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
    const { food, drink, tin, raw, cooks, boxes } = infoOf(stack);
    if (cooks || boxes || stack.dish) {
      const state = stack.dish && dishState(stack.dish);
      return !state ? 'empty' : state === 'raw' ? 'notCooked' : state === 'ruined' ? 'ruined' : freshness(stack) === 'spoiled' ? 'spoiled' : null;
    }
    if (!food && !drink) return 'notFood';
    if (raw) return 'raw';
    if (stack.left === 0) return 'empty';
    if (freshness(stack) === 'spoiled') return 'spoiled';
    const near = [...this.along, ...(place === GROUND || this.isCarried(place) ? [] : [this.store(place)])];
    if (tin && !near.some((store) => store.stacks.some((s) => infoOf(s).opensTins))) return 'needsOpener';
    return null;
  }

  /** Eats or drinks one portion. */
  consume(uid: number): Meal | MealRefusal {
    const refusal = this.mealRefusal(uid);
    if (refusal) return refusal;
    const { stack, place } = this.find(uid)!;
    const info = infoOf(stack);
    if (stack.dish) {
      const { dish } = stack, gives = portionOf(dish), hot = isHot(dish);
      if (--dish.left < 1) this.emptyPot(stack);
      this.tell(place);
      return { kind: stack.kind, drink: dish.id === 'water', ...gives, hot };
    }
    const { kcal = 0, ml = 0 } = info.drink ?? info.food!;
    if (stack.left && (stack.left > 1 || info.empty !== undefined)) stack.left--;
    else {
      this.reduce(stack, place, 1);
      // The next one of the pile is full.
      if (info.portions && stack.count > 0) stack.left = info.portions;
    }
    const { cloudy } = stack;
    this.rinse(stack);
    this.tell(place);
    return { kind: stack.kind, drink: !!info.drink, kcal, ml, ...(cloudy && { cloudy }) };
  }

  /** Nothing is left of the cloudy water in an empty bottle. */
  private rinse(stack: Stack): void { if (stack.left === 0) delete stack.cloudy; }

  // ---------------------------------------------------------------- cooking

  /** Every pot with something in it, wherever it is. */
  get dishes(): { stack: Stack & { dish: Dish }; place: string }[] {
    const found: { stack: Stack; place: string }[] = [];
    for (const store of this.stores.values()) for (const stack of store.stacks) if (stack.dish) found.push({ stack, place: store.id });
    for (const { stack } of this.loose.values()) if (stack.dish) found.push({ stack, place: GROUND });
    return found as { stack: Stack & { dish: Dish }; place: string }[];
  }
  /** Fills an empty pot or pan. */
  serve(uid: number, dish: Dish): void {
    const { stack, place } = this.find(uid)!;
    if (!holdsMeal(stack.kind) || stack.dish) throw new Error('Only an empty pot can be filled');
    stack.dish = dish;
    if (keepsOf(stack)) stack.age = 0;
    this.tell(place);
  }
  /** Puts portions of a finished meal into an empty food box within reach. Returns how many. */
  boxUp(uid: number, near: readonly string[]): number {
    const pot = this.find(uid), dish = pot?.stack.dish, box = this.within(near).find(({ kind, dish: inIt }) => ITEMS[kind].boxes && !inIt);
    if (!pot || !dish || !box || dish.id === 'water' || dishState(dish) === 'raw') return 0;
    const n = Math.min(dish.left, infoOf(box).boxes!);
    box.dish = { ...dish, left: n };
    if (pot.stack.age !== undefined) box.age = pot.stack.age;
    dish.left -= n;
    if (dish.left < 1) this.emptyPot(pot.stack);
    this.tell(pot.place);
    this.tell(this.find(box.uid)!.place);
    return n;
  }
  /** Pours away what is in a pot. */
  pourAway(uid: number): boolean {
    const found = this.find(uid);
    if (!found?.stack.dish) return false;
    this.emptyPot(found.stack);
    this.tell(found.place);
    return true;
  }
  private emptyPot(stack: Stack): void { delete stack.dish; delete stack.age; }
  /** Something about it looks different now, without having moved. */
  touch(place: string): void { this.tell(place); }

  /** Food of these kinds that is still good, what goes bad first at the front, and cloudy water before clean. */
  ingredients(kinds: readonly ItemKind[], near: readonly string[]): Stack[] {
    const old = (stack: Stack) => (stack.age ?? 0) / (keepsOf(stack) ?? Infinity);
    return this.within(near).filter((stack) => kinds.includes(stack.kind) && freshness(stack) !== 'spoiled').sort((a, b) => Number(!!b.cloudy) - Number(!!a.cloudy) || old(b) - old(a) || (a.left ?? 0) - (b.left ?? 0));
  }
  /** Takes portions out of one stack: the open one first. Bottles stay when they are empty. */
  useUp(uid: number, portions: number): void {
    const { stack, place } = this.find(uid)!, info = infoOf(stack);
    if (portions > portionsIn(stack)) throw new RangeError(`Not ${portions} portions of ${stack.kind}`);
    for (let i = 0; i < portions; i++) {
      if (stack.left && (stack.left > 1 || info.empty !== undefined)) { stack.left--; continue; }
      this.reduce(stack, place, 1);
      if (info.portions && stack.count > 0) stack.left = info.portions;
    }
    this.rinse(stack);
    this.tell(place);
  }
  /** Fills bottles that are carried with the boiled water in this pot. Returns millilitres. */
  bottle(uid: number): number {
    const pot = this.find(uid)?.stack, dish = pot?.dish;
    if (!pot || dish?.id !== 'water' || dishState(dish) === 'raw') return 0;
    const each = portionOf(dish).ml, glasses = Math.floor((dish.left * each) / GLASS + 1e-6);
    let given = 0;
    // Clean water is not poured onto cloudy water.
    for (const store of this.along) for (const stack of store.stacks) {
      const add = stack.cloudy ? 0 : Math.min(glasses - given, this.roomIn(stack));
      if (add < 1) continue;
      stack.left! += add;
      given += add;
      this.tell(store.id);
    }
    if (!given) return 0;
    dish.left = Math.floor(((glasses - given) * GLASS) / each + 1e-6);
    if (dish.left < 1) this.emptyPot(pot);
    this.tell(null);
    return given * GLASS;
  }

  /** Somebody else could eat or drink this now. */
  isGood(uid: number): boolean { const found = this.find(uid); return !!found && freshness(found.stack) !== 'spoiled'; }

  /** Gives it to somebody: a glass out of a bottle, otherwise one whole piece. */
  handOver(uid: number): void {
    const { stack, place } = this.find(uid)!;
    if (infoOf(stack).empty !== undefined && stack.left) stack.left--;
    else this.reduce(stack, place, 1);
    this.rinse(stack);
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
    if (!found || !(found.stack.dish || infoOf(found.stack).food || infoOf(found.stack).drink?.kcal)) return null;
    const { stack, place } = found;
    const keeps = keepsOf(stack);
    if (!keeps) return Infinity;
    const left = Math.max(0, keeps - (stack.age ?? 0));
    const climate = place === GROUND ? 'room' : this.store(place).climate;
    const { spoiling } = this, rate = climate === 'room' ? spoiling : AGEING[climate];
    if (this.unpowered === null) return left / rate;
    const cold = Math.max(0, STAYS_COLD[climate] - this.unpowered);
    return left <= cold * rate ? left / rate : cold + (left - cold * rate) / spoiling;
  }

  /** Fills carried bottles, jugs and canisters, or only one of them, as far as the player can carry the weight. Returns millilitres. A little cloudy water makes all of it cloudy. */
  refill(only?: number, most = Infinity, cloudy = false): number {
    let ml = 0;
    for (const store of this.along) for (const stack of store.stacks) {
      if (only !== undefined && stack.uid !== only) continue;
      const add = Math.min(most, this.roomIn(stack));
      if (add < 1) continue;
      stack.left! += add;
      if (cloudy) stack.cloudy = true;
      ml += add * infoOf(stack).drink!.ml;
      this.tell(store.id);
    }
    return ml;
  }

  /** Portions of water that still go into it, as long as it can be carried. */
  roomIn(stack: Stack): number {
    const { drink, portions = 0, empty, weight } = infoOf(stack);
    return drink && empty !== undefined ? Math.max(0, Math.min(portions - stack.left!, Math.floor(((this.most - this.weight + 1e-9) * portions) / (weight - empty)))) : 0;
  }

  get canRefill(): boolean {
    return this.along.some((store) => store.stacks.some((stack) => !!infoOf(stack).drink && infoOf(stack).empty !== undefined && stack.left! < infoOf(stack).portions!));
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
      nextUid: this.nextUid, unpowered: this.unpowered, held: this.heldPlace,
      stores: Object.fromEntries([...this.stores.values()].filter((s) => s.stacks.length).map((s) => [s.id, s.stacks.map((one) => ({ ...one }))])),
      loose: [...this.loose.values()].map(({ stack, at, turn }) => ({ stack: { ...stack }, at, turn })),
    };
  }

  /** Fills an empty world from a save. Anything that does not fit the rules is refused as damaged. */
  restore({ nextUid, unpowered, held, stores, loose }: BelongingsState): void {
    const seen = new Set<number>();
    const claim = ({ uid, kind }: Stack) => {
      if (seen.has(uid) || uid >= nextUid) throw new SaveError('damaged', `Item ${uid} (${kind}) is there twice`);
      seen.add(uid);
    };
    // What is worn first: it brings the bags with it.
    // What is in bags last, when every bag is there.
    const order = (id: string) => (id.startsWith('wear-') ? 0 : bagOf(id) === null ? 1 : 2);
    for (const { stack, at, turn } of loose) { claim(stack); this.loose.set(stack.uid, { stack: { ...stack }, at, turn }); }
    for (const [id, stacks] of Object.entries(stores).sort(([a], [b]) => order(a) - order(b))) {
      const bag = bagOf(id), holder = bag === null ? null : this.find(bag);
      if (bag !== null && (!holder || slotOf(holder.place) || bagOf(holder.place) !== null)) throw new SaveError('damaged', `No bag for ${id}`);
      const store = this.stores.get(id) ?? (bag === null ? null : this.unpack(bag));
      if (!store) throw new SaveError('damaged', `No place called ${id}`);
      for (const stack of stacks) {
        claim(stack);
        if (!store.isFree(stack.kind, stack)) throw new SaveError('damaged', `${stack.kind} does not fit in ${id}`);
        store.stacks.push({ ...stack });
      }
      this.open(id);
    }
    this.nextUid = nextUid;
    this.unpowered = unpowered;
    this.held = held;
    for (const stack of this.all()) if (stack.lit) this.flames.add(stack);
    for (const id of [...this.stores.keys(), GROUND]) this.tell(id);
  }

  /** Everything carried and worn goes into this store, the large things first. Its height follows. */
  layDown(to: Store): void {
    const all = this.carried.flatMap((store) => store.stacks.splice(0));
    for (const slot of WEAR_SLOTS) this.open(wearing(slot));
    this.held = null;
    const cells = ({ kind }: Stack) => ITEMS[kind].size[0] * ITEMS[kind].size[1];
    Object.assign(to, { width: BODY.width, height: BODY.rows, shelfRows: BODY.rows });
    for (const stack of all.sort((a, b) => cells(b) - cells(a))) to.stacks.push(Object.assign(stack, to.findFree(stack.kind)!));
    const used = Math.max(BODY.least, ...to.stacks.map((stack) => stack.y + sizeOf(stack.kind, stack.turned)[1]));
    Object.assign(to, { height: used, shelfRows: used });
    this.tell(null);
  }

  // ----------------------------------------------------------------

  private reduce(stack: Stack, place: string, amount: number): void {
    stack.count -= amount;
    if (stack.count <= 0) { this.detach(stack, place); this.stores.delete(inside(stack.uid)); }
    this.tell(place);
  }

  private detach(stack: Stack, place: string): void {
    if (place === GROUND) this.loose.delete(stack.uid);
    else {
      const { stacks } = this.store(place);
      stacks.splice(stacks.indexOf(stack), 1);
      this.open(place);
    }
  }

  private tell(place: string | null): void {
    // A flame goes out as soon as it is packed away.
    for (const stack of this.flames) if (stack !== this.inHand && this.loose.get(stack.uid)?.stack !== stack) this.putOut(stack);
    for (const listener of [...this.listeners]) listener(place); }
}
