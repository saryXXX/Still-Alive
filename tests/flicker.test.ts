import * as THREE from 'three';
import { expect, it } from 'vitest';
import { seeded } from '../src/core/random';
import type { Vec3 } from '../src/physics/Physics';
import { HOME, STOREY } from '../src/world/district/layout';
import { run } from './apartmentHelpers';
import { Triangles, type Hit } from './triangles';

const HOME_AT = new THREE.Vector3(...HOME);

/** Rooms and landings, where eyes can be. In apartment coordinates. */
const EYES: Vec3[] = [[2, 1.6, 3], [5.6, 1.6, 3.4], [9, 1.6, 2.6], [5, 1.6, 5.4], [9.5, 1.6, 5], [1.6, 1.6, 5.4], [11.6, 1.6, 3], [13.5, 1.6, 3.6], [15.8, 1.6, 3.2], [16.2, 1.6, 2.9],
  [11.6, 1.6, 5.4], [15.9, 1.6 - STOREY / 2, 6.1], [13.8, 0.8, 5.1], [13.8, -0.8 - STOREY / 2 + 1.6, 7], [11.6, 1.6 - STOREY * 8, 6], [11.6, 1.6 - STOREY * 9, 5], [11.6, 1.6 - STOREY * 9, 0.6]];

/** Surfaces that only cross, like a ball on a bar, are drawn correctly. Those that share a plane fight for every pixel. */
const together = (a: Hit, b: Hit) => Math.abs(a.normal.dot(b.normal)) > 0.99;

it('tells surfaces in one plane from surfaces that cross', () => {
  const plane = (turn: number) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); mesh.rotation.y = turn; mesh.updateMatrixWorld(); return mesh; };
  const look = (turn: number) => { const [a, b] = new Triangles([plane(0), plane(turn)]).look(new THREE.Vector3(0, 0.3, 2), new THREE.Vector3(0, 0, -1), 2e-4); return together(a!, b!); };
  expect([look(0), look(0.5)]).toEqual([true, false]);
});

it('no two surfaces lie in the same place where the player can see them', () => {
  const meshes: THREE.Mesh[] = [];
  for (const root of [run.apartment.root, run.district.root]) {
    root.updateMatrixWorld(true);
    root.traverse((one) => { if (one instanceof THREE.Mesh && !(one instanceof THREE.InstancedMesh)) meshes.push(one); });
  }
  const all = new Triangles(meshes), from = new THREE.Vector3(), way = new THREE.Vector3(), random = seeded(3), found: string[] = [];
  const look = ({ mesh, corner }: Hit) => {
    const { geometry, material } = mesh, colour = geometry.getAttribute('color');
    return `${(material as THREE.Material).uuid} ${colour ? [0, 1, 2].map((i) => colour.getComponent(corner, i).toFixed(2)) : mesh.uuid}`;
  };
  for (const eye of EYES) for (let i = 0; i < 1000; i++) {
    const up = random() * 2 - 1, turn = random() * Math.PI * 2, flat = Math.sqrt(1 - up * up);
    from.set(...eye).add(HOME_AT); way.set(Math.cos(turn) * flat, up, Math.sin(turn) * flat);
    const [first, ...rest] = all.look(from, way, 2e-4), twin = first && rest.find((hit) => look(hit) !== look(first) && together(hit, first));
    if (twin) found.push(`${eye} sees two at ${way.clone().multiplyScalar(first.distance).add(from).sub(HOME_AT).toArray().map((v) => v.toFixed(2))}`);
  }
  expect(found).toEqual([]);
}, 90_000);
