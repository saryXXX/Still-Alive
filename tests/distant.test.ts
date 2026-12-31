import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FAR_AWAY } from '../src/balance/world';
import { Distant, Hidden } from '../src/world/distant';
import { LAYERS } from '../src/world/layers';

const EYES = new THREE.Camera(), box = (size: number, x: number, colour = '#000000') => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshStandardMaterial({ emissive: colour }));
  mesh.position.x = x;
  return mesh;
};
const seen = (mesh: THREE.Object3D) => mesh.layers.test(EYES.layers);

describe('a street seen from the next one', () => {
  const street = new THREE.Group(), cup = box(0.1, 0), house = box(8, 0), bulb = box(0.1, 0, '#ffeeaa'), car = new THREE.LOD(), near = box(0.1, 0);
  car.addLevel(near); street.add(cup, house, bulb, car);
  const distant = new Distant([street]);

  it('leaves out small things, but no lights, no houses and nothing that has its own far shape', () => {
    distant.look(new THREE.Vector3(-60, 0, 0));
    expect([cup, house, bulb, near].map(seen)).toEqual([false, true, true, true]);
  });

  it('shows them again on the way there, and all of them inside', () => {
    for (let i = 0; i < 4; i++) distant.look(new THREE.Vector3(-10, 0, 0));
    expect(seen(cup)).toBe(true);
    distant.look(new THREE.Vector3(-60, 0, 0));
    distant.look(null);
    expect(seen(cup)).toBe(true);
  });

  it('does not flicker at the border', () => { expect(FAR_AWAY.show).toBeGreaterThan(FAR_AWAY.hide * 1.1); });
});

it('keeps shadows, and everything else as it was', () => {
  const mesh = box(1, 0), hidden = new Hidden();
  mesh.layers.enable(LAYERS.casts); mesh.layers.enable(LAYERS.oneSided);
  const { mask } = mesh.layers;
  hidden.hide(mesh); hidden.hide(mesh);
  expect([seen(mesh), mesh.layers.isEnabled(LAYERS.casts), mesh.layers.isEnabled(LAYERS.oneSided)]).toEqual([false, true, false]);
  hidden.showAll();
  expect(mesh.layers.mask).toBe(mask);
});
