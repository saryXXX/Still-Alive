import { SECOND_CHANCE } from '../balance/needs';
import { createProfile, type Choices, type DifficultyProfile, type LevelChoice } from '../balance/difficulty';
import { Illness } from '../player/Illness';
import { MINUTES_PER_DAY } from '../core/GameClock';
import { readState, type RunState } from './RunState';

/**
 * current: where the player stopped. One for each run, always overwritten.
 * sleep:   the last time they woke up. One for each run.
 * manual:  saved by hand, as many as wanted, where the difficulty allows it.
 */
export type Slot = 'current' | 'sleep' | 'manual';
export interface Summary { level: LevelChoice; day: number; minute: number; survivor: number; }
export interface SaveRecord { id: string; run: string; slot: Slot; savedAt: number; summary: Summary; state: unknown; }
/** Where records are kept. The game uses the browser's database, tests use memory. */
export interface SaveFiles {
  all(): Promise<SaveRecord[]>;
  /** Writes and deletes as one step: all of it happens, or nothing. */
  change(put: readonly SaveRecord[], remove: readonly string[]): Promise<void>;
}
export interface Entry { id: string; run: string; slot: Slot; savedAt: number; summary: Summary | null; /** Every save of this run may be loaded. */ free: boolean; }

const summaryOf = (state: RunState): Summary => ({
  level: createProfile(state.choices).level, day: Math.floor(state.minutes / MINUTES_PER_DAY) + 1,
  minute: Math.floor(state.minutes % MINUTES_PER_DAY), survivor: state.survivor,
});

/** Which saves exist, and what the difficulty allows with them. */
export class SaveBook {
  /** One change at a time, so a delete can never be overtaken by an older write. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly files: SaveFiles, private readonly now: () => number = Date.now) {}

  private next<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => {});
    return result;
  }

  /** Writes this moment into one or more slots. */
  keep(state: RunState, ...slots: Slot[]): Promise<void> {
    const savedAt = this.now();
    const copy = structuredClone(state), summary = summaryOf(state);
    const records = slots.map((slot): SaveRecord => ({
      id: slot === 'manual' ? `${state.run}:manual:${savedAt}` : `${state.run}:${slot}`, run: state.run, slot, savedAt, summary, state: copy,
    }));
    return this.next(() => this.files.change(records, []));
  }

  /** Every save of this run follows its easier difficulty, so that an older one never brings the harder one back. */
  lower(run: string, choices: Choices): Promise<void> {
    return this.next(async () => {
      const changed = (await this.files.all()).filter((r) => r.run === run).flatMap((record) => {
        // What cannot be read stays as it is.
        try { const state = { ...readState(record.state), choices: { ...choices } }; return [{ ...record, state, summary: summaryOf(state) }]; } catch { return []; }
      });
      await this.files.change(changed, []);
    });
  }

  /** What the player may load, newest first. Damaged records stay in the list, so they can be deleted. */
  entries(): Promise<Entry[]> {
    return this.next(async () => {
      const records = (await this.files.all()).filter((r) => typeof r?.id === 'string' && typeof r.run === 'string');
      const list: Entry[] = [];
      for (const run of new Set(records.map((r) => r.run))) {
        const own = records.filter((r) => r.run === run);
        const free = own.some((r) => deathRule(r.state) === 'reload');
        const current = own.find((r) => r.slot === 'current'), sleep = own.find((r) => r.slot === 'sleep');
        const shown = free ? own.filter((r) => r !== sleep || sleep.savedAt !== current?.savedAt) : [current ?? sleep ?? own[0]!];
        for (const { id, slot, savedAt, summary } of shown) list.push({ id, run, slot, savedAt: Number(savedAt) || 0, summary: readable(summary), free });
      }
      return list.sort((a, b) => b.savedAt - a.savedAt);
    });
  }

  /** Throws a SaveError when the save is damaged or missing. */
  load(id: string): Promise<RunState> {
    return this.next(async () => readState((await this.files.all()).find((r) => r.id === id)?.state));
  }

  remove(entry: Pick<Entry, 'id' | 'run' | 'free'>): Promise<void> {
    return entry.free ? this.next(() => this.files.change([], [entry.id])) : this.removeRun(entry.run);
  }

  removeRun(run: string): Promise<void> {
    return this.next(async () => this.files.change([], (await this.files.all()).filter((r) => r.run === run).map((r) => r.id)));
  }

  /**
   * Applies the death rule at once, so closing the page on the death screen changes nothing.
   * `successor` is the same world with its next survivor, for the rule that has one.
   */
  async died(run: string, { values }: DifficultyProfile, successor: RunState | null = null): Promise<void> {
    if (values.death === 'permadeath') return this.removeRun(run);
    if (values.death === 'lastSleep') return this.next(() => this.files.change([], [`${run}:current`]));
    if (values.death === 'newSurvivor' && successor) return this.keep(successor, 'current', 'sleep');
  }

  /** The last waking, with enough strength to do better than last time. */
  async lastSleep(run: string): Promise<RunState> {
    const state = await this.load(`${run}:sleep`);
    for (const key of ['health', 'food', 'water', 'rest', 'warmth'] as const) state.needs[key] = Math.max(state.needs[key], SECOND_CHANCE[key]);
    Illness.secondChance(state.illness);
    return state;
  }
}

function deathRule(state: unknown): string | null {
  try { return createProfile((state as RunState).choices).values.death; } catch { return null; }
}

function readable(summary: Summary | undefined): Summary | null {
  return summary && [summary.day, summary.minute, summary.survivor].every(Number.isFinite) && typeof summary.level === 'string' ? summary : null;
}
