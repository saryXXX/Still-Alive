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

/** Notes of the four piano versions, in hertz. Others are played faster or slower. */
export const PIANO = [220, 329.63, 440, 587.33] as const;
const CHORDS = [[110, 164.81, 246.94, 261.63], [87.31, 130.81, 220, 329.63], [98, 164.81, 261.63, 293.66], [82.41, 123.47, 196, 293.66]] as const;
const saw = (p: number) => 1.2 * (Math.sin(2 * Math.PI * p) + Math.sin(4 * Math.PI * p) / 2 + Math.sin(6 * Math.PI * p) / 3 + Math.sin(8 * Math.PI * p) / 5);

/** Which version is being built, for sounds that are notes. */
let version = 0;

/** Adds a steady tone under a loudness that was worked out once. Turning a pointer is much faster than a sine for every sample. */
function ring(out: Float32Array, hz: number, loud: number, shape: Float32Array, start = 0): void {
  const turn = (2 * Math.PI * hz) / RATE, c = Math.cos(turn), s = Math.sin(turn);
  let x = Math.cos(start), y = Math.sin(start);
  for (let i = 0; i < out.length; i++) {
    out[i]! += y * loud * shape[i]!;
    const next = x * c - y * s;
    y = x * s + y * c;
    x = next;
  }
}

function note(random: Random): Float32Array {
  const out = silence(6), hz = PIANO[version]!, shape = new Float32Array(out.length);
  for (let n = 1; n <= 9; n++) {
    const f = hz * n * Math.sqrt(1 + 0.00038 * n * n), long = 1.9 / (1 + 0.42 * (n - 1)) * (220 / hz) ** 0.35;
    // It falls fast at first and then rings.
    const quick = Math.exp(-1 / (long * 0.35 * RATE)), slow = Math.exp(-1 / (long * RATE));
    let a = 0.7, b = 0.3;
    for (let i = 0; i < shape.length; i++) { shape[i] = (a + b) * Math.min(1, i / 200) * clamp((5.9 - i / RATE) * 2, 0, 1); a *= quick; b *= slow; }
    // Two strings, a hair apart, so the note breathes.
    for (const by of [1, 1.0009]) ring(out, f * by, 1 / n ** 1.75, shape);
  }
  tick(out, random, 0.004, 0.16, 520, 0.012);
  return out;
}

function pad(random: Random): Float32Array {
  const seconds = 15, out = silence(seconds), shape = new Float32Array(out.length);
  for (const hz of CHORDS[version]!) {
    const shift = random() * 6;
    for (let i = 0; i < shape.length; i++) { const t = i / RATE; shape[i] = Math.sin((t / seconds) * Math.PI) ** 2 * (0.8 + 0.2 * Math.sin(t * 0.7 + shift)); }
    for (const [by, loud] of [[1, 1], [1.0031, 0.8], [0.9972, 0.8], [2.001, 0.16]] as const) ring(out, hz * by, loud * (130 / hz) ** 0.4, shape, random() * 6);
  }
  return out;
}

interface Recipe { make: (random: Random) => Float32Array; peak: number; variants?: number; loops?: number; }

const RECIPES = {
  // Stand-ins: real footsteps replace these three as soon as they have loaded. See steps.json.
  stepWood: { variants: 6, peak: 0.5, make: (r) => step(r, 'wood') },
  stepStone: { variants: 7, peak: 0.5, make: (r) => step(r, 'stone') },
  stepSoft: { variants: 6, peak: 0.4, make: (r) => step(r, 'soft') },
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
  // The menu: a storm outside, a lamp and an old flat inside.
  rain: { loops: 1.5, peak: 0.5, make: (r) => make(13.5, (o) => {
    hiss(o, r, 0, 13.5, new Filter('band', 1500, 0.35), (t) => 0.5 + 0.09 * Math.sin(t * 0.93) + 0.06 * Math.sin(t * 2.3 + 1));
    hiss(o, r, 0, 13.5, new Filter('low', 360), () => 0.34);
    for (let i = 0; i < 1500; i++) tick(o, r, r() * 13.4, 0.12 + r() ** 3 * 0.6, 1400 + r() * 3600, 0.002 + r() * 0.002);
  }) },
  /** Drops against the glass, close by. */
  drops: { loops: 1, peak: 0.5, make: (r) => make(11, (o) => {
    for (let i = 0; i < 420; i++) {
      // They come in handfuls, as the wind throws them.
      const at = clamp(Math.floor(r() * 24) * 0.45 + r() * r() * 0.9, 0, 10.9), loud = 0.1 + r() ** 3 * 0.9, f = 1900 + r() * 2600;
      strike(o, r, at, loud * 0.35, [[f, 0.004, 1], [f * 1.7, 0.002, 0.5], [380 + r() * 160, 0.006, 0.5]]);
      tick(o, r, at, loud * 0.6, f, 0.0016);
    }
  }) },
  thunder: { variants: 4, peak: 0.75, make: (r) => make(9.5, (o) => {
    const close = r();
    if (close > 0.45) for (let i = 0; i < 5; i++) hiss(o, r, 0.02 + r() * 0.35, 0.5, new Filter('band', 500 + r() * 900, 0.5), (t) => Math.exp(-t * 12) * 0.5 * close);
    // It rolls: many echoes, each duller than the one before.
    for (let i = 0; i < 13; i++) {
      const at = 0.05 + (i / 13) ** 1.25 * 5.6 + r() * 0.4, long = 1.1 + r() * 2.1, loud = (0.45 + r() * 0.75) * Math.exp(-i * 0.14);
      hiss(o, r, at, long, new Filter('low', 170 - i * 7 + r() * 50, 0.9), (t) => Math.min(1, t * 14) * Math.exp(-t * (2.6 / long)) * loud * 2.2 * clamp((long - t) * 5, 0, 1));
    }
  }) },
  gust: { variants: 3, peak: 0.45, make: (r) => make(6.5, (o) => {
    const f = 330 + r() * 170, top = 2.2 + r() * 1.2;
    const rise: Curve = (t) => Math.exp(-(((t - top) / 1.25) ** 2));
    hiss(o, r, 0, 6.5, new Filter('band', f, 3.2), (t) => rise(t) * clamp((6.5 - t) * 2, 0, 1) * clamp(t * 2, 0, 1), (t) => f * (0.8 + 0.75 * rise(t)) + 24 * Math.sin(t * 5.3));
    // The frame rattles at the strongest moment.
    for (let i = 0; i < 9; i++) strike(o, r, top - 0.5 + r() * 1.3, 0.05 + r() * 0.06, [[210 + r() * 60, 0.02, 1], [560, 0.01, 0.5]]);
  }) },
  /** A small flame in a glass: a soft flutter, and a crackle now and then. */
  flame: { loops: 0.8, peak: 0.35, make: (r) => make(9.8, (o) => {
    hiss(o, r, 0, 9.8, new Filter('band', 240, 0.8), (t) => 0.1 * (0.6 + 0.4 * Math.sin(t * 11 + 3 * Math.sin(t * 1.7))));
    for (let i = 0; i < 46; i++) { const at = r() * 9.7, n = 1 + Math.floor(r() * 3); for (let k = 0; k < n; k++) tick(o, r, Math.min(9.75, at + k * (0.012 + r() * 0.03)), 0.25 + r() ** 2, 1500 + r() * 3200, 0.0014); }
  }) },
  /** A clock on the wall: tick and tock are not quite the same. */
  clock: { loops: 0.25, peak: 0.4, make: (r) => make(8.25, (o) => {
    for (let i = 0; i < 8; i++) { const f = i % 2 ? 2050 : 2350; strike(o, r, 0.5 + i, 0.5, [[f, 0.006, 1], [f * 2.3, 0.003, 0.5], [620, 0.014, 0.35]]); tick(o, r, 0.5 + i, 0.5, 3200, 0.002); }
  }) },
  creaking: { variants: 4, peak: 0.4, make: (r) => make(1.8, (o) => { creak(o, r, 0.03, 0.5 + r() * 0.7, 0.3, 190 + r() * 150); if (r() > 0.4) creak(o, r, 1.05, 0.3 + r() * 0.3, 0.18, 240 + r() * 120); }) },
  /** Loose metal somewhere in the streets, moved by the wind. */
  clank: { variants: 3, peak: 0.45, make: (r) => make(4.5, (o) => {
    for (const at of [0.05, 0.75 + r() * 0.4, 1.5 + r() * 0.5]) for (const [late, loud] of [[0, 1], [0.27, 0.4], [0.61, 0.22], [1.1, 0.12]] as const)
      strike(o, r, at + late, loud * (0.5 + r() * 0.5), [[172 + r() * 12, 0.16, 1], [431, 0.12, 0.6], [777, 0.07, 0.3]]);
  }) },
  /** Soft piano: felt on the strings, one note for each version. See PIANO. */
  piano: { variants: 4, peak: 0.5, make: (r) => note(r) },
  /** Slow chords. One for each version. */
  pad: { variants: 4, peak: 0.45, make: (r) => pad(r) },
  // The broadcast. Our own notes, never those of a real alert or channel.
  sting: { peak: 0.6, make: (r) => make(4.2, (o) => {
    strike(o, r, 0.01, 1, [[55, 0.32, 1], [82, 0.2, 0.5]]);
    strike(o, r, 1.05, 0.8, [[55, 0.4, 1], [82, 0.24, 0.5]]);
    [[146.8, 0.02], [220, 0.36], [174.6, 0.7], [146.8, 1.05]].forEach(([f, at], i) => {
      const long = i === 3 ? 2.9 : 0.6;
      for (const [by, l] of [[1, 1], [1.004, 0.8], [2.002, 0.35]] as const) tone(o, at!, long, () => f! * by, (t) => clamp(t / 0.03, 0, 1) * clamp((long - t) / (long * 0.7), 0, 1) * 0.3 * l, saw);
    });
  }) },
  bed: { loops: 0.4, peak: 0.4, make: (r) => make(10, (o) => {
    // Eight bars of nothing but a pulse: it must never get in the way of the words.
    for (let i = 0; i < 16; i++) { strike(o, r, 0.45 + i * 0.6, i % 4 ? 0.35 : 0.7, [[73.4, 0.07, 1], [146.8, 0.04, 0.35]]); tick(o, r, 0.75 + i * 0.6 - (i === 15 ? 0.05 : 0), 0.05, 5200, 0.004); }
    for (const f of [146.8, 174.6, 220.3]) tone(o, 0, 10, () => f, (t) => 0.05 + 0.02 * Math.sin(t * 0.63 * 2 + f));
  }) },
  static: { loops: 0.3, peak: 0.5, make: (r) => make(3.3, (o) => { hiss(o, r, 0, 3.3, new Filter('band', 3400, 0.3), (t) => 0.6 + 0.12 * Math.sin(t * 31)); for (let i = 0; i < 60; i++) tick(o, r, r() * 3.2, r() * 0.9, 900 + r() * 3000, 0.003); }) },
  glitch: { variants: 4, peak: 0.45, make: (r) => make(0.5, (o) => { for (let i = 0; i < 4; i++) { const at = r() * 0.36; hiss(o, r, at, 0.03 + r() * 0.07, new Filter('band', 1200 + r() * 3500, 0.5), () => 0.4 + r() * 0.3); } const f = 300 + r() * 900; tone(o, 0.05 + r() * 0.2, 0.09, () => f, () => 0.25, saw); }) },
  /** Something changes places: a soft lift, and a knock as it lands. */
  transfer: { variants: 3, peak: 0.42, make: (r) => make(0.3, (o) => { hiss(o, r, 0.004, 0.09, new Filter('band', 1500, 0.8), (t) => Math.sin((t / 0.09) * Math.PI) * 0.35, (t) => 1100 + t * 16000); strike(o, r, 0.085, 0.8, [[205 + r() * 25, 0.026, 1], [470, 0.014, 0.5], [1240, 0.006, 0.3]]); tick(o, r, 0.085, 0.4, 2100, 0.003); }) },
  hum: { loops: 0.5, peak: 0.4, make: (r) => make(6.5, (o) => { for (const [f, l] of [[50, 0.5], [100, 1], [150, 0.25], [200, 0.4], [300, 0.12]] as const) tone(o, 0, 6.5, () => f, (t) => l * (1 + 0.06 * Math.sin(t * 5.1 + f))); hiss(o, r, 0, 6.5, new Filter('band', 520, 0.6), () => 0.12); }) },
  /** The motor of the lift behind its walls, and cables that run over a wheel. */
  liftRide: { loops: 0.5, peak: 0.42, make: (r) => make(4.5, (o) => { for (const [f, l] of [[48, 1], [96, 0.55], [143, 0.22], [287, 0.07]] as const) tone(o, 0, 4.5, () => f, (t) => l * (1 + 0.08 * Math.sin(t * 8.4 + f))); hiss(o, r, 0, 4.5, new Filter('band', 310, 0.7), (t) => 0.3 + 0.07 * Math.sin(t * 13)); for (let i = 0; i < 7; i++) strike(o, r, 0.2 + i * 0.6, 0.12, [[182, 0.05, 1], [410, 0.02, 0.4]]); }) },
  liftBell: { peak: 0.4, make: (r) => make(1.5, (o) => { strike(o, r, 0.01, 1, [[1318, 0.3, 1], [2637, 0.16, 0.3], [3960, 0.07, 0.12]]); }) },
  /** Steel bites, wood or sheet metal groans, and something gives way. */
  pry: { peak: 0.7, make: (r) => make(1.5, (o) => { strike(o, r, 0.02, 0.6, LATCH); for (let i = 0; i < 9; i++) strike(o, r, 0.18 + i * 0.075, 0.2 + 0.04 * i, [[210 + i * 17, 0.05, 1], [830, 0.02, 0.5]]); strike(o, r, 0.98, 1, PANEL); strike(o, r, 0.99, 0.9, LATCH); tick(o, r, 1.02, 0.8, 700); }) },
  /** A tool comes off the belt. */
  draw: { peak: 0.32, make: (r) => make(0.32, (o) => { tick(o, r, 0.01, 0.4, 1600); strike(o, r, 0.09, 0.35, [[1900, 0.03, 1], [3300, 0.02, 0.5]]); }) },
  /** A tight wire is cut: a hard click, and it sings as it whips away. */
  twang: { variants: 3, peak: 0.78, make: (r) => make(1.1, (o) => { const f = 640 + r() * 160; tick(o, r, 0.01, 1, 2600); strike(o, r, 0.011, 1, LATCH); strike(o, r, 0.016, 0.7, [[f, 0.22, 1], [f * 2.76, 0.12, 0.5], [f * 5.4, 0.05, 0.3]]); for (let i = 0; i < 5; i++) strike(o, r, 0.09 + i * 0.05 + r() * 0.03, 0.22 - i * 0.03, [[1900 + r() * 900, 0.03, 1], [4100, 0.015, 0.4]]); }) },
  /** The end of a crowbar goes into the gap below a lid. */
  wedge: { variants: 2, peak: 0.5, make: (r) => make(0.45, (o) => { tick(o, r, 0.01, 0.6, 1100); strike(o, r, 0.012, 0.9, [[430 + r() * 60, 0.05, 1], [1270, 0.03, 0.6], [2900, 0.02, 0.4]]); strike(o, r, 0.02, 0.5, PANEL); }) },
  /** Sheet metal groans under the weight, in small jerks that come faster. */
  strain: { variants: 3, peak: 0.45, make: (r) => make(0.75, (o) => { const deep = 120 + r() * 40; for (let i = 0, t = 0.03; t < 0.62; i++, t += 0.03 + 0.05 * r() * (1 - t)) strike(o, r, t, 0.16 + 0.5 * Math.sin((t / 0.65) * Math.PI), [[deep + i * 9, 0.045, 1], [deep * 2.7 + i * 14, 0.025, 0.6], [1180 + r() * 300, 0.009, 0.25]]); }) },
  /** The lock breaks, and the lid jumps. */
  burst: { peak: 0.75, make: (r) => make(1.3, (o) => { strike(o, r, 0.01, 1, LATCH); tick(o, r, 0.012, 0.9, 700); strike(o, r, 0.016, 1, PANEL); strike(o, r, 0.05, 0.7, [[92, 0.12, 1], [211, 0.06, 0.6]]); for (const t of [0.13, 0.21, 0.33]) strike(o, r, t, 0.22, [[2100 + r() * 900, 0.02, 1], [3900, 0.012, 0.6]]); hiss(o, r, 0.2, 0.7, new Filter('band', 900, 0.7), (t) => 0.1 * Math.sin(Math.min(1, t / 0.7) * Math.PI)); strike(o, r, 1.02, 0.35, PANEL); }) },
  /** A car door: the latch, and a heavy leaf on its hinges. */
  carDoor: { variants: 2, peak: 0.5, make: (r) => make(0.8, (o) => { strike(o, r, 0.01, 0.8, LATCH); strike(o, r, 0.05, 0.9, [[96, 0.07, 1], [182, 0.045, 0.7], [410, 0.02, 0.3]]); tick(o, r, 0.05, 0.4, 800); creak(o, r, 0.16, 0.4, 0.07, 310); }) },
  /** A window that takes the blow and cracks. */
  crack: { variants: 2, peak: 0.6, make: (r) => make(0.7, (o) => { strike(o, r, 0.008, 1, [[240, 0.05, 1], [710, 0.03, 0.6]]); tick(o, r, 0.01, 0.9, 2600, 0.005); for (let i = 0; i < 16; i++) tick(o, r, 0.03 + r() * r() * 0.45, 0.2 + r() * 0.5, 3200 + r() * 4500, 0.002); }) },
  /** It bursts, and hundreds of crumbs of glass rain down. */
  shatter: { variants: 2, peak: 0.78, make: (r) => make(2.1, (o) => {
    strike(o, r, 0.008, 0.9, [[180, 0.06, 1], [430, 0.035, 0.6]]); hiss(o, r, 0.008, 0.5, new Filter('high', 2600, 0.7), (t) => Math.exp(-t * 11));
    for (let i = 0; i < 150; i++) { const at = 0.02 + r() ** 1.7 * 1.5; strike(o, r, at, 0.34 * Math.exp(-at * 1.7) * (0.3 + r()), [[2700 + r() * 5200, 0.006 + r() * 0.022, 1], [6100 + r() * 3000, 0.005, 0.5]]); }
  }) },
  /** Wood takes a blow. */
  splinter: { variants: 3, peak: 0.75, make: (r) => make(0.6, (o) => { strike(o, r, 0.008, 1, [[82, 0.09, 1], ...WOOD]); strike(o, r, 0.01, 0.5, PANEL); tick(o, r, 0.01, 0.8, 900, 0.018); for (let i = 0; i < 9; i++) tick(o, r, 0.03 + r() * 0.22, 0.25 + r() * 0.4, 1200 + r() * 2200, 0.004); }) },
  /** Something swung through the air. */
  swing: { variants: 3, peak: 0.3, make: (r) => make(0.36, (o) => { const high = 520 + r() * 160; hiss(o, r, 0.01, 0.32, new Filter('band', high, 1.1), (t) => Math.sin(Math.min(1, t / 0.32) * Math.PI) ** 2, (t) => high + 900 * Math.sin((t / 0.32) * Math.PI)); }) },
  /** The horn of a car whose alarm still works. */
  horn: { peak: 0.78, make: (r) => make(0.62, (o) => { for (const [f, l] of [[415, 1], [523, 0.85]] as const) for (const by of [1, 1.006]) tone(o, 0.01, 0.52, () => f * by, (t) => clamp(t / 0.02, 0, 1) * clamp((0.52 - t) / 0.04, 0, 1) * 0.3 * l, saw); hiss(o, r, 0.01, 0.5, new Filter('band', 1400, 0.8), () => 0.06); }) },
  /** A match drags along the box, catches, and flares up. */
  match: { variants: 2, peak: 0.4, make: (r) => make(0.95, (o) => {
    hiss(o, r, 0.01, 0.17, new Filter('band', 3600 + r() * 700, 0.9), (t) => 0.55 * Math.sin((t / 0.17) * Math.PI) * (0.6 + 0.4 * Math.sin(t * 900)));
    hiss(o, r, 0.13, 0.78, new Filter('band', 1700, 0.6), (t) => Math.min(1, t / 0.03) * (Math.exp(-t * 7) + 0.1 * Math.exp(-t * 2.2)), (t) => 700 + 2100 * Math.exp(-t * 6));
    for (let i = 0; i < 7; i++) tick(o, r, 0.16 + r() * 0.5, 0.12 + r() * 0.2, 2600 + r() * 2500);
  }) },
  /** A breath against a flame. */
  puff: { variants: 2, peak: 0.26, make: (r) => make(0.42, (o) => { hiss(o, r, 0.01, 0.34, new Filter('band', 900 + r() * 200, 0.7), (t) => Math.min(1, t / 0.05) * Math.exp(-t * 9), (t) => 1300 - 1900 * t); }) },
  /** A nail goes into a board: three blows, each a little higher. */
  hammering: { variants: 3, peak: 0.55, make: (r) => make(1.15, (o) => { for (let i = 0; i < 3; i++) { const at = 0.01 + i * (0.3 + r() * 0.03), up = 1 + i * 0.09; strike(o, r, at, 0.8, WOOD); strike(o, r, at, 0.5, [[1450 * up, 0.03, 1], [2900 * up, 0.018, 0.5], [4700 * up, 0.01, 0.25]]); tick(o, r, at, 0.6, 2400); } }) },
  /** Teeth through a board, forward and back. */
  sawing: { variants: 3, peak: 0.42, make: (r) => make(1.2, (o) => { for (const [at, long, high] of [[0.01, 0.4, 1], [0.44, 0.3, 0.7], [0.76, 0.4, 1.05]] as const) hiss(o, r, at, long, new Filter('band', 1500 * high, 1.1), (t) => Math.sin(Math.min(1, t / long) * Math.PI) * (0.5 + 0.5 * Math.sin(t * 620)) * high, (t) => (1350 + 900 * t) * high); }) },
  /** A blade through cloth. */
  snip: { variants: 3, peak: 0.34, make: (r) => make(0.6, (o) => { hiss(o, r, 0.01, 0.34, new Filter('band', 2600 + r() * 500, 0.8), (t) => Math.sin((t / 0.34) * Math.PI) * (0.35 + 0.65 * r()), (t) => 2200 + 2600 * t); tick(o, r, 0.36, 0.35, 3400); }) },
  /** A knife goes through something firm, down to the board. */
  chop: { variants: 4, peak: 0.42, make: (r) => make(0.3, (o) => { tick(o, r, 0.01, 0.35, 2700 + r() * 900, 0.006); strike(o, r, 0.03, 0.8, WOOD); strike(o, r, 0.03, 0.25, [[1900 + r() * 500, 0.012, 1]]); }) },
  /** Water out of a bottle, into a pot that gets fuller. */
  pour: { variants: 2, peak: 0.42, make: (r) => make(1.7, (o) => {
    const loud = swell(1.6, 0.12, 0.35);
    hiss(o, r, 0.01, 1.6, new Filter('band', 1700, 0.5), (t) => loud(t) * 0.4);
    for (let i = 0; i < 120; i++) { const at = 0.05 + r() * 1.5, f = 340 + 420 * (at / 1.6) + r() * 700; tone(o, at, 0.045, (t) => f * (1 + 5 * t), (t) => loud(at) * 0.5 * Math.exp(-t * 70) * Math.min(1, t * 700)); }
  }) },
  /** Something dry runs out of a packet. */
  shake: { variants: 2, peak: 0.34, make: (r) => make(0.95, (o) => { const loud = swell(0.9, 0.08, 0.3); hiss(o, r, 0.01, 0.9, new Filter('band', 4200, 0.7), (t) => loud(t) * 0.45); for (let i = 0; i < 90; i++) tick(o, r, 0.02 + r() * 0.8, 0.12 + r() * 0.25, 2600 + r() * 3400, 0.003); }) },
  /** A pot on the heat: bubbles that rise, one after the other, and the steam over them. */
  simmer: { loops: 0.5, peak: 0.42, make: (r) => make(5, (o) => {
    hiss(o, r, 0, 5, new Filter('band', 620, 0.5), () => 0.3); hiss(o, r, 0, 5, new Filter('high', 5200), () => 0.05);
    for (let i = 0; i < 190; i++) { const at = r() * 4.9, f = 190 + r() * r() * 620; tone(o, at, 0.07, (t) => f * (1 + 4 * t), (t) => (0.25 + 0.6 * r()) * Math.exp(-t * 42) * Math.min(1, t * 400)); }
  }) },
  /** Food that sticks to the pot and burns. */
  sizzle: { loops: 0.5, peak: 0.4, make: (r) => make(4, (o) => { hiss(o, r, 0, 4, new Filter('band', 5200, 0.5), () => 0.4); for (let i = 0; i < 300; i++) tick(o, r, r() * 3.9, 0.15 + r() * 0.5, 2800 + r() * 5000, 0.003); }) },
  /** Slats of steel that run up or down in their rails. */
  roller: { variants: 2, peak: 0.62, make: (r) => make(2.5, (o) => {
    strike(o, r, 0.01, 0.7, STEEL);
    for (let at = 0.12; at < 2.05; at += 0.052 + r() * 0.014) { strike(o, r, at, 0.16 + 0.14 * r(), STEEL); tick(o, r, at + 0.01, 0.25 + 0.2 * r(), 1500 + r() * 900); }
    creak(o, r, 0.2, 1.6, 0.1, 340);
    strike(o, r, 2.12, 0.8, STEEL); strike(o, r, 2.13, 0.5, WOOD);
  }) },
} satisfies Record<string, Recipe>;

export type SoundName = keyof typeof RECIPES;
export const SOUND_NAMES = Object.keys(RECIPES) as SoundName[];
const recipe = (name: SoundName): Recipe => RECIPES[name];
export const variantsOf = (name: SoundName): number => recipe(name).variants ?? 1;
export const isLoop = (name: SoundName): boolean => recipe(name).loops !== undefined;

/** Builds one version of a sound. The same name and version always give the same samples. */
export function synthesize(name: SoundName, variant = 0): Float32Array {
  const { make: build, peak, loops } = recipe(name);
  version = variant;
  const out = build(seeded(SOUND_NAMES.indexOf(name) * 977 + variant * 31 + 5));
  return loops ? finish(loop(out, loops), peak, false) : finish(out, peak);
}
