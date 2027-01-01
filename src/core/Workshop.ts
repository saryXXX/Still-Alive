import { isOpen } from '../geo/places';
import { BENCH, BENCH_SPOT, RECIPES, RECIPE_IDS, REPAIRS, REPAIR_FROM, TOOLS, WEAR, type RecipeId, type ToolWork, type Work } from '../balance/crafting';
import { ITEMS, type ItemKind } from '../balance/items';
import { en } from '../i18n/en';
import { bagOf, inside } from '../inventory/Belongings';
import type { Stack } from '../inventory/Store';
import type { Workbench } from '../world/apartment/interactables';
import type { Vec3 } from '../physics/Physics';
import { LOOKS } from '../world/items/looks';
import type { NoFire, NoSpot, Run } from './Run';

/** The long bench in the workshop of Linden. */
export const GARAGE_BENCH = 'garage-bench';
/** From how far, in metres, a packed workbench on the floor can be set up. */
const KIT_REACH = 2.2;

/** One piece of work: something new, or a tool that is repaired. */
export type Job = { id: RecipeId } | { repair: number };
export const keyOf = (job: Job): string => ('id' in job ? job.id : `repair-${job.repair}`);
/** `done` when it is finished, otherwise why it stopped. */
export type WorkEnd = 'done' | 'missing' | 'needs' | 'died';

export interface Outlook {
  parts: { kind: ItemKind; need: number; have: number }[];
  /** `kind` is what is used for it, or null when there is nothing. */
  tools: { work: ToolWork; kind: ItemKind | null }[];
  /** Null where no bench is needed. */
  bench: boolean | null;
  /** `free` when the chosen place is good, `choose` when none has been chosen, otherwise what is wrong with it. Null when it needs no floor. */
  floor: 'free' | 'choose' | NoSpot | NoFire | null;
  /** Everything is there, and only the place is still to be chosen. */
  placeable: boolean;
  minutes: number;
  /** Minutes that have been worked on it already. */
  spent: number;
  ready: boolean;
}

/** Making and repairing. Parts are used up only at the moment something is finished, and time spent on it is never lost. */
export class Workshop {
  /** What the hands are busy with. */
  current: Job | null = null;
  /** Minutes of work in everything begun and not finished. */
  private spent: Record<string, number> = {};

  constructor(private readonly run: Run) {}

  get atBench(): boolean { return this.near.length > 0; }
  /** Workbenches within reach: the caretaker's, and those somebody built. Parts and tools may lie on them. */
  private get near(): string[] {
    const { run } = this, { at, here } = run, found: string[] = [];
    const reached = ([x, y, z]: Vec3, far: number = BENCH.reach) => Math.hypot(at[0] - x, at[2] - z) < far && Math.abs(at[1] - y) < 1.2;
    if (here === 'stairs' && !this.keepers.gone && reached(run.district.stairs.benchAt)) found.push(BENCH.store);
    if (here === 'garage' && run.district.garage.besideBench(at)) found.push(GARAGE_BENCH);
    for (const { stack, at: stands } of run.belongings.loose.values()) if (stack.kind === 'workbench' && reached(stands, BENCH_SPOT.far + 0.15) && run.inTheOpen(stands)) found.push(inside(stack.uid));
    return found;
  }
  /** The bench in the caretaker's room. */
  private get keepers(): Workbench { return this.run.thing(BENCH.store) as Workbench; }
  /** It is here with nothing on it, so that it could be packed up. */
  private keepersFree(near: readonly string[]): boolean { return near.includes(BENCH.store) && !this.run.belongings.store(BENCH.store).stacks.length; }
  /** Whether this is the top of a workbench. */
  isBench(storage: string | null | undefined): boolean {
    const bag = storage ? bagOf(storage) : null;
    return storage === BENCH.store || storage === GARAGE_BENCH || (bag !== null && this.run.belongings.find(bag)?.stack.kind === 'workbench');
  }

  /** One that is bolted to a wall stays where it is. */
  packs(storage: string | null | undefined): boolean { return storage !== GARAGE_BENCH && this.isBench(storage); }

  /** The workbench that the player means, when several are near. */
  meant: string | null = null;
  /** Which bench this work takes away: the one that is meant, or else one that can be. Null when there is none. */
  benchFor(id: RecipeId): { uid: number | null; at: Vec3; turn: number } | null {
    if (id !== 'packUp' && id !== 'unbench') return null;
    const { belongings } = this.run, { near } = this, keepers = id === 'packUp' && this.keepersFree(near) ? { uid: null, ...this.keepers.stands } : null;
    const own = [...belongings.loose.values()].filter(({ stack }) => stack.kind === 'workbench' && near.includes(inside(stack.uid)) && !belongings.contents(stack.uid).length);
    const one = own.find(({ stack }) => inside(stack.uid) === this.meant);
    if (keepers && !one && (this.meant === BENCH.store || !own.length)) return keepers;
    const found = one ?? own[0];
    return found ? { uid: found.stack.uid, at: found.at, turn: found.turn } : null;
  }
  /** A packed workbench on the floor here can be set up without carrying it first. */
  get kitHere(): { uid: number; at: Vec3 } | null {
    const { run } = this, { at } = run;
    for (const { stack, at: lies } of run.belongings.loose.values()) if (stack.kind === 'benchKit' && Math.hypot(at[0] - lies[0], at[2] - lies[2]) < KIT_REACH && Math.abs(at[1] - lies[1]) < 1.2 && run.inTheOpen(lies)) return { uid: stack.uid, at: lies };
    return null;
  }

  /** The fire that has just been laid, and waits for its match. */
  laid: number | null = null;
  /** Where the player wants the new workbench, or the fire. */
  plan: { at: Vec3; turn: number } | null = null;

  workOf(job: Job): Work | null {
    if ('id' in job) return RECIPES[job.id];
    const stack = this.run.belongings.find(job.repair)?.stack;
    return (stack && REPAIRS[stack.kind]) ?? null;
  }

  /** Worn tools within reach, the worst first. */
  get worn(): Stack[] {
    return this.run.belongings.within(this.near).filter((stack) => ITEMS[stack.kind].wears && stack.left! < ITEMS[stack.kind].portions! * REPAIR_FROM).sort((a, b) => a.left! / ITEMS[a.kind].portions! - b.left! / ITEMS[b.kind].portions!);
  }

  /** What it takes, and what of that is there. Null when there is no such work. */
  outlook(job: Job): Outlook | null {
    const work = this.workOf(job), { belongings } = this.run, { near } = this;
    if (!work) return null;
    // A tool cannot be used on itself, and not when it is worn out.
    const all = belongings.within(near).filter((stack) => !('repair' in job && stack.uid === job.repair));
    const parts = Object.entries(work.parts).map(([kind, need]) => ({ kind: kind as ItemKind, need, have: belongings.amount(kind as ItemKind, near) + Number('id' in job && ((job.id === 'packUp' && this.keepersFree(near)) || (job.id === 'setUp' && this.kitHere !== null))) }));
    const tools = work.tools.map((name) => ({ work: name, kind: (TOOLS[name] as readonly ItemKind[]).find((kind) => all.some((stack) => stack.kind === kind && stack.left !== 0)) ?? null }));
    const bench = work.bench ? this.atBench : null;
    const floor = !work.floor ? null : work.floor === 'outside' ? this.ground() : !this.run.benchRoom ? 'notHere' : !this.plan ? 'choose' : this.run.benchFits(this.plan.at, this.plan.turn) ?? 'free';
    const supplied = bench !== false && parts.every(({ need, have }) => have >= need) && tools.every(({ kind }) => kind !== null);
    return { parts, tools, bench, floor, placeable: supplied && floor !== null && floor !== 'free' && !['notHere', 'notOutside', 'weather'].includes(floor), minutes: work.minutes, spent: this.spent[keyOf(job)] ?? 0, ready: supplied && (floor ?? 'free') === 'free' };
  }

  /** The ground for a fire. */
  private ground(): Outlook['floor'] {
    const { run, plan } = this;
    if (!isOpen(run.here)) return 'notOutside';
    if (run.douses(run.at)) return 'weather';
    return plan ? run.fireFits(plan.at) ?? 'free' : 'choose';
  }

  begin(job: Job): boolean {
    if (!this.outlook(job)?.ready) return false;
    this.current = job;
    return true;
  }
  /** Puts it aside. What has been done on it stays done. */
  stop(): void { this.current = null; }

  /** Minutes until the work in the hands is finished. */
  get toGo(): number { const look = this.current && this.outlook(this.current); return look ? Math.max(1e-6, look.minutes - look.spent) : 1; }

  /** One minute of work, or less. Reports only when it is finished. */
  work(minutes: number): WorkEnd | null {
    const { current: job } = this, look = job && this.outlook(job);
    if (!job) return null;
    if (!look?.ready) { this.stop(); return 'missing'; }
    const key = keyOf(job), spent = look.spent + minutes;
    if (spent < look.minutes - 1e-6) { this.spent[key] = spent; return null; }
    this.finish(job, look);
    delete this.spent[key];
    this.stop();
    return 'done';
  }

  private finish(job: Job, { tools }: Outlook): void {
    const { belongings } = this.run, work = this.workOf(job)!, { near } = this;
    const spot = work.floor ? this.plan : null;
    if (work.floor === 'outside') {
      // The match is still in its box: it is struck next.
      belongings.spend('planks', work.parts.planks!, near);
      this.laid = belongings.layFire(spot!.at, spot!.turn);
      return;
    }
    const bench = 'id' in job ? this.benchFor(job.id) : null, kit = 'id' in job && job.id === 'setUp' && !belongings.amount('benchKit', near) ? this.kitHere : null;
    if (bench?.uid) this.clearTop(bench.uid);
    // Tools first: the parts may be all that is left of a kind.
    for (const { kind } of tools) belongings.wearDown(kind!, WEAR.work, near, 'repair' in job ? job.repair : null);
    if (bench) { if (bench.uid === null) this.keepers.takeAway(); else belongings.lose(bench.uid); }
    else if (kit) belongings.lose(kit.uid);
    else for (const [kind, need] of Object.entries(work.parts)) belongings.spend(kind as ItemKind, need, near);
    this.meant = null;
    if ('repair' in job) belongings.mend(job.repair);
    else { const { makes, count } = RECIPES[job.id]; belongings.receive(makes, count, (i) => (spot ?? (bench && job.id === 'packUp' ? { at: bench.at, turn: bench.turn } : this.run.spotBeside(i)))); }
  }

  /** Things that were put down on a bench by hand must not hang in the air when it is gone. */
  private clearTop(uid: number): void {
    const { belongings } = this.run, [w, h, d] = LOOKS.workbench.size, all = [...belongings.loose.values()];
    const bench = all.find(({ stack }) => stack.uid === uid);
    if (!bench) return;
    const reach = Math.hypot(w, d) / 2 + 0.05;
    belongings.settle(all.filter(({ stack, at }) => stack !== bench.stack && Math.hypot(at[0] - bench.at[0], at[2] - bench.at[2]) < reach && Math.abs(at[1] - bench.at[1] - h) < 0.08).map(({ stack }) => stack.uid), bench.at[1]);
  }

  /** What it is called. */
  nameOf(job: Job): string {
    if ('id' in job) return en.craft.recipes[job.id];
    const stack = this.run.belongings.find(job.repair)?.stack;
    return stack ? en.craft.repair(en.items[stack.kind].name) : '';
  }

  save(): Record<string, number> {
    return Object.fromEntries(Object.entries(this.spent).filter(([key]) => !key.startsWith('repair-') || this.run.belongings.find(Number(key.slice(7)))));
  }
  restore(spent: Record<string, number>): void {
    this.spent = Object.fromEntries(Object.entries(spent).filter(([key]) => key.startsWith('repair-') || (RECIPE_IDS as string[]).includes(key)));
  }
  /** Somebody new knows nothing about it. */
  forget(): void { this.spent = {}; this.stop(); }
}
