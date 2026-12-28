import { readFileSync } from './handFile';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CARS, carMaterials, fetchCars, hingeOf, lipOf, makeCar, type CarBody, type CarName } from '../src/world/district/cars';
import { createPlaceLight } from '../src/world/district/light';
import { run } from './apartmentHelpers';

const NAMES = Object.keys(CARS) as CarName[];

it('every place with things in it has a name to show, also the seats that two doors lead to', () => {
  const places = [...run.belongings.byPlace()].map(([place]) => place).filter((place) => run.thing(place) || place.startsWith('car-'));
  expect(places.length).toBeGreaterThan(30);
  for (const place of places) expect(run.nameOf(place), place).not.toBe('');
  for (const name of NAMES) expect(run.nameOf(`car-${name}`)).toBe('car');
});

describe('opened cars', () => {
  beforeAll(async () => {
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(readFileSync('public/world/cars.mesh'))));
    await fetchCars();
  });
  afterAll(() => vi.unstubAllGlobals());

  /** What a look meets first, or null. Sheets seen from behind do not count, just as on the screen. */
  const opened = (name: CarName) => {
    const car = makeCar(name, { colour: '#446' }, carMaterials(createPlaceLight([-9, -1, -9], [9, 9, 9], { outdoor: true }))), body = car.userData.body as CarBody, ray = new THREE.Raycaster();
    body.turn('boot', 1.2); body.turn('left', 1.1); body.turn('right', 1.1);
    car.updateMatrixWorld(true);
    const near = car.getObjectByProperty('isLOD', true) as THREE.LOD;
    return (from: number[], to: number[]) => {
      const way = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
      ray.set(new THREE.Vector3(...from), way.clone().normalize()); ray.far = way.length();
      return ray.intersectObject(near.levels[0]!.object)[0]?.point ?? null;
    };
  };

  it('every boot has a floor, and nobody sees the road through it', () => {
    for (const name of NAMES) {
      // From above the edge, the way somebody looks who stands behind the car.
      const look = opened(name), [, edge, back] = lipOf(name);
      for (const x of [-0.35, 0, 0.35]) for (const deep of [0.5, 0.7, 0.9]) expect(look([x, edge + 0.25, back - 0.1], [x, 0, back + deep])?.y ?? 0, `${name} ${x} ${deep}`).toBeGreaterThan(0.3);
    }
  });

  it('open lids can be seen from behind', () => {
    for (const name of NAMES.filter((one) => one !== 'van')) {
      const [, y, z] = hingeOf(name, 'boot'), look = opened(name);
      let seen = 0;
      for (let up = 0.05; up < 1; up += 0.05) if (look([0.2, 1.2, z - 3], [0.2, y + up, z - 0.05])) seen++;
      expect(seen, name).toBeGreaterThan(1);
    }
  });

  it('open front doors have a skin outside and a lining inside', () => {
    for (const name of NAMES) for (const [side, s] of [['left', 1], ['right', -1]] as const) {
      const [x, y, z] = hingeOf(name, side), look = opened(name), sin = Math.sin(1.1), cos = Math.cos(1.1), r = 0.45, at = [x + s * r * sin, y - 0.12, z - r * cos], out = [s * cos * 0.5, 0, sin * 0.5];
      const beside = (k: number) => [at[0]! + out[0]! * k, at[1]!, at[2]! + out[2]! * k];
      expect(look(beside(1), beside(-1)), `${name} ${side} outside`).not.toBeNull();
      expect(look(beside(-1), beside(1)), `${name} ${side} inside`).not.toBeNull();
    }
  });
});
