import * as THREE from 'three';
import { FILES, download, unzip } from '../../core/download';
import data from './models.json';

export type ModelName = keyof typeof data.models;
interface MeshInfo { material: string; vertices: number; count: number; }
interface MaterialInfo { colour?: string; normal?: string; rough?: string; metal: number; ao?: boolean; glass?: boolean; cut?: boolean; }
interface ModelInfo { min: number[]; max: number[]; meshes: MeshInfo[]; /** Stands outside the flat, and arrives later. */ district?: boolean; }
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
  const texture = new THREE.Texture(await createImageBitmap(new Blob([await download(`world/${file}.webp`)]), PLAIN));
  dress(texture, colour);
  return texture;
}

/** Texture files of things outside the flat, in the order they are fetched. */
const later: { texture: THREE.Texture; file: string }[] = [];
/** A texture that can be used at once and gets its picture later. Until then it is one plain dot. */
export function laterTexture(file: string, dot: readonly [number, number, number], colour = false): THREE.Texture {
  const known = later.find((one) => one.file === file);
  if (known) return known.texture;
  const texture = new THREE.Texture(new ImageData(new Uint8ClampedArray([...dot, 255]), 1, 1) as unknown as HTMLImageElement);
  dress(texture, colour);
  later.push({ texture, file });
  return texture;
}

const fetching = new Map<string, Promise<void>>();
/** Puts a picture into its texture. Whatever is needed first can be asked for first. */
export function fillLater(file: string): Promise<void> {
  let known = fetching.get(file);
  if (!known) fetching.set(file, known = (async () => {
    const { texture } = later.find((one) => one.file === file)!, picture = await createImageBitmap(new Blob([await download(`world/${file}.webp`)]), PLAIN);
    // The dot may be on the graphics card already, and a picture of another size needs a new place there.
    texture.dispose();
    texture.source = new THREE.TextureSource(picture);
    texture.needsUpdate = true;
  })().catch((error: unknown) => { fetching.delete(file); throw error; }));
  return known;
}

/** Fetches everything for the district and puts it into what is already standing there. */
export async function fetchDistrict(models: Models): Promise<void> {
  const bin = download('world/district.mesh').then(unzip);
  await Promise.all([
    bin.then((bytes) => {
      const read = reader(bytes);
      for (const [name, info] of Object.entries(MODELS)) if (info.district) info.meshes.forEach((mesh, i) => fill(models[name as ModelName][i]!.geometry, info, mesh, read));
    }),
    ...later.map(({ file }) => fillLater(file)),
  ]);
}

const isLater = (file: string): boolean => file === 'world/district.mesh' || file === 'world/cars.mesh' || file.startsWith('world/block') || file.startsWith('world/people') || file === 'world/skies.webp' || /^world\/(asphalt|pavement|terrazzo|brick|concrete|oldBrick|plaster|cobbles|parquet|oldBoards|wallpaper|grass|leaves|workFloor)_/.test(file)
  || Object.entries(MATERIALS).some(([id, m]) => [m.colour, m.normal, m.rough].some((t) => `world/${t}.webp` === file) && Object.values(MODELS).every((model) => model.district || model.meshes.every((mesh) => mesh.material !== id)));
/** Files the flat can do without. */
export const DISTRICT_FILES: readonly string[] = Object.keys(FILES).filter(isLater);

const PLAIN = { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const;
function dress(texture: THREE.Texture, colour: boolean): void {
  texture.flipY = false;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
}

/** Dark wood and leather whose photographs came out almost black. What lies inside must be seen. */
const LIGHTER: Readonly<Record<string, number>> = { 'vintage_cabinet_01/vintage_cabinet_01_a': 3, 'vintage_cabinet_01/vintage_cabinet_01_b': 8, 'sofa_02/sofa_02': 1.7, 'dining_chair_02/dining_chair_02': 1.7 };

async function loadMaterial(id: string): Promise<THREE.MeshStandardMaterial> {
  const info = MATERIALS[id]!;
  const get = (file: string | undefined, colour = false) => (file ? loadTexture(file, colour) : null);
  return makeMaterial(id, ...await Promise.all([get(info.colour, true), get(info.normal), get(info.rough)]));
}

function laterMaterial(id: string): THREE.MeshStandardMaterial {
  const { colour, normal, rough } = MATERIALS[id]!;
  return makeMaterial(id, colour ? laterTexture(colour, [120, 116, 108], true) : null, normal ? laterTexture(normal, [128, 128, 255]) : null, rough ? laterTexture(rough, [255, 200, 0]) : null);
}

function makeMaterial(id: string, map: THREE.Texture | null, normalMap: THREE.Texture | null, rough: THREE.Texture | null): THREE.MeshStandardMaterial {
  const info = MATERIALS[id]!;
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color().setScalar(LIGHTER[id] ?? 1),
    name: id, map, normalMap, normalScale: new THREE.Vector2(1, -1), roughnessMap: rough, aoMap: info.ao ? rough : null, metalnessMap: info.metal ? rough : null, metalness: info.metal, roughness: 1,
    side: THREE.DoubleSide,
    ...(info.cut && { alphaTest: 0.5 }),
    ...(info.glass && { transparent: true, opacity: 0.18, depthWrite: false, map: null, roughness: 0.08, roughnessMap: null, aoMap: null, metalness: 0, metalnessMap: null }),
  });
}

/** Stands in until the file with the real shape has arrived. Without normals, the graphics card would prepare its material for another kind of shape, and again later. */
export function emptyShape(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(0), 3));
  return geometry;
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
  const near = Object.values(MODELS).filter((m) => !m.district);
  const ids = [...new Set(near.flatMap((m) => m.meshes.map((mesh) => mesh.material)))];
  const [bin, ...loaded] = await Promise.all([
    download('world/models.mesh').then(unzip),
    ...ids.map(loadMaterial),
  ]);
  const materials = new Map(ids.map((id, i) => [id, loaded[i]!]));
  const read = reader(bin);
  const far = new Map<string, THREE.MeshStandardMaterial>();
  const build = (info: ModelInfo): ModelPart[] => info.meshes.map((mesh) => {
    const geometry = emptyShape();
    if (!info.district) return { geometry: fill(geometry, info, mesh, read), material: materials.get(mesh.material)! };
    const material = far.get(mesh.material) ?? laterMaterial(mesh.material);
    far.set(mesh.material, material);
    return { geometry, material };
  });
  return Object.fromEntries(Object.entries(MODELS).map(([name, info]) => [name, build(info)])) as Models;
}

function fill(geometry: THREE.BufferGeometry, { min, max }: ModelInfo, mesh: MeshInfo, read: ReturnType<typeof reader>): THREE.BufferGeometry {
  const raw = read(new Int16Array(mesh.vertices * 3), 3);
  const position = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) position[i] = min[i % 3]! + ((raw[i]! + 32767) / 65534) * (max[i % 3]! - min[i % 3]!);
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(read(new Int8Array(mesh.vertices * 4), 3, 4), 4, true));
  geometry.setAttribute('uv', new THREE.BufferAttribute(read(new Uint16Array(mesh.vertices * 2), 2), 2, true));
  geometry.setIndex(new THREE.BufferAttribute(read(new Uint16Array(mesh.count), 1), 1));
  geometry.computeBoundingSphere();
  return geometry;
}
