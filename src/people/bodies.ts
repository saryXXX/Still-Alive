import * as THREE from 'three';
import { download, unzip } from '../core/download';
import { laterTexture, reader } from '../world/apartment/models';
import type { Voice } from './Person';
import data from './people.json';

/** Photographed people, packed by tools/pack-people.mjs. */
export type BodyName = keyof typeof data.people;
type Part = 'body' | 'hair' | 'mask';
export const PARTS: readonly Part[] = ['body', 'hair', 'mask'];
interface BodyInfo { min: number[]; max: number[]; rest: number[][]; levels: number[][][]; }
const INFO = data.people as unknown as Record<BodyName, BodyInfo>;
export const BODIES = Object.keys(INFO) as BodyName[];
export const JOINTS: readonly string[] = data.joints;
export const PARENTS: readonly number[] = data.parents;
export const restOf = (name: BodyName): readonly (readonly number[])[] => INFO[name].rest;
export const heightOf = (name: BodyName): number => INFO[name].max[1]!;
export const has = (name: BodyName, part: Part): boolean => INFO[name].levels[0]![PARTS.indexOf(part)]![1]! > 0;

/** Near and far shapes. Empty until their file has arrived, and shared by everybody who looks like this. */
export const shapes = Object.fromEntries(BODIES.map((name) => [name, INFO[name].levels.map(() => ({ body: new THREE.BufferGeometry(), hair: new THREE.BufferGeometry(), mask: new THREE.BufferGeometry() }))])) as Record<BodyName, Record<Part, THREE.BufferGeometry>[]>;

/** One movement: turns of all joints and the place of the hips, picture after picture. */
export interface Clip { frames: number; seconds: number; /** Metres of one full stride, for walks. */ stride: number; turns: Int16Array; hips: Int16Array; }
export type ClipName = 'walk' | 'slow' | 'hurt' | 'idle' | 'breathe' | 'look' | 'cough' | 'search' | 'sit' | 'sitcough' | 'sitlook' | 'ask' | 'listen';
export const CLIPS = new Map<string, Clip>();
export const clipOf = (voice: Voice, name: ClipName): Clip | undefined => CLIPS.get(`${voice}-${name}`);
/** True as soon as people can be drawn. */
export const ready = (): boolean => CLIPS.size > 0 && !!shapes[BODIES[0]!][0]!.body.index;

/** Reads the shapes in the order in which they were written. */
export function readBodies(bytes: Uint8Array): void {
  const read = reader(bytes);
  for (const name of BODIES) { const { min, max, levels } = INFO[name]; levels.forEach((level, i) => PARTS.forEach((part, k) => {
    const [vertices, count] = level[k] as [number, number], geometry = shapes[name][i]![part];
    const raw = read(new Int16Array(vertices * 3), 3), position = new Float32Array(raw.length);
    for (let j = 0; j < raw.length; j++) position[j] = min[j % 3]! + ((raw[j]! + 32767) / 65534) * (max[j % 3]! - min[j % 3]!);
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(read(new Int8Array(vertices * 4), 3, 4), 4, true));
    geometry.setAttribute('uv', new THREE.BufferAttribute(read(new Uint16Array(vertices * 2), 2), 2, true));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(read(new Int8Array(vertices * 4), 4), 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(read(new Int8Array(vertices * 4), 4), 4, true));
    geometry.setIndex(new THREE.BufferAttribute(read(new Uint16Array(count), 1), 1));
    // Whatever they do, they stay within reach of where they stand.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.35);
  })); }
}
export function readMoves(bytes: Uint8Array): void {
  const read = reader(bytes), wide = JOINTS.length * 4;
  for (const [name, { frames, seconds, stride }] of Object.entries(data.clips as Record<string, { frames: number; seconds: number; stride?: number }>)) CLIPS.set(name, { frames, seconds, stride: stride ?? 0, turns: read(new Int16Array(frames * wide), wide), hips: read(new Int16Array(frames * 3), 3) });
}

let fetched: Promise<void> | null = null;
export const fetchPeople = (): Promise<void> => fetched ??= Promise.all([download('world/people.mesh').then(unzip).then(readBodies), download('world/people.moves').then(unzip).then(readMoves)])
  .then(() => {}).catch((error: unknown) => { fetched = null; throw error; });

interface Pictures { colour: THREE.Texture; folds: THREE.Texture; hair: THREE.Texture | null; }
let known: Record<BodyName, Pictures> | null = null;
/** Their pictures: colour and folds of body and head, and the colour of loose hair. */
export const pictures = (): Record<BodyName, Pictures> => known ??= Object.fromEntries(BODIES.map((name) => [name, {
  colour: laterTexture(`people_${name}_c`, [96, 84, 74], true), folds: laterTexture(`people_${name}_n`, [128, 128, 255]),
  hair: has(name, 'hair') ? laterTexture(`people_${name}_h`, [60, 46, 36], true) : null,
}])) as Record<BodyName, Pictures>;
