import { TOOLS, WEAR } from '../balance/crafting';
import { COOKING, CUTTABLE, DISHES, GLASS, HEAT, HOB, PANTRY, glassesOf, recipeOf, type CookTool, type DishId, type HeatKind } from '../balance/cooking';
import { ITEMS, ITEM_KINDS, type ItemKind } from '../balance/items';
import { dishState, portionsIn, type Dish, type Stack } from '../inventory/Store';
import { bagOf, inside } from '../inventory/Belongings';
import type { Vec3 } from '../physics/Physics';
import type { Hob } from '../world/apartment/Hob';
import type { Run } from './Run';

/** What somebody has decided to cook: which dish, how much of it, and what goes in by choice. */
export interface Order { id: DishId; amount: 1 | 2; /** Portions of vegetables and the like, by stack. Empty when the oldest should go in. */ picks?: readonly number[]; }
/** `done` when the pot is on the heat, otherwise why it stopped. */
export type CookEnd = 'done' | 'missing';

/** Something to cook on. `id` is the place of the pot on it. `stack` is null for the stove at home. */
export interface Heat { id: string; kind: HeatKind; at: Vec3; turn: number; stack: Stack | null; }

/** One portion of something that could go in. */
export interface Unit { uid: number; kind: ItemKind; }
export interface CookLook {
  takes: { any: readonly ItemKind[]; need: number; /** More than that may go in. */ most: number; /** Everything there is, what goes bad first at the front. */ units: Unit[]; /** What goes in. */ chosen: Unit[] }[];
  water: { need: number; have: number; from: 'tap' | 'bottles' | 'milk' } | null;
  tools: { work: CookTool; kind: ItemKind | null }[];
  /** The pot or pan that is used, or why there is none. */
  pot: Stack | 'none' | 'full';
  /** Power, gas or a burning fire. */
  power: boolean;
  /** Minutes that the gas or the fire lasts, with every full cartridge within reach. Null for the stove at home. */
  fuel: number | null;
  gives: { portions: number; kcal: number; ml: number };
  heat: number;
  ready: boolean;
}

const WATER = ITEM_KINDS.filter((kind) => { const { drink, empty } = ITEMS[kind]; return drink && !drink.kcal && empty !== undefined; });
const OPENERS = ITEM_KINDS.filter((kind) => ITEMS[kind].opensTins);

/** Every stove and fire, and everything that is cooked on it. What goes into the pot is used up only at the moment it goes in. */
export class Kitchen {
  /** What the hands are busy with, and the minutes that they have been. */
  current: Order | null = null;
  spent = 0;
  /** The player stands beside the pot and lets time pass. */
  waiting = false;
  /** Minutes that pots have not been told about yet. */
  private unseen = 0;

  constructor(private readonly run: Run) {}

  get hob(): Hob { return this.run.thing(HOB) as Hob; }
  /** Which stove or fire the player is at. */
  place: string = HOB;
  /** Everything to cook on. */
  get heats(): Heat[] {
    const all: Heat[] = [{ id: HOB, kind: 'stove', at: this.hob.at, turn: 0, stack: null }];
    for (const { stack, at, turn } of this.run.belongings.loose.values()) { const kind = ITEMS[stack.kind].heats; if (kind) all.push({ id: inside(stack.uid), kind, at, turn, stack }); }
    return all;
  }
  heatOf(id: string | null | undefined): Heat | null {
    const bag = id ? bagOf(id) : null;
    if (id === HOB) return { id, kind: 'stove', at: this.hob.at, turn: 0, stack: null };
    const loose = bag === null ? undefined : this.run.belongings.loose.get(bag), kind = loose && ITEMS[loose.stack.kind].heats;
    return loose && kind ? { id: id!, kind, at: loose.at, turn: loose.turn, stack: loose.stack } : null;
  }
  get heat(): Heat | null { return this.heatOf(this.place); }
  /** Close enough to the stove at home. */
  get atHob(): boolean {
    const { at, here } = this.run, [x, , z] = this.hob.at;
    return (here === 'kitchen' || here === 'living') && Math.hypot(at[0] - x, at[2] - z) < COOKING.reach;
  }
  /** Close enough to work at what the player has chosen. */
  get atHeat(): boolean {
    const { heat, run: { at } } = this;
    return !!heat && (heat.kind === 'stove' ? this.atHob : Math.hypot(at[0] - heat.at[0], at[2] - heat.at[2]) < COOKING.reach && Math.abs(at[1] - heat.at[1]) < 1.6);
  }
  private get near(): readonly string[] { return [...(this.atHob ? PANTRY : []), ...(this.place !== HOB && this.heat ? [this.place] : [])]; }
  /** The pot on it. */
  get pot(): Stack | null { return this.heat ? this.run.belongings.store(this.place).stacks[0] ?? null : null; }
  /** Every pot or pan that could be put on it, also those that lie around here. */
  private vessels(fries: boolean): Stack[] {
    const { belongings, at } = this.run;
    const near = [...belongings.loose.values()].filter(({ at: [x, y, z] }) => Math.hypot(at[0] - x, at[2] - z) < COOKING.reach && y > at[1] - 0.3 && y < at[1] + 1.6).map(({ stack }) => stack);
    return [...belongings.within(this.near), ...near].filter(({ kind }) => (fries ? ITEMS[kind].fries : ITEMS[kind].cooks));
  }
  get dish(): Dish | null { return this.pot?.dish ?? null; }
  /** The pot is getting hotter now. */
  get heating(): boolean { return !!this.heat && this.burns(this.heat); }
  burns({ stack }: Heat): boolean { return stack ? !!stack.lit : this.hob.on && this.run.utilities.power; }
  get rate(): number { return HEAT[this.heat?.kind ?? 'stove']; }
  /** It gives heat, or would as soon as it is turned on. A fire has to burn already. */
  get works(): boolean {
    const { heat } = this;
    return !!heat && (!heat.stack ? this.run.utilities.power : heat.kind === 'fire' ? !!heat.stack.lit : !!heat.stack.left || this.run.belongings.amount('gas', this.near) > 0);
  }
  /** Minutes that its gas or its boards last, with the cartridges within reach. Null for the stove at home. */
  get fuel(): number | null {
    const { heat } = this;
    return heat?.stack ? heat.stack.left! + (heat.kind === 'camp' ? this.run.belongings.amount('gas', this.near) * ITEMS.campStove.portions! : 0) : null;
  }
  /** Turns the stove on or off. A fire is lit with a match, and goes on burning. */
  turn(on: boolean): boolean {
    const { heat, run: { belongings } } = this;
    if (!heat || heat.kind === 'fire') return false;
    if (!heat.stack) { this.hob.on = on; return true; }
    return on ? belongings.ignite(heat.stack.uid, this.near) : belongings.snuff(heat.stack.uid);
  }

  /** What it takes, and what of that is there. */
  outlook({ id, amount, picks = [] }: Order): CookLook {
    const { belongings, utilities } = this.run, recipe = recipeOf(id), { near } = this;
    const takes = recipe.takes.map(({ any, need: one, most = one }) => {
      const need = one * amount, units = belongings.ingredients(any, near).flatMap((stack) => Array.from({ length: portionsIn(stack) }, (): Unit => ({ uid: stack.uid, kind: stack.kind })));
      // First what was asked for, as long as it is there, then what goes bad first.
      const rest = [...units], chosen: Unit[] = [];
      for (const uid of picks) { const i = rest.findIndex((unit) => unit.uid === uid); if (i >= 0 && chosen.length < most * amount) chosen.push(...rest.splice(i, 1)); }
      return { any, need, most: most * amount, units, chosen: [...chosen, ...rest.slice(0, Math.max(0, need - chosen.length))] };
    });
    const glasses = glassesOf(recipe, amount), count = (kinds: readonly ItemKind[]) => belongings.ingredients(kinds, near).reduce((sum, stack) => sum + Math.max(0, portionsIn(stack)), 0);
    const milk = recipe.milk ? count(['milk']) : 0, bottles = count(WATER);
    const from = milk >= glasses && recipe.milk ? 'milk' : utilities.water && this.atHob ? 'tap' : 'bottles';
    const water = glasses ? { need: glasses, from, have: from === 'milk' ? milk : from === 'tap' ? glasses : bottles } as const : null;
    const goes = takes.flatMap(({ chosen }) => chosen.map(({ kind }) => kind));
    const works = recipe.tools ?? [...(goes.some((kind) => ITEMS[kind].tin) ? ['opener' as const] : []), ...(goes.some((kind) => CUTTABLE.includes(kind)) ? ['blade' as const] : [])];
    const tools = works.map((work) => ({ work, kind: (work === 'blade' ? TOOLS.blade : OPENERS).find((kind) => belongings.within(near).some((stack) => stack.kind === kind && stack.left !== 0)) ?? null }));
    const pots = this.vessels(!!recipe.fries), mine = this.pot;
    // Something is on the stove already: that has to be emptied or taken away first. What is empty makes room by itself.
    const pot = mine?.dish ? 'full' : mine && pots.includes(mine) ? mine : pots.find(({ dish }) => !dish) ?? (pots.length ? 'full' : 'none');
    let kcal = 0, ml = 0;
    for (const { chosen, need, any } of takes) {
      for (const { kind } of chosen) { kcal += ITEMS[kind].food!.kcal; ml += ITEMS[kind].food!.ml ?? 0; }
      // As long as something is missing, it is only a guess.
      for (const kind of any) { const share = Math.max(0, need - chosen.length) / any.length; kcal += share * ITEMS[kind].food!.kcal; ml += share * (ITEMS[kind].food!.ml ?? 0); }
    }
    if (water) { if (!recipe.drains) ml += glasses * GLASS; if (from === 'milk') kcal += glasses * ITEMS.milk.drink!.kcal!; }
    if (recipe.fries) ml = 0;
    const portions = recipe.portions * amount;
    return {
      takes, water, tools, pot, power: this.works, fuel: this.fuel, heat: Math.round(recipe.heat[amount - 1]! / this.rate), gives: { portions, kcal: kcal / portions, ml: ml / portions },
      ready: this.atHeat && this.works && typeof pot === 'object' && takes.every(({ chosen, need }) => chosen.length >= need) && (!water || water.have >= water.need) && tools.every(({ kind }) => kind !== null),
    };
  }

  /** The pot goes on the stove, and the hands begin. */
  begin(order: Order): boolean {
    const look = this.outlook(order);
    if (!look.ready || typeof look.pot !== 'object' || !this.run.cookbook.knows(order.id)) return false;
    if (this.pot && look.pot !== this.pot) this.clear(this.pot);
    if (look.pot !== this.pot && typeof this.run.belongings.place(look.pot.uid, this.place, { x: 0, y: 0, turned: look.pot.kind === 'pan' }) !== 'number') return false;
    // From now on it is exactly this that goes in.
    this.current = { ...order, picks: look.takes.flatMap(({ chosen }) => chosen.map(({ uid }) => uid)) };
    this.spent = 0;
    return true;
  }
  /** An empty pot makes room for the pan, or the pan for a pot: into a cupboard, a bag, or on the floor. */
  private clear({ uid, kind }: Stack): void {
    const { belongings } = this.run;
    for (const store of [...this.near.filter((id) => id !== this.place).map((id) => belongings.store(id)), ...belongings.bags]) {
      const spot = store.findFree(kind);
      if (spot && typeof belongings.place(uid, store.id, spot) === 'number') return;
    }
    const { at, turn } = this.run.spotBeside(0);
    belongings.drop(uid, at, turn);
  }
  stop(): void { this.current = null; this.waiting = false; }
  get toGo(): number { return this.current ? Math.max(1e-6, DISHES[this.current.id].prepare - this.spent) : 1; }

  /** One minute of work, or less. Reports only when it ends. */
  work(minutes: number): CookEnd | null {
    const { current } = this;
    if (!current) return null;
    if (!this.outlook(current).ready) { this.stop(); return 'missing'; }
    this.spent += minutes;
    if (this.toGo > 1e-5) return null;
    this.fill(current);
    this.stop();
    return 'done';
  }

  /** Everything goes into the pot, and the heat is turned on. */
  private fill(order: Order): void {
    const { belongings } = this.run, { near } = this, { takes, water, tools, pot, gives } = this.outlook(order), used = takes.flatMap(({ chosen }) => chosen);
    // The knife first: afterwards the last tin may be gone, and it with nothing.
    const blade = tools.find(({ work }) => work === 'blade')?.kind;
    if (blade) belongings.wearDown(blade, WEAR.work, near);
    let grams = used.reduce((sum, { kind }) => sum + ITEMS[kind].weight / (ITEMS[kind].portions ?? 1), 0);
    for (const { uid } of used) belongings.useUp(uid, 1);
    if (water) {
      if (!recipeOf(order.id).drains) grams += (water.need * GLASS) / 1000;
      if (water.from !== 'tap') this.pour(water.from === 'milk' ? ['milk'] : WATER, water.need);
    }
    belongings.serve((pot as Stack).uid, {
      id: order.id, of: [...new Set([...used.map(({ kind }) => kind), ...(water?.from === 'milk' ? ['milk' as const] : [])])],
      left: gives.portions, kcal: gives.kcal, ml: gives.ml, kg: grams / gives.portions, needs: recipeOf(order.id).heat[order.amount - 1]!, heated: 0, cool: COOKING.cold,
    });
    this.turn(true);
    if (order.id === 'leftovers') this.run.cookbook.tried(used.map(({ kind }) => kind));
  }
  private pour(kinds: readonly ItemKind[], glasses: number): void {
    const { belongings } = this.run;
    for (let left = glasses; left > 0;) {
      const stack = belongings.ingredients(kinds, this.near).find((one) => portionsIn(one) > 0)!, take = Math.min(left, portionsIn(stack));
      belongings.useUp(stack.uid, take);
      left -= take;
    }
  }

  /** Puts what is done into food boxes. Returns the portions. */
  boxUp(): number { return this.pot ? this.run.belongings.boxUp(this.pot.uid, this.near) : 0; }
  /** Minutes until something changes for what is on the heat, or null when nothing is cooking. */
  get untilDone(): number | null {
    const { dish } = this;
    return dish && this.heating && dishState(dish) === 'raw' ? (dish.needs - dish.heated) / this.rate : null;
  }

  /** Time passes for every pot: what is on the heat cooks, and everything else gets cold. */
  pass(minutes: number): void {
    if ((this.unseen += minutes) < 0.2) return;
    const passed = this.unseen, { belongings, bus } = this.run, on = new Map<Stack, Heat>();
    this.unseen = 0;
    // Whoever takes the pot away, or empties it, turns the stove off.
    for (const heat of this.heats) {
      const pot = belongings.store(heat.id).stacks[0];
      if (pot?.dish) { if (this.burns(heat)) on.set(pot, heat); }
      else if (!heat.stack) this.hob.on = false;
      else if (heat.kind === 'camp' && heat.stack.lit) belongings.snuff(heat.stack.uid);
    }
    for (const { stack, place } of belongings.dishes) {
      const { dish } = stack, heat = on.get(stack);
      if (!heat) { dish.cool = Math.min(COOKING.cold, dish.cool + passed); continue; }
      const before = dishState(dish);
      // A meal that had become cold can be warmed again without burning at once.
      if (dish.cool >= COOKING.cold && before === 'done') dish.heated = dish.needs;
      dish.cool = Math.max(0, dish.cool - passed * COOKING.reheats);
      // How fast it gets done depends on the heat. How long it may stay on does not.
      const rate = HEAT[heat.kind], raw = Math.max(0, dish.needs - dish.heated) / rate;
      dish.heated += passed <= raw ? passed * rate : raw * rate + passed - raw;
      const now = dishState(dish);
      if (now === before || now === 'raw') continue;
      // Nothing is left of water that boils for an hour.
      if (now === 'ruined' && dish.id === 'water') belongings.pourAway(stack.uid); else belongings.touch(place);
      bus.emit('dish', { id: dish.id, state: now, on: heat.id });
    }
  }
}
