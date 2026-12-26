import { describe, expect, it } from 'vitest';
import { cutSteps } from '../src/audio/AudioManager';
import steps from '../src/audio/steps.json';
import { RATE, SOUND_NAMES, isLoop, synthesize, variantsOf } from '../src/audio/synth';

const level = (x: Float32Array) => Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length);

describe('generated sounds', () => {
  for (const name of SOUND_NAMES) it(name, () => {
    for (let variant = 0; variant < variantsOf(name); variant++) {
      const x = synthesize(name, variant);
      let peak = 0;
      for (const v of x) { if (!Number.isFinite(v)) throw new Error(`${name} ${variant} is broken`); peak = Math.max(peak, Math.abs(v)); }
      expect(peak).toBeGreaterThan(0.2);
      expect(peak).toBeLessThanOrEqual(0.8);
      expect(level(x)).toBeGreaterThan(0.005);
      if (isLoop(name)) {
        // No jump where the end meets the start: not larger than jumps inside the sound.
        let widest = 0;
        for (let i = 1; i < RATE; i++) widest = Math.max(widest, Math.abs(x[i]! - x[i - 1]!));
        expect(Math.abs(x[0]! - x.at(-1)!)).toBeLessThanOrEqual(widest * 1.5 + 0.01);
      } else {
        // Starting or stopping never clicks.
        expect(Math.abs(x[0]!)).toBeLessThan(0.02);
        expect(Math.abs(x.at(-1)!)).toBeLessThan(0.02);
      }
    }
    // Always the same, so what was checked is what is heard.
    expect(synthesize(name)).toEqual(synthesize(name));
  });

  it('recorded footsteps take the place of every generated one, however much silence the browser adds', () => {
    for (const [name, count] of Object.entries(steps.names)) expect(variantsOf(name as 'stepWood'), name).toBe(count);
    const slot = steps.slot * RATE, total = Object.values(steps.names).reduce((a, b) => a + b);
    for (const late of [0, 1105]) {
      const all = new Float32Array(total * slot + late);
      for (let k = 0; k < total; k++) for (let i = 0; i < 9000; i++) all[late + k * slot + steps.lead * RATE + i] = Math.exp(-i / 2000) * (i % 2 ? 0.5 : -0.5);
      const cut = [...cutSteps(all)];
      expect(cut).toHaveLength(total);
      for (const { samples } of cut) {
        const first = samples.findIndex((x) => Math.abs(x) > 0.2);
        expect(first).toBeGreaterThan(40);
        expect(first).toBeLessThan(0.004 * RATE);
        expect(samples[0]).toBe(0);
        expect(samples.at(-1)).toBeCloseTo(0, 9);
      }
    }
  });

  it('versions of a sound differ', () => {
    for (const name of ['stepWood', 'cough', 'bite'] as const) expect(synthesize(name, 0)).not.toEqual(synthesize(name, 1));
  });
});
