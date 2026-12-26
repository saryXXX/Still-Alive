import * as THREE from 'three';
import data from './models.json';

export type ModelName = keyof typeof data.models;
interface MeshInfo { material: string; vertices: number; position: number; normal: number; uv: number; index: number; count: number; wide: boolean; }
interface MaterialInfo { colour?: string; normal?: string; rough?: string; metal: number; ao?: boolean; glass?: boolean; cut?: boolean; }
interface ModelInfo { min: number[]; max: number[]; meshes: MeshInfo[]; }
const MODELS = data.models as unknown as Record<ModelName, ModelInfo>;
const MATERIALS = data.materials as Record<string, MaterialInfo>;
const FOLDER = `${import.meta.env.BASE_URL}world/`;

/** Size of a model in metres, standing on the floor. Known even without its files, so tests can build rooms. */
export const boundsOf = (name: ModelName): { min: readonly number[]; max: readonly number[] } => MODELS[name];

export interface ModelPart { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; }
export type Models = Record<ModelName, ModelPart[]>;

const images = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });

/** Loads one of the packed textures. Colour is stored as sRGB, everything else as plain data. */
export async function loadTexture(file: string, colour = false): Promise<THREE.Texture> {
  const texture = new THREE.Texture(await images.loadAsync(`${FOLDER}${file}.webp`));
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

/** Checks that the whole file arrived. Extensions and download managers can empty or cut it. */
export async function readModels(response: Response): Promise<ArrayBuffer> {
  if (!response.ok) throw new Error(`Models: status ${response.status}`);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== data.size) throw new Error(`Models: ${bytes.byteLength} of ${data.size} bytes arrived`);
  return bytes;
}

export async function loadModels(): Promise<Models> {
  const ids = [...new Set(Object.values(MODELS).flatMap((m) => m.meshes.map((mesh) => mesh.material)))];
  const [bin, ...loaded] = await Promise.all([
    fetch(`${FOLDER}models.mesh`).then(readModels),
    ...ids.map(loadMaterial),
  ]);
  const materials = new Map(ids.map((id, i) => [id, loaded[i]!]));
  const build = ({ min, max, meshes }: ModelInfo): ModelPart[] => meshes.map((mesh) => {
    const raw = new Int16Array(bin, mesh.position, mesh.vertices * 3);
    const position = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) position[i] = min[i % 3]! + ((raw[i]! + 32767) / 65534) * (max[i % 3]! - min[i % 3]!);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, mesh.normal, mesh.vertices * 4), 4, true));
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, mesh.uv, mesh.vertices * 2), 2));
    geometry.setIndex(new THREE.BufferAttribute(mesh.wide ? new Uint32Array(bin, mesh.index, mesh.count) : new Uint16Array(bin, mesh.index, mesh.count), 1));
    geometry.computeBoundingSphere();
    return { geometry, material: materials.get(mesh.material)! };
  });
  return Object.fromEntries(Object.entries(MODELS).map(([name, info]) => [name, build(info)])) as Models;
}
