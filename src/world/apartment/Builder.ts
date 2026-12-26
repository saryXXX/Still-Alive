import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import { LAYER, type Physics, type Vec3 } from '../../physics/Physics';
import type { MaterialName, Materials } from './materials';
import { boundsOf, type ModelName } from './models';

export type Colour = string;
type Axis = 0 | 1 | 2;

interface BoxOptions {
  /** Rounded edge in metres. */
  round?: number;
  /** Direction of wood grain. Defaults to the longest side. */
  grain?: Axis;
  /** False when hands should pass through, for tiny decorations. */
  touch?: boolean;
  /** Turns the box around its centre: X, Y and Z angles. */
  turn?: Vec3;
  /** Separate colours for faces that point to the negative and positive side of an axis. */
  sides?: { axis: Axis; negative: Colour; positive: Colour };
}

/** Something that moves as one piece, such as a door or drawer. */
export interface Part { group: THREE.Group; body: RAPIER.RigidBody; pivot: Vec3; }

interface Target { group: THREE.Group; buckets: Map<MaterialName, THREE.BufferGeometry[]>; part: Part | null; owner: unknown; }

/** Open-topped round wall with an inside, such as a cup or basket. */
export function hollow(top: number, bottom: number, height: number, segments: number, wall = Math.min(0.006, top * 0.12)): THREE.BufferGeometry {
  const h = height / 2;
  const profile = [[bottom, -h], [top, h], [top - wall, h], [bottom - wall, -h]].map(([r, y]) => new THREE.Vector2(r, y));
  const geometry = new THREE.LatheGeometry(profile, segments).toNonIndexed();
  geometry.computeVertexNormals();
  return geometry;
}

/** Builds rooms from boxes and cylinders in apartment coordinates, and merges them so few draw calls remain. */
export class Builder {
  readonly root = new THREE.Group();
  /** Floor area covered by furniture, used for soft contact shadows. */
  readonly footprints: { min: Vec3; max: Vec3 }[] = [];
  private target: Target = { group: this.root, buckets: new Map(), part: null, owner: undefined };
  private count = 0;

  constructor(readonly physics: Physics, private readonly materials: Materials, readonly origin: Vec3) {
    this.root.position.set(...origin);
  }

  box(material: MaterialName, colour: Colour, min: Vec3, max: Vec3, options: BoxOptions = {}): void {
    const size = [0, 1, 2].map((i) => max[i]! - min[i]!) as [number, number, number];
    const centre = [0, 1, 2].map((i) => (max[i]! + min[i]!) / 2) as [number, number, number];
    const geometry = options.round
      ? new RoundedBoxGeometry(...size, 3, Math.min(options.round, ...size.map((s) => s / 2.01)))
      : new THREE.BoxGeometry(...size);
    const longest = size.indexOf(Math.max(...size)) as Axis;
    this.add(material, colour, geometry, centre, options.turn, options.grain ?? longest, options.sides);
    if (options.touch !== false) this.touch(min, max);
  }

  /** Round post, plate, cup or shade. `top` and `bottom` are radii. */
  tube(material: MaterialName, colour: Colour, centre: Vec3, height: number, top: number, bottom = top, options: { turn?: Vec3; touch?: boolean; open?: boolean; segments?: number } = {}): void {
    const segments = options.segments ?? 20;
    const geometry = options.open ? hollow(top, bottom, height, segments) : new THREE.CylinderGeometry(top, bottom, height, segments);
    this.add(material, colour, geometry, centre, options.turn, 1);
    const r = Math.max(top, bottom);
    if (options.touch !== false && !options.turn) {
      this.touch([centre[0] - r, centre[1] - height / 2, centre[2] - r], [centre[0] + r, centre[1] + height / 2, centre[2] + r]);
    }
  }

  ball(material: MaterialName, colour: Colour, centre: Vec3, radii: Vec3, turn?: Vec3): void {
    const geometry = new THREE.SphereGeometry(1, 16, 10).scale(...radii);
    this.add(material, colour, geometry, centre, turn, 1);
  }

  /** Any other shape, already placed around its own origin. */
  shape(material: MaterialName, colour: Colour, geometry: THREE.BufferGeometry, centre: Vec3, turn?: Vec3): void {
    this.add(material, colour, geometry, centre, turn, 1);
  }

  /** Invisible box that stops the player walking. */
  solid(min: Vec3, max: Vec3): void {
    this.physics.addBox(this.world(min), this.world(max), LAYER.walk);
    if (min[1] < 0.5) this.footprints.push({ min, max });
  }

  /** Area hands can reach, for things without a box of their own. */
  touch(min: Vec3, max: Vec3): RAPIER.Collider {
    const { part, owner } = this.target;
    if (!part) return this.physics.addBox(this.world(min), this.world(max), LAYER.touch, owner);
    const local = (v: Vec3): Vec3 => [v[0] - part.pivot[0], v[1] - part.pivot[1], v[2] - part.pivot[2]];
    return this.physics.addBox(local(min), local(max), LAYER.touch, owner, part.body);
  }

  /** A mesh with its own material, such as a printed page or a lamp shade. */
  mesh(geometry: THREE.BufferGeometry, material: THREE.Material, centre: Vec3, turn: Vec3 = [0, 0, 0]): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    const pivot = this.target.part?.pivot ?? [0, 0, 0];
    mesh.position.set(centre[0] - pivot[0], centre[1] - pivot[1], centre[2] - pivot[2]);
    mesh.rotation.set(...turn);
    mesh.receiveShadow = true;
    this.target.group.add(mesh);
    return mesh;
  }

  /** A ready-made object standing at `at`, turned around the vertical axis. */
  model(name: ModelName, at: Vec3, turn = 0, options: { scale?: number; touch?: boolean; tilt?: Vec3 } = {}): void {
    const { scale = 1, touch = true, tilt = [0, 0, 0] } = options;
    const pivot = this.target.part?.pivot ?? [0, 0, 0];
    for (const { geometry, material } of this.materials.models?.[name] ?? []) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(at[0] - pivot[0], at[1] - pivot[1], at[2] - pivot[2]);
      mesh.rotation.set(tilt[0], turn + tilt[1], tilt[2], 'YXZ');
      mesh.scale.setScalar(scale);
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      // Shared by every run, so leaving one must not free it.
      mesh.userData.shared = true;
      this.target.group.add(mesh);
    }
    if (touch) this.touch(...this.boxOf(name, at, turn, scale));
  }

  /** Space a turned model takes up. */
  boxOf(name: ModelName, at: Vec3, turn = 0, scale = 1): [Vec3, Vec3] {
    const { min, max } = boundsOf(name);
    const c = Math.cos(turn), s = Math.sin(turn);
    const xs: number[] = [], zs: number[] = [];
    for (const x of [min[0]!, max[0]!]) for (const z of [min[2]!, max[2]!]) { xs.push((x * c + z * s) * scale); zs.push((z * c - x * s) * scale); }
    return [
      [at[0] + Math.min(...xs), at[1] + min[1]! * scale, at[2] + Math.min(...zs)],
      [at[0] + Math.max(...xs), at[1] + max[1]! * scale, at[2] + Math.max(...zs)],
    ];
  }

  /** Everything built inside `build` belongs to `owner` when the player looks at it. */
  owned(owner: unknown, build: () => void): void {
    const before = this.target.owner;
    this.target.owner = owner;
    build();
    this.target.owner = before;
  }

  /** Everything built inside `build` moves together around `pivot`. */
  part(pivot: Vec3, owner: unknown, build: () => void): Part {
    const group = new THREE.Group();
    group.position.set(...pivot);
    this.root.add(group);
    const part: Part = { group, pivot, body: this.physics.addMovingBody(this.world(pivot)) };
    const before = this.target;
    this.target = { group, buckets: new Map(), part, owner };
    build();
    this.flush();
    this.target = before;
    return part;
  }

  /** Builds something around its own origin that is not part of any room, such as an item. */
  detached(build: () => void): THREE.Group {
    const group = new THREE.Group();
    const before = this.target;
    this.target = { group, buckets: new Map(), part: null, owner: undefined };
    build();
    this.flush();
    this.target = before;
    return group;
  }

  finish(): THREE.Group {
    this.flush();
    return this.root;
  }

  private world(v: Vec3): Vec3 { return [v[0] + this.origin[0], v[1] + this.origin[1], v[2] + this.origin[2]]; }

  private add(material: MaterialName, colour: Colour, source: THREE.BufferGeometry, centre: Vec3, turn: Vec3 | undefined, grain: Axis, sides?: BoxOptions['sides']): void {
    const geometry = source.index ? source.toNonIndexed() : source;
    geometry.clearGroups();
    for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name);
    this.mapMetres(geometry, grain);
    if (turn) geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)));

    const normal = geometry.getAttribute('normal');
    const colours = new Float32Array(normal.count * 3);
    const main = new THREE.Color(colour);
    const negative = sides && new THREE.Color(sides.negative);
    const positive = sides && new THREE.Color(sides.positive);
    for (let i = 0; i < normal.count; i++) {
      const facing = sides ? normal.getComponent(i, sides.axis) : 0;
      (facing < -0.5 ? negative! : facing > 0.5 ? positive! : main).toArray(colours, i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));

    const pivot = this.target.part?.pivot ?? [0, 0, 0];
    geometry.translate(centre[0] - pivot[0], centre[1] - pivot[1], centre[2] - pivot[2]);
    const bucket = this.target.buckets.get(material) ?? [];
    bucket.push(geometry);
    this.target.buckets.set(material, bucket);
  }

  /** Texture coordinates in metres, projected from the side each triangle faces. */
  private mapMetres(geometry: THREE.BufferGeometry, grain: Axis): void {
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    // A different offset per piece, so neighbouring boards never show the same grain.
    const shift = (++this.count * 0.377) % 7;
    for (let i = 0; i < position.count; i += 3) {
      const sum = [0, 1, 2].map((axis) => Math.abs(normal.getComponent(i, axis) + normal.getComponent(i + 1, axis) + normal.getComponent(i + 2, axis)));
      const facing = sum.indexOf(Math.max(...sum));
      let [a, b] = facing === 0 ? [2, 1] : facing === 1 ? [0, 2] : [0, 1];
      if (a === grain) [a, b] = [b, a];
      for (let j = i; j < i + 3; j++) uv.setXY(j, position.getComponent(j, a!) + shift, position.getComponent(j, b!) + shift);
    }
  }

  private flush(): void {
    for (const [name, geometries] of this.target.buckets) {
      const mesh = new THREE.Mesh(mergeGeometries(geometries), this.materials[name]);
      geometries.forEach((geometry) => geometry.dispose());
      mesh.castShadow = name !== 'glass';
      mesh.receiveShadow = true;
      this.target.group.add(mesh);
    }
    this.target.buckets.clear();
  }
}
