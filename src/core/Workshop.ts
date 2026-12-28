import { BENCH, RECIPES, RECIPE_IDS, REPAIRS, REPAIR_FROM, TOOLS, WEAR, type RecipeId, type ToolWork, type Work } from '../balance/crafting';
import { ITEMS, type ItemKind } from '../balance/items';
import { en } from '../i18n/en';
import type { Stack } from '../inventory/Store';
import type { Run } from './Run';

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

  get atBench(): boolean {
    const bench = this.run.thing(BENCH.store), { at } = this.run;
    return !!bench && this.run.here === 'stairs' && Math.hypot(at[0] - this.bench[0], at[2] - this.bench[2]) < BENCH.reach && Math.abs(at[1] - this.bench[1]) < 1.2;
  }
  private get bench() { return this.run.district.stairs.benchAt; }
  /** Places beside what is carried that parts and tools may come from. */
  private get near(): string[] { return this.atBench ? [BENCH.store] : []; }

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
    const parts = Object.entries(work.parts).map(([kind, need]) => ({ kind: kind as ItemKind, need, have: belongings.amount(kind as ItemKind, near) }));
    const tools = work.tools.map((name) => ({ work: name, kind: (TOOLS[name] as readonly ItemKind[]).find((kind) => all.some((stack) => stack.kind === kind && stack.left !== 0)) ?? null }));
    const bench = work.bench ? this.atBench : null;
    return { parts, tools, bench, minutes: work.minutes, spent: this.spent[keyOf(job)] ?? 0, ready: bench !== false && parts.every(({ need, have }) => have >= need) && tools.every(({ kind }) => kind) };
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
    // Tools first: the parts may be all that is left of a kind.
    for (const { kind } of tools) belongings.wearDown(kind!, WEAR.work, near, 'repair' in job ? job.repair : null);
    for (const [kind, need] of Object.entries(work.parts)) belongings.spend(kind as ItemKind, need, near);
    if ('repair' in job) belongings.mend(job.repair);
    else { const { makes, count } = RECIPES[job.id]; belongings.receive(makes, count, (i) => this.run.spotBeside(i)); }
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
