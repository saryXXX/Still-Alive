import * as THREE from 'three';
import { MORSELS, buildMorsel, type Morsel } from './bites';
import { buildSleeve } from './sleeve';

export type Part = 'sleeve' | 'food';
export interface Shape { geometry: THREE.BufferGeometry; }
export type Shapes = ReadonlyMap<string, Shape>;
/** What a worker sends: plain arrays instead of three.js objects. */
export interface Packed { name: string; position: Float32Array; normal: Float32Array; color: Float32Array; index: Uint32Array; }

/** Everything that has to be sculpted. It takes a few seconds, so the game does it in the background. */
export function* sculptAll(part: Part): Generator<[name: string, shape: Shape]> {
  if (part === 'sleeve') { yield ['sleeve', { geometry: buildSleeve() }]; return; }
  for (const [kind, morsel] of Object.entries(MORSELS) as [string, Morsel][]) {
    for (let bites = 0; bites <= morsel.bites.length; bites++) yield [`${kind} ${bites}`, { geometry: buildMorsel(morsel, bites) }];
  }
}

export function pack(name: string, { geometry }: Shape): Packed {
  const array = (key: string) => geometry.getAttribute(key).array as Float32Array;
  return { name, position: array('position'), normal: array('normal'), color: array('color'), index: new Uint32Array(geometry.index!.array) };
}

function unpack({ position, normal, color, index }: Packed): Shape {
  const geometry = new THREE.BufferGeometry();
  for (const [key, array] of Object.entries({ position, normal, color })) geometry.setAttribute(key, new THREE.BufferAttribute(array, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return { geometry };
}

const inWorker = (part: Part) => new Promise<Packed[]>((resolve, reject) => {
  const worker = new Worker(new URL('./sculptor.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<Packed[]>) => { resolve(data); worker.terminate(); };
  worker.onerror = (event) => { reject(new Error(`Could not shape the ${part}: ${event.message}`)); worker.terminate(); };
  worker.postMessage(part);
});

/** Sculpts the sleeve and the food side by side, without holding up the page. */
export async function loadShapes(): Promise<Shapes> {
  const parts = await Promise.all([inWorker('sleeve'), inWorker('food')]);
  return new Map(parts.flat().map((packed) => [packed.name, unpack(packed)]));
}
