import type { Vec3 } from '../physics/Physics';
import recordings from '../story/recordings.json';
import { RATE, SOUND_NAMES, isLoop, synthesize, variantsOf, type SoundName } from './synth';

export interface PlayOptions {
  /** World position. Without one the sound is in the listener's own head or all around. */
  at?: Vec3;
  gain?: number;
  rate?: number;
  /** Highest note that gets through, for sounds behind doors and walls. */
  hz?: number;
  /** Echo of the room, 0 to 1. */
  echo?: number;
  /** Stops after this many seconds, for looped sounds. */
  seconds?: number;
}
export interface Playing { set(gain: number, hz?: number): void; move(at: Vec3): void; stop(fade?: number): void; }
/** What the rest of the game needs from sound. Tests use a recorder instead of a loudspeaker. */
export interface Speaker {
  play(name: SoundName, options?: PlayOptions): void;
  loop(name: SoundName, options?: PlayOptions): Playing;
  /** A recorded line, from `into` seconds after its start. */
  voice(id: string, into: number, options?: PlayOptions): Playing;
}
const SILENT: Playing = { set() {}, move() {}, stop() {} };

/** Owns the browser's audio. Sounds are generated on this computer, so nothing is downloaded. */
export class AudioManager implements Speaker {
  private context: AudioContext | null = null;
  private master!: GainNode;
  /** Everything in the world. Goes quiet while paused or asleep; the master volume stays. */
  private world!: GainNode;
  private room!: ConvolverNode;
  private readonly buffers = new Map<string, Float32Array | AudioBuffer>();
  private preparing = false;
  private readonly last = new Map<SoundName, number>();
  private level = 1;
  private volume_ = 0.8;

  set volume(value: number) {
    this.volume_ = value;
    // Ears judge loudness in ratios, so the middle of the slider should sound like half.
    if (this.context) this.master.gain.setTargetAtTime(value ** 2, this.context.currentTime, 0.03);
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
      this.master.gain.value = this.volume_ ** 2;
      this.world = context.createGain();
      this.world.gain.value = this.level;
      this.room = context.createConvolver();
      this.room.buffer = this.smallRoom(context);
      this.world.connect(this.master);
      this.room.connect(this.world);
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
    void this.fetchVoices();
    const all = SOUND_NAMES.flatMap((name) => Array.from({ length: variantsOf(name) }, (_, i): [SoundName, number] => [name, i]));
    const worker = new Worker(new URL('./generator.ts', import.meta.url), { type: 'module' });
    let left = all.length;
    worker.onmessage = ({ data: { key, samples } }: MessageEvent<{ key: string; samples: Float32Array }>) => {
      if (!this.buffers.has(key)) this.buffers.set(key, samples);
      if (--left === 0) worker.terminate();
    };
    worker.onerror = () => worker.terminate();
    worker.postMessage(all);
  }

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
    return this.context && buffer instanceof AudioBuffer && into < buffer.duration ? this.source(this.context, buffer, false, options, into) : SILENT;
  }

  private async fetchVoices(): Promise<void> {
    await Promise.all(Object.keys(recordings).map(async (id) => {
      try {
        const answer = await fetch(`${import.meta.env.BASE_URL}voice/${id}.mp3`);
        if (!answer.ok) throw new Error(`${answer.status}`);
        this.voices.set(id, await answer.arrayBuffer());
        this.decode(id);
      } catch (error) { console.warn(`Recording ${id} is missing.`, error); }
    }));
  }

  private decode(id: string): void {
    const data = this.voices.get(id);
    if (this.context && data instanceof ArrayBuffer) this.context.decodeAudioData(data).then((buffer) => this.voices.set(id, buffer), (error: unknown) => console.warn(`Recording ${id} cannot be played.`, error));
  }

  private start(name: SoundName, variant: number, options: PlayOptions): Playing {
    const { context } = this;
    if (!context || (!this.running && !isLoop(name))) return SILENT;
    return this.source(context, this.buffer(context, name, variant), isLoop(name), options);
  }

  private source(context: AudioContext, buffer: AudioBuffer, loops: boolean, { at, gain = 1, rate = 1, hz = 16000, echo = 0, seconds }: PlayOptions, into = 0): Playing {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = loops;
    source.playbackRate.value = rate;
    const wall = context.createBiquadFilter();
    wall.type = 'lowpass';
    wall.frequency.value = hz;
    const level = context.createGain();
    level.gain.value = source.loop ? 0 : gain;
    if (source.loop) level.gain.setTargetAtTime(gain, context.currentTime, 0.12);
    source.connect(wall).connect(level);
    let place: PannerNode | null = null;
    if (at) {
      place = new PannerNode(context, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, rolloffFactor: 0.9, positionX: at[0], positionY: at[1], positionZ: at[2] });
      level.connect(place).connect(this.world);
    } else level.connect(this.world);
    if (echo > 0) {
      const wet = context.createGain();
      wet.gain.value = echo;
      level.connect(wet).connect(this.room);
    }
    source.onended = () => { for (const node of [source, wall, level, place]) node?.disconnect(); };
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
      set: (to, notes) => {
        level.gain.setTargetAtTime(to, context.currentTime, 0.12);
        if (notes) wall.frequency.setTargetAtTime(notes, context.currentTime, 0.12);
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

  /** Echo of a furnished room: short, and dull at the end. */
  private smallRoom(context: AudioContext): AudioBuffer {
    const seconds = 0.55, buffer = context.createBuffer(2, seconds * context.sampleRate, context.sampleRate);
    for (const side of [0, 1]) {
      const out = buffer.getChannelData(side);
      let soft = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / context.sampleRate, dull = 0.25 + 0.6 * (t / seconds);
        soft = soft * dull + (Math.random() * 2 - 1) * (1 - dull);
        out[i] = t < 0.006 ? 0 : soft * Math.exp(-t * 9.5) * 0.5;
      }
    }
    return buffer;
  }
}
