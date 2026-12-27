import { describe, expect, it } from 'vitest';
import type { Conditions } from '../src/core/Weather';
import { Run } from '../src/core/Run';
import { readState } from '../src/save/RunState';
import * as THREE from 'three';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createProfile } from '../src/balance/difficulty';
import { bodyState } from '../src/ui/ConditionPanel';
import { run, wait, walkTo } from './apartmentHelpers';

const CLEAR: Conditions = { name: 'clear', cloud: 0, rain: 0, snow: 0, fog: 0, wind: 0.1, thunder: 0, storm: 0, temperature: 14, wet: 0, cover: 0 };
const force = (sky: Partial<Conditions>) => { run.weather.at = () => ({ ...CLEAR, ...sky }); };
const street = () => run.player.stand([4, 0.18, -3]);

describe('weather in the game', () => {
  it('wets and chills only outside', () => {
    force({ name: 'rain', rain: 1, temperature: 4 });
    run.clock.advanceMinutes(1);
    const pass = (minutes: number) => { wait(0.1); run.needs.pass(minutes, 'awake'); };
    pass(60);
    expect([run.needs.wet, run.needs.warmth]).toEqual([0, 1]);
    street();
    pass(40);
    expect(run.here).toBe('street');
    expect(run.needs.wet).toBeGreaterThan(0.5);
    expect(run.needs.warmth).toBeLessThan(1);
  });

  it('slows the player in deep snow and lets steps sound soft', () => {
    const go = () => { street(); wait(1); const x = run.player.position.x; walkTo(run.player.position.x - O[0] - 30, run.player.position.z - O[2], false, 2); return x - run.player.position.x; };
    force({}); run.clock.advanceMinutes(1);
    const dry = go();
    force({ cover: 1 }); run.clock.advanceMinutes(1);
    const floors = new Set<string>();
    run.bus.on('step', ({ floor }) => floors.add(floor));
    expect(go()).toBeLessThan(dry * 0.85);
    expect([...floors]).toEqual(['stepSoft']);
  });

  it('announces a storm once, where the sky can be seen', () => {
    const seen: string[] = [];
    run.bus.on('weather:signs', ({ name }) => seen.push(name));
    run.weather.outlook = () => ({ name: 'storm', hours: 3 });
    const { x, y, z } = run.player.position;
    run.player.stand([O[0] + 6.2, O[1] + 0.02, O[2] + 5.1]);
    wait(1);
    expect([run.here, seen]).toEqual(['hall', []]);
    run.player.stand([x, y, z]);
    wait(1);
    expect(seen).toEqual(['storm']);
  });

  it('has a barometer that tells inside, outside and what is coming', () => {
    force({ temperature: 3.4 });
    run.weather.outlook = () => null;
    wait(1); run.clock.advanceMinutes(1); wait(1);
    expect(run.apartment.barometer.use()).toMatchObject({ say: expect.stringContaining('3\u00b0 outside') });
    run.weather.outlook = () => ({ name: 'snowstorm', hours: 4 });
    run.clock.advanceMinutes(1); wait(1);
    expect(run.apartment.barometer.use()).toMatchObject({ say: expect.stringContaining('a snowstorm') });
  });

  it('strikes lightning only in a thunderstorm', () => {
    let strikes = 0;
    run.bus.on('weather:lightning', () => strikes++);
    force({}); wait(7);
    expect(strikes).toBe(0);
    force({ thunder: 1, storm: 1, name: 'storm' }); run.clock.advanceMinutes(1); wait(7);
    expect(strikes).toBeGreaterThan(0);
  });

  it('wakes a sleeper who freezes', () => {
    run.needs.warmth = 0.02; run.needs.rest = 0.2;
    force({ temperature: -8 });
    run.clock.advanceMinutes(1);
    street(); // Nowhere near a bed or blanket.
    wait(1);
    run.sleep(8, 0.35);
    const before = run.clock.totalMinutes;
    while (run.sleeping && !run.sleepOn(2.7)) { /* asleep */ }
    expect(run.clock.totalMinutes - before).toBeLessThan(2 * 60);
  });

  it('names the state of the body', () => {
    run.needs.wet = 0.9;
    expect(bodyState(run)).toBe('soaked');
    run.needs.warmth = 0.05;
    expect(bodyState(run)).toBe('cold');
  });
});

describe('weather in a save', () => {
  it('is the same after a reload, with wet clothes and cold', () => {
    run.clock.advanceMinutes(5 * 1440 + 300);
    run.needs.wet = 0.4; run.needs.warmth = 0.55;
    wait(0.1);
    const saved = readState(JSON.parse(JSON.stringify(run.save({ yaw: 0, pitch: 0, crouch: false }))));
    const again = new Run(createProfile(saved.choices), plainMaterials(), createRoomLight(new THREE.Vector3(...O)), saved.seed, saved);
    expect(again.weather.at(again.clock.totalMinutes)).toEqual(run.weather.at(run.clock.totalMinutes));
    expect([again.needs.wet, again.needs.warmth]).toEqual([saved.needs.wet, saved.needs.warmth]);
  });

  it('opens a save from before there was weather', () => {
    const old = JSON.parse(JSON.stringify(run.save({ yaw: 0, pitch: 0, crouch: false })));
    old.version = 4; delete old.weather; delete old.needs.warmth; delete old.needs.wet;
    const read = readState(old);
    expect(read.needs).toMatchObject({ warmth: 1, wet: 0 });
    expect(read.weather).toEqual({ seen: -1, told: -1 });
  });
});
