import { EXPOSURE, FALSE_ALARM, ILLNESS, REMARKS } from '../balance/disease';
import type { EventBus } from '../core/EventBus';
import { seeded } from '../core/random';
import type { Activity } from './Needs';

/** What the player can feel. The same words whatever the cause. */
export const SIGNS = ['tired', 'thirsty', 'sore', 'cough', 'dizzy', 'weak'] as const;
export type Sign = (typeof SIGNS)[number];

/** Everything about an illness that has to be saved. Hours are game hours. */
export interface IllnessState {
  /** Hidden limit: how much this person can still breathe in before they catch it. Drawn anew each time. */
  luck: number;
  /** How far it has come: below 0 nothing is felt yet, then stages 0 to 4. Null while not infected. */
  stage: number | null;
  /** Hours of incubation left. */
  waiting: number;
  /** Speed of this illness in this person. */
  speed: number;
  /** Set at the crisis. */
  turned: 'better' | 'worse' | null;
  /** How well the player looked after themselves while ill, and for how long. */
  care: number; careHours: number;
  recovered: number;
  /** An ordinary bad day: hours left. */
  bad: number;
  /** Hours until the body may be mentioned again. */
  quiet: number;
  /** Where the dice stand, so a loaded run rolls the same as the one that was saved. */
  dice: number;
}

export interface Around {
  /** What is breathed in, 0 to 1, and how readily this body gives in. */
  air: number; susceptible: number; activity: Activity;
  /** 0 neglected to 1 well cared for. */
  care: number; chilled: boolean;
}

const between = ([a, b]: readonly [number, number], t: number) => a + (b - a) * t;
const at = (table: readonly number[], stage: number): number => {
  const s = Math.min(4, Math.max(0, stage)), i = Math.min(3, Math.floor(s)), a = table[i]!, b = table[i + 1]!;
  return a === Infinity ? (s <= 0 ? Infinity : b / Math.max(0.05, s)) : a + (b - a) * (s - i);
};

/** Whether the player is ill, how far it has come, and what it does to them. Nothing here is ever told as a diagnosis. */
export class Illness {
  state: IllnessState;

  constructor(private readonly rules: { recoveryChance: number; symptomNoise: number }, private readonly bus?: EventBus, dice = 1) {
    this.state = this.healthy(0, dice);
  }

  /** Dice for other things that a body may or may not get over. */
  readonly roll = (): number => this.random();
  private readonly random = (): number => {
    this.state.dice = (this.state.dice + 0x6d2b79f5) >>> 0;
    return seeded(this.state.dice)();
  };
  private healthy(recovered: number, dice: number): IllnessState {
    const luck = seeded(dice)();
    return { luck: -Math.log(1 - luck * 0.9999), stage: null, waiting: 0, speed: 1, turned: null, care: 0, careHours: 0, recovered, bad: 0, quiet: 0, dice: (dice + 0x9e3779b1) >>> 0 };
  }
  /** Someone new. */
  renew(): void { this.state = this.healthy(0, this.state.dice); }

  /** After a death that goes back to the last waking: the illness is still there, but it can still turn. */
  static secondChance(state: IllnessState): void {
    if (state.stage === null || state.stage < ILLNESS.crisis - 0.6) return;
    Object.assign(state, { stage: ILLNESS.crisis - 0.6, turned: null, care: 0.5, careHours: 6 });
  }

  get infected(): boolean { return this.state.stage !== null; }

  pass(hours: number, around: Around): void { for (let left = hours; left > 1e-9; left -= 0.25) this.step(Math.min(0.25, left), around); }

  private step(hours: number, { air, susceptible, activity, care, chilled }: Around): void {
    const { state: s, random, rules } = this;
    s.quiet = Math.max(0, s.quiet - hours);
    if (s.bad > 0) s.bad = Math.max(0, s.bad - hours);
    else if (random() < (rules.symptomNoise * FALSE_ALARM.perDay * (chilled ? FALSE_ALARM.chilled : 1) * hours) / 24) s.bad = between(FALSE_ALARM.lasts, random());

    if (s.stage === null) {
      s.luck -= air * EXPOSURE.perHour * EXPOSURE.breath[activity] * susceptible * (s.recovered ? EXPOSURE.recovered : 1) * hours;
      if (s.luck > 0) return this.remark();
      Object.assign(s, { stage: 0, waiting: between(ILLNESS.incubation, random()), speed: between(ILLNESS.varies, random()), turned: null, care: 0, careHours: 0 });
      return;
    }
    if (s.waiting > 0) { s.waiting = Math.max(0, s.waiting - hours); return this.remark(); }
    s.careHours += hours;
    s.care += (care - s.care) * Math.min(1, hours / Math.min(48, s.careHours));
    const stage = Math.min(3, Math.floor(s.stage)), pace = (s.speed * hours) / ILLNESS.stages[stage]!;
    if (s.turned === 'better') {
      s.stage -= (pace / ILLNESS.mending) * (0.6 + 0.6 * s.care);
      if (s.stage <= 0) this.state = { ...this.healthy(s.recovered + 1, s.dice), quiet: s.quiet };
      return this.remark();
    }
    // Rest and water slow it down. They never stop it.
    s.stage = Math.min(4, s.stage + pace * (1.15 - 0.3 * care));
    if (s.turned === null && s.stage >= ILLNESS.crisis) s.turned = random() < this.chance ? 'better' : 'worse';
    this.remark();
  }

  /** Chance to live through the crisis. Never certain. */
  get chance(): number { return this.rules.recoveryChance * (ILLNESS.neglect + (1 - ILLNESS.neglect) * this.state.care ** 1.5); }

  /** How ill the player really is, 0 to 4. */
  get severity(): number { return this.state.waiting > 0 ? 0 : this.state.stage ?? 0; }
  /** How ill they feel. An ordinary bad day feels just like the beginning. */
  get felt(): number { return Math.max(this.severity, this.state.bad > 0 ? FALSE_ALARM.like * Math.min(1, this.state.bad / 2) : 0); }

  get thirst(): number { return at(ILLNESS.thirst, this.severity); }
  get fatigue(): number { return at(ILLNESS.fatigue, this.felt); }
  get stamina(): number { return at(ILLNESS.stamina, this.felt); }
  get recovery(): number { return at(ILLNESS.recovery, this.felt); }
  get pace(): number { return at(ILLNESS.pace, this.severity); }
  get harm(): number { return at(ILLNESS.harm, this.severity); }
  get sight(): number { return at(ILLNESS.sight, this.severity); }
  /** Real seconds between two coughs. */
  get coughEvery(): number { return at(ILLNESS.cough, this.felt); }
  get canRun(): boolean { return this.severity < ILLNESS.noRunning; }
  /** Chance of falling within these hours. */
  falling(hours: number): number { return this.severity < 2.7 || this.severity >= 3.9 ? 0 : ILLNESS.falls * hours; }

  /** What can be felt now. */
  get signs(): Sign[] {
    const { felt } = this;
    if (felt >= 2.7) return ['weak', 'dizzy', 'cough'];
    if (felt >= 1.5) return ['cough', 'thirsty', 'dizzy', 'tired'];
    return felt >= 0.3 ? ['tired', 'sore', 'thirsty', 'cough'] : [];
  }

  private remark(): void {
    const { signs, state } = this;
    if (!signs.length || state.quiet > 0) return;
    state.quiet = REMARKS.every * (0.7 + 0.6 * this.random());
    this.bus?.emit('player:sign', { sign: signs[Math.floor(this.random() * signs.length)]! });
  }
}
