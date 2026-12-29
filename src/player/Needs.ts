import { BODY } from '../balance/climate';
import { CLOUDY, COOKING } from '../balance/cooking';
import { NEEDS, SLEEP, STAMINA } from '../balance/needs';
import type { EventBus } from '../core/EventBus';
import { ROOM_AIR, felt, type Air } from '../core/Weather';

export type Need = 'food' | 'water' | 'rest' | 'warmth';
export type Gauge = Need | 'health';
export type NeedState = 'fine' | 'low' | 'critical' | 'empty';
export type Cause = 'thirst' | 'hunger' | 'cold' | 'illness';
/** What an illness does to the body. All 1 and no harm while well. */
export interface Burden { thirst: number; fatigue: number; stamina: number; recovery: number; pace: number; harm: number; }
export const NO_BURDEN: Burden = { thirst: 1, fatigue: 1, stamina: 1, recovery: 1, pace: 1, harm: 0 };
export type Activity = 'awake' | 'walking' | 'running' | 'asleep';
export const NEED_NAMES = ['food', 'water', 'rest', 'warmth'] as const;
const STATES: readonly NeedState[] = ['fine', 'low', 'critical', 'empty'];
const DAY = 24 * 60;

export const stateOf = (value: number): NeedState =>
  value <= 0 ? 'empty' : value < NEEDS.critical ? 'critical' : value < NEEDS.low ? 'low' : 'fine';

/** The body: how fed, watered, rested, warm and healthy the player is. Every value runs from 0 to 1. */
export class Needs {
  health: number = NEEDS.start.health;
  food: number = NEEDS.start.food;
  water: number = NEEDS.start.water;
  rest: number = NEEDS.start.rest;
  warmth: number = NEEDS.start.warmth;
  /** How wet the clothes are. */
  wet: number = NEEDS.start.wet;
  /** The air around the body. Whoever moves the player keeps it up to date. */
  air: Air = ROOM_AIR;
  /** Degrees that the clothes add, and the share of the rain they let through. */
  dressed: { warm: number; wet: number } = { warm: 0, wet: 1 };
  /** How far the heat wears the player down, 0 to 1. */
  heat = 0;
  /** Whoever knows about the illness keeps this up to date. */
  burden: Burden = NO_BURDEN;
  /** Hours until an upset stomach is over. More than it lasts while nothing is felt yet. */
  upset = 0;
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
    this.weather(days * 24, activity);
    const felt = this.queasy;
    this.upset = Math.max(0, this.upset - days * 24);
    if (this.queasy && !felt) this.bus?.emit('player:upset', {});
    const shiver = 1 + BODY.shiver * Math.max(0, 1 - this.warmth / 0.6);
    this.food = Math.max(0, this.food - effort * shiver * (perDay.food / NEEDS.reserve.food) * (sleeping ? asleep.food : 1));
    this.water = Math.max(0, this.water - effort * this.burden.thirst * (this.queasy ? CLOUDY.thirst : 1) * (1 + BODY.thirst * this.heat) * (perDay.water / NEEDS.reserve.water) * (sleeping ? asleep.water : 1));
    this.rest = sleeping
      ? Math.min(1, this.rest + days * 24 * SLEEP.perHour * quality)
      : Math.max(0, this.rest - effort * this.burden.fatigue * (1 + BODY.fatigue * this.heat) * perDay.rest);

    const thirst = this.water <= 0 ? harm.water : 0, hunger = this.food <= 0 ? harm.food : 0, cold = this.warmth <= 0 ? harm.warmth : 0, ill = this.burden.harm;
    if (thirst || hunger || cold || ill) this.health = Math.max(0, this.health - days * (thirst + hunger + cold + ill));
    else if (Math.min(this.food, this.water, this.warmth) >= low && (sleeping || this.rest >= low)) {
      this.health = Math.min(1, this.health + days * (sleeping ? healing.asleep : healing.awake));
    }
    NEED_NAMES.forEach((name, i) => {
      const state = stateOf(this[name]);
      if (state !== 'fine' && STATES.indexOf(state) > STATES.indexOf(before[i]!)) this.bus?.emit('player:need', { need: name, state });
    });
    if (this.health <= 0) {
      this.died = ill > 0.3 && ill >= Math.max(cold, thirst, hunger) ? 'illness' : cold ? 'cold' : thirst ? 'thirst' : 'hunger';
      this.bus?.emit('player:died', { cause: this.died });
    }
  }

  /** Rain soaks the clothes, and the warmth of the body follows what the skin feels. */
  private weather(hours: number, activity: Activity): void {
    const { air, dressed } = this, falling = (air.sheltered ? 0 : air.rain * BODY.soak.rain + air.snow * BODY.soak.snow) * dressed.wet;
    const dry = air.sheltered ? BODY.dry.inside * Math.min(1.5, Math.max(0.3, air.degrees / 20)) : BODY.dry.outside * (1 + air.wind) * Math.min(2, Math.max(0.3, air.degrees / 12));
    this.wet = falling > 0.02 ? Math.min(1, this.wet + falling * hours) : Math.max(0, this.wet - dry * hours);
    // Wet clothes warm less.
    const skin = felt(air, this.wet, activity) + dressed.warm * (1 - 0.6 * this.wet), goal = Math.min(1, Math.max(0, (skin - BODY.freezing) / (BODY.warm - BODY.freezing)));
    this.warmth = goal < this.warmth
      ? Math.max(goal, this.warmth - (BODY.cooling + BODY.chill * (1 - goal)) * hours)
      : Math.min(goal, this.warmth + BODY.warming * hours);
    this.heat = Math.min(1, Math.max(0, (skin - BODY.hot[0]) / (BODY.hot[1] - BODY.hot[0])));
  }

  /** A new person, as strong as on the first morning. */
  renew(): void { Object.assign(this, NEEDS.start, { stamina: 1, winded: false, died: null, heat: 0, upset: 0, burden: NO_BURDEN }); }

  /** `hot` food warms from the inside. */
  take({ kcal, ml, hot }: { kcal: number; ml: number; hot?: boolean }): void {
    if (hot) this.warmth = Math.min(1, this.warmth + COOKING.warms);
    this.food = Math.min(1, this.food + kcal / NEEDS.reserve.food);
    this.water = Math.min(1, this.water + ml / NEEDS.reserve.water);
  }

  /** The stomach is upset now. */
  get queasy(): boolean { return this.upset > 0 && this.upset <= CLOUDY.lasts; }
  /** Something was not good. It is felt some hours later. */
  sicken(): void { this.upset = this.queasy ? CLOUDY.lasts : Math.max(this.upset, CLOUDY.lasts + CLOUDY.after); }

  /** Breath, in real seconds: this follows the legs, not the calendar. */
  breathe(seconds: number, running: boolean, load = 1): void {
    const most = this.mostStamina;
    if (running) {
      this.sinceRun = 0;
      this.stamina = Math.max(0, this.stamina - (seconds * load) / STAMINA.runSeconds);
      if (this.stamina === 0) this.winded = true;
    } else if ((this.sinceRun += seconds) > STAMINA.delay) this.stamina += (seconds * this.burden.recovery) / STAMINA.recoverSeconds;
    this.stamina = Math.min(this.stamina, most);
    if (this.stamina >= STAMINA.again) this.winded = false;
  }

  /** One short effort, such as a jump. */
  strain(breath: number): void {
    this.sinceRun = 0;
    this.stamina = Math.max(0, this.stamina - breath);
    if (this.stamina === 0) this.winded = true;
  }

  /** How well the player looks after themselves: fed, watered, rested and warm. 0 to 1. */
  get care(): number { return ([this.food, this.water, this.rest, this.warmth] as const).reduce((sum, value) => sum * Math.min(1, value / 0.5) ** 0.5, 1); }
  /** 1 when well, down to 0 when any need or health is used up. */
  get condition(): number { return Math.min(1, Math.min(this.food, this.water, this.rest, this.warmth, this.health) / NEEDS.low); }
  /** Weakness shows up as less breath first, and slower legs near the end. */
  get mostStamina(): number { return (STAMINA.weakest + (1 - STAMINA.weakest) * this.condition * (1 - BODY.breath * this.heat)) * this.burden.stamina; }
  get pace(): number { return (STAMINA.slowest + (1 - STAMINA.slowest) * Math.min(1, this.condition * 2.5)) * this.burden.pace; }

  get tired(): boolean { return this.rest < SLEEP.notTired; }
  /** Hours in bed until fully rested. */
  get hoursToRest(): number { return Math.max(1, Math.min(SLEEP.longestHours, Math.ceil((1 - this.rest) / SLEEP.perHour))); }
}
