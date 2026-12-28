import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import { download, unzip } from '../../core/download';
import { emptyShape, reader } from '../apartment/models';
import data from './cars.json';
import tops from './car-tops.json';
import { placeLit, type PlaceLight } from './light';

export type CarName = keyof typeof data.cars;
type Part = 'paint' | 'trim' | 'glass' | 'lens';
const PARTS: readonly Part[] = ['paint', 'trim', 'glass', 'lens'];
interface CarInfo { min: number[]; max: number[]; wheels: number[][]; levels: Record<Part, number[]>[]; /** A tailgate that opens: what it turns around, and the middle of its lower edge. */ gate?: { hinge: number[]; lip: number[]; parts: Record<Part, number[]> }; }
const INFO = data.cars as unknown as Record<CarName, CarInfo>;

/** How much room a car takes, in metres. The front points to positive Z. Known even without its file, so tests can build streets. */
export const CARS = Object.fromEntries(Object.entries(INFO).map(([name, { min, max }]) => [name, {
  // Mirrors stick out, but nobody gets stuck on them.
  width: Math.min(max[0]! - min[0]!, 1.86), height: max[1]!, length: max[2]! - min[2]!, middle: (max[2]! + min[2]!) / 2,
}])) as Record<CarName, { width: number; height: number; length: number; middle: number }>;

/** Where feet stand on a car: pieces along its length from, to and height, measured from its shape. Bonnet, windscreen, roof and boot. */
export const CAR_TOPS: Record<CarName | 'covered-car', readonly (readonly number[])[]> = tops;

/** Shapes near and far. They stand empty until their file has arrived, and every run uses the same ones. */
const shapes = Object.fromEntries(Object.entries(INFO).map(([name, { levels }]) => [name, levels.map(() => ({ paint: emptyShape(), trim: emptyShape(), glass: emptyShape(), lens: emptyShape() }))])) as Record<CarName, Record<Part, THREE.BufferGeometry>[]>;

const gates: Partial<Record<CarName, Record<Part, THREE.BufferGeometry>>> = Object.fromEntries(Object.entries(INFO).filter(([, { gate }]) => gate).map(([name]) => [name, { paint: emptyShape(), trim: emptyShape(), glass: emptyShape(), lens: emptyShape() }]));
/** The lower edge of the tailgate, measured from the middle of the car on the ground. */
export const lipOf = (name: CarName): Vec3 | null => { const { gate } = INFO[name]; return gate ? [gate.lip[0]!, gate.lip[1]!, gate.lip[2]! - CARS[name].middle] : null; };

export const carShapes = (name: CarName): readonly Record<Part, THREE.BufferGeometry>[] => shapes[name];

let fetched: Promise<void> | null = null;
/** Fills all shapes, in the order in which tools/pack-cars.mjs wrote them. */
export const fetchCars = (): Promise<void> => fetched ??= download('world/cars.mesh').then(unzip).then((bytes) => {
  const read = reader(bytes);
  const fill = ({ min, max }: CarInfo, sizes: Record<Part, number[]>, into: Record<Part, THREE.BufferGeometry>) => PARTS.forEach((part) => {
    const [vertices, count] = sizes[part] as [number, number], geometry = into[part];
    const raw = read(new Int16Array(vertices * 3), 3), position = new Float32Array(raw.length);
    for (let k = 0; k < raw.length; k++) position[k] = min[k % 3]! + ((raw[k]! + 32767) / 65534) * (max[k % 3]! - min[k % 3]!);
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(read(new Int8Array(vertices * 4), 3, 4), 4, true));
    const kinds = read(new Int8Array(vertices), 1), colour = new Float32Array(vertices * 3), finish = new Float32Array(vertices * 2);
    kinds.forEach((kind, k) => { const [r, g, b, metal, rough] = data.palette[kind] as [number, number, number, number, number]; colour.set([r, g, b], k * 3); finish.set([metal, rough], k * 2); });
    if (part === 'trim') { geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3)); geometry.setAttribute('finish', new THREE.BufferAttribute(finish, 2)); }
    geometry.setIndex(new THREE.BufferAttribute(read(new Uint16Array(count), 1), 1));
    geometry.computeBoundingSphere();
  });
  for (const [name, info] of Object.entries(INFO)) {
    info.levels.forEach((level, i) => fill(info, level, shapes[name as CarName][i]!));
    if (info.gate) fill(info, info.gate.parts, gates[name as CarName]!);
  }
}).catch((error: unknown) => { fetched = null; throw error; });

export interface CarOptions { colour: string; /** Which tyres are flat: front left, front right, rear left, rear right. */ flat?: readonly number[]; }

/** Dirt that wheels threw up, and dust that has settled for weeks. */
function dirty<T extends THREE.MeshStandardMaterial>(material: T, light: PlaceLight, part: 'paint' | 'trim'): T {
  placeLit(material, light);
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    if (part === 'trim') shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 finish;\nvarying vec2 vFinish;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    if (part === 'trim') shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFinish;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      ${part === 'trim' ? 'metalnessFactor = vFinish.x; roughnessFactor = vFinish.y;' : ''}
      {
        vec3 q = vApartment;
        float up = inverseTransformDirection(normalize(vNormal), viewMatrix).y, spots = patches(vec2(q.x + q.z, q.y * 1.7) * 3.1) * 0.6 + patches(vec2(q.x - q.z, q.y) * 11.0) * 0.4;
        float splashed = smoothstep(0.85, 0.12, q.y) * smoothstep(0.15, 0.75, spots + 0.25), settled = smoothstep(0.35, 0.95, up) * (0.22 + 0.5 * patches(q.xz * 2.3));
        float dirt = clamp(0.62 * splashed + 0.55 * settled * (1.0 - uWet) , 0.0, 0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.115, 0.095, 0.072), vec3(0.24, 0.225, 0.2), settled), dirt);
        roughnessFactor = mix(roughnessFactor, 0.88, dirt); metalnessFactor *= 1.0 - dirt;
      }`);
  };
  material.customProgramCacheKey = () => `car-${part}`;
  return material;
}

/** Everything that is not painted and has no glass looks the same on every car of a street. */
export interface CarMaterials { trim: THREE.MeshStandardMaterial; glass: THREE.MeshStandardMaterial; lens: THREE.MeshStandardMaterial; paint(colour: string): THREE.MeshStandardMaterial }
export function carMaterials(light: PlaceLight): CarMaterials {
  const painted = new Map<string, THREE.MeshStandardMaterial>();
  return {
    trim: dirty(new THREE.MeshStandardMaterial({ vertexColors: true }), light, 'trim'),
    glass: placeLit(new THREE.MeshStandardMaterial({ color: '#0b0e10', roughness: 0.07, transparent: true, opacity: 0.62, depthWrite: false }), light),
    lens: placeLit(new THREE.MeshStandardMaterial({ color: '#c4ccd0', roughness: 0.05, transparent: true, opacity: 0.2, depthWrite: false }), light),
    paint(colour) {
      let material = painted.get(colour);
      if (!material) painted.set(colour, material = dirty(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.24, metalness: 0.22 }), light, 'paint'));
      return material;
    },
  };
}

/** Two shapes of a car: one to stand beside, one for far away. */
export function makeCar(name: CarName, { colour, flat = [] }: CarOptions, materials: CarMaterials): THREE.Group {
  const car = new THREE.LOD(), sunk = new THREE.Group(), tilt = new THREE.Group();
  shapes[name].forEach((level, i) => {
    const shape = new THREE.Group();
    for (const part of PARTS) {
      if (!INFO[name].levels[i]![part][1]) continue;
      const mesh = new THREE.Mesh(level[part], part === 'paint' ? materials.paint(colour) : materials[part]);
      mesh.userData.shared = true;
      shape.add(mesh);
    }
    // Far enough for the change to go unseen, and never back and forth on the border.
    car.addLevel(shape, i * 21, i * 0.1);
  });
  const { gate } = INFO[name];
  if (gate) {
    const hinge = new THREE.Group();
    hinge.position.set(gate.hinge[0]!, gate.hinge[1]!, gate.hinge[2]! - CARS[name].middle);
    for (const part of PARTS) {
      if (!gate.parts[part][1]) continue;
      const mesh = new THREE.Mesh(gates[name]![part], part === 'paint' ? materials.paint(colour) : materials[part]);
      mesh.position.set(-gate.hinge[0]!, -gate.hinge[1]!, -gate.hinge[2]!);
      mesh.userData.shared = true;
      hinge.add(mesh);
    }
    tilt.add(hinge);
    sunk.userData.gate = hinge;
  }
  // A flat tyre lets its corner down, and the car leans over it.
  const down = 0.055, { wheels } = INFO[name], long = Math.abs(wheels[0]![2]! - wheels.at(-1)![2]!) || 2.6, wide = 1.5;
  for (const corner of flat) {
    tilt.rotation.x += ((corner < 2 ? 1 : -1) * down) / (2 * long);
    tilt.rotation.z -= ((corner % 2 ? -1 : 1) * down) / (2 * wide);
    tilt.position.y -= down / 4;
  }
  // Around the middle of the space it takes.
  car.position.z = -CARS[name].middle;
  tilt.add(car); sunk.add(tilt);
  return sunk;
}
