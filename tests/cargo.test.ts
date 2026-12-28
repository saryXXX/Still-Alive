import { readFileSync } from './handFile';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { boundsOf } from '../src/world/apartment/models';
import { CARGO, piecesFor, type Packed } from '../src/world/district/cargo';
import { CARS, carMaterials, carShapes, fetchCars, makeCar, type CarName } from '../src/world/district/cars';
import { createPlaceLight } from '../src/world/district/light';
import { createProfile } from '../src/balance/difficulty';
import { Run } from '../src/core/Run';
import { readState } from '../src/save/RunState';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { run } from './apartmentHelpers';

const NAMES = Object.keys(CARS) as CarName[];
beforeAll(async () => {
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(readFileSync('public/world/cars.mesh'))));
  await fetchCars();
});
afterAll(() => vi.unstubAllGlobals());

const showing = (place: string, of = run) => {
  let n = 0;
  for (const { root } of of.district.sites) root.traverse((one) => { if (one.name === `cargo-${place}` && one.visible) n++; });
  return n;
};

it('luggage stands in a car exactly as long as there is something to find', () => {
  const { belongings } = run;
  for (const name of NAMES) for (const place of [`boot-${name}`, `car-${name}`]) {
    const store = belongings.store(place), before = store.stacks.length;
    expect(showing(place) > 0, place).toBe(before > 0);
    while (store.stacks.length) belongings.lose(store.stacks[0]!.uid);
    expect(showing(place), place).toBe(0);
    belongings.stock(place, 'apple');
    expect(showing(place), place).toBeGreaterThan(0);
  }
});

it('is right again after a save is loaded', () => {
  const boot = run.belongings.store('boot-van');
  while (boot.stacks.length) run.belongings.lose(boot.stacks[0]!.uid);
  const saved = readState(JSON.parse(JSON.stringify(run.save({ yaw: 0, pitch: 0, crouch: false }))));
  const again = new Run(createProfile(saved.choices), plainMaterials(), createRoomLight(new THREE.Vector3()), saved.seed, saved);
  expect(showing('boot-van', again)).toBe(0);
  expect(showing('boot-estate', again)).toBe(showing('boot-estate'));
  expect(showing('boot-estate', again)).toBeGreaterThan(0);
  again.dispose();
});

it('more finds never show fewer pieces, and never more than there are', () => {
  for (const first of [1, 2]) for (let finds = 0, last = 0; finds < 30; finds++) {
    const n = piecesFor(finds, 3, first);
    expect(n).toBeGreaterThanOrEqual(last); expect(n).toBeLessThanOrEqual(3); last = n;
  }
});

it('every piece rests on something, sinks into nothing and stays under the roof', () => {
  for (const name of NAMES) {
    const car = makeCar(name, { colour: '#446' }, carMaterials(createPlaceLight([-9, -1, -9], [9, 9, 9], { outdoor: true })));
    car.updateMatrixWorld(true);
    const near = (car.getObjectByProperty('isLOD', true) as THREE.LOD).levels[0]!.object, ray = new THREE.Raycaster();
    expect(carShapes(name)[0]!.trim.index!.count).toBeGreaterThan(0);
    for (const list of [CARGO[name].boot, CARGO[name].seats]) list.forEach((piece: Packed, i) => {
      const { at, turn = 0, scale = 1, flat } = piece, { max } = boundsOf(piece.name), half = [max[0]! * scale * 0.85, (flat ? max[1]! / 2 : max[2]!) * scale * 0.85], tall = (flat ? max[2]! * 2 : max[1]!) * scale;
      const on = list.slice(0, i).some((other) => Math.hypot(other.at[0] - at[0], other.at[2] - at[2]) < 0.05 && other.at[1] < at[1]);
      const label = `${name} ${piece.name} ${at}`;
      for (const [a, b] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        const x = at[0] + a * half[0]! * Math.cos(turn) + b * half[1]! * Math.sin(turn), z = at[2] - a * half[0]! * Math.sin(turn) + b * half[1]! * Math.cos(turn);
        ray.set(new THREE.Vector3(x, at[1] + tall, z), new THREE.Vector3(0, -1, 0)); ray.far = 3;
        const under = ray.intersectObject(near)[0]?.point.y ?? 0;
        // Cushions are round: a corner may hang over the edge, but nothing may stick up into the piece.
        expect(under, label).toBeLessThan(at[1] + 0.07);
        if (!a && !on) expect(Math.abs(under - at[1]), label).toBeLessThan(0.035);
      }
      expect(at[1] + tall, label).toBeLessThan(CARS[name].height - 0.1);
    });
  }
});
