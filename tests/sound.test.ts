import { describe, expect, it } from 'vitest';
import { clarity, muffle } from '../src/audio/hearing';
import type { PlayOptions, Playing, Speaker } from '../src/audio/AudioManager';
import { Soundscape } from '../src/audio/Soundscape';
import type { SoundName } from '../src/audio/synth';
import { ambienceAt } from '../src/balance/ambience';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { Openable } from '../src/world/apartment/interactables';
import { run, thing, wait, walkTo } from './apartmentHelpers';

const stand = (x: number, z: number) => run.player.stand([x + O[0], O[1] + 0.02, z + O[2]]);
const minutes = (day: number, hour: number) => (day - 1) * 1440 + hour * 60;
const until = (day: number, hour: number) => { run.clock.advanceMinutes(minutes(day, hour) - run.clock.totalMinutes); Object.assign(run.needs, { food: 1, water: 1, rest: 1, health: 1 }); wait(0.05); };

interface Heard { name: SoundName; options: PlayOptions; }
function recorder() {
  const heard: Heard[] = [], loops = new Map<SoundName, { gain: number; hz: number; stopped: boolean }>();
  const said: { id: string; into: number; gain: number; hz: number; stopped: boolean }[] = [];
  const speaker: Speaker = {
    voice: (id, into, { gain = 1, hz = 16000 } = {}): Playing => {
      const one = { id, into, gain, hz, stopped: false };
      said.push(one);
      return { set: (g, h) => { one.gain = g; if (h) one.hz = h; }, move() {}, stop: () => { one.stopped = true; } };
    },
    play: (name, options = {}) => { heard.push({ name, options }); },
    loop: (name): Playing => {
      const state = { gain: 0, hz: 0, stopped: false };
      loops.set(name, state);
      return { set: (gain, hz) => { state.gain = gain; if (hz) state.hz = hz; }, move() {}, stop: () => { state.stopped = true; } };
    },
  };
  return { heard, said, loops, speaker, names: () => heard.map((h) => h.name) };
}
/** Runs game and sound together. */
const both = (sounds: Soundscape, seconds: number) => { for (let i = 0; i < seconds * 60; i++) { run.update(1 / 60, { side: 0, forward: 0, run: false, crouch: false }, 0, 0); sounds.update(1 / 60); } };

describe('hearing', () => {
  it('is clear in the same room, dull through a door, and clearer when it opens', () => {
    const door = (open: number) => [{ rooms: ['bedroom', 'hall'] as const, open }, { rooms: ['living', 'hall'] as const, open }];
    expect(clarity('living', 'living', [])).toBe(1);
    const shut = clarity('living', 'bedroom', door(0)), open = clarity('living', 'bedroom', door(1));
    expect(shut).toBeGreaterThan(0);
    expect(open).toBeGreaterThan(shut * 5);
    expect(muffle(1).hz).toBeGreaterThan(15000);
    expect(muffle(shut).hz).toBeLessThan(500);
    // Never by way of the street.
    expect(clarity('bedroom', 'living', [])).toBeLessThan(0.05);
  });

  it('gives every opening thing a sound for both ways', () => {
    const { heard, speaker } = recorder();
    const sounds = new Soundscape(run, speaker);
    for (const t of run.apartment.things) {
      if (!(t instanceof Openable)) continue;
      const before = heard.length;
      t.use(run.player); wait(1.2);
      const first = heard.length;
      expect(first, `${t.id} first`).toBeGreaterThan(before);
      t.use(run.player); wait(1.2);
      expect(heard.length, `${t.id} back`).toBeGreaterThan(first);
      expect(heard.length - before, t.id).toBeLessThanOrEqual(4);
    }
    sounds.dispose();
  }, 60_000);

  it('steps sound like the floor they land on, and stop with the player', () => {
    const { heard, speaker, names } = recorder();
    const sounds = new Soundscape(run, speaker);
    walkTo(2.6, 1.0);
    expect(names()).toContain('stepWood');
    stand(9.2, 2.4); heard.length = 0;
    walkTo(9.2, 1.2);
    expect(new Set(names())).toEqual(new Set(['stepStone']));
    heard.length = 0;
    wait(2);
    // At most the other foot, drawn up quietly.
    expect(names().length).toBeLessThanOrEqual(1);
    expect(heard.every(({ options }) => options.gain! < 0.2)).toBe(true);
    heard.length = 0;
    wait(2);
    expect(names()).toEqual([]);
    // About three steps in 2 metres, not a rattle.
    stand(9.6, 5.05); walkTo(5, 5.05);
    expect(names().length).toBeGreaterThanOrEqual(4);
    expect(names().length).toBeLessThanOrEqual(8);
    sounds.dispose();
  });

  it('the phone rings until someone looks', () => {
    const { names, heard, speaker } = recorder();
    const sounds = new Soundscape(run, speaker);
    both(sounds, 12);
    expect(names().filter((n) => n === 'buzz').length).toBeGreaterThanOrEqual(2);
    run.story.readPhone(); heard.length = 0;
    both(sounds, 12);
    expect(names()).not.toContain('buzz');
    sounds.dispose();
  }, 15_000);

  it('the fridge and the television fall silent when the power goes', () => {
    const { loops, said, speaker, names } = recorder();
    const sounds = new Soundscape(run, speaker);
    stand(6.2, 3.2);
    both(sounds, 1);
    expect(said).toHaveLength(1);
    expect(said[0]).toMatchObject({ id: 'first-0', stopped: false });
    expect(said[0]!.gain).toBeGreaterThan(8 * loops.get('city')!.gain);
    expect(loops.get('hum')!.gain).toBeGreaterThan(0.1);
    const { gain: city } = loops.get('city')!;
    until(61, 12);
    said.length = 0;
    both(sounds, 6);
    expect(names().filter((name) => name === 'notes')).toHaveLength(1);
    expect(names()).toContain('powerDown');
    expect(loops.get('hum')!.gain).toBeLessThan(0.01);
    expect(said).toEqual([]);
    expect(loops.get('city')!.gain).toBeLessThan(city);
    sounds.dispose();
    expect([...loops.values()].every((l) => l.stopped)).toBe(true);
  }, 15_000);

  it('the news is dull in the bedroom, keeps to its words after a pause, and stops during sleep', () => {
    const { said, speaker } = recorder();
    const sounds = new Soundscape(run, speaker);
    stand(1, 1.1);
    both(sounds, 1);
    const far = { ...said[0]! };
    expect(far.hz).toBeLessThan(500);
    stand(6.2, 3.2); both(sounds, 0.1);
    expect(said[0]!.gain).toBeGreaterThan(far.gain * 2);
    sounds.pause();
    expect(said[0]!.stopped).toBe(true);
    both(sounds, 0.1);
    expect(said[1]!.id).toBe(said[0]!.id);
    expect(said[1]!.into).toBeGreaterThan(1);
    run.needs.rest = 0.3; run.sleep(1);
    sounds.update(1 / 60);
    expect(said[1]!.stopped).toBe(true);
    expect(said).toHaveLength(2);
    sounds.dispose();
  }, 15_000);

  it("Nadia's voice is at the ear, and the news steps back for her", () => {
    const { said, speaker, names } = recorder();
    const sounds = new Soundscape(run, speaker);
    stand(6.2, 3.2);
    run.story.readPhone(); run.story.answer('leave');
    both(sounds, 6);
    const news = said.at(-1)!.gain;
    expect(names()).toContain('buzz');
    run.call.answer();
    both(sounds, 2.5);
    expect(said.find(({ id }) => id === 'call-0')).toMatchObject({ hz: 16000, stopped: false });
    expect(said.filter(({ id }) => id.startsWith('first')).at(-1)!.gain).toBeLessThan(news / 2);
    sounds.dispose();
    expect(said.every((one) => one.stopped)).toBe(true);
  }, 15_000);

  it('says nothing more after it is taken away', () => {
    const { heard, speaker } = recorder();
    new Soundscape(run, speaker).dispose();
    heard.length = 0;
    thing('fridge-door').use(run.player); wait(1);
    run.belongings.take([...run.belongings.loose.keys()][0]!);
    expect(heard).toEqual([]);
  });

  it('the city grows quiet: first the neighbour, then the sirens, then everything', () => {
    const [first, week, month] = [1, 8, 30].map((day) => ambienceAt(day, 12, true)) as [ReturnType<typeof ambienceAt>, ReturnType<typeof ambienceAt>, ReturnType<typeof ambienceAt>];
    expect(first.coughEvery).not.toBeNull();
    expect(week.coughEvery).toBeNull();
    expect(week.sirenEvery!).toBeGreaterThan(first.sirenEvery!);
    expect([month.city, month.sirenEvery]).toEqual([0, null]);
    expect(month.wind).toBeGreaterThan(first.wind);
  });
});

describe('the sound of the weather', () => {
  const sky = { name: 'storm', cloud: 1, rain: 1, snow: 0, fog: 0, wind: 0.9, thunder: 0, storm: 1, temperature: 12, wet: 1, cover: 0 } as const;

  it('is duller at home than in the street, and rain taps on the glass only there', () => {
    const { loops, speaker } = recorder(), sounds = new Soundscape(run, speaker);
    both(sounds, 0.1);
    expect(loops.get('rain')!.gain).toBe(0);
    run.weather.at = () => sky;
    run.clock.advanceMinutes(1);
    both(sounds, 0.2);
    const home = { ...loops.get('rain')! };
    expect(home.gain).toBeGreaterThan(0);
    expect(loops.get('drops')!.gain).toBeGreaterThan(0);
    run.player.stand([4, 0.18, -3]);
    both(sounds, 0.2);
    expect(loops.get('rain')!.gain).toBeGreaterThan(home.gain * 1.5);
    expect(loops.get('rain')!.hz).toBeGreaterThan(home.hz * 2);
    expect(loops.get('drops')!.gain).toBe(0);
  });

  it('lets thunder follow its lightning, sooner when it is near', () => {
    const { names, speaker } = recorder(), sounds = new Soundscape(run, speaker);
    const until = (near: number) => { const before = names().filter((n) => n === 'thunder').length; run.bus.emit('weather:lightning', { near, side: 0 }); let t = 0; while (names().filter((n) => n === 'thunder').length === before && t < 15) { both(sounds, 0.1); t += 0.1; } return t; };
    const near = until(1), far = until(0);
    expect(near).toBeGreaterThan(0.2);
    expect(far).toBeGreaterThan(near + 3);
    expect(far).toBeLessThan(10);
  });
});
