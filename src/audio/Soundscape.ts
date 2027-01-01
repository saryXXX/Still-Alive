import { dishState } from '../inventory/Store';
import { WEATHER_SOUND as W, ambienceAt } from '../balance/ambience';
import { SHUT_IN } from '../balance/disease';
import type { Heat } from '../core/Kitchen';
import type { Run } from '../core/Run';
import { GROUND } from '../inventory/Belongings';
import type { Vec3 } from '../physics/Physics';
import type { Footfall } from '../player/Gait';
import { APARTMENT_ORIGIN as O } from '../world/apartment/Apartment';
import type { Spoken } from '../story/broadcast';
import type { PlayOptions, Playing, Speaker } from './AudioManager';
import { clarity, muffle, type Place } from './hearing';
import type { SoundName } from './synth';

const world = ([x, y, z]: Vec3): Vec3 => [x + O[0], y + O[1], z + O[2]];
const FRIDGE: Vec3 = [8.3, 0.4, 3.9];
const STREET: Vec3 = [5.5, -6, -14];
/** The flat behind the hall wall, where nobody should be. */
const NEXT_DOOR: Vec3 = [6.4, 1.2, 7.4];
/** Real seconds between two rounds of a phone nobody has looked at. */
const RINGS = { soon: 5, later: 24, soonTimes: 7 } as const;

/** Turns what happens in a run into sound: near things, muffled rooms, the city, and the player's own body. */
export class Soundscape {
  private readonly loops: { city: Playing; wind: Playing; hum: Playing; rain: Playing; drops: Playing; simmer: Playing; sizzle: Playing; fire: Playing };
  /** Thunder on its way: light is faster than sound. */
  private rolling: { in: number; near: number; side: number }[] = [];
  private gust = 9;
  private readonly off: (() => void)[] = [];
  private siren = 25;
  private cough: number;
  /** Real seconds until someone coughs behind a door on the stairs. */
  private shutIn = 12;
  private ring = 0.6;
  private rings = 0;
  private heart = 0;
  private breath = 0;
  private handled = 0;
  private readonly voices: Record<'tv' | 'nadia' | 'person', { id: string | null; playing: Playing | null }> = { tv: { id: null, playing: null }, nadia: { id: null, playing: null }, person: { id: null, playing: null } };
  private hum = 1;
  /** How loud it boils and burns on the stove, 0 to 1. */
  private boil = 0;
  private flame = 0;
  private potAt: Vec3 = FRIDGE;
  private fireAt: Vec3 = FRIDGE;
  private burning = 0;

  constructor(
    private readonly run: Run, private readonly speaker: Speaker,
    private readonly options: { random?: () => number; onCough?: () => void } = {},
  ) {
    this.cough = 70 + this.random() * 40;
    this.loops = {
      city: speaker.loop('city', { gain: 0 }), wind: speaker.loop('wind', { gain: 0 }),
      hum: speaker.loop('hum', { gain: 0, at: world(FRIDGE) }), rain: speaker.loop('rain', { gain: 0 }), drops: speaker.loop('drops', { gain: 0 }),
      simmer: speaker.loop('simmer', { gain: 0, at: world(run.kitchen.hob.at) }), sizzle: speaker.loop('sizzle', { gain: 0, at: world(run.kitchen.hob.at) }), fire: speaker.loop('flame', { gain: 0, at: world(run.kitchen.hob.at) }),
    };
    if (!run.utilities.power) this.hum = 0;
    const { bus } = run;
    this.off.push(
      bus.on('sound', ({ name, at, gain, seconds }) => this.near(name, at, gain, seconds)),
      bus.on('step', ({ floor, fall }) => this.step(floor, fall)),
      bus.on('city:cut', ({ what }) => {
        if (run.sleeping) return;
        if (what === 'power') this.near('powerDown', FRIDGE, 1);
        else speaker.play('pipes', { gain: 0.5, hz: 1400, echo: 0.3 });
      }),
      bus.on('player:need', ({ need, state }) => { if (need === 'food' && !run.sleeping) speaker.play('growl', { gain: state === 'low' ? 0.35 : 0.55 }); }),
      bus.on('player:cough', ({ force }) => { if (!run.sleeping) speaker.play('cough', { gain: 0.3 + 0.35 * force, rate: 0.94, echo: this.echo }); }),
      bus.on('weather:lightning', ({ near, side }) => { this.rolling.push({ in: W.thunderDelay[0] + (1 - near) * (W.thunderDelay[1] - W.thunderDelay[0]), near, side }); }),
      bus.on('phone:message', () => { this.rings = 0; this.ring = 0; }),
      bus.on('phone:call', () => { this.ring = 0; }),
      run.belongings.listen((place) => {
        // Values such as freshness change everywhere at once, without anyone touching anything.
        if (place === null || this.handled > 0 || run.belongings.unheard) return;
        this.handled = 0.12;
        const own = place === GROUND || run.belongings.isCarried(place);
        speaker.play(own && place !== GROUND ? 'cloth' : 'putDown', { gain: 0.4, echo: 0.1 });
      }),
    );
  }

  private random = (): number => (this.options.random ?? Math.random)();

  /** The room the player's ears are in. */
  private get here(): Place { return this.run.here; }

  private hears(from: Place): { gain: number; hz: number; clear: number } {
    const clear = clarity(from, this.here, this.run.passages);
    return { ...muffle(clear), clear };
  }

  /** How much the walls around the player give back. */
  private get echo(): number { return { bathroom: 0.55, kitchen: 0.32, hall: 0.34, living: 0.2, bedroom: 0.16, stairs: 0.62, street: 0.05, avenue: 0.05, park: 0.02, grocery: 0.3, pharmacy: 0.34, teo: 0.24, stairs17: 0.58, flat1a: 0.26, flat2b: 0.18, stairs4: 0.64, flat11: 0.22, flat22: 0.2, laundry: 0.42, shed: 0.14, tilia: 0.46, depot: 0.54, garage: 0.5 }[this.here as string] ?? 0.2; }

  /** A careful step is not only quieter but duller: the heel no longer knocks. Left and right are a little apart. */
  private step(floor: SoundName, { foot, force }: Footfall): void {
    this.speaker.play(floor, { gain: 0.5 * force ** 0.75, hz: 700 + 8500 * force ** 1.3, rate: 1.03 - 0.07 * force, pan: foot * 0.13, echo: this.echo * 0.8 });
  }

  /** A single sound from a place in the apartment, or from the player when no place is given. */
  near(name: SoundName, at: Vec3 | null, gain = 1, seconds?: number): void {
    const { echo } = this;
    if (!at) return this.speaker.play(name, { gain, echo, ...(seconds ? { seconds } : {}) });
    const { gain: through, hz } = this.hears(this.run.placeAt(at));
    this.speaker.play(name, { at: world(at), gain: gain * through, hz, echo, ...(seconds ? { seconds } : {}) });
  }

  /** `seconds` is real time. */
  update(seconds: number): void {
    const { run, speaker } = this;
    this.handled -= seconds;
    const { day, hours } = run.clock;
    const city = ambienceAt(day, hours, run.utilities.power);
    const window = this.hears('outside');
    // The city comes through the glass, so it is dull everywhere and nearly gone in the hall.
    const outside = Math.min(1, window.clear / 0.2);
    // Under the open sky nothing dampens it.
    const free = Math.max(0, (window.clear - 0.2) / 0.8);
    const { rain, wind, cover } = run.sky;
    this.loops.city.set(city.city * (1 - W.snowMutes * cover) * (0.25 + 0.75 * outside + 0.7 * free), 260 + 640 * outside + 5200 * free);
    this.loops.rain.set(W.rain * rain ** 0.7 * (0.16 + 0.42 * outside + 0.55 * free), 380 + 2300 * outside + 9000 * free);
    this.loops.drops.set(W.glass * rain ** 0.8 * Math.max(0, outside - free) * (run.seesSky ? 1 : 0.1), 4200);
    this.loops.wind.set((city.wind + W.wind * wind ** 1.6) * (0.2 + 0.8 * outside + 0.9 * free), 300 + 1500 * outside + 3200 * free);

    const fridge = this.hears('kitchen');
    this.hum += ((run.utilities.power ? 1 : 0) - this.hum) * (1 - Math.exp(-seconds * 1.2));
    this.loops.hum.set(0.34 * this.hum * fridge.gain, fridge.hz);
    // The pot that is nearest is the one that is heard.
    const far = ({ at }: Heat) => Math.hypot(at[0] - run.at[0], at[1] - run.at[1], at[2] - run.at[2]), burning = run.kitchen.heats.filter((heat) => run.kitchen.burns(heat)).sort((a, b) => far(a) - far(b));
    const pot = burning.map((heat) => ({ heat, dish: run.belongings.store(heat.id).stacks[0]?.dish ?? null })).find((one) => one.dish), fire = burning.find(({ kind }) => kind !== 'stove');
    const dish = pot?.dish ?? null, state = dish && dishState(dish), hot = dish ? Math.max(0, Math.min(1, dish.heated / (dish.needs * 0.5) - 0.3)) : 0, burns = state === 'burnt' || state === 'ruined', fries = dish?.id === 'fried';
    if (pot) { this.potAt = pot.heat.at; for (const loop of [this.loops.simmer, this.loops.sizzle]) loop.move(world(this.potAt)); }
    if (fire) this.loops.fire.move(world(this.fireAt = fire.at));
    const near = this.hears(run.placeAt(this.potAt)), warm = this.hears(run.placeAt(this.fireAt));
    this.flame += ((fire ? (fire.kind === 'fire' ? 1 : 0.3) : 0) - this.flame) * (1 - Math.exp(-seconds * 2));
    this.loops.fire.set(0.7 * this.flame * warm.gain, warm.hz);
    this.boil += (((burns && dish!.id !== 'water') || fries ? 0.15 * hot : hot) - this.boil) * (1 - Math.exp(-seconds * 0.8));
    this.burning += ((hot && burns && dish!.id !== 'water' ? 1 : fries ? 0.7 * hot : 0) - this.burning) * (1 - Math.exp(-seconds * 0.8));
    this.loops.simmer.set(0.55 * this.boil * near.gain, near.hz);
    this.loops.sizzle.set(0.4 * this.burning * near.gain, near.hz);
    this.broadcast();
    this.speak('nadia', run.call.speaking, { gain: 0.8 });
    const someone = run.people.speaker;
    if (someone) { const { gain, hz } = this.hears(run.placeAt(someone.at)), { at } = someone.life; this.speak('person', someone.speaking, { at: [at[0], at[1] + 1.5, at[2]], gain: 1.3 * gain, hz, rate: 0.95 + 0.1 * ((someone.traits.look % 97) / 97) }); }
    else this.speak('person', null, {});
    if (run.sleeping) return;
    this.storm(seconds, outside, free, wind);

    if (city.sirenEvery !== null && (this.siren -= seconds) <= 0) {
      this.siren = city.sirenEvery * 60 * (0.5 + this.random());
      const side = this.random() * 60 - 30;
      speaker.play('siren', { at: world([STREET[0] + side, STREET[1], STREET[2]]), gain: 3.2 * window.gain, hz: 500 + 500 * outside + 3500 * free });
    }
    if (city.coughEvery !== null && (this.cough -= seconds) <= 0) {
      this.cough = city.coughEvery * 60 * (0.6 + this.random() * 0.8);
      const wall = this.hears('neighbour'), hidden = 1 - W.hides * rain * outside;
      speaker.play('cough', { at: world(NEXT_DOOR), gain: 2.6 * wall.gain * hidden, hz: Math.max(420, wall.hz * 1.25) });
      // Told in words only where it can be heard.
      if (wall.clear * hidden > 0.05 && run.at[1] > -4) this.options.onCough?.();
    }
    if (this.here === 'stairs' && (this.shutIn -= seconds) <= 0) {
      this.shutIn = SHUT_IN.every[0] + (SHUT_IN.every[1] - SHUT_IN.every[0]) * this.random();
      // The nearest door with a cloth on it, a floor or two away at most.
      const { at } = run, doors = run.contagion.behindDoors(run.clock.totalMinutes).filter((door) => Math.abs(door[1] - at[1]) < 6);
      const door = doors.sort((a, b) => Math.abs(a[1] - at[1]) - Math.abs(b[1] - at[1]))[0];
      if (door) speaker.play('cough', { at: world(door), gain: 1.1, hz: 900, rate: 0.9 + 0.2 * this.random(), echo: 0.5 });
    }
    if (run.call.phase === 'ringing') {
      if ((this.ring -= seconds) <= 0) { this.ring = 2.6; this.pocket(); }
    } else if (run.call.active) this.ring = 4;
    else if (run.story.unread > 0 && run.story.network && (this.ring -= seconds) <= 0) {
      this.rings++;
      // Messages that come later ring twice. The first ones ring until someone looks.
      const first = run.story.state.read === 0;
      this.ring = first ? (this.rings < RINGS.soonTimes ? RINGS.soon : RINGS.later) : this.rings < 2 ? 2.4 : Infinity;
      this.pocket();
    }
    const { health, winded, stamina } = run.needs;
    if (health < 0.35 && (this.heart -= seconds) <= 0) {
      this.heart = 0.75 + health;
      speaker.play('heart', { gain: 0.75 * (1 - health / 0.35) + 0.12 });
    }
    if ((winded || stamina < 0.3) && (this.breath -= seconds) <= 0) {
      this.breath = winded ? 1.15 : 1.5;
      speaker.play('breath', { gain: winded ? 0.55 : 0.3 });
    }
  }

  /** Thunder after its lightning, and gusts around the house. */
  private storm(seconds: number, outside: number, free: number, wind: number): void {
    for (const one of this.rolling) if ((one.in -= seconds) <= 0) {
      const { near, side } = one, { x, y, z } = this.run.player.position;
      this.speaker.play('thunder', { at: [x + Math.cos(side) * 5, y + 4, z - Math.abs(Math.sin(side)) * 5], gain: (0.9 + 2.4 * near) * (0.45 + 0.55 * outside), hz: 240 + (500 + 2600 * near ** 2) * (0.3 + 0.7 * Math.max(outside * 0.6, free)), echo: 0.12 });
    }
    this.rolling = this.rolling.filter((one) => one.in > 0);
    if (wind < 0.45 || (this.gust -= seconds) > 0) return;
    this.gust = W.gustEvery[0] + (W.gustEvery[1] - W.gustEvery[0]) * this.random();
    this.speaker.play('gust', { gain: (0.2 + 0.7 * (wind - 0.45)) * (0.35 + 0.65 * outside), hz: 500 + 1100 * outside + 3000 * free, pan: this.random() * 1.2 - 0.6 });
  }

  /** The phone in the trouser pocket. */
  private pocket(): void { this.speaker.play('buzz', { gain: 0.5, hz: 1500 }); }

  private broadcast(): void {
    const { tv } = this.run.apartment, now = tv.speaking, { gain, hz } = this.hears('living');
    // Three notes each time the programme begins again.
    if (now && now.id !== this.voices.tv.id && now.id.endsWith('-0') && now.into < 0.5 && !this.run.sleeping) this.near('notes', tv.at, 0.5);
    this.speak('tv', now, { at: world(tv.at), gain: 1.2 * gain * (this.run.call.active ? 0.35 : 1), hz });
  }

  /** Keeps a recording in step with its words, also after a pause or a loaded game. */
  private speak(who: 'tv' | 'nadia' | 'person', now: Spoken | null, options: PlayOptions): void {
    const voice = this.voices[who], id = this.run.sleeping ? null : now?.id ?? null;
    if (id === voice.id) return voice.playing?.set(options.gain ?? 1, options.hz);
    voice.playing?.stop(0.12);
    voice.id = id;
    voice.playing = id ? this.speaker.voice(id, now!.into, options) : null;
  }

  /** While paused nobody speaks. The line goes on afterwards. */
  pause(): void {
    for (const voice of Object.values(this.voices)) { voice.playing?.stop(0.05); voice.playing = null; voice.id = null; }
  }

  dispose(): void {
    this.pause();
    for (const off of this.off) off();
    for (const loop of Object.values(this.loops)) loop.stop(0.6);
  }
}
