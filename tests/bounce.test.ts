import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from './handFile';
import { run } from './apartmentHelpers';
import { BAKED, Bounce, KEPT, ROOM_BOXES, SOURCES, doorway, pointsIn, printOf, useBounce, type LitPlace } from '../src/world/bounce';
import { HOME, STOREY } from '../src/world/district/layout';

const file = readFileSync('public/world/bounce.light'), places = Object.keys(ROOM_BOXES) as LitPlace[];
beforeEach(() => useBounce(file));
afterEach(() => useBounce(null));

const only = (place: LitPlace, name: string, strength = 1) => SOURCES[place].map((source) => new THREE.Vector3().setScalar(source === name ? strength : 0));
const at = (x: number, y: number, z: number) => new THREE.Vector3(x + HOME[0], y + HOME[1], z + HOME[2]);
const bright = (v: THREE.Vector3 | null) => v!.x + v!.y + v!.z;

describe('the file with the bounced light', () => {
  it('holds every room, window and lamp', () => {
    let expected = 0;
    for (const place of places) {
      expect(BAKED[place].at).toBe(expected);
      expect(BAKED[place].peaks.length).toBe(ROOM_BOXES[place].length);
      for (const [i, box] of ROOM_BOXES[place].entries()) {
        expect(BAKED[place].peaks[i]!.length).toBe(SOURCES[place].length);
        expected += pointsIn(box).reduce((a, b) => a * b, 1) * SOURCES[place].length * KEPT;
      }
    }
    expect(file.length).toBe(expected);
  });
  it('belongs to the rooms as they stand now (if not, see tools/bake-light.js)', () => {
    const { apartment, district } = run, sites: Record<string, unknown> = { ...(district as unknown as { places: object }).places, home: apartment };
    for (const place of places) expect([place, printOf((sites[place] as { b: { footprints: Parameters<typeof printOf>[0] } }).b.footprints)]).toEqual([place, BAKED[place].print]);
  });
});

describe('bounced light', () => {
  it('leaves the simple light in place until the file is there', () => {
    useBounce(null);
    const light = new Bounce('teo');
    light.shine(only('teo', 'lamp'));
    expect(light.uniforms.uBounceOn.value).toBe(0);
    expect(light.at(at(13, 1, 2))).toBeNull();
  });
  it('is stronger near its window and twice as strong for twice the sky', () => {
    const light = new Bounce('home');
    light.shine(only('home', 'living-window'));
    const near = bright(light.at(at(5.9, 1.2, 1))), far = bright(light.at(at(10, 1.2, 3.8)));
    expect(near).toBeGreaterThan(far * 1.5);
    expect(far).toBeGreaterThan(0);
    light.shine(only('home', 'living-window', 2));
    expect(bright(light.at(at(5.9, 1.2, 1)))).toBeCloseTo(near * 2, 3);
  });
  it('comes from every single source', () => {
    for (const place of places) for (const name of SOURCES[place]) {
      const light = new Bounce(place);
      light.shine(only(place, name));
      const texels = light.uniforms.uBounce.value!.image.data as Uint16Array;
      expect([place, name, texels.some((v) => v !== 0)]).toEqual([place, name, true]);
    }
  });
  it('goes on from storey to storey', () => {
    const light = new Bounce('stairs');
    light.shine(only('stairs', 'lamp'));
    const on = (floor: number, x: number, y: number, z: number) => bright(light.at(at(x, y - floor * STOREY, z)));
    expect(on(1, 11.5, 1.5, 6)).toBeCloseTo(on(4, 11.5, 1.5, 6), 6);
    // No flight of stairs hangs over the highest floor and takes the light from its wall.
    expect(on(0, 14.3, 1.95, 4.6)).toBeGreaterThan(on(1, 14.3, 1.95, 4.6) * 3);
  });
  it('passes through open doors only', () => {
    const { apartment } = run, dark = at(5, 1.2, 5.2), state = (id: string, value: number) => { apartment.things.find((thing) => thing.id === id)!.state = value; };
    const day = { zenith: [0.2, 0.3, 0.4], horizon: [0.5, 0.5, 0.5], sun: [1, 1, 1], ambient: [0.2, 0.2, 0.2] } as const;
    const { bounce } = (apartment as unknown as { light: { bounce: Bounce } }).light;
    state('hall-light', 0); state('living-door', 0); apartment.relight(day, '');
    const shut = bright(bounce.at(dark));
    state('living-door', 1); apartment.relight(day, '');
    expect(bright(bounce.at(dark))).toBeGreaterThan(shut * 3);
    expect(doorway(0)).toBeGreaterThan(0);
  });
});
