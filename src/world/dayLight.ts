import type { Conditions } from '../core/Weather';

/** Colours of the sky and light through the day, blended between key hours. */
export type Rgb = readonly [number, number, number];
export interface DayLight { zenith: Rgb; horizon: Rgb; sun: Rgb; ambient: Rgb; }

const KEYS: readonly (DayLight & { hour: number })[] = [
  { hour: 0, zenith: [0.008, 0.013, 0.026], horizon: [0.03, 0.042, 0.066], sun: [0.02, 0.03, 0.05], ambient: [0.012, 0.018, 0.032] },
  { hour: 5, zenith: [0.012, 0.02, 0.042], horizon: [0.06, 0.072, 0.1], sun: [0.03, 0.04, 0.06], ambient: [0.018, 0.026, 0.044] },
  { hour: 7, zenith: [0.09, 0.14, 0.21], horizon: [0.52, 0.4, 0.32], sun: [0.75, 0.5, 0.33], ambient: [0.075, 0.095, 0.125] },
  { hour: 10, zenith: [0.2, 0.29, 0.38], horizon: [0.55, 0.59, 0.6], sun: [0.68, 0.65, 0.58], ambient: [0.18, 0.21, 0.235] },
  { hour: 16, zenith: [0.19, 0.27, 0.36], horizon: [0.56, 0.56, 0.54], sun: [0.7, 0.62, 0.5], ambient: [0.165, 0.19, 0.215] },
  { hour: 19, zenith: [0.055, 0.075, 0.14], horizon: [0.42, 0.24, 0.19], sun: [0.55, 0.27, 0.17], ambient: [0.05, 0.058, 0.09] },
  { hour: 21, zenith: [0.012, 0.018, 0.038], horizon: [0.052, 0.058, 0.088], sun: [0.03, 0.036, 0.058], ambient: [0.017, 0.023, 0.04] },
  { hour: 24, zenith: [0.008, 0.013, 0.026], horizon: [0.03, 0.042, 0.066], sun: [0.02, 0.03, 0.05], ambient: [0.012, 0.018, 0.032] },
];

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t,
];

export function dayLightAt(hours: number): DayLight {
  const h = ((hours % 24) + 24) % 24;
  const next = KEYS.findIndex((key) => key.hour > h);
  const to = KEYS[next]!;
  const from = KEYS[next - 1]!;
  const linear = (h - from.hour) / (to.hour - from.hour);
  const t = linear * linear * (3 - 2 * linear);
  return {
    zenith: mix(from.zenith, to.zenith, t),
    horizon: mix(from.horizon, to.horizon, t),
    sun: mix(from.sun, to.sun, t),
    ambient: mix(from.ambient, to.ambient, t),
  };
}

const RISE = 6.5, SET = 19.5;
/** The hour at which the light of an equinox looks like the light of `hours` on a day with this sunrise and sunset. */
export function asEquinox(hours: number, { rise, set }: { rise: number; set: number }): number {
  if (hours < rise) return (hours * RISE) / rise;
  if (hours < set) return RISE + ((hours - rise) / (set - rise)) * (SET - RISE);
  return SET + ((hours - set) / (24 - set)) * (24 - SET);
}

const grey = ([r, g, b]: Rgb, tint: Rgb = [1, 1, 1]): Rgb => { const l = 0.24 * r + 0.62 * g + 0.14 * b; return [l * tint[0], l * tint[1], l * tint[2]]; };
const times = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];
const COLD: Rgb = [0.95, 0.99, 1.07];

/** The same light through clouds, fog and falling water. `flash` is lightning, 0 to 1. */
export function throughWeather(light: DayLight, { cloud, fog, storm, cover, name }: Pick<Conditions, 'cloud' | 'fog' | 'storm' | 'cover' | 'name'>, flash = 0): DayLight {
  const dull = Math.max(cloud, fog), dark = 1 - 0.4 * storm;
  let horizon = times(mix(light.horizon, grey(light.horizon, COLD), 0.88 * dull), (1 - 0.14 * cloud) * dark);
  let zenith = times(mix(light.zenith, mix(grey(light.zenith, COLD), horizon, 0.45), 0.9 * dull), dark);
  // Without a sun the light comes from everywhere at once.
  let ambient = times(mix(light.ambient, mix(grey(light.ambient, COLD), grey(light.horizon, COLD), 0.12), 0.85 * dull), (1 - 0.06 * cloud) * (1 - 0.3 * storm));
  let sun = times(mix(light.sun, grey(light.sun, COLD), 0.8 * dull), 1 - 0.9 * dull);
  if (name === 'heat') horizon = [horizon[0] * 1.08, horizon[1] * 1.02, horizon[2] * 0.9];
  zenith = mix(zenith, horizon, 0.9 * fog);
  // Snow throws the light back up.
  ambient = times(ambient, 1 + 0.35 * cover);
  if (flash > 0) {
    const add = (a: Rgb, k: number): Rgb => [a[0] + 0.52 * k * flash, a[1] + 0.6 * k * flash, a[2] + 0.82 * k * flash];
    horizon = add(horizon, 0.8); zenith = add(zenith, 0.9); ambient = add(ambient, 0.3); sun = add(sun, 0.35);
  }
  return { zenith, horizon, sun, ambient };
}
