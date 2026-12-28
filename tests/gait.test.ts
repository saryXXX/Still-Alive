import { describe, expect, it } from 'vitest';
import { GAIT, MOVEMENT } from '../src/balance/movement';
import { Gait, strideAt, type Footfall, type Motion } from '../src/player/Gait';

const still: Motion = { speed: 0, forward: 0, side: 0, yaw: 0, crouching: false, strain: 0 };
const at = (speed: number, more: Partial<Motion> = {}): Motion => ({ ...still, speed, forward: speed, ...more });

function walk(gait: Gait, motion: Motion, seconds: number, each: (landed: Footfall | null) => void = () => {}): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) each(gait.update(motion, 1 / 60));
}

describe('Gait', () => {
  it('sets a foot down once per step length, and faster steps are longer', () => {
    for (const [speed, stride, crouching] of [[MOVEMENT.walk, GAIT.stride.walk, false], [MOVEMENT.run, GAIT.stride.run, false], [MOVEMENT.crouch, GAIT.stride.crouch, true]] as const) {
      let feet = 0;
      walk(new Gait(), at(speed, { crouching }), 10, (landed) => { if (landed) feet++; });
      expect(Math.abs(feet - (speed * 10) / stride), String(speed)).toBeLessThanOrEqual(1);
    }
  });

  it('lowers the head when a foot lands and lifts it between two steps', () => {
    const gait = new Gait();
    walk(gait, at(MOVEMENT.walk), 2);
    const landing: number[] = [], between: number[] = [];
    walk(gait, at(MOVEMENT.walk), 4, () => { const part = gait.steps % 1; if (part < 0.12) landing.push(gait.head.up); else if (part > 0.5 && part < 0.66) between.push(gait.head.up); });
    expect(Math.max(...landing)).toBeLessThan(Math.min(...between));
  });

  it('moves more when running, less when crouched, and never far enough to feel ill', () => {
    const range = (motion: Motion) => {
      const gait = new Gait(); let high = -1, low = 1, tilt = 0;
      walk(gait, motion, 2);
      walk(gait, motion, 6, () => { high = Math.max(high, gait.head.up); low = Math.min(low, gait.head.up); tilt = Math.max(tilt, Math.abs(gait.head.roll), Math.abs(gait.head.pitch)); });
      expect(tilt).toBeLessThan(0.035);
      return (high - low) / 2;
    };
    const walking = range(at(MOVEMENT.walk)), running = range(at(MOVEMENT.run)), crouched = range(at(MOVEMENT.crouch, { crouching: true }));
    expect(crouched).toBeLessThan(walking);
    expect(walking).toBeLessThan(running);
    expect(running).toBeLessThan(0.06);
  });

  it('draws the other foot up quietly after stopping, and then stands still', () => {
    const gait = new Gait(), falls: Footfall[] = [];
    walk(gait, at(MOVEMENT.run), 3, (landed) => { if (landed) falls.push(landed); });
    const last = falls.at(-1)!;
    falls.length = 0;
    walk(gait, still, 3, (landed) => { if (landed) falls.push(landed); });
    expect(falls).toHaveLength(1);
    expect(falls[0]!.foot).toBe(-last.foot);
    expect(falls[0]!.force).toBeLessThan(0.2);
    expect(gait.effort).toBeLessThan(0.01);
    expect(Math.abs(gait.head.side)).toBeLessThan(0.001);
    expect(Math.abs(gait.head.up)).toBeLessThan(0.004);
  });

  it('left and right take turns, in the rhythm of real people', () => {
    for (const [speed, least, most] of [[MOVEMENT.walk, 110, 135], [MOVEMENT.run, 155, 180]] as const) {
      const feet: number[] = [];
      walk(new Gait(), at(speed), 60, (landed) => { if (landed) feet.push(landed.foot); });
      expect(feet.length).toBeGreaterThan(least);
      expect(feet.length).toBeLessThan(most);
      expect(feet.every((foot, i) => !i || foot === -feet[i - 1]!)).toBe(true);
    }
    // No jump in the length of a step when walking turns into running.
    for (let v = 0.3; v < MOVEMENT.run; v += 0.05) expect(strideAt(v + 0.05, false) - strideAt(v, false)).toBeLessThan(0.06);
  });

  it('never jerks: not when a foot lands, nor when starting, stopping or turning', () => {
    const gait = new Gait(), speeds = { up: 0, side: 0, pitch: 0, yaw: 0, roll: 0 }, keys = Object.keys(speeds) as (keyof typeof speeds)[];
    const last = { ...speeds }, before = { ...speeds };
    let speed = 0, most = 0;
    for (let i = 0; i < 60 * 24; i++) {
      const t = i / 60, wanted = t % 8 < 3 ? MOVEMENT.walk : t % 8 < 6 ? MOVEMENT.run : 0;
      speed += (wanted - speed) * (1 - Math.exp(-(wanted > speed ? MOVEMENT.start : MOVEMENT.stop) / 60));
      gait.update(at(speed, { yaw: Math.sin(t * 2) }), 1 / 60);
      for (const key of keys) {
        const now = gait.head[key], pace = (now - last[key]) * 60;
        // Change of speed from one sixtieth of a second to the next: metres or radians per second.
        if (i > 2) most = Math.max(most, Math.abs(pace - before[key]));
        before[key] = pace;
        last[key] = now;
      }
    }
    expect(most).toBeLessThan(0.32);
  });

  it('what is ahead stays nearly still in the picture', () => {
    const gait = new Gait();
    walk(gait, at(MOVEMENT.walk), 2);
    let free = 0, held = 0;
    walk(gait, at(MOVEMENT.walk), 3, () => {
      const { side, yaw } = gait.head;
      free = Math.max(free, Math.abs(Math.atan(side / GAIT.gaze)));
      held = Math.max(held, Math.abs(Math.atan(side / GAIT.gaze) - yaw));
    });
    expect(held).toBeLessThan(free * 0.3);
  });

  it('can be drawn at any moment between two updates', () => {
    const gait = new Gait();
    walk(gait, at(MOVEMENT.walk), 2);
    const from = { ...gait.at(1) };
    gait.update(at(MOVEMENT.walk), 1 / 60);
    expect(gait.at(0).side).toBeCloseTo(from.side, 9);
    expect(gait.at(0.5).side).toBeCloseTo((from.side + gait.head.side) / 2, 9);
  });

  it('leans into a sideways step', () => {
    const gait = new Gait();
    let roll = 0;
    walk(gait, { ...still, speed: MOVEMENT.walk, side: MOVEMENT.walk }, 4, () => { roll += gait.head.roll / 240; });
    expect(roll).toBeLessThan(-0.008);
  });

  it('breathes harder when out of breath', () => {
    const range = (strain: number) => { const gait = new Gait(); let most = 0; walk(gait, { ...still, strain }, 8, () => { most = Math.max(most, gait.head.up); }); return most; };
    expect(range(1)).toBeGreaterThan(range(0) * 2);
  });
});
