import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import { seeded } from '../../core/random';
import { download, unzip } from '../../core/download';
import { emptyShape, reader } from '../apartment/models';
import data from './cars.json';
import tops from './car-tops.json';
import { placeLit, type PlaceLight } from './light';

export type CarName = keyof typeof data.cars;
type Part = 'paint' | 'trim' | 'glass' | 'lens';
const PARTS: readonly Part[] = ['paint', 'trim', 'glass', 'lens'];
export type PieceName = 'boot' | 'boot2' | 'left' | 'right';
/** What opens: what it turns around, and where a crowbar goes in. */
interface Piece { name: PieceName; hinge: number[]; lip: number[] }
/** For each part of a level: its vertices, and where the index of the body and of every piece ends. */
interface CarInfo { min: number[]; max: number[]; wheels: number[][]; levels: Record<Part, number[]>[]; pieces: Piece[] }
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

/** The same near shape cut into its body and what opens. They share its lists and only draw another stretch of them. */
const cuts = Object.fromEntries(Object.entries(INFO).map(([name, { pieces }]) => [name, [null, ...pieces].map(() => ({ paint: emptyShape(), trim: emptyShape(), glass: emptyShape(), lens: emptyShape() }))])) as Record<CarName, Record<Part, THREE.BufferGeometry>[]>;

const fromMiddle = (name: CarName, [x, y, z]: number[]): Vec3 => [x!, y!, z! - CARS[name].middle];
const pieceOf = (name: CarName, piece: PieceName): Piece => INFO[name].pieces.find((one) => one.name === piece)!;
/** Where a crowbar goes in, measured from the middle of the car on the ground. */
export const lipOf = (name: CarName, piece: PieceName = 'boot'): Vec3 => fromMiddle(name, pieceOf(name, piece).lip);
export const hingeOf = (name: CarName, piece: PieceName): Vec3 => fromMiddle(name, pieceOf(name, piece).hinge);

export const carShapes = (name: CarName): readonly Record<Part, THREE.BufferGeometry>[] => shapes[name];

let fetched: Promise<void> | null = null;
/** Fills all shapes, in the order in which tools/pack-cars.mjs wrote them. */
export const fetchCars = (): Promise<void> => fetched ??= download('world/cars.mesh').then(unzip).then((bytes) => {
  const read = reader(bytes);
  const fill = ({ min, max }: CarInfo, sizes: Record<Part, number[]>, into: Record<Part, THREE.BufferGeometry>) => PARTS.forEach((part) => {
    const vertices = sizes[part][0]!, count = sizes[part].at(-1)!, geometry = into[part];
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
    cuts[name as CarName].forEach((piece, i) => PARTS.forEach((part) => {
      const whole = shapes[name as CarName][0]![part], ends = [0, ...info.levels[0]![part].slice(1)], geometry = piece[part];
      for (const [key, attribute] of Object.entries(whole.attributes)) geometry.setAttribute(key, attribute as THREE.BufferAttribute);
      geometry.setIndex(whole.index);
      geometry.setDrawRange(ends[i]!, ends[i + 1]! - ends[i]!);
      geometry.boundingSphere = whole.boundingSphere;
    }));
  }
}).catch((error: unknown) => { fetched = null; throw error; });

export interface CarOptions { colour: string; /** Which tyres are flat: front left, front right, rear left, rear right. */ flat?: readonly number[]; }

const DRY = /* glsl */ `
  const float uWet = 0.0;
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float patches(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
`;

/** Dirt that wheels threw up, and dust that has settled for weeks. */
function dirty<T extends THREE.MeshStandardMaterial>(material: T, light: PlaceLight, part: 'paint' | 'trim'): T {
  placeLit(material, light);
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    if (part === 'trim') shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 finish;\nvarying vec2 vFinish;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    if (part === 'trim') shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFinish;');
    // A car under a roof stays dry, and the light of a room brings no weather with it.
    if (!light.outdoor) shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${DRY}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      ${part === 'trim' ? 'metalnessFactor = vFinish.x; roughnessFactor = vFinish.y;' : ''}
      {
        vec3 q = vApartment;
        float up = inverseTransformDirection(normalize(vNormal), viewMatrix).y, spots = patches(vec2(q.x + q.z, q.y * 1.7) * 3.1) * 0.6 + patches(vec2(q.x - q.z, q.y) * 11.0) * 0.4;
        float splashed = smoothstep(0.85, 0.12, q.y) * smoothstep(0.15, 0.75, spots + 0.25), settled = smoothstep(0.35, 0.95, up) * (0.22 + 0.5 * patches(q.xz * 2.3));
        float dirt = clamp(0.62 * splashed + 0.55 * settled * (1.0 - uWet) , 0.0, 0.8);
        ${part === 'trim' ? `if (vFinish.x < -0.5) {
          // Inside: no road dirt. Cloth is woven, carpet is rough, and it gets darker towards the floor.
          metalnessFactor = 0.0; dirt = 0.05 * spots;
          vec2 thread = vec2(q.x + q.z, q.y + q.z * 0.6) * 1100.0;
          float near = 1.0 - smoothstep(0.5, 2.2, max(fwidth(thread.x), fwidth(thread.y)));
          if (vFinish.y > 0.96) diffuseColor.rgb *= 1.0 + 0.2 * near * sin(thread.x) * sin(thread.y) + 0.16 * (patches(vec2(q.x + q.y, q.z - q.y) * 46.0) - 0.5);
          else if (vFinish.y > 0.45 && vFinish.y < 0.6) roughnessFactor += 0.22 * (patches(vec2(q.x + q.y, q.z - q.y) * 90.0) - 0.4);
          diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(0.25, 1.0, q.y));
        }` : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.115, 0.095, 0.072), vec3(0.24, 0.225, 0.2), settled), dirt);
        roughnessFactor = mix(roughnessFactor, 0.88, dirt); metalnessFactor *= 1.0 - dirt;
      }`);
  };
  material.customProgramCacheKey = () => `car-${part}-${light.outdoor ? 'street' : 'place'}`;
  return material;
}

/** Everything that is not painted and has no glass looks the same on every car of a street. */
export interface CarMaterials { crumbs: THREE.MeshStandardMaterial; trim: THREE.MeshStandardMaterial; glass: THREE.MeshStandardMaterial; lens: THREE.MeshStandardMaterial; paint(colour: string): THREE.MeshStandardMaterial }
export function carMaterials(light: PlaceLight): CarMaterials {
  const painted = new Map<string, THREE.MeshStandardMaterial>();
  return {
    crumbs: placeLit(new THREE.MeshStandardMaterial({ color: '#a9c4c2', roughness: 0.12 }), light),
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

/** Turns doors and lids of one car. While all of them are shut it is drawn in one go. */
export class CarBody {
  private readonly hinges = new Map<PieceName, THREE.Group>();
  private readonly panes = new Map<PieceName, THREE.Mesh>();
  constructor(readonly name: CarName, private readonly car: THREE.LOD, private readonly colour: string, private readonly materials: CarMaterials, private readonly springs: THREE.Object3D = car) { this.level = springs.rotation.x; }
  private readonly level: number;
  /** The whole car gives way on its springs, in radians. Below 0 its back goes down. */
  rock(angle: number): void { this.springs.rotation.x = this.level + angle; }

  /** Puts something inside that stays there when doors open. From far away nobody sees it. */
  carry(load: THREE.Object3D): void {
    this.load.push(load);
    this.car.levels[0]!.object.add(load);
  }
  private readonly load: THREE.Object3D[] = [];

  private takeApart(): void {
    if (this.hinges.size) return;
    const { name, car, materials } = this, near = car.levels[0]!.object, layers = near.children[0]?.layers.mask ?? 1, { levels, pieces } = INFO[name];
    near.clear();
    if (this.load.length) near.add(...this.load);
    // From far away it would look shut again.
    for (const level of car.levels.slice(1)) level.distance = 1e6;
    const fillUp = (group: THREE.Object3D, i: number, hinge: number[]) => {
      for (const part of PARTS) {
        const ends = [0, ...levels[0]![part].slice(1)];
        if (ends[i + 1] === ends[i]) continue;
        const mesh = new THREE.Mesh(cuts[name][i]![part], part === 'paint' ? materials.paint(this.colour) : materials[part]);
        mesh.position.set(-hinge[0]!, -hinge[1]!, -hinge[2]!);
        if (part === 'paint' || part === 'trim') mesh.layers.mask = layers;
        mesh.userData.shared = true;
        group.add(mesh);
        if (part === 'glass' && i) this.panes.set(pieces[i - 1]!.name, mesh);
      }
    };
    fillUp(near, 0, [0, 0, 0]);
    pieces.forEach(({ name: piece, hinge }, i) => {
      const group = new THREE.Group();
      group.position.fromArray(hinge);
      fillUp(group, i + 1, hinge);
      near.add(group);
      this.hinges.set(piece, group);
    });
  }

  /** Radians away from shut. Lids rise, doors swing outwards, and a van has two leaves instead of a lid. */
  turn(piece: 'boot' | 'left' | 'right', angle: number): void {
    if (!angle && !this.hinges.size) return;
    this.takeApart();
    const leaf = this.hinges.get('boot2');
    if (piece !== 'boot') this.hinges.get(piece)!.rotation.y = piece === 'left' ? -angle : angle;
    else if (leaf) { this.hinges.get('boot')!.rotation.y = angle * 1.3; leaf.rotation.y = -angle * 1.3; }
    else this.hinges.get('boot')!.rotation.x = angle;
  }

  /** The window of a front door is gone, or whole again. */
  shatter(side: 'left' | 'right', gone: boolean): void {
    if (!gone && !this.hinges.size) return;
    this.takeApart();
    const pane = this.panes.get(side);
    if (pane) pane.visible = !gone;
  }
}

/** Safety glass: hundreds of small cubes that rain down and stay where they land. */
export class Shards {
  readonly mesh: THREE.InstancedMesh;
  private time = 0;
  private readonly bits: { from: Vec3; go: Vec3; spin: number; size: number }[] = [];
  private static readonly shape = new THREE.BoxGeometry(1, 0.55, 0.8);
  /** `at` is the middle of the window and `out` the way out of the car, both in the car's own directions. */
  constructor(at: Vec3, out: 1 | -1, long: number, material: THREE.Material, private readonly ground = 0.004) {
    const random = seeded(Math.round(at[2] * 1000) + out + 7);
    for (let i = 0; i < 150; i++) this.bits.push({
      from: [at[0], at[1] + (random() - 0.5) * 0.3, at[2] + (random() - 0.5) * long],
      go: [out * (0.12 + random() * random() * 1.5), 0.5 - random() * 1.1, (random() - 0.5) * 0.9], spin: random() * 9, size: 0.006 + random() * 0.009,
    });
    this.mesh = new THREE.InstancedMesh(Shards.shape, material, this.bits.length);
    this.mesh.userData.shared = true;
    this.mesh.frustumCulled = false;
  }
  /** Everything lies on the ground already. */
  settle(): void { this.time = 9; this.pose(); }
  update(seconds: number): boolean {
    if (this.time > 1.6) return false;
    this.time += seconds;
    this.pose();
    return true;
  }
  private pose(): void {
    const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), way = new THREE.Vector3(), size = new THREE.Vector3();
    this.bits.forEach(({ from, go, spin, size: s }, i) => {
      // Until it lands: height = from + go t - 4.9 t².
      const drop = from[1] - this.ground, lands = (go[1] + Math.sqrt(go[1] * go[1] + 4 * 4.905 * drop)) / 9.81, t = Math.min(this.time, lands), slid = 1 + 0.06 * Math.min(1, Math.max(0, this.time - lands) * 4);
      way.set(from[0] + go[0] * t * slid, Math.max(this.ground + s * 0.25, from[1] + go[1] * t - 4.905 * t * t), from[2] + go[2] * t * slid);
      turn.setFromEuler(new THREE.Euler(this.time < lands ? spin * t * 2 : 0, spin, this.time < lands ? spin * t : 0));
      this.mesh.setMatrixAt(i, matrix.compose(way, turn, size.setScalar(s)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Two shapes of a car: one to stand beside, one for far away. */
export function makeCar(name: CarName, { colour, flat = [] }: CarOptions, materials: CarMaterials): THREE.Group {
  const car = new THREE.LOD(), sunk = new THREE.Group(), tilt = new THREE.Group();
  shapes[name].forEach((level, i) => {
    const shape = new THREE.Group();
    for (const part of PARTS) {
      if (!INFO[name].levels[i]![part].at(-1)) continue;
      const mesh = new THREE.Mesh(level[part], part === 'paint' ? materials.paint(colour) : materials[part]);
      mesh.userData.shared = true;
      shape.add(mesh);
    }
    // Far enough for the change to go unseen, and never back and forth on the border.
    car.addLevel(shape, i * 21, i * 0.1);
  });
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
  sunk.userData.body = new CarBody(name, car, colour, materials, tilt);
  return sunk;
}
