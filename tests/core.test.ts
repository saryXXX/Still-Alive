import { describe, expect, it } from 'vitest';
import { AdaptiveResolution } from '../src/core/AdaptiveResolution';
import { EventBus } from '../src/core/EventBus';
import { GameClock } from '../src/core/GameClock';
import { FIXED_STEP, GameLoop } from '../src/core/GameLoop';
import { dayLightAt } from '../src/world/dayLight';

const options = { dayLengthMinutes: 60, startMinute: 7 * 60 };

describe('GameClock', () => {
  it('starts on day 1 at the start time', () => {
    const clock = new GameClock(options);
    expect([clock.day, clock.label]).toEqual([1, '07:00']);
  });

  it('passes one game day in 60 real minutes', () => {
    const clock = new GameClock(options);
    for (let i = 0; i < 60 * 60 * 60; i++) clock.advanceSeconds(1 / 60);
    expect(clock.day).toBe(2);
    expect(clock.hours).toBeCloseTo(7, 3);
  });

  it('reports every hour and day when a long time is skipped', () => {
    const bus = new EventBus();
    const hours: number[] = [];
    const days: number[] = [];
    bus.on('clock:hour', ({ hour }) => hours.push(hour));
    bus.on('clock:day', ({ day }) => days.push(day));
    new GameClock({ ...options, startMinute: 22 * 60 }, bus).advanceMinutes(27 * 60);
    expect(hours).toHaveLength(27);
    expect(hours.slice(0, 3)).toEqual([23, 0, 1]);
    expect(days).toEqual([2, 3]);
  });

  it('never runs backwards', () => {
    expect(() => new GameClock(options).advanceMinutes(-1)).toThrow(RangeError);
  });
});

describe('GameLoop', () => {
  const simulate = (fps: number) => {
    let steps = 0;
    const loop = new GameLoop(() => steps++, () => {});
    for (let i = 0; i < fps; i++) loop.advance(1 / fps);
    return steps * FIXED_STEP;
  };

  it('simulates the same time at 30, 60 and 144 FPS', () => {
    for (const fps of [30, 60, 144]) expect(Math.abs(simulate(fps) - 1)).toBeLessThan(FIXED_STEP * 1.5);
  });

  it('limits catch-up after a long pause', () => {
    let steps = 0;
    new GameLoop(() => steps++, () => {}).advance(120);
    expect(steps).toBeLessThanOrEqual(15);
  });
});

describe('EventBus', () => {
  it('stops calling a removed listener', () => {
    const bus = new EventBus();
    let calls = 0;
    const off = bus.on('clock:day', () => calls++);
    bus.emit('clock:day', { day: 2 });
    off();
    bus.emit('clock:day', { day: 3 });
    expect(calls).toBe(1);
  });
});

describe('dayLightAt', () => {
  it('gives a colour for every hour, brighter by day, and joins up at midnight', () => {
    for (let h = 0; h <= 48; h += 0.25) expect(dayLightAt(h).horizon.every(Number.isFinite)).toBe(true);
    expect(dayLightAt(12).ambient[1]).toBeGreaterThan(dayLightAt(1).ambient[1] * 5);
    expect(dayLightAt(23.9999).zenith[2]).toBeCloseTo(dayLightAt(0).zenith[2], 3);
  });
});

describe('AdaptiveResolution', () => {
  const play = (r: AdaptiveResolution, fps: number, seconds: number) => { for (let i = 0; i < fps * seconds; i++) r.frame(1 / fps); };

  it('stays sharp when smooth, drops when slow, and ignores hidden-tab frames', () => {
    const r = new AdaptiveResolution();
    play(r, 60, 5);
    play(r, 1, 20);
    expect(r.scale).toBe(1);
    // A graphics chip with too many pixels to fill: fewer of them come quicker.
    for (let i = 0; i < 10; i++) play(r, 22 / r.scale ** 1.5, 1.1);
    expect(r.scale).toBe(0.6);
  });

  it('keeps the picture sharp where fewer pixels do not make it any quicker', () => {
    const r = new AdaptiveResolution(), seen: number[] = [];
    for (let i = 0; i < 60; i++) { play(r, 45, 1.05); seen.push(r.scale); }
    expect(seen.filter((scale) => scale < 1).length).toBeLessThan(3);
    expect(r.scale).toBe(1);
    // Only slow, not unplayable: the graphics level stays as well.
    expect(r.struggling).toBe(0);
    play(r, 30, 10);
    expect(r.struggling).toBeGreaterThan(6);
  });

  it('gets sharper again after a while', () => {
    const r = new AdaptiveResolution();
    play(r, 40, 1.05);
    const low = r.scale;
    play(r, 60, 20);
    expect(r.scale).toBeGreaterThan(low);
  });
});
