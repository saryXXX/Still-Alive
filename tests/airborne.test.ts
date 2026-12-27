import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FIRES } from '../src/balance/outbreak';
import type { Conditions } from '../src/core/Weather';
import { loadSettings, storeSettings } from '../src/ui/settings';
import { Airborne, fireAt, liftedBy, steamAt } from '../src/world/airborne';
import { createPlaceLight } from '../src/world/district/light';
import { beamsIn, blurFor } from '../src/world/finish';

const calm = { name: 'clear', cloud: 0, fog: 0, rain: 0, storm: 0, snow: 0, wind: 0.2, wet: 0, cover: 0, temperature: 15 } as unknown as Conditions;

describe('fires, steam and wind', () => {
  it('burns only between the first and the last day', () => {
    FIRES.forEach(({ from, to, size }, i) => {
      expect(fireAt(i, from - 0.1)).toBe(0);
      expect(fireAt(i, (from + to) / 2)).toBeCloseTo(size);
      expect(fireAt(i, to + 0.1)).toBe(0);
    });
    expect(fireAt(FIRES.length, 5)).toBe(0);
  });
  it('has no smoke before the outbreak and some in the first week', () => {
    expect(FIRES.some((_, i) => fireAt(i, 0.5) > 0)).toBe(false);
    expect(FIRES.filter((_, i) => fireAt(i, 7) > 0).length).toBeGreaterThan(2);
  });
  it('shows steam only in the cold', () => { expect(steamAt(18)).toBe(0); expect(steamAt(2)).toBe(1); });
  it('lifts leaves only when it blows', () => { expect(liftedBy(0.1)).toBe(0); expect(liftedBy(0.9)).toBe(1); });
});

describe('what is shown where', () => {
  const at = { days: 7, night: 0, streetSeen: true, home: false, daylight: new THREE.Vector3(1, 1, 1) };
  const visible = (sky: Partial<Conditions>, place: Partial<typeof at> = {}, still = false) => {
    const air = new Airborne(createPlaceLight([0, 0, 0], [1, 1, 1], { outdoor: true }));
    air.update({ ...calm, ...sky }, new THREE.Vector3(), { ...at, ...place }, 0.016, still);
    return air.root.children.filter((mesh) => mesh.visible).length;
  };
  it('draws nothing outside while the street is out of sight', () => { expect(visible({ temperature: 0, wind: 1 }, { streetSeen: false })).toBe(0); });
  it('leaves wet leaves lying and keeps still for whoever asked for it', () => {
    const dry = visible({ wind: 0.8 });
    expect(visible({ wind: 0.8, cover: 1 })).toBe(dry - 1);
    expect(visible({ wind: 0.8 }, {}, true)).toBe(dry - 1);
  });
  it('shows dust only at home by daylight', () => {
    expect(visible({}, { streetSeen: false, home: true })).toBe(1);
    expect(visible({}, { streetSeen: false, home: true, daylight: new THREE.Vector3() })).toBe(0);
  });
});

describe('beams and motion blur', () => {
  it('needs the sun for beams, and mist makes them stronger', () => {
    expect(beamsIn({ fog: 0.3, cloud: 0, rain: 0 }, 0.5, 0)).toBe(0);
    expect(beamsIn({ fog: 0.3, cloud: 0, rain: 0 }, 0.5, 1)).toBeGreaterThan(beamsIn({ fog: 0, cloud: 0, rain: 0 }, 0.5, 1));
    expect(beamsIn({ fog: 0, cloud: 1, rain: 0 }, 0.5, 1)).toBeLessThan(0.2);
  });
  it('smears the same distance at any speed', () => {
    expect(blurFor(1 / 60)).toBeCloseTo(0.45);
    expect(blurFor(1 / 30) / 30).toBeCloseTo(blurFor(1 / 60) / 60);
    expect(blurFor(0)).toBe(0);
    expect(blurFor(0.5)).toBe(0);
  });
});

describe('the switch for motion blur', () => {
  beforeEach(() => { const kept = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } }); });
  it('is on at first and is remembered', () => {
    expect(loadSettings().motionBlur).toBe(true);
    storeSettings({ ...loadSettings(), motionBlur: false });
    expect(loadSettings().motionBlur).toBe(false);
  });
});
