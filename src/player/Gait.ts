import { GAIT, MOVEMENT } from '../balance/movement';

export interface Motion {
  /** Metres per second over the ground. */
  speed: number;
  /** The same, split along the way the player faces. */
  forward: number;
  side: number;
  yaw: number;
  crouching: boolean;
  /** 0 to 1: out of breath, or carrying too much. */
  strain: number;
  /** 0 to 1: how much too much is on the back. */
  load?: number;
  /** Both feet are off the ground. */
  airborne?: boolean;
}

/** A foot that has just come down: -1 left or 1 right, and how hard, from 0 to 1. */
export interface Footfall { foot: -1 | 1; force: number; }

/** Where the head is, on top of the eyes and of where the player looks. Metres and radians. */
export interface Head { side: number; up: number; forward: number; pitch: number; yaw: number; roll: number; steps: number; effort: number; }
const HEAD = (): Head => ({ side: 0, up: 0, forward: 0, pitch: 0, yaw: 0, roll: 0, steps: 0, effort: 0 });
const KEYS = Object.keys(HEAD()) as (keyof Head)[];

/** Follows a target without ever going past it, and starts as gently as it arrives. */
class Follower {
  value = 0;
  private speed = 0;
  /** `firm` below 1 swings a little past the target before it settles, as a body does. */
  constructor(private readonly quickness: number, private readonly firm = 1) {}
  step(target: number, seconds: number): void {
    const { quickness: q } = this;
    this.speed += ((target - this.value) * q * q - 2 * q * this.firm * this.speed) * seconds;
    this.value += this.speed * seconds;
  }
}

/** Length of one step: people take longer steps and more of them the faster they go, without any jump between walking and running. */
export function strideAt(speed: number, crouching: boolean): number {
  const { stride } = GAIT, { walk, run, crouch } = MOVEMENT;
  if (crouching) return Math.max(0.35, stride.crouch * Math.sqrt(speed / crouch));
  if (speed <= walk) return Math.max(0.45, stride.walk * Math.sqrt(speed / walk));
  return stride.walk * (speed / walk) ** (Math.log(stride.run / stride.walk) / Math.log(run / walk));
}

/** Seconds after stopping until the other foot is drawn up. */
const CLOSE = 0.2;

/**
 * How the body moves the head. Steps are counted here, so what is seen and the sound of a foot always agree.
 * Every value moves smoothly: nothing jumps when a foot lands, when walking begins, or when it ends.
 */
export class Gait {
  /** Steps taken so far. A foot meets the floor at every whole number. */
  steps = 0.45;
  readonly head = HEAD();
  /** 0 standing, 1 walking, 2 running, with everything in between. */
  get effort(): number { return this.pace.value; }
  private readonly before = HEAD();
  private readonly drawn = HEAD();
  private readonly pace = new Follower(9);
  private readonly lean = new Follower(8);
  private readonly tip = new Follower(8, 0.55);
  private readonly burden = new Follower(4);
  private breath = 0;
  private lastYaw: number | null = null;
  private lastForward = 0;
  private foot: -1 | 1 = 1;
  /** Seconds since the player stopped with one foot behind, or null. */
  private closing: number | null = null;

  /** The head between the last two updates, `blend` from 0 to 1, so it is as smooth as the screen is fast. */
  at(blend: number): Head {
    for (const key of KEYS) this.drawn[key] = this.before[key] + (this.head[key] - this.before[key]) * blend;
    return this.drawn;
  }

  /** Returns the foot that comes down in this moment, if one does. */
  update({ speed, forward, side, yaw, crouching, strain, load = 0, airborne = false }: Motion, seconds: number): Footfall | null {
    Object.assign(this.before, this.head);
    const { walk: walking, run: fastest } = MOVEMENT, moving = speed >= 0.25 && !airborne;
    let landed: Footfall | null = null;
    if (moving) {
      const count = Math.floor(this.steps);
      this.steps += (speed * seconds) / strideAt(speed, crouching);
      if (Math.floor(this.steps) > count) {
        this.foot = this.foot === 1 ? -1 : 1;
        landed = { foot: this.foot, force: crouching ? 0.12 : 0.25 + 0.75 * Math.min(1, speed / fastest) };
      }
      if (landed || this.closing !== null) this.closing = 0;
    } else if (airborne) {
      // Both feet come down together: nothing is left to draw up.
      this.closing = null;
    } else {
      // The leg that is still behind joins the other one, quietly.
      if (this.closing !== null && (this.closing += seconds) >= CLOSE) {
        this.closing = null;
        this.foot = this.foot === 1 ? -1 : 1;
        landed = { foot: this.foot, force: crouching ? 0.05 : 0.12 };
      }
      // The movement fades where it is. Once nothing of it is left, the next step can begin fresh.
      if (this.effort < 0.02) this.steps = Math.floor(this.steps) + 0.45;
    }

    const wanted = !moving ? 0 : speed <= walking ? speed / walking : 1 + (speed - walking) / (fastest - walking);
    this.pace.step(Math.min(2, wanted), seconds);
    const run = Math.max(0, Math.min(1, this.effort - 1)), walk = Math.max(0, Math.min(1, this.effort)) - run;
    this.burden.step(load, seconds);
    // Slow waves that never meet the rhythm of the feet: one step a little deeper, the next a little lighter.
    const uneven = 1 + GAIT.uneven * (0.6 * Math.sin(this.steps * 0.83) + 0.4 * Math.sin(this.steps * 0.37 + 1.3));
    const mix = (key: 'up' | 'side' | 'roll') => (GAIT.walk[key] * walk + GAIT.run[key] * run) * (crouching ? GAIT.crouched : 1) * (1 + GAIT.loaded[key] * this.burden.value) * uneven;

    // Leans into a sideways step and into a quick turn, and tips when starting or stopping.
    const turned = this.lastYaw === null ? 0 : Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)) / seconds;
    this.lastYaw = yaw;
    const turn = Math.max(-1, Math.min(1, turned / 4)) * Math.min(1, this.effort);
    this.lean.step((-side / walking) * GAIT.lean + turn * GAIT.turnLean, seconds);
    this.tip.step(Math.max(-1, Math.min(1, (this.lastForward - forward) / seconds / 12)) * GAIT.tip, seconds);
    this.lastForward = forward;

    this.breath += seconds * (1.35 + 2.6 * strain);
    const chest = Math.sin(this.breath) * GAIT.breath * (1 + 2.2 * strain) * (1 - 0.6 * Math.min(1, this.effort));

    // The body sinks quickly onto the foot that lands and floats slowly over it: one curve, without a corner.
    const cycle = this.steps * Math.PI, bounce = cycle * 2 - 0.6;
    const up = -Math.cos(bounce + 0.28 * Math.sin(bounce)) * mix('up'), sway = Math.sin(cycle) * mix('side');
    const { head } = this;
    head.up = up + chest - GAIT.into.down * run;
    head.side = sway;
    head.forward = Math.sin(bounce) * mix('up') * 0.45 + GAIT.into.forward * run;
    head.roll = -Math.sin(cycle - 0.25) * mix('roll') + this.lean.value;
    // Eyes hold on to what they look at while the head moves around them. That is why walking does not look shaky to us.
    head.pitch = -Math.atan(up / GAIT.gaze) * GAIT.hold + this.tip.value + chest * 0.35;
    head.yaw = Math.atan(sway / GAIT.gaze) * GAIT.hold;
    head.steps = this.steps;
    head.effort = this.effort;
    return landed;
  }
}
