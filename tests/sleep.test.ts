import { describe, expect, it } from 'vitest';
import { MOVEMENT } from '../src/balance/movement';
import { SLEEP } from '../src/balance/needs';
import { FIXED_STEP } from '../src/core/GameLoop';
import type { Waking } from '../src/core/Run';
import { NO_INPUT } from '../src/player/PlayerController';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { lookAt, run, wait } from './apartmentHelpers';

/** Sleeps to the end in screen-sized steps. */
const sleepAll = (step = 2.7): Waking | null => { let how: Waking | null = null; while (run.sleeping && !how) how = run.sleepOn(step); return how; };

describe('the bed', () => {
  it('is in reach from the start and offers sleep', () => {
    expect(lookAt(1.5, 0.55, 2.4)).toBe('bed');
    expect(run.use()).toEqual({ sleep: true });
  });

  it('still takes things put down on it', () => {
    lookAt(1.7, 0.6, 2.4);
    run.belongings.stock('pockets', 'apple', 1);
    const { uid } = run.belongings.store('pockets').stacks.at(-1)!;
    const [ex, ey, ez] = run.eye, d = [1.7 + O[0] - ex, 0.6 + O[1] - ey, 2.4 + O[2] - ez] as const;
    expect(run.drop(uid, Math.atan2(-d[0], -d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2])))).toBe(true);
    expect([...run.belongings.loose.values()].at(-1)!.at[1]).toBeGreaterThan(0.4);
  });
});

describe('sleeping', () => {
  it('moves time on by the hours chosen, rests the player, and uses food and water', () => {
    Object.assign(run.needs, { rest: 0.3, food: 0.9, water: 0.9 });
    const from = run.clock.totalMinutes;
    run.sleep(8);
    expect(sleepAll()).toBe('rested');
    expect(run.clock.totalMinutes - from).toBeCloseTo(480);
    expect(run.needs.rest).toBeCloseTo(0.3 + 8 * SLEEP.perHour, 2);
    expect(run.needs.water).toBeLessThan(0.9);
    expect(run.needs.food).toBeLessThan(0.9);
    expect(run.sleeping).toBeNull();
  });

  it('skips nothing: food ages and the power goes out on time', () => {
    const seen: string[] = [];
    let hours = 0;
    run.bus.on('clock:hour', () => hours++);
    run.bus.on('city:cut', ({ what }) => seen.push(`${what} ${run.clock.label}`));
    run.clock.advanceMinutes(((60 - 1) * 24 + 18) * 60 - run.clock.totalMinutes);
    hours = 0;
    Object.assign(run.needs, { rest: 0.3, food: 0.9, water: 0.9 });
    run.sleep(8);
    sleepAll();
    expect(hours).toBe(8);
    expect(seen).toEqual(['power 20:00']);
  });

  it('is cut short when thirst runs out', () => {
    Object.assign(run.needs, { rest: 0.1, water: 0.05 });
    const from = run.clock.totalMinutes;
    run.sleep(10);
    expect(sleepAll()).toBe('woken');
    expect(run.clock.totalMinutes - from).toBeLessThan(600);
    expect(run.needs.water).toBe(0);
  });

  it('can be the last one, for someone nearly dead', () => {
    let cause = '';
    run.bus.on('player:died', (event) => { cause = event.cause; });
    Object.assign(run.needs, { water: 0, health: 0.05, rest: 0.1 });
    run.sleep(10);
    expect(sleepAll()).toBeNull();
    expect(cause).toBe('thirst');
    const at = run.clock.totalMinutes;
    wait(1);
    expect(run.clock.totalMinutes).toBe(at);
  });

  it('comes by itself when the player never lies down, and rests less than a bed', () => {
    Object.assign(run.needs, { rest: 0.0001, food: 1, water: 1 });
    wait(3);
    expect(run.exhausted).toBe(true);
    run.collapse();
    expect(run.exhausted).toBe(false);
    expect(sleepAll()).toBe('floor');
    expect(run.needs.rest).toBeCloseTo(SLEEP.collapse.hours * SLEEP.perHour * SLEEP.collapse.quality, 2);
    expect(run.eye[1] - run.player.position.y).toBeLessThan(0.5);
    wait(4);
    expect(run.eye[1] - run.player.position.y).toBeCloseTo(MOVEMENT.standHeight - MOVEMENT.eyeDrop, 1);
  });
});

it('holding the run key against a wall costs no breath, running does', () => {
  // Into the bed frame, then across the room.
  const go = (yaw: number, seconds: number) => { for (let i = 0; i < seconds * 60; i++) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1, run: true }, yaw, 0); };
  go(Math.PI / 2, 3);
  run.needs.stamina = 1;
  go(Math.PI / 2, 2);
  expect(run.needs.stamina).toBe(1);
  go(-Math.PI / 2, 0.4);
  expect(run.needs.stamina).toBeLessThan(1);
});
