import { describe, expect, it } from 'vitest';
import { GAIT, MOVEMENT } from '../src/balance/movement';
import { Gait, type Motion } from '../src/player/Gait';

const still: Motion = { speed: 0, forward: 0, side: 0, yaw: 0, crouching: false, strain: 0 };
const at = (speed: number, more: Partial<Motion> = {}): Motion => ({ ...still, speed, forward: speed, ...more });

function walk(gait: Gait, motion: Motion, seconds: number, each: (landed: boolean) => void = () => {}): void {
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
      const gait = new Gait(); let most = 0, tilt = 0;
      walk(gait, motion, 6, () => { most = Math.max(most, Math.abs(gait.head.up)); tilt = Math.max(tilt, Math.abs(gait.head.roll), Math.abs(gait.head.pitch)); });
      expect(tilt).toBeLessThan(0.035);
      return most;
    };
    const walking = range(at(MOVEMENT.walk)), running = range(at(MOVEMENT.run)), crouched = range(at(MOVEMENT.crouch, { crouching: true }));
    expect(crouched).toBeLessThan(walking);
    expect(walking).toBeLessThan(running);
    expect(running).toBeLessThan(0.06);
  });

  it('settles after stopping, without another footstep', () => {
    const gait = new Gait();
    walk(gait, at(MOVEMENT.run), 3);
    let feet = 0;
    walk(gait, still, 3, (landed) => { if (landed) feet++; });
    expect(feet).toBe(0);
    expect(gait.effort).toBeLessThan(0.01);
    expect(Math.abs(gait.head.side)).toBeLessThan(0.001);
    expect(Math.abs(gait.head.up)).toBeLessThan(0.004);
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
