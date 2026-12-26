import type { EventBus } from '../core/EventBus';
import type { GameClock } from '../core/GameClock';
import type { Belongings } from '../inventory/Belongings';
import { freshness, infoOf } from '../inventory/Store';
import { MESSAGES, NETWORK_ENDS, type MessageId, type Plan } from './messages';

export type GoalId = 'phone' | 'broadcast' | 'drink' | 'pack' | 'answer' | 'eat' | 'sleep' | 'supplies' | 'door';
export interface StoryState {
  /** Messages already seen, counted from the first. */
  read: number;
  plan: Plan | null;
  plannedAt: number;
  /** When Nadia's call ended, or null while there was none. */
  calledAt: number | null;
  /** Someone who came later does not have the phone. */
  phone: boolean;
  /** Goals reached, in any order. */
  reached: GoalId[];
  /** False once the opening is over, or for someone who came later. */
  guided: boolean;
}

const FIRST: readonly GoalId[] = ['phone', 'broadcast', 'drink', 'pack', 'answer'];
const AFTER: Record<Plan, readonly GoalId[]> = { stay: ['eat', 'sleep'], leave: ['supplies', 'door'] };
export const GOAL_IDS: readonly GoalId[] = [...FIRST, ...AFTER.stay, ...AFTER.leave];
/** What a day outside takes. */
export const TRIP = { ml: 2000, kcal: 1500 } as const;
/** Seconds of the broadcast that count as having heard it. */
const HEARD = 14;

/** The first days: messages, the first decision, and what a new player could do next. */
export class Story {
  state: StoryState = { read: 0, plan: null, plannedAt: 0, calledAt: null, phone: true, reached: [], guided: true };
  private listened = 0;
  private known = 0;

  constructor(private readonly clock: GameClock, private readonly bus: EventBus, private readonly belongings: Belongings) {
    this.known = this.inbox.length;
    bus.on('player:meal', ({ drink }) => this.reach(drink ? 'drink' : 'eat'));
  }

  /** Continues from a save without announcing old messages again. */
  restore(state: StoryState): void {
    this.state = { ...state, reached: [...state.reached] };
    this.known = this.inbox.length;
  }

  private timeOf({ at, afterPlan, afterCall }: (typeof MESSAGES)[number]): number {
    const { plannedAt, calledAt } = this.state;
    if (afterCall !== undefined) return calledAt === null ? Infinity : calledAt + afterCall;
    return afterPlan === undefined ? at : plannedAt + afterPlan;
  }

  /** Everything received so far, oldest first. */
  get inbox(): { id: MessageId; from: (typeof MESSAGES)[number]['from']; at: number }[] {
    const now = Math.min(this.clock.totalMinutes, NETWORK_ENDS - 1);
    return MESSAGES.filter((m) => !m.plan || m.plan === this.state.plan)
      .map((m) => ({ id: m.id, from: m.from, at: this.timeOf(m) }))
      .filter((m) => m.at <= now).sort((a, b) => a.at - b.at);
  }

  get unread(): number { return !this.state.phone ? 0 : this.inbox.length - this.state.read; }
  get network(): boolean { return this.clock.totalMinutes < NETWORK_ENDS; }
  get mayAnswer(): boolean { return this.state.plan === null && this.network && this.state.read > 0; }

  readPhone(): void {
    this.state.read = this.inbox.length;
    this.reach('phone');
  }

  /** The first decision. It can be made once. */
  answer(plan: Plan): void {
    if (!this.mayAnswer) return;
    this.state.plan = plan;
    this.state.plannedAt = this.clock.totalMinutes;
    this.known = this.inbox.length;
    this.reach('answer');
  }

  called(): void { this.state.calledAt = this.clock.totalMinutes; }

  reach(goal: GoalId): void {
    if (!this.state.reached.includes(goal)) this.state.reached.push(goal);
  }

  /** The next thing worth doing, or null when the player needs no more help. */
  get goal(): GoalId | null {
    const { guided, plan, reached } = this.state;
    if (!guided) return null;
    return [...FIRST, ...(plan ? AFTER[plan] : [])].find((id) => !reached.includes(id)) ?? null;
  }

  /** `hearing` is true while the player is near a running broadcast. */
  update(seconds: number, hearing: boolean): void {
    if (hearing && (this.listened += seconds) >= HEARD) this.reach('broadcast');
    if (this.belongings.pack) this.reach('pack');
    if (this.state.plan === 'leave' && this.packed) this.reach('supplies');
    // Nobody can answer a dead phone.
    if (!this.network && this.state.plan === null) this.state.guided = false;
    if (this.state.plan && this.goal === null) this.state.guided = false;
    const count = this.inbox.length;
    if (count > this.known && this.state.phone) this.bus.emit('phone:message', { count: count - this.known });
    this.known = count;
  }

  /** Enough water and food for a day outside, in pockets and backpack. */
  private get packed(): boolean {
    let ml = 0, kcal = 0;
    for (const stack of this.belongings.carried.flatMap((store) => store.stacks)) {
      if (freshness(stack) === 'spoiled') continue;
      const { food, drink, portions = 1 } = infoOf(stack), servings = (stack.left ?? portions) * stack.count;
      ml += (drink?.ml ?? 0) * servings;
      kcal += (food?.kcal ?? 0) * servings;
    }
    return ml >= TRIP.ml && kcal >= TRIP.kcal;
  }

  /** Someone new. The phone stays with the one who died. */
  passOn(): void { Object.assign(this.state, { guided: false, phone: false }); }
}
