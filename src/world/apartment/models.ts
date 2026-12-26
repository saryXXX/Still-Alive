import * as THREE from 'three';
import { download, unzip } from '../../core/download';
import data from './models.json';

export type ModelName = keyof typeof data.models;
interface MeshInfo { material: string; vertices: number; count: number; }
interface MaterialInfo { colour?: string; normal?: string; rough?: string; metal: number; ao?: boolean; glass?: boolean; cut?: boolean; }
interface ModelInfo { min: number[]; max: number[]; meshes: MeshInfo[]; }
const MODELS = data.models as unknown as Record<ModelName, ModelInfo>;
const MATERIALS = data.materials as Record<string, MaterialInfo>;

/** Size of a model in metres, standing on the floor. Known even without its files, so tests can build rooms. */
export const boundsOf = (name: ModelName): { min: readonly number[]; max: readonly number[] } => MODELS[name];

export interface ModelPart { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; }
export type Models = Record<ModelName, ModelPart[]>;

const shared = new Map<string, Promise<THREE.Texture>>();
/** Loads one of the packed textures. Several materials can share one. */
export function loadTexture(file: string, colour = false): Promise<THREE.Texture> {
  let texture = shared.get(file);
  if (!texture) shared.set(file, texture = unpackTexture(file, colour));
  return texture;
}

/** Colour is stored as sRGB, everything else as plain data. */
async function unpackTexture(file: string, colour: boolean): Promise<THREE.Texture> {
  const texture = new THREE.Texture(await createImageBitmap(new Blob([await download(`world/${file}.webp`)]), { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  texture.flipY = false;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

async function loadMaterial(id: string): Promise<THREE.MeshStandardMaterial> {
  const info = MATERIALS[id]!;
  const get = (file: string | undefined, colour = false) => (file ? loadTexture(file, colour) : null);
  const [map, normalMap, rough] = await Promise.all([get(info.colour, true), get(info.normal), get(info.rough)]);
  return new THREE.MeshStandardMaterial({
    name: id, map, normalMap, normalScale: new THREE.Vector2(1, -1), roughnessMap: rough, aoMap: info.ao ? rough : null, metalnessMap: info.metal ? rough : null, metalness: info.metal, roughness: 1,
    side: THREE.DoubleSide,
    ...(info.cut && { alphaTest: 0.5 }),
    ...(info.glass && { transparent: true, opacity: 0.18, depthWrite: false, map: null, roughness: 0.08, roughnessMap: null, aoMap: null, metalness: 0, metalnessMap: null }),
  });
}

/** Reads the numbers written by tools/pack-models.mjs, one list after the other. */
export function reader(bytes: Uint8Array) {
  let at = 0;
  /** `room` leaves empty places between vertices, because graphics cards want steps of four bytes. */
  return <T extends Int16Array | Uint16Array | Int8Array>(out: T, width: number, room = width): T => {
    const count = out.length / room, size = out.BYTES_PER_ELEMENT;
    for (let k = 0; k < width; k++) {
      for (let i = 0, value = 0; i < count; i++) {
        value += bytes[at + i]! | (size > 1 ? bytes[at + count + i]! << 8 : 0);
        out[i * room + k] = value;
      }
      at += count * size;
    }
    return out;
  };
}

export async function loadModels(): Promise<Models> {
  const ids = [...new Set(Object.values(MODELS).flatMap((m) => m.meshes.map((mesh) => mesh.material)))];
  const [bin, ...loaded] = await Promise.all([
    download('world/models.mesh').then(unzip),
    ...ids.map(loadMaterial),
  ]);
  const materials = new Map(ids.map((id, i) => [id, loaded[i]!]));
  const read = reader(bin);
  const build = ({ min, max, meshes }: ModelInfo): ModelPart[] => meshes.map((mesh) => {
    const raw = read(new Int16Array(mesh.vertices * 3), 3);
    const position = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) position[i] = min[i % 3]! + ((raw[i]! + 32767) / 65534) * (max[i % 3]! - min[i % 3]!);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(read(new Int8Array(mesh.vertices * 4), 3, 4), 4, true));
    geometry.setAttribute('uv', new THREE.BufferAttribute(read(new Uint16Array(mesh.vertices * 2), 2), 2, true));
    geometry.setIndex(new THREE.BufferAttribute(read(new Uint16Array(mesh.count), 1), 1));
    geometry.computeBoundingSphere();
    return { geometry, material: materials.get(mesh.material)! };
  });
  return Object.fromEntries(Object.entries(MODELS).map(([name, info]) => [name, build(info)])) as Models;
}
