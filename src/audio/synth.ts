import { seeded } from '../core/random';

/** Samples per second of every generated sound. */
export const RATE = 32000;
type Random = () => number;
type Curve = (t: number) => number;

// ---------------------------------------------------------------- building blocks

const silence = (seconds: number) => new Float32Array(Math.round(seconds * RATE));
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

/** One resonant filter (Chamberlin state variable, two passes for stability). */
class Filter {
  private low = 0;
  private band = 0;
  constructor(private readonly kind: 'low' | 'band' | 'high', public hz: number, public q = 0.7) {}
  run(x: number): number {
    const f = 2 * Math.sin((Math.PI * clamp(this.hz, 10, RATE * 0.24)) / (RATE * 2));
    const damp = 1 / this.q;
    let high = 0;
    for (let i = 0; i < 2; i++) {
      this.low += f * this.band;
      high = x - this.low - damp * this.band;
      this.band += f * high;
    }
    return this.kind === 'low' ? this.low : this.kind === 'band' ? this.band * damp : high;
  }
}

/** Adds filtered noise shaped by `loud`, from second `at` on. */
function hiss(out: Float32Array, random: Random, at: number, seconds: number, filter: Filter, loud: Curve, hz?: Curve): void {
  const from = Math.round(at * RATE), n = Math.min(out.length - from, Math.round(seconds * RATE));
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    if (hz && i % 32 === 0) filter.hz = hz(t);
    out[from + i]! += filter.run(random() * 2 - 1) * loud(t);
  }
}

/** Something struck: a few tones that each ring and die away. This is what makes wood sound like wood. */
function strike(out: Float32Array, random: Random, at: number, loud: number, tones: readonly (readonly [hz: number, seconds: number, level: number])[]): void {
  const from = Math.round(at * RATE);
  for (const [hz, seconds, level] of tones) {
    const f = hz * (0.96 + random() * 0.08), phase = random() * 0.6, n = Math.min(out.length - from, Math.round(seconds * 5 * RATE));
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      out[from + i]! += Math.sin(2 * Math.PI * f * t + phase) * Math.exp(-t / seconds) * Math.min(1, t * 900) * level * loud;
    }
  }
}

/** Short knock of noise that goes with every impact. */
const tick = (out: Float32Array, random: Random, at: number, loud: number, hz: number, seconds = 0.012) =>
  hiss(out, random, at, seconds * 6, new Filter('band', hz, 0.8), (t) => Math.exp(-t / seconds) * loud);

const swell = (seconds: number, rise: number, fall: number): Curve => (t) => clamp(t / rise, 0, 1) * clamp((seconds - t) / fall, 0, 1);

/** A tone whose pitch follows a curve. */
function tone(out: Float32Array, at: number, seconds: number, hz: Curve, loud: Curve, wave: (phase: number) => number = (p) => Math.sin(2 * Math.PI * p)): void {
  const from = Math.round(at * RATE), n = Math.min(out.length - from, Math.round(seconds * RATE));
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    phase += hz(t) / RATE;
    out[from + i]! += wave(phase % 1) * loud(t);
  }
}

/** Air pushed through a throat: pulses of `hz` plus breath, shaped by three moving resonances. */
function throat(out: Float32Array, random: Random, at: number, seconds: number, hz: Curve, loud: Curve, breath: number, mouth: (t: number) => readonly [number, number, number]): void {
  const from = Math.round(at * RATE), n = Math.min(out.length - from, Math.round(seconds * RATE));
  const rooms = [new Filter('band', 500, 6), new Filter('band', 1400, 8), new Filter('band', 2500, 9)];
  let phase = 0, shake = 1;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    phase += (hz(t) * shake) / RATE;
    if (phase >= 1) { phase -= 1; shake = 0.985 + random() * 0.03; }
    if (i % 32 === 0) mouth(t).forEach((f, k) => { rooms[k]!.hz = f; });
    // Opens slowly, closes fast, like vocal cords.
    const pulse = phase < 0.6 ? Math.sin((phase / 0.6) * Math.PI) ** 2 : -0.35 * Math.sin(((phase - 0.6) / 0.4) * Math.PI);
    const air = pulse * (1 - breath) + (random() * 2 - 1) * breath;
    out[from + i]! += (rooms[0]!.run(air) + rooms[1]!.run(air) * 0.6 + rooms[2]!.run(air) * 0.32) * loud(t);
  }
}

/** Makes the end run into the start, so it can repeat for ever. */
function loop(source: Float32Array, blend = 1): Float32Array {
  const n = Math.round(blend * RATE), out = source.slice(0, source.length - n);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    out[i] = source[i]! * Math.sqrt(t) + source[out.length + i]! * Math.sqrt(1 - t);
  }
  return out;
}

/** Removes any offset, softens both ends and sets the loudest point. */
function finish(out: Float32Array, peak: number, fade = true): Float32Array {
  let top = 1e-9, last = 0, lastOut = 0;
  // A loop starts as if it had already been running, or its start would not fit its end.
  if (!fade) for (const x of out) { lastOut = x - last + 0.997 * lastOut; last = x; }
  for (let i = 0; i < out.length; i++) {
    const x = out[i]!;
    lastOut = x - last + 0.997 * lastOut;
    last = x;
    out[i] = lastOut;
    top = Math.max(top, Math.abs(lastOut));
  }
  const n = fade ? Math.min(out.length >> 2, Math.round(0.012 * RATE)) : 0;
  for (let i = 0; i < out.length; i++) {
    const soft = n ? Math.min(1, i / (n * 0.15), (out.length - 1 - i) / n) : 1;
    out[i] = (out[i]! / top) * peak * soft;
  }
  return out;
}

// ---------------------------------------------------------------- the sounds

const WOOD = [[92, 0.05, 1], [178, 0.034, 0.7], [340, 0.022, 0.4], [690, 0.012, 0.2]] as const;
const PANEL = [[148, 0.045, 1], [262, 0.035, 0.7], [520, 0.02, 0.4], [1130, 0.009, 0.2]] as const;
const LATCH = [[1450, 0.012, 0.6], [2350, 0.009, 0.5], [3900, 0.006, 0.3]] as const;
const STEEL = [[410, 0.09, 0.7], [870, 0.07, 0.5], [1630, 0.05, 0.35], [2790, 0.03, 0.2]] as const;

function step(random: Random, floor: 'wood' | 'stone' | 'soft'): Float32Array {
  const out = silence(0.4), toe = 0.075 + random() * 0.03;
  const [heel, sole, body] = { wood: [900, 0.012, WOOD], stone: [1700, 0.009, [[120, 0.02, 0.8], [260, 0.012, 0.4]] as const], soft: [380, 0.02, [[74, 0.04, 0.9]] as const] }[floor] as [number, number, readonly (readonly [number, number, number])[]];
  strike(out, random, 0.004, 0.55, body);
  tick(out, random, 0.004, floor === 'soft' ? 0.5 : 0.75, heel * (0.9 + random() * 0.2), sole);
  strike(out, random, toe, 0.22, body);
  tick(out, random, toe, floor === 'soft' ? 0.3 : 0.42, heel * 1.5, sole * 1.3);
  // The sole rolls off the floor.
  hiss(out, random, 0.05, 0.16, new Filter('band', floor === 'stone' ? 2600 : 1500, 0.6), (t) => Math.sin((t / 0.16) * Math.PI) * 0.06);
  if (floor === 'wood' && random() < 0.4) creak(out, random, 0.09, 0.2, 0.12, 330);
  return out;
}

/** Dry wood or a hinge: many tiny slips, one after another. */
function creak(out: Float32Array, random: Random, at: number, seconds: number, loud: number, hz: number): void {
  let t = 0;
  const bend = 0.7 + random() * 0.6;
  while (t < seconds) {
    const here = t / seconds;
    strike(out, random, at + t, loud * Math.sin(here * Math.PI) * (0.5 + random() * 0.5), [[hz * (1 + here * 0.25), 0.006, 0.7], [hz * 2.6, 0.004, 0.5], [hz * 5.1, 0.002, 0.3]]);
    t += (0.011 + random() * 0.009) * (1 + bend * here);
  }
}

function slide(out: Float32Array, random: Random, at: number, seconds: number, hz: number, loud: number): void {
  hiss(out, random, at, seconds, new Filter('band', hz, 0.9), (t) => swell(seconds, 0.05, 0.12)(t) * loud * (0.75 + 0.25 * Math.sin(t * 90)), (t) => hz * (1 + 0.35 * (t / seconds)));
}

function cough(random: Random): Float32Array {
  const out = silence(2.1), times = random() < 0.5 ? 3 : 2;
  let at = 0.05;
  for (let i = 0; i < times; i++) {
    const long = i === times - 1 ? 0.42 : 0.24, pitch = 165 + random() * 50, loud = 1 - i * 0.14;
    tick(out, random, at, 0.9 * loud, 1100, 0.01);
    throat(out, random, at, long, (t) => pitch * (1.2 - 0.5 * (t / long)), (t) => loud * Math.min(1, t * 140) * Math.exp(-t * (i === times - 1 ? 9 : 14)), 0.62,
      (t) => [760 - 200 * (t / long), 1350 - 180 * (t / long), 2550]);
    at += long + 0.09 + random() * 0.16;
  }
  return out;
}

function make(seconds: number, build: (out: Float32Array) => void): Float32Array { const out = silence(seconds); build(out); return out; }

interface Recipe { make: (random: Random) => Float32Array; peak: number; variants?: number; loops?: number; }

const RECIPES = {
  stepWood: { variants: 5, peak: 0.5, make: (r) => step(r, 'wood') },
  stepStone: { variants: 5, peak: 0.5, make: (r) => step(r, 'stone') },
  stepSoft: { variants: 4, peak: 0.4, make: (r) => step(r, 'soft') },
  doorOpen: { variants: 2, peak: 0.6, make: (r) => make(0.95, (o) => { strike(o, r, 0.01, 0.5, LATCH); strike(o, r, 0.07, 0.35, LATCH); tick(o, r, 0.075, 0.4, 900); strike(o, r, 0.08, 0.3, PANEL); creak(o, r, 0.16, 0.55, 0.2, 290); }) },
  doorShut: { variants: 2, peak: 0.75, make: (r) => make(0.7, (o) => { strike(o, r, 0.01, 1, [[68, 0.09, 1], ...WOOD]); tick(o, r, 0.01, 0.7, 700, 0.02); strike(o, r, 0.03, 0.4, LATCH); strike(o, r, 0.085, 0.18, PANEL); }) },
  drawerOpen: { variants: 2, peak: 0.45, make: (r) => make(0.6, (o) => { strike(o, r, 0.01, 0.25, PANEL); slide(o, r, 0.02, 0.44, 620, 0.5); strike(o, r, 0.46, 0.5, WOOD); }) },
  drawerShut: { variants: 2, peak: 0.55, make: (r) => make(0.45, (o) => { strike(o, r, 0.01, 0.9, WOOD); strike(o, r, 0.018, 0.4, PANEL); tick(o, r, 0.01, 0.5, 800, 0.015); }) },
  cupboardOpen: { variants: 2, peak: 0.4, make: (r) => make(0.45, (o) => { tick(o, r, 0.01, 0.6, 1500); strike(o, r, 0.01, 0.4, PANEL); creak(o, r, 0.08, 0.25, 0.1, 520); }) },
  cupboardShut: { variants: 2, peak: 0.5, make: (r) => make(0.4, (o) => { strike(o, r, 0.01, 0.9, PANEL); tick(o, r, 0.01, 0.6, 1100, 0.012); strike(o, r, 0.06, 0.2, PANEL); }) },
  slideOpen: { peak: 0.45, variants: 2, make: (r) => make(0.85, (o) => { slide(o, r, 0.01, 0.6, 480, 0.6); strike(o, r, 0.6, 0.6, WOOD); }) },
  fridgeOpen: { variants: 2, peak: 0.45, make: (r) => make(0.8, (o) => { hiss(o, r, 0.01, 0.16, new Filter('band', 700, 0.8), (t) => Math.exp(-t * 26) * 0.9); strike(o, r, 0.02, 0.5, [[84, 0.05, 1]]); for (let i = 0; i < 5; i++) strike(o, r, 0.2 + r() * 0.35, 0.09 + r() * 0.1, [[2100 + r() * 1400, 0.03, 1], [4300 + r() * 1200, 0.015, 0.5]]); }) },
  fridgeShut: { variants: 2, peak: 0.55, make: (r) => make(0.6, (o) => { strike(o, r, 0.01, 1, [[72, 0.07, 1], [150, 0.03, 0.5]]); hiss(o, r, 0.01, 0.12, new Filter('low', 900), (t) => Math.exp(-t * 34) * 0.8); for (let i = 0; i < 4; i++) strike(o, r, 0.03 + r() * 0.16, 0.12, [[2300 + r() * 1500, 0.03, 1]]); }) },
  metalOpen: { peak: 0.4, variants: 2, make: (r) => make(0.6, (o) => { strike(o, r, 0.01, 0.6, STEEL); creak(o, r, 0.1, 0.3, 0.12, 760); }) },
  metalShut: { peak: 0.55, variants: 2, make: (r) => make(0.7, (o) => { strike(o, r, 0.01, 0.8, STEEL); strike(o, r, 0.01, 0.8, WOOD); tick(o, r, 0.01, 0.6, 1800); }) },
  curtain: { peak: 0.35, variants: 2, make: (r) => make(1.05, (o) => { hiss(o, r, 0, 0.95, new Filter('band', 2400, 0.5), (t) => swell(0.95, 0.2, 0.4)(t) * 0.5); for (let i = 0; i < 16; i++) strike(o, r, 0.06 + i * 0.05 + r() * 0.02, 0.06 + r() * 0.08, [[3100 + r() * 900, 0.012, 1], [5200, 0.007, 0.5]]); }) },
  click: { variants: 2, peak: 0.4, make: (r) => make(0.12, (o) => { tick(o, r, 0.004, 0.8, 2600, 0.004); strike(o, r, 0.004, 0.4, LATCH); tick(o, r, 0.03, 0.4, 1800, 0.004); }) },
  locked: { peak: 0.55, make: (r) => make(0.9, (o) => { for (const at of [0.01, 0.17, 0.4]) { strike(o, r, at, 0.7, LATCH); strike(o, r, at + 0.015, 0.5, PANEL); tick(o, r, at, 0.5, 900); } }) },
  paper: { variants: 2, peak: 0.3, make: (r) => make(0.6, (o) => { for (let i = 0; i < 22; i++) hiss(o, r, r() * 0.46, 0.05, new Filter('band', 3200 + r() * 3000, 0.8), (t) => Math.exp(-t * 90) * r() * 0.9); }) },
  cloth: { variants: 3, peak: 0.3, make: (r) => make(0.5, (o) => hiss(o, r, 0, 0.45, new Filter('band', 1300, 0.5), (t) => swell(0.45, 0.06, 0.25)(t) * (0.6 + 0.4 * Math.sin(t * 34 + r() * 0.2)))) },
  putDown: { variants: 3, peak: 0.4, make: (r) => make(0.3, (o) => { strike(o, r, 0.01, 0.6, WOOD); tick(o, r, 0.01, 0.4, 1200 + r() * 700); tick(o, r, 0.05, 0.16, 1500); }) },
  water: { loops: 0.5, peak: 0.4, make: (r) => make(3.5, (o) => { hiss(o, r, 0, 3.5, new Filter('band', 2300, 0.45), () => 0.6); hiss(o, r, 0, 3.5, new Filter('low', 420), () => 0.35); for (let i = 0; i < 260; i++) { const at = r() * 3.4, f = 500 + r() * 1300; tone(o, at, 0.035, (t) => f * (1 + t * 9), (t) => Math.exp(-t * 90) * 0.14 * r()); } }) },
  gulp: { variants: 3, peak: 0.4, make: (r) => make(0.36, (o) => { const f = 210 + r() * 60; tone(o, 0.02, 0.13, (t) => f + t * 1500, (t) => swell(0.13, 0.02, 0.07)(t)); tone(o, 0.15, 0.1, (t) => f * 0.9 - t * 500, (t) => swell(0.1, 0.02, 0.06)(t) * 0.7); hiss(o, r, 0.01, 0.2, new Filter('band', 800, 1.4), (t) => swell(0.2, 0.03, 0.1)(t) * 0.25); }) },
  bite: { variants: 4, peak: 0.42, make: (r) => make(0.6, (o) => { for (let i = 0; i < 26; i++) { const at = 0.01 + r() ** 1.7 * 0.24; hiss(o, r, at, 0.03, new Filter('band', 900 + r() * 2300, 1.1), (t) => Math.exp(-t * 170) * (1 - at * 2.4)); } for (const at of [0.36, 0.48]) hiss(o, r, at, 0.08, new Filter('band', 700, 1), (t) => swell(0.08, 0.02, 0.05)(t) * 0.22); }) },
  growl: { variants: 2, peak: 0.45, make: (r) => make(1.7, (o) => { const f = 68 + r() * 18; tone(o, 0.05, 1.5, (t) => f * (1 + 0.22 * Math.sin(t * 7) + 0.1 * Math.sin(t * 23)), (t) => swell(1.5, 0.35, 0.6)(t) * (0.55 + 0.45 * Math.sin(t * 29) ** 2), (p) => Math.sin(2 * Math.PI * p) + 0.5 * Math.sin(4 * Math.PI * p) + 0.3 * Math.sin(6 * Math.PI * p)); }) },
  heart: { peak: 0.6, make: (r) => make(0.6, (o) => { strike(o, r, 0.01, 1, [[52, 0.05, 1], [78, 0.03, 0.4]]); strike(o, r, 0.24, 0.7, [[60, 0.04, 1], [92, 0.025, 0.4]]); }) },
  breath: { variants: 3, peak: 0.32, make: (r) => make(1.15, (o) => { hiss(o, r, 0, 0.42, new Filter('band', 1700, 0.7), (t) => swell(0.42, 0.16, 0.14)(t) * 0.6); hiss(o, r, 0.5, 0.6, new Filter('band', 900, 0.7), (t) => swell(0.6, 0.08, 0.4)(t)); }) },
  cough: { variants: 4, peak: 0.7, make: cough },
  buzz: { peak: 0.5, make: (r) => make(1.75, (o) => { for (const at of [0, 0.85]) tone(o, at, 0.6, () => 172, (t) => swell(0.6, 0.02, 0.05)(t) * (0.8 + 0.2 * Math.sin(t * 60)), (p) => (p < 0.5 ? 1 : -1) * 0.4 + Math.sin(2 * Math.PI * p) * 0.6); for (let i = 0; i < 60; i++) { const at = (i % 2 ? 0.85 : 0) + r() * 0.58; tick(o, r, at, 0.12, 1900, 0.003); } }) },
  /** Our own three notes. Real alert tones must never be imitated. */
  notes: { peak: 0.4, make: () => make(1.9, (o) => { [523, 659, 494].forEach((f, i) => tone(o, i * 0.34, 1.1, () => f, (t) => Math.min(1, t * 200) * Math.exp(-t * 4.2), (p) => Math.sin(2 * Math.PI * p) + 0.25 * Math.sin(4 * Math.PI * p))); }) },
  pipes: { peak: 0.6, make: (r) => make(2.4, (o) => { for (let i = 0; i < 15; i++) strike(o, r, 0.02 + i * 0.075 + r() * 0.03, 0.8 * (1 - i / 19), STEEL); tone(o, 0.6, 1.6, (t) => 118 - t * 26, (t) => swell(1.6, 0.4, 0.8)(t) * 0.4); }) },
  powerDown: { peak: 0.55, make: (r) => make(2.6, (o) => { strike(o, r, 0.01, 0.8, WOOD); strike(o, r, 0.01, 0.5, LATCH); tone(o, 0.03, 2.4, (t) => 100 * Math.exp(-t * 0.8), (t) => Math.exp(-t * 1.7) * 0.7, (p) => Math.sin(2 * Math.PI * p) + 0.4 * Math.sin(4 * Math.PI * p)); }) },
  siren: { peak: 0.5, make: () => make(19, (o) => {
    const wail = (t: number) => (640 + 210 * Math.sin(t * 1.35 - 1.2)) * (1.03 - 0.06 * clamp((t - 6) / 8, 0, 1));
    // Echoes between the towers.
    const dry = silence(17);
    tone(dry, 0, 17, wail, (t) => Math.sin((t / 17) * Math.PI) ** 2, (p) => Math.sin(2 * Math.PI * p) + 0.3 * Math.sin(6 * Math.PI * p));
    for (const [late, loud] of [[0, 1], [0.31, 0.5], [0.67, 0.34], [1.15, 0.2]] as const) { const n = Math.round(late * RATE); for (let i = 0; i < dry.length; i++) o[i + n]! += dry[i]! * loud; }
    const far = new Filter('low', 900); for (let i = 0; i < o.length; i++) o[i] = far.run(o[i]!) * (0.93 + 0.07 * Math.sin(i / 4100));
  }) },
  city: { loops: 2, peak: 0.5, make: (r) => make(18, (o) => { hiss(o, r, 0, 18, new Filter('low', 130), (t) => 0.9 + 0.2 * Math.sin(t * 0.7)); hiss(o, r, 0, 18, new Filter('band', 420, 0.5), (t) => 0.13 + 0.05 * Math.sin(t * 0.45 + 1)); }) },
  wind: { loops: 2, peak: 0.5, make: (r) => make(20, (o) => hiss(o, r, 0, 20, new Filter('band', 420, 2.4), (t) => 0.35 + 0.3 * Math.sin(t * 0.62) * Math.sin(t * 0.29 + 1) + 0.2 * Math.sin(t * 1.7) ** 2, (t) => 400 + 130 * Math.sin(t * 0.53) + 60 * Math.sin(t * 1.31))) },
  hum: { loops: 0.5, peak: 0.4, make: (r) => make(6.5, (o) => { for (const [f, l] of [[50, 0.5], [100, 1], [150, 0.25], [200, 0.4], [300, 0.12]] as const) tone(o, 0, 6.5, () => f, (t) => l * (1 + 0.06 * Math.sin(t * 5.1 + f))); hiss(o, r, 0, 6.5, new Filter('band', 520, 0.6), () => 0.12); }) },
} satisfies Record<string, Recipe>;

export type SoundName = keyof typeof RECIPES;
export const SOUND_NAMES = Object.keys(RECIPES) as SoundName[];
const recipe = (name: SoundName): Recipe => RECIPES[name];
export const variantsOf = (name: SoundName): number => recipe(name).variants ?? 1;
export const isLoop = (name: SoundName): boolean => recipe(name).loops !== undefined;

/** Builds one version of a sound. The same name and version always give the same samples. */
export function synthesize(name: SoundName, variant = 0): Float32Array {
  const { make: build, peak, loops } = recipe(name);
  const out = build(seeded(SOUND_NAMES.indexOf(name) * 977 + variant * 31 + 5));
  return loops ? finish(loop(out, loops), peak, false) : finish(out, peak);
}
