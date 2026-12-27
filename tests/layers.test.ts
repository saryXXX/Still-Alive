import * as THREE from 'three';
import { expect, it } from 'vitest';
import { LAYERS } from '../src/world/layers';
import { markSolid } from '../src/world/solid';
import { CASTS, CASTS_LIVING } from '../src/world/sun';
import { run } from './apartmentHelpers';

it('gives every drawing a layer of its own, so that hands never paint walls over the furniture', () => {
  const all = Object.values(LAYERS);
  expect(new Set(all).size).toBe(all.length);
  expect([CASTS, CASTS_LIVING]).toEqual([LAYERS.casts, LAYERS.castsLiving]);
  const hands = new THREE.Layers(), icons = new THREE.Layers();
  hands.set(LAYERS.hands); icons.set(LAYERS.icons);
  markSolid(run.apartment.root); markSolid(run.district.root);
  let seen = 0;
  for (const root of [run.apartment.root, run.district.root]) root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    seen++;
    expect(object.layers.test(hands) || object.layers.test(icons), object.name).toBe(false);
  });
  expect(seen).toBeGreaterThan(100);
});
