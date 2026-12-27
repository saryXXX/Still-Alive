import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FILES } from '../src/core/download';
import { PHOTOS, setSky, sharesOf, SKY } from '../src/world/skies';
import { DISTRICT_FILES } from '../src/world/apartment/models';

const clear = { cloud: 0, storm: 0, rain: 0, snow: 0 };
const most = (hours: number, weather = clear) => Object.entries(sharesOf(hours, weather)).sort((a, b) => b[1] - a[1])[0]![0];

describe('photographed skies', () => {
  it('follow the hour and the weather', () => {
    expect([2, 5.9, 6.9, 12, 18.8, 20, 23].map((h) => most(h))).toEqual(['night', 'dusk', 'sunrise', 'clear', 'sunset', 'dusk', 'night']);
    expect(most(12, { ...clear, cloud: 0.35 })).toBe('partly');
    expect(most(12, { ...clear, cloud: 1 })).toBe('overcast');
    expect(most(12, { ...clear, cloud: 1, storm: 1, rain: 0.9 })).toBe('heavy');
    // No stars and no sunset through closed clouds.
    expect(sharesOf(23, { ...clear, cloud: 1 }).night).toBe(0);
    expect(sharesOf(18.8, { ...clear, cloud: 1 }).sunset).toBe(0);
  });
  it('always fill the sky, never jump, and never need more layers than there are', () => {
    for (const cloud of [0, 0.2, 0.6, 1]) for (const rain of [0, 0.4, 1]) {
      let before = sharesOf(0, { ...clear, cloud, rain });
      for (let h = 0; h < 24; h += 0.05) {
        const now = sharesOf(h, { ...clear, cloud, rain }), parts = Object.values(now);
        expect(parts.reduce((a, b) => a + b)).toBeCloseTo(1, 6);
        expect(parts.filter((v) => v > 0.002).length).toBeLessThanOrEqual(SKY.uSkyParts.value.length);
        for (const name of PHOTOS) expect(Math.abs(now[name] - before[name])).toBeLessThan(0.1);
        before = now;
      }
    }
  });
  it('light the side of the sun: east in the morning, west in the evening', () => {
    setSky(sharesOf(6.9, clear), 1, 0, true);
    expect(SKY.uSkyTo.value.x).toBeGreaterThan(0.5);
    setSky(sharesOf(18.8, clear), 1, 0);
    expect(SKY.uSkyTo.value.x).toBeLessThan(-0.5);
  });
  it('stay out of the way until they arrived', () => {
    setSky(sharesOf(12, clear), 1, 0);
    expect(SKY.uSkyOn.value).toBe(0);
    SKY.uSkies.value = new THREE.Texture();
    setSky(sharesOf(12, clear), 0.5, 0);
    expect(SKY.uSkyOn.value).toBe(0.5);
    SKY.uSkies.value = null;
  });
  it('do not lengthen the wait before playing', () => {
    expect(DISTRICT_FILES).toContain('world/skies.webp');
    expect(FILES['world/skies.webp']).toBeLessThan(400_000);
  });
});
