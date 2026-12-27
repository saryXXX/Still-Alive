import * as THREE from 'three';
import { expect, it } from 'vitest';
import { seeded } from '../src/core/random';
import type { Vec3 } from '../src/physics/Physics';
import { HOME, STOREY } from '../src/world/district/layout';
import { run } from './apartmentHelpers';

/** Rooms and landings, where eyes can be. In apartment coordinates. */
const EYES: Vec3[] = [[2, 1.6, 3], [5.6, 1.6, 3.4], [9, 1.6, 2.6], [5, 1.6, 5.4], [9.5, 1.6, 5], [1.6, 1.6, 5.4], [11.6, 1.6, 3], [13.5, 1.6, 3.6], [15.8, 1.6, 3.2], [16.2, 1.6, 2.9],
  [11.6, 1.6, 5.4], [15.9, 1.6 - STOREY / 2, 6.1], [13.8, 0.8, 5.1], [13.8, -0.8 - STOREY / 2 + 1.6, 7], [11.6, 1.6 - STOREY * 8, 6], [11.6, 1.6 - STOREY * 9, 5], [11.6, 1.6 - STOREY * 9, 0.6]];

it('no two surfaces lie in the same place where the player can see them', () => {
  const meshes: THREE.Mesh[] = [];
  for (const root of [run.apartment.root, run.district.root]) {
    root.updateMatrixWorld(true);
    root.traverse((one) => { if (one instanceof THREE.Mesh && !(one instanceof THREE.InstancedMesh)) meshes.push(one); });
  }
  const ray = new THREE.Raycaster(), random = seeded(3), found: string[] = [];
  const look = ({ face, object }: THREE.Intersection) => {
    const { geometry, material } = object as THREE.Mesh, colour = geometry.getAttribute('color');
    return `${(material as THREE.Material).uuid} ${colour ? [0, 1, 2].map((i) => colour.getComponent(face!.a, i).toFixed(2)) : object.uuid}`;
  };
  for (const eye of EYES) for (let i = 0; i < 150; i++) {
    const up = random() * 2 - 1, turn = random() * Math.PI * 2, flat = Math.sqrt(1 - up * up);
    ray.set(new THREE.Vector3(...eye).add(new THREE.Vector3(...HOME)), new THREE.Vector3(Math.cos(turn) * flat, up, Math.sin(turn) * flat));
    const hits = ray.intersectObjects(meshes, false), first = hits[0];
    const twin = first && hits.find((hit) => hit !== first && hit.distance - first.distance < 2e-4 && look(hit) !== look(first));
    if (twin) found.push(`${eye} sees two at ${first.point.clone().sub(new THREE.Vector3(...HOME)).toArray().map((v) => v.toFixed(2))}`);
  }
  expect(found).toEqual([]);
}, 90_000);
