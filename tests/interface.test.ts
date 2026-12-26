import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayOptions, Playing, Speaker } from '../src/audio/AudioManager';
import { MenuAmbience } from '../src/audio/MenuAmbience';
import type { SoundName } from '../src/audio/synth';
import { stateOf } from '../src/player/Needs';
import { bodyState } from '../src/ui/ConditionPanel';
import { loadSettings, storeSettings } from '../src/ui/settings';
import { run } from './apartmentHelpers';

afterEach(() => vi.unstubAllGlobals());

describe('settings', () => {
  const store = (content?: object) => { let text = content ? JSON.stringify(content) : null; vi.stubGlobal('localStorage', { getItem: () => text, setItem: (_: string, value: string) => { text = value; } }); };
  it('remember hidden gauges and every loudness', () => {
    store();
    const settings = loadSettings();
    expect(settings.gauges).toBe(true);
    settings.gauges = false;
    settings.levels.music = 0;
    storeSettings(settings);
    expect(loadSettings()).toEqual(settings);
  });
  it('take over the single loudness of older versions, and ignore nonsense', () => {
    store({ volume: 0.3 });
    expect(loadSettings().levels.master).toBe(0.3);
    store({ levels: { master: 7, music: 'loud' } });
    expect(loadSettings().levels).toEqual({ master: 0.8, music: 0.7, ambience: 0.9, effects: 0.9 });
  });
});

describe('moving things with one click', () => {
  const setUp = () => {
    const { belongings } = run, fridge = run.apartment.things.find((t) => t.name === 'fridge' && t.storage)!.storage!;
    for (const stack of [...belongings.store(fridge).stacks]) belongings.send(stack.uid, []);
    return { belongings, fridge, store: belongings.store(fridge), total: () => [...belongings.all()].reduce((n, s) => n + s.count, 0) };
  };
  it('moves one, joins a started stack, moves the rest, and brings all of it back', () => {
    const { belongings, fridge, store, total } = setUp();
    belongings.stock(fridge, 'matches', 3);
    const all = total(), stack = () => store.stacks.find((s) => s.kind === 'matches');
    const mine = () => belongings.carried.flatMap((s) => s.stacks).filter((s) => s.kind === 'matches');
    expect(belongings.send(stack()!.uid, belongings.carried, 1)).toBe(1);
    expect([stack()!.count, mine().map((s) => s.count)]).toEqual([2, [1]]);
    belongings.send(stack()!.uid, belongings.carried, 1);
    expect([stack()!.count, mine().map((s) => s.count)]).toEqual([1, [2]]);
    belongings.send(stack()!.uid, belongings.carried, Infinity);
    expect([stack(), mine().map((s) => s.count)]).toEqual([undefined, [3]]);
    belongings.send(mine()[0]!.uid, [store], Infinity);
    expect([stack()!.count, mine().length, total()]).toEqual([3, 0, all]);
  });
  it('refuses when the pockets are full, and loses nothing', () => {
    const { belongings, fridge, store, total } = setUp();
    while (belongings.stock('pockets', 'soap', 1));
    belongings.stock(fridge, 'jam', 1);
    const all = total(), jam = store.stacks.find((s) => s.kind === 'jam')!;
    expect(typeof belongings.send(jam.uid, belongings.carried, 1)).toBe('string');
    expect([total(), belongings.find(jam.uid)!.place]).toEqual([all, fridge]);
  });
});

it('the body says what matters most, and never anything the game does not simulate', () => {
  const { needs } = run;
  Object.assign(needs, { health: 1, food: 1, water: 1, rest: 1 });
  expect(bodyState(run)).toBe('fine');
  needs.water = 0.05;
  expect(stateOf(needs.water)).toBe('critical');
  expect(bodyState(run)).toBe('thirsty');
  needs.water = 0;
  expect(bodyState(run)).toBe('dehydrated');
  needs.health = 0.2;
  expect(bodyState(run)).toBe('failing');
});

it('a storm in the menu: waits for the first click, thunder after lightning, and silence after leaving', () => {
  const log: { at: number; name: string; options: PlayOptions }[] = [], loops: { name: SoundName; options: PlayOptions; stopped: number }[] = [];
  let now = 0, seed = 5;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const speaker: Speaker & { running: boolean; ready(name: SoundName): boolean } = {
    running: false, ready: () => true, voice: (): Playing => { throw new Error('Nobody speaks in the menu.'); },
    play: (name, options = {}) => { log.push({ at: now, name, options }); },
    loop: (name, options = {}): Playing => { const one = { name, options, stopped: 0 }; loops.push(one); return { set() {}, move() {}, stop: (seconds = 0) => { one.stopped = seconds; } }; },
  };
  const flashes: number[] = [], menu = new MenuAmbience(speaker, { random, onLightning: () => flashes.push(now) });
  const go = (seconds: number) => { for (const end = now + seconds; now < end; now += 0.05) menu.update(0.05); };
  go(5);
  expect(loops).toEqual([]);
  speaker.running = true;
  go(600);
  expect(loops.map((l) => l.name)).toEqual(expect.arrayContaining(['rain', 'drops', 'wind', 'flame', 'clock']));
  expect(loops.every((l) => l.options.fade! > 1)).toBe(true);
  const thunder = log.filter((l) => l.name === 'thunder').map((l) => l.at);
  expect(thunder.length).toBeGreaterThan(8);
  thunder.forEach((at, i) => { expect(at - flashes[i]!).toBeGreaterThan(0.6); expect(at - flashes[i]!).toBeLessThan(5); });
  // No fixed beat: the waits differ widely.
  const waits = thunder.slice(1).map((at, i) => at - thunder[i]!);
  expect(Math.max(...waits) - Math.min(...waits)).toBeGreaterThan(10);
  for (const name of ['gust', 'creaking', 'clank', 'siren', 'piano', 'pad']) expect(log.some((l) => l.name === name), name).toBe(true);
  menu.leave(2.5);
  expect(loops.every((l) => l.stopped === 2.5)).toBe(true);
});
