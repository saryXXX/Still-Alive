import type { Playing, Speaker } from './AudioManager';
import type { Vec3 } from '../physics/Physics';
import { PIANO, type SoundName } from './synth';

/** Places around someone who sits in front of the window. The window is straight ahead. */
const WINDOW: Vec3 = [0, 0, -1.3], LAMP: Vec3 = [0.65, -0.3, -0.9], CLOCK: Vec3 = [-2.2, 0.6, 1.6];

const LOOPS: readonly { name: SoundName; gain: number; hz: number; at?: Vec3; into?: number; rate?: number }[] = [
  // The same rain twice, from both sides and at two lengths, so it never repeats together.
  { name: 'rain', gain: 1.15, hz: 3400, at: [-1.6, 0.4, -1.4] },
  { name: 'rain', gain: 1.15, hz: 2900, at: [1.7, 0.4, -1.3], into: 5.3, rate: 0.91 },
  { name: 'drops', gain: 0.85, hz: 5200, at: WINDOW },
  { name: 'wind', gain: 0.26, hz: 900 },
  { name: 'flame', gain: 0.5, hz: 6000, at: LAMP },
  { name: 'clock', gain: 0.16, hz: 4200, at: CLOCK },
];

/** Shortest and longest wait between two sounds of a kind, in seconds. */
const EVERY = { thunder: [16, 48], gust: [9, 26], creaking: [17, 44], clank: [24, 70], siren: [70, 160] } as const;
type Event = keyof typeof EVERY;

/** Notes over each chord, in semitones above A3. */
const SCALE: readonly (readonly number[])[] = [[0, 3, 7, 12, 14], [3, 7, 8, 12, 15], [3, 5, 7, 10, 14], [2, 5, 7, 10, 14]];
const CHORD_SECONDS = 11;

interface Options { random?: () => number; /** A flash behind the clouds, 0 to 1. The thunder follows. */ onLightning?: (strength: number) => void; }

/** What someone hears who sits alone at a window while the storm goes on. Nothing here follows a fixed pattern. */
export class MenuAmbience {
  private loops: Playing[] = [];
  private playing = false;
  private readonly wait: Record<Event, number> = { thunder: 5, gust: 8, creaking: 12, clank: 20, siren: 40 };
  /** Thunder on its way: light is faster than sound. */
  private rolling: { in: number; near: number } | null = null;
  private chord = 0;
  private untilChord = 2.5;
  private notes: { in: number; pitch: number; gain: number }[] = [];

  constructor(private readonly speaker: Speaker & { ready(name: SoundName): boolean; readonly running: boolean }, private readonly options: Options = {}) {}

  private random = (): number => (this.options.random ?? Math.random)();
  private between([least, most]: readonly [number, number]): number { return least + (most - least) * this.random(); }

  /** Starts by itself once the browser allows sound, and once everything has been generated. */
  update(seconds: number): void {
    const { speaker } = this;
    if (!speaker.running) return;
    if (!this.playing) {
      if (!LOOPS.every(({ name }) => speaker.ready(name))) return;
      this.playing = true;
      this.loops = LOOPS.map(({ name, ...options }) => speaker.loop(name, { ...options, fade: 4 }));
      this.untilChord = 2.5;
    }
    this.weather(seconds);
    this.music(seconds);
  }

  private weather(seconds: number): void {
    const { speaker, wait } = this;
    const due = (name: Event) => {
      if ((wait[name] -= seconds) > 0 || !speaker.ready(name)) return false;
      wait[name] = this.between(EVERY[name]);
      return true;
    };
    if (due('thunder')) {
      const near = 0.25 + 0.75 * this.random();
      this.options.onLightning?.(near);
      this.rolling = { in: 0.7 + (1 - near) * 5, near };
    }
    if (this.rolling && (this.rolling.in -= seconds) <= 0) {
      const { near } = this.rolling;
      this.rolling = null;
      speaker.play('thunder', { at: [this.random() * 8 - 4, 2, -3], gain: 1.1 + 2.2 * near, hz: 320 + 1900 * near ** 2, echo: 0.1 });
    }
    if (due('gust')) {
      const side = this.random() * 3 - 1.5;
      speaker.play('gust', { at: [side, 0.3, -1.5], gain: 0.5 + 0.6 * this.random(), hz: 1800 });
    }
    if (due('creaking')) speaker.play('creaking', { at: [this.random() * 6 - 3, 1.2, 1 + this.random() * 3], gain: 0.8, hz: 2200, echo: 0.35 });
    if (due('clank')) speaker.play('clank', { at: [this.random() * 14 - 7, -2, -9], gain: 2.4, hz: 900 });
    if (due('siren')) speaker.play('siren', { at: [this.random() * 20 - 10, -3, -14], gain: 2.4, hz: 600 });
  }

  /** Slow chords, and a few piano notes that belong to them. Never the same tune twice. */
  private music(seconds: number): void {
    const { speaker } = this;
    if ((this.untilChord -= seconds) <= 0 && speaker.ready('pad') && speaker.ready('piano')) {
      this.untilChord = CHORD_SECONDS;
      speaker.play('pad', { version: this.chord, gain: 0.34, hz: 1100, echo: 0.5 });
      const scale = SCALE[this.chord]!, count = Math.floor(this.random() * 4);
      let at = 2.5 + this.random() * 2;
      for (let i = 0; i < count; i++) {
        this.notes.push({ in: at, pitch: scale[Math.floor(this.random() * scale.length)]!, gain: 0.2 + 0.14 * this.random() });
        at += 0.9 + this.random() * 1.9;
      }
      this.chord = (this.chord + 1) % SCALE.length;
    }
    for (const note of this.notes) if ((note.in -= seconds) <= 0) {
      const hz = 220 * 2 ** (note.pitch / 12);
      const version = PIANO.reduce((best, one, i) => (Math.abs(Math.log(one / hz)) < Math.abs(Math.log(PIANO[best]! / hz)) ? i : best), 0);
      speaker.play('piano', { version, rate: hz / PIANO[version]!, gain: note.gain, hz: 3000, echo: 0.9 });
    }
    this.notes = this.notes.filter((note) => note.in > 0);
  }

  /** Dies away slowly. `update` brings it back. */
  leave(seconds = 3): void {
    if (!this.playing) return;
    this.playing = false;
    for (const loop of this.loops) loop.stop(seconds);
    this.loops = [];
    this.notes = [];
    this.rolling = null;
    Object.assign(this.wait, { thunder: 5, gust: 8, creaking: 12, clank: 20, siren: 40 });
  }
}
