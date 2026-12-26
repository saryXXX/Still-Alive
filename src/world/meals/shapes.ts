import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import { MORSELS, buildMorsel, type Morsel } from './bites';
import { buildForearm, buildHand, grip, holdPhone, pinch } from './hands';

/** A few hand shapes fit everything to within two millimetres. */
export const GRIPS = [0.031, 0.036, 0.044];
export const PINCHES = [0.006, 0.012, 0.02];

export type Part = 'hands' | 'food';
export interface Shape { geometry: THREE.BufferGeometry; wrist: Vec3; }
export type Shapes = ReadonlyMap<string, Shape>;
/** What a worker sends: plain arrays instead of three.js objects. */
export interface Packed { name: string; wrist: Vec3; position: Float32Array; normal: Float32Array; color: Float32Array; index: Uint32Array; }

const NONE: Vec3 = [0, 0, 0];

/** Everything that has to be sculpted. It takes a few seconds, so the game does it in the background. */
export function* sculptAll(part: Part): Generator<[name: string, shape: Shape]> {
  if (part === 'hands') {
    for (const size of GRIPS) yield [`grip ${size}`, buildHand(grip(size))];
    for (const size of PINCHES) yield [`pinch ${size}`, buildHand(pinch(size))];
    yield ['phone', buildHand(holdPhone())];
    const { skin, sleeve } = buildForearm();
    yield ['forearm', { geometry: skin, wrist: NONE }];
    yield ['sleeve', { geometry: sleeve, wrist: NONE }];
    return;
  }
  for (const [kind, morsel] of Object.entries(MORSELS) as [string, Morsel][]) {
    for (let bites = 0; bites <= morsel.bites.length; bites++) yield [`${kind} ${bites}`, { geometry: buildMorsel(morsel, bites), wrist: NONE }];
  }
}

export function pack(name: string, { geometry, wrist }: Shape): Packed {
  const array = (key: string) => geometry.getAttribute(key).array as Float32Array;
  return { name, wrist, position: array('position'), normal: array('normal'), color: array('color'), index: new Uint32Array(geometry.index!.array) };
}

function unpack({ wrist, position, normal, color, index }: Packed): Shape {
  const geometry = new THREE.BufferGeometry();
  for (const [key, array] of Object.entries({ position, normal, color })) geometry.setAttribute(key, new THREE.BufferAttribute(array, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return { geometry, wrist };
}

const inWorker = (part: Part) => new Promise<Packed[]>((resolve, reject) => {
  const worker = new Worker(new URL('./sculptor.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<Packed[]>) => { resolve(data); worker.terminate(); };
  worker.onerror = (event) => { reject(new Error(`Could not shape the ${part}: ${event.message}`)); worker.terminate(); };
  worker.postMessage(part);
});

/** Sculpts hands and food side by side, without holding up the page. */
export async function loadShapes(): Promise<Shapes> {
  const parts = await Promise.all([inWorker('hands'), inWorker('food')]);
  return new Map(parts.flat().map((packed) => [packed.name, unpack(packed)]));
}
