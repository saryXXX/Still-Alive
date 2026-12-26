import { NEEDS, SLEEP, STAMINA } from '../balance/needs';
import type { EventBus } from '../core/EventBus';

export type Need = 'food' | 'water' | 'rest';
export type Gauge = Need | 'health';
export type NeedState = 'fine' | 'low' | 'critical' | 'empty';
export type Cause = 'thirst' | 'hunger';
export type Activity = 'awake' | 'running' | 'asleep';
export const NEED_NAMES = ['food', 'water', 'rest'] as const;
const STATES: readonly NeedState[] = ['fine', 'low', 'critical', 'empty'];
const DAY = 24 * 60;

export const stateOf = (value: number): NeedState =>
  value <= 0 ? 'empty' : value < NEEDS.critical ? 'critical' : value < NEEDS.low ? 'low' : 'fine';

/** The body: how fed, watered, rested and healthy the player is. Every value runs from 0 to 1. */
export class Needs {
  health: number = NEEDS.start.health;
  food: number = NEEDS.start.food;
  water: number = NEEDS.start.water;
  rest: number = NEEDS.start.rest;
  stamina = 1;
  /** Ran until out of breath, and has not recovered yet. */
  winded = false;
  died: Cause | null = null;
  private sinceRun = 0;

  constructor(private readonly rate: number, private readonly bus?: EventBus) {}

  /** Lets game time pass, in minutes. `quality` is how well the player sleeps. */
  pass(minutes: number, activity: Activity, quality = 1): void {
    // Short steps, so a long sleep gives the same result as many short ones.
    for (let left = minutes; left > 0 && !this.died; left -= 10) this.step(Math.min(left, 10) / DAY, activity, quality);
  }

  private step(days: number, activity: Activity, quality: number): void {
    const { perDay, asleep, running, harm, healing, low } = NEEDS;
    const before = NEED_NAMES.map((name) => stateOf(this[name]));
    const sleeping = activity === 'asleep';
    const effort = days * this.rate * (activity === 'running' ? running : 1);
    this.food = Math.max(0, this.food - effort * (perDay.food / NEEDS.reserve.food) * (sleeping ? asleep.food : 1));
    this.water = Math.max(0, this.water - effort * (perDay.water / NEEDS.reserve.water) * (sleeping ? asleep.water : 1));
    this.rest = sleeping
      ? Math.min(1, this.rest + days * 24 * SLEEP.perHour * quality)
      : Math.max(0, this.rest - effort * perDay.rest);

    const thirst = this.water <= 0 ? harm.water : 0, hunger = this.food <= 0 ? harm.food : 0;
    if (thirst || hunger) this.health = Math.max(0, this.health - days * (thirst + hunger));
    else if (Math.min(this.food, this.water) >= low && (sleeping || this.rest >= low)) {
      this.health = Math.min(1, this.health + days * (sleeping ? healing.asleep : healing.awake));
    }
    NEED_NAMES.forEach((name, i) => {
      const state = stateOf(this[name]);
      if (state !== 'fine' && STATES.indexOf(state) > STATES.indexOf(before[i]!)) this.bus?.emit('player:need', { need: name, state });
    });
    if (this.health <= 0) {
      this.died = thirst ? 'thirst' : 'hunger';
      this.bus?.emit('player:died', { cause: this.died });
    }
  }

  /** A new person, as strong as on the first morning. */
  renew(): void { Object.assign(this, NEEDS.start, { stamina: 1, winded: false, died: null }); }

  take({ kcal, ml }: { kcal: number; ml: number }): void {
    this.food = Math.min(1, this.food + kcal / NEEDS.reserve.food);
    this.water = Math.min(1, this.water + ml / NEEDS.reserve.water);
  }

  /** Breath, in real seconds: this follows the legs, not the calendar. */
  breathe(seconds: number, running: boolean): void {
    const most = this.mostStamina;
    if (running) {
      this.sinceRun = 0;
      this.stamina = Math.max(0, this.stamina - seconds / STAMINA.runSeconds);
      if (this.stamina === 0) this.winded = true;
    } else if ((this.sinceRun += seconds) > STAMINA.delay) this.stamina += seconds / STAMINA.recoverSeconds;
    this.stamina = Math.min(this.stamina, most);
    if (this.stamina >= STAMINA.again) this.winded = false;
  }

  /** 1 when well, down to 0 when any need or health is used up. */
  private get condition(): number { return Math.min(1, Math.min(this.food, this.water, this.rest, this.health) / NEEDS.low); }
  /** Weakness shows up as less breath first, and slower legs near the end. */
  get mostStamina(): number { return STAMINA.weakest + (1 - STAMINA.weakest) * this.condition; }
  get pace(): number { return STAMINA.slowest + (1 - STAMINA.slowest) * Math.min(1, this.condition * 2.5); }

  get tired(): boolean { return this.rest < SLEEP.notTired; }
  /** Hours in bed until fully rested. */
  get hoursToRest(): number { return Math.max(1, Math.min(SLEEP.longestHours, Math.ceil((1 - this.rest) / SLEEP.perHour))); }
}
