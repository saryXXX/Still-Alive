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
