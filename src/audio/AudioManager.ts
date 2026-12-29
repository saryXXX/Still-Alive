import type { Vec3 } from '../physics/Physics';
import { FILES, download } from '../core/download';
import recordings from '../story/recordings.json';
import type { Levels } from '../ui/settings';
import steps from './steps.json';
import { RATE, SOUND_NAMES, isLoop, synthesize, variantsOf, type SoundName } from './synth';

/** What the player can set the loudness of. */
export type Channel = 'music' | 'ambience' | 'effects';
const CHANNELS: readonly Channel[] = ['music', 'ambience', 'effects'];
/** Everything not named here is an effect: what the player does, voices, and the body. */
const OF: Partial<Record<SoundName, Channel>> = {
  city: 'ambience', wind: 'ambience', siren: 'ambience', hum: 'ambience', cough: 'ambience', rain: 'ambience', drops: 'ambience', thunder: 'ambience', gust: 'ambience',
  simmer: 'ambience', sizzle: 'ambience', flame: 'ambience', clock: 'ambience', creaking: 'ambience', clank: 'ambience', piano: 'music', pad: 'music', sting: 'music', bed: 'music',
};
/** Needed on the title screen, so they are made first. */
const EARLY: readonly SoundName[] = ['rain', 'drops', 'flame', 'clock', 'wind', 'pad', 'piano', 'thunder', 'gust', 'creaking', 'clank'];

// These are MP3s. Under that name, download managers take them away from the game.
const voiceFile = (id: string) => `voice/${id}.sound`;
/** The recordings of the opening news. */
export const NEWS_VOICES: readonly string[] = Object.keys(FILES).filter((file) => /^voice\/(news|warning)-/.test(file));

export interface PlayOptions {
  /** World position. Without one the sound is in the listener's own head or all around. */
  at?: Vec3;
  gain?: number;
  /** From -1 at the left ear to 1 at the right, for sounds without a place. */
  pan?: number;
  rate?: number;
  /** Highest note that gets through, for sounds behind doors and walls. */
  hz?: number;
  /** Echo of the room, 0 to 1. */
  echo?: number;
  /** Stops after this many seconds, for looped sounds. */
  seconds?: number;
  /** Seconds a loop takes to reach its loudness. */
  fade?: number;
  /** Seconds into a loop where it begins. */
  into?: number;
  /** A certain version, at exactly its own pitch or `rate`, for music. */
  version?: number;
}
export interface Playing { set(gain: number, hz?: number, seconds?: number): void; move(at: Vec3): void; stop(fade?: number): void; }
/** What the rest of the game needs from sound. Tests use a recorder instead of a loudspeaker. */
export interface Speaker {
  play(name: SoundName, options?: PlayOptions): void;
  loop(name: SoundName, options?: PlayOptions): Playing;
  /** A recorded line, from `into` seconds after its start. */
  voice(id: string, into: number, options?: PlayOptions): Playing;
}
/** Takes the single steps out of the file. Browsers may add a little silence in front, so each begins where it can be heard. */
export function* cutSteps(all: Float32Array): Generator<{ name: SoundName; variant: number; samples: Float32Array }> {
  const slot = Math.round(steps.slot * RATE);
  let at = 0;
  for (const [name, count] of Object.entries(steps.names)) for (let variant = 0; variant < count; variant++, at += slot) {
    const part = all.subarray(at, at + slot), top = part.reduce((most, x) => Math.max(most, Math.abs(x)), 0);
    const start = Math.max(0, part.findIndex((x) => Math.abs(x) > top * 0.05) - Math.round(0.002 * RATE));
    const samples = part.slice(start, start + Math.round(0.42 * RATE)), fade = 40;
    for (let i = 0; i < fade; i++) { samples[i]! *= i / fade; samples[samples.length - 1 - i]! *= i / fade; }
    yield { name: name as SoundName, variant, samples };
  }
}

const SILENT: Playing = { set() {}, move() {}, stop() {} };

/** Owns the browser's audio. Sounds are generated on this computer, so nothing is downloaded. */
export class AudioManager implements Speaker {
  private context: AudioContext | null = null;
  private master!: GainNode;
  /** Everything in the world. Goes quiet while paused or asleep; the master volume stays. */
  private world!: GainNode;
  private room!: ConvolverNode;
  /** One loudness for each channel, and one for its share of the echo. */
  private readonly channels = new Map<Channel, { dry: GainNode; wet: GainNode }>();
  private readonly buffers = new Map<string, Float32Array | AudioBuffer>();
  private preparing = false;
  private readonly last = new Map<SoundName, number>();
  private level = 1;
  private levels: Levels = { master: 0.8, music: 1, ambience: 1, effects: 1 };

  /** Ears judge loudness in ratios, so the middle of a slider should sound like half. */
  mix(levels: Levels): void {
    this.levels = { ...levels };
    const { context } = this;
    if (!context) return;
    this.master.gain.setTargetAtTime(levels.master ** 2, context.currentTime, 0.03);
    for (const [name, { dry, wet }] of this.channels) for (const node of [dry, wet]) node.gain.setTargetAtTime(levels[name] ** 2, context.currentTime, 0.03);
  }

  /** Browsers allow sound only after a click or key press. Safe to call every time. */
  wake(): void {
    if (typeof AudioContext === 'undefined') return;
    const first = !this.context;
    if (!this.context) {
      const context = this.context = new AudioContext({ latencyHint: 'interactive' });
      const guard = context.createDynamicsCompressor();
      guard.threshold.value = -10;
      guard.ratio.value = 8;
      this.master = context.createGain();
      this.master.gain.value = this.levels.master ** 2;
      this.world = context.createGain();
      this.world.gain.value = this.level;
      this.room = context.createConvolver();
      this.room.buffer = this.echo(context, 0.55, 9.5, 0.25);
      this.world.connect(this.master);
      this.room.connect(this.world);
      const hall = context.createConvolver();
      hall.buffer = this.echo(context, 3.2, 2.1, 0.55);
      hall.connect(this.world);
      for (const name of CHANNELS) {
        const dry = context.createGain(), wet = context.createGain();
        dry.gain.value = wet.gain.value = this.levels[name] ** 2;
        dry.connect(this.world);
        wet.connect(name === 'music' ? hall : this.room);
        this.channels.set(name, { dry, wet });
      }
      this.master.connect(guard).connect(context.destination);
    }
    if (first) for (const id of this.voices.keys()) this.decode(id);
    if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
  }

  get running(): boolean { return this.context?.state === 'running'; }

  /** Generates every sound in a background thread. One that is needed sooner is made on the spot. */
  prepare(): void {
    if (this.preparing) return;
    this.preparing = true;
    const all = [...EARLY, ...SOUND_NAMES.filter((name) => !EARLY.includes(name))].flatMap((name) => Array.from({ length: variantsOf(name) }, (_, i): [SoundName, number] => [name, i]));
    const worker = new Worker(new URL('./generator.ts', import.meta.url), { type: 'module' });
    let left = all.length;
    worker.onmessage = ({ data: { key, samples } }: MessageEvent<{ key: string; samples: Float32Array }>) => {
      if (!this.buffers.has(key)) this.buffers.set(key, samples);
      if (--left === 0) worker.terminate();
    };
    worker.onerror = () => worker.terminate();
    worker.postMessage(all);
  }

  /** True once every version of this sound exists, so playing it costs nothing. */
  ready(name: SoundName): boolean { return Array.from({ length: variantsOf(name) }, (_, i) => this.buffers.has(`${name}${i}`)).every(Boolean); }

  /** Loudness of the whole world: 0 while paused, low while asleep. */
  hush(level: number, seconds = 0.4): void {
    this.level = level;
    if (this.context) this.world.gain.setTargetAtTime(level, this.context.currentTime, seconds / 3);
  }

  listen([x, y, z]: Vec3, yaw: number, pitch: number): void {
    if (!this.context) return;
    const ear = this.context.listener, flat = Math.cos(pitch);
    const f = [-Math.sin(yaw) * flat, Math.sin(pitch), -Math.cos(yaw) * flat] as const;
    const up = [Math.sin(yaw) * Math.sin(pitch), flat, Math.cos(yaw) * Math.sin(pitch)] as const;
    if (ear.positionX) {
      ear.positionX.value = x; ear.positionY.value = y; ear.positionZ.value = z;
      ear.forwardX.value = f[0]; ear.forwardY.value = f[1]; ear.forwardZ.value = f[2];
      ear.upX.value = up[0]; ear.upY.value = up[1]; ear.upZ.value = up[2];
    } else { // Firefox
      ear.setPosition(x, y, z);
      ear.setOrientation(...f, ...up);
    }
  }

  play(name: SoundName, options: PlayOptions = {}): void {
    if (options.version !== undefined) { this.start(name, options.version, options); return; }
    // Never the same version twice in a row: the ear notices at once.
    const count = variantsOf(name), before = this.last.get(name) ?? -1;
    const variant = count < 2 ? 0 : (before + 1 + Math.floor(Math.random() * (count - 1))) % count;
    this.last.set(name, variant);
    this.start(name, variant, { ...options, rate: (options.rate ?? 1) * (0.96 + Math.random() * 0.08) });
  }

  loop(name: SoundName, options: PlayOptions = {}): Playing { return this.start(name, 0, options); }

  private readonly voices = new Map<string, ArrayBuffer | AudioBuffer>();

  /** Until a recording has arrived the captions carry the words. */
  voice(id: string, into: number, options: PlayOptions = {}): Playing {
    const buffer = this.voices.get(id);
    return this.context && buffer instanceof AudioBuffer && into < buffer.duration ? this.source(this.context, buffer, false, 'effects', options, into) : SILENT;
  }

  /** Fetches the voices of the news, or everything else that was recorded. Never fails: captions remain. */
  async fetchRecordings(news: boolean): Promise<void> {
    const wanted = Object.keys(recordings).filter((id) => NEWS_VOICES.includes(voiceFile(id)) === news);
    await Promise.all([...wanted.map((id) => this.fetchVoice(id)), news ? null : this.fetchSteps()]);
  }

  private async fetchVoice(id: string): Promise<void> {
    try {
      this.voices.set(id, (await download(voiceFile(id))).buffer);
      this.decode(id);
    } catch (error) { console.warn(`Recording ${id} is missing.`, error); }
  }

  /** Recorded footsteps, all in one file. Until they are here, or if they never come, generated ones are heard. */
  private async fetchSteps(): Promise<void> {
    if (typeof OfflineAudioContext === 'undefined') return;
    try {
      const all = (await new OfflineAudioContext(1, 1, RATE).decodeAudioData((await download('sound/steps.sound')).buffer)).getChannelData(0);
      for (const { name, variant, samples } of cutSteps(all)) this.buffers.set(`${name}${variant}`, samples);
    } catch (error) { console.warn('The recorded footsteps are missing.', error); }
  }

  private decode(id: string): void {
    const data = this.voices.get(id);
    if (this.context && data instanceof ArrayBuffer) this.context.decodeAudioData(data).then((buffer) => this.voices.set(id, buffer), (error: unknown) => console.warn(`Recording ${id} cannot be played.`, error));
  }

  private start(name: SoundName, variant: number, options: PlayOptions): Playing {
    const { context } = this;
    if (!context || (!this.running && !isLoop(name))) return SILENT;
    return this.source(context, this.buffer(context, name, variant), isLoop(name), OF[name] ?? 'effects', options, options.into);
  }

  private source(context: AudioContext, buffer: AudioBuffer, loops: boolean, channel: Channel, { at, gain = 1, pan = 0, rate = 1, hz = 16000, echo = 0, seconds, fade = 0.36 }: PlayOptions, into = 0): Playing {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = loops;
    source.playbackRate.value = rate;
    const wall = context.createBiquadFilter();
    wall.type = 'lowpass';
    wall.frequency.value = hz;
    const level = context.createGain();
    level.gain.value = source.loop ? 0 : gain;
    if (source.loop) level.gain.setTargetAtTime(gain, context.currentTime, fade / 3);
    source.connect(wall).connect(level);
    const { dry, wet: room } = this.channels.get(channel)!;
    let place: PannerNode | null = null;
    let side: StereoPannerNode | null = null;
    let send: GainNode | null = null;
    if (at) {
      place = new PannerNode(context, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, rolloffFactor: 0.9, positionX: at[0], positionY: at[1], positionZ: at[2] });
      level.connect(place).connect(dry);
    } else if (pan) {
      side = new StereoPannerNode(context, { pan });
      level.connect(side).connect(dry);
    } else level.connect(dry);
    if (echo > 0) {
      send = context.createGain();
      send.gain.value = echo;
      level.connect(send).connect(room);
    }
    source.onended = () => { for (const node of [source, wall, level, place, side, send]) node?.disconnect(); };
    source.start(0, into);
    const stop = (fade = 0.25) => {
      level.gain.cancelScheduledValues(context.currentTime);
      level.gain.setTargetAtTime(0, context.currentTime, fade / 3);
      source.stop(context.currentTime + fade * 1.6);
    };
    if (seconds) {
      level.gain.setTargetAtTime(0, context.currentTime + seconds, 0.08);
      source.stop(context.currentTime + seconds + 0.5);
    }
    return {
      set: (to, notes, over = 0.36) => {
        level.gain.setTargetAtTime(to, context.currentTime, over / 3);
        if (notes) wall.frequency.setTargetAtTime(notes, context.currentTime, over / 3);
      },
      move: ([x, y, z]) => { if (place) { place.positionX.value = x; place.positionY.value = y; place.positionZ.value = z; } },
      stop,
    };
  }

  private samples(name: SoundName, variant: number): Float32Array | AudioBuffer {
    const key = `${name}${variant}`;
    let made = this.buffers.get(key);
    if (!made) this.buffers.set(key, made = synthesize(name, variant));
    return made;
  }

  private buffer(context: AudioContext, name: SoundName, variant: number): AudioBuffer {
    const made = this.samples(name, variant);
    if (!(made instanceof Float32Array)) return made;
    const buffer = context.createBuffer(1, made.length, RATE);
    buffer.copyToChannel(made as Float32Array<ArrayBuffer>, 0);
    this.buffers.set(`${name}${variant}`, buffer);
    return buffer;
  }

  /** Echo of a room, dull at the end. `fall` is how fast it dies away. */
  private echo(context: AudioContext, seconds: number, fall: number, dullness: number): AudioBuffer {
    const buffer = context.createBuffer(2, seconds * context.sampleRate, context.sampleRate);
    for (const side of [0, 1]) {
      const out = buffer.getChannelData(side);
      let soft = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / context.sampleRate, dull = dullness + (0.85 - dullness) * (t / seconds);
        soft = soft * dull + (Math.random() * 2 - 1) * (1 - dull);
        out[i] = t < 0.006 ? 0 : soft * Math.exp(-t * fall) * 0.5;
      }
    }
    return buffer;
  }
}
