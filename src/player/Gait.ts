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
}

/** A value on a spring: it follows a target, goes a little past it, and settles. */
class Spring {
  value = 0;
  private speed = 0;
  constructor(private readonly stiffness: number, private readonly damping: number) {}
  step(target: number, seconds: number): void {
    this.speed += ((target - this.value) * this.stiffness - this.speed * this.damping) * seconds;
    this.value += this.speed * seconds;
  }
  push(speed: number): void { this.speed += speed; }
}

/**
 * How the body moves the head. Steps are counted here, so what is seen and the sound of a foot always agree.
 * Metres and radians, on top of where the eyes are and where the player looks.
 */
export class Gait {
  /** Steps taken so far. A foot meets the floor at every whole number. */
  steps = 0.4;
  readonly head = { side: 0, up: 0, forward: 0, pitch: 0, roll: 0 };
  /** 0 standing, 1 walking, 2 running, with everything in between. */
  effort = 0;
  private breath = 0;
  private lastYaw: number | null = null;
  private readonly lean = new Spring(70, 13);
  private readonly tip = new Spring(60, 10);
  private readonly dip = new Spring(150, 17);
  private lastForward = 0;

  /** Returns true at the moment a foot comes down. */
  update({ speed, forward, side, yaw, crouching, strain }: Motion, seconds: number): boolean {
    const running = speed > MOVEMENT.walk * 1.15;
    let landed = false;
    if (speed < 0.25) {
      // Both feet settle, ready for the next step to come soon.
      const rest = Math.floor(this.steps) + 0.4;
      this.steps += (rest - this.steps) * (1 - Math.exp(-6 * seconds));
    } else {
      const before = Math.floor(this.steps);
      this.steps += (speed * seconds) / (crouching ? GAIT.stride.crouch : running ? GAIT.stride.run : GAIT.stride.walk);
      landed = Math.floor(this.steps) > before;
    }

    const wanted = speed < 0.25 ? 0 : speed <= MOVEMENT.walk ? speed / MOVEMENT.walk : 1 + (speed - MOVEMENT.walk) / (MOVEMENT.run - MOVEMENT.walk);
    this.effort += (Math.min(2, wanted) - this.effort) * (1 - Math.exp(-(wanted > this.effort ? 8 : 6) * seconds));
    const run = Math.max(0, this.effort - 1), walk = Math.min(1, this.effort) - run;
    const mix = (key: 'up' | 'side' | 'roll' | 'pitch') => (GAIT.walk[key] * walk + GAIT.run[key] * run) * (crouching ? GAIT.crouched : 1);

    // Lowest just after a foot lands, highest while the other leg swings past.
    const cycle = this.steps * Math.PI;
    if (landed) this.dip.push(-(0.05 + 0.13 * run) * (crouching ? 0.4 : 1));
    this.dip.step(0, seconds);
    // Leans into a sideways step and into a quick turn, and tips when starting or stopping.
    const turned = this.lastYaw === null ? 0 : Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)) / seconds;
    this.lastYaw = yaw;
    const turn = Math.max(-1, Math.min(1, turned / 4)) * Math.min(1, this.effort);
    this.lean.step((-side / MOVEMENT.walk) * GAIT.lean + turn * GAIT.turnLean, seconds);
    this.tip.step(Math.max(-1, Math.min(1, (this.lastForward - forward) / seconds / 12)) * GAIT.tip, seconds);
    this.lastForward = forward;

    this.breath += seconds * (1.35 + 2.6 * strain);
    const chest = Math.sin(this.breath) * GAIT.breath * (1 + 2.2 * strain) * (1 - 0.6 * Math.min(1, this.effort));

    const { head } = this;
    head.up = -Math.cos(cycle * 2 - 0.5) * mix('up') + this.dip.value * 0.3 + chest;
    head.side = Math.sin(cycle) * mix('side');
    head.forward = Math.sin(cycle * 2) * mix('up') * 0.35;
    head.roll = -Math.sin(cycle) * mix('roll') + this.lean.value;
    head.pitch = Math.sin(cycle * 2 - 0.9) * mix('pitch') + this.tip.value + chest * 0.35;
    return landed;
  }
}
