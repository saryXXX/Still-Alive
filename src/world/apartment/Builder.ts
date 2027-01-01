import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import { STREAM } from '../../balance/world';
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

/** Directions and corner signs of a box with rounded edges. They are the same for every size, so they are worked out once for each fineness. */
const rounds = new Map<number, { normal: Float32Array; sign: Float32Array }>();
function roundOf(segments: number): { normal: Float32Array; sign: Float32Array } {
  const known = rounds.get(segments);
  if (known) return known;
  const sphere = new THREE.BoxGeometry(1, 1, 1, segments, segments, segments).toNonIndexed(), position = sphere.getAttribute('position').array;
  const normal = new Float32Array(position.length), sign = new Float32Array(position.length), n = new THREE.Vector3();
  for (let i = 0; i < position.length; i += 3) {
    n.fromArray(position, i);
    for (const axis of ['x', 'y', 'z'] as const) n[axis] -= Math.sign(n[axis]) * (0.5 / segments);
    n.normalize().toArray(normal, i);
    for (let k = 0; k < 3; k++) sign[i + k] = Math.sign(position[i + k]!);
  }
  const made = { normal, sign };
  rounds.set(segments, made);
  return made;
}

function roundedBox(size: readonly [number, number, number], radius: number, segments: number): THREE.BufferGeometry {
  const { normal, sign } = roundOf(segments), position = new Float32Array(normal.length), flat = size.map((s) => s / 2 - radius);
  for (let i = 0; i < position.length; i++) position[i] = flat[i % 3]! * sign[i]! + normal[i]! * radius;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal.slice(), 3));
  // Filled in metres by the builder.
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  return geometry;
}

/** Open-topped round wall with an inside, such as a cup or basket. */
export function hollow(top: number, bottom: number, height: number, segments: number, wall = Math.min(0.006, top * 0.12)): THREE.BufferGeometry {
  const h = height / 2;
  const profile = [[bottom, -h], [top, h], [top - wall, h], [bottom - wall, -h]].map(([r, y]) => new THREE.Vector2(r, y));
  const geometry = new THREE.LatheGeometry(profile, segments).toNonIndexed();
  geometry.computeVertexNormals();
  return geometry;
}

/** A bowl, or a cup with straight sides, closed below and with a rounded rim. It stands on y = 0. */
export function vessel(top: number, foot: number, height: number, round: boolean, wall = Math.min(0.005, foot * 0.12)): THREE.BufferGeometry {
  const at = (t: number, inside: number): THREE.Vector2 => {
    const a = (t * Math.PI) / 2, r = foot + (top - foot) * (round ? Math.sin(a) : t), y = height * (round ? 1 - Math.cos(a) : t);
    return new THREE.Vector2(r - inside, Math.max(inside, y));
  };
  const steps = round ? 10 : 3, side = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  return new THREE.LatheGeometry([
    new THREE.Vector2(0.0001, 0), new THREE.Vector2(foot * 0.97, 0), ...side.map((t) => at(t, 0)),
    new THREE.Vector2(top - wall / 2, height + wall * 0.4), ...side.reverse().map((t) => at(t, wall)), new THREE.Vector2((foot - wall) * 0.9, wall), new THREE.Vector2(0.0001, wall),
  ], 48);
}

/** A dinner plate with a raised rim, standing on y = 0. */
export const plate = (r: number): THREE.BufferGeometry => new THREE.LatheGeometry(
  [[0.0001, 0.001], [0.56, 0.001], [0.6, 0], [0.66, 0.004], [0.98, 0.0165], [1, 0.0185], [0.985, 0.02], [0.72, 0.0105], [0.66, 0.0075], [0.0001, 0.007]].map(([x, y]) => new THREE.Vector2(x! * r, y!)), 56);

/** Builds rooms from boxes and cylinders in apartment coordinates, and merges them so few draw calls remain. */
export class Builder {
  readonly root = new THREE.Group();
  /** Floor area covered by furniture, used for soft contact shadows. */
  readonly footprints: { min: Vec3; max: Vec3 }[] = [];
  private target: Target = { group: this.root, buckets: new Map(), part: null, owner: undefined };
  private count = 0;
  /** How finely rounded edges are drawn: an odd number. */
  edges = 7;
  /** False where the shapes come from a file: boxes, tubes and the like then only stop people and hands. */
  drawn = true;
  /** Walls and furniture that belong to nobody and never move are one thing for the physics, until `finish`. Single ones made every step slower. */
  grouped = false;
  private readonly boxes: { walk: number[]; touch: number[] } = { walk: [], touch: [] };
  private group(kind: 'walk' | 'touch', min: Vec3, max: Vec3): void {
    const [a, b] = [this.world(min), this.world(max)];
    this.boxes[kind].push(...[0, 1, 2].map((i) => (a[i]! + b[i]!) / 2), ...[0, 1, 2].map((i) => Math.max((b[i]! - a[i]!) / 2, 0.002)));
  }

  constructor(readonly physics: Physics, private readonly materials: Materials, readonly origin: Vec3) {
    this.root.position.set(...origin);
  }

  box(material: MaterialName, colour: Colour, min: Vec3, max: Vec3, options: BoxOptions = {}): void {
    if (options.touch !== false) this.reach(min, max);
    if (!this.drawn) return;
    const size = [0, 1, 2].map((i) => max[i]! - min[i]!) as [number, number, number];
    const centre = [0, 1, 2].map((i) => (max[i]! + min[i]!) / 2) as [number, number, number];
    const geometry = options.round
      ? roundedBox(size, Math.min(options.round, ...size.map((s) => s / 2.01)), this.edges)
      : new THREE.BoxGeometry(...size);
    const longest = size.indexOf(Math.max(...size)) as Axis;
    this.add(material, colour, geometry, centre, options.turn, options.grain ?? longest, options.sides);
  }

  /** Round post, plate, cup or shade. `top` and `bottom` are radii. */
  tube(material: MaterialName, colour: Colour, centre: Vec3, height: number, top: number, bottom = top, options: { turn?: Vec3; touch?: boolean; open?: boolean; segments?: number } = {}): void {
    const segments = options.segments ?? 20;
    if (this.drawn) this.add(material, colour, options.open ? hollow(top, bottom, height, segments) : new THREE.CylinderGeometry(top, bottom, height, segments), centre, options.turn, 1);
    const r = Math.max(top, bottom);
    if (options.touch !== false && !options.turn) {
      this.reach([centre[0] - r, centre[1] - height / 2, centre[2] - r], [centre[0] + r, centre[1] + height / 2, centre[2] + r]);
    }
  }

  ball(material: MaterialName, colour: Colour, centre: Vec3, radii: Vec3, turn?: Vec3): void {
    if (!this.drawn) return;
    const geometry = new THREE.SphereGeometry(1, 16, 10).scale(...radii);
    this.add(material, colour, geometry, centre, turn, 1);
  }

  /** Any other shape, already placed around its own origin. */
  shape(material: MaterialName, colour: Colour, geometry: THREE.BufferGeometry, centre: Vec3, turn?: Vec3): void {
    if (this.drawn) this.add(material, colour, geometry, centre, turn, 1);
  }

  /** Invisible box that stops the player walking. */
  solid(min: Vec3, max: Vec3): void {
    if (this.grouped) this.group('walk', min, max); else this.physics.addBox(this.world(min), this.world(max), LAYER.walk);
    if (min[1] < 0.5) this.footprints.push({ min, max });
  }

  /**
   * Something heavy standing at an angle, such as a car: `size` around the middle of its base. It can be touched and stops the player.
   * `tops` cuts it across its length into pieces from, to and height, so that somebody can stand on what they see.
   */
  block([x, y, z]: Vec3, [w, h, d]: Vec3, turn: number, owner?: unknown, tops: readonly (readonly number[])[] = [[-d / 2, d / 2, h]], shadow = true): void {
    const p = this.world([x, y, z]), q = { x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) };
    for (const [from, to, high] of tops as [number, number, number][]) {
      const middle = (from + to) / 2, X = p[0] + Math.sin(turn) * middle, Z = p[2] + Math.cos(turn) * middle, half = (to - from) / 2;
      this.physics.addBox([X - w / 2, p[1], Z - half], [X + w / 2, p[1] + high, Z + half], LAYER.walk | LAYER.touch, owner, undefined, q);
    }
    if (!shadow) return;
    // The shadow below it, in short pieces along the longer side.
    const long = Math.max(w, d), wide = Math.min(w, d) * 0.92, along = d > w ? [Math.sin(turn), Math.cos(turn)] : [Math.cos(turn), -Math.sin(turn)], n = Math.max(1, Math.round((long / wide) * 2.5));
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? (i / (n - 1) - 0.5) * (long - wide) : 0, X = x + along[0]! * u, Z = z + along[1]! * u;
      this.footprints.push({ min: [X - wide / 2, y, Z - wide / 2], max: [X + wide / 2, y, Z + wide / 2] });
    }
  }

  /** The same model in many places, drawn at once. */
  many(name: ModelName, places: readonly { at: Vec3; turn?: number; scale?: number }[]): void {
    for (const { geometry, material } of this.materials.models?.[name] ?? []) {
      const mesh = new THREE.InstancedMesh(geometry, material, places.length), matrix = new THREE.Matrix4();
      places.forEach(({ at, turn = 0, scale = 1 }, i) => mesh.setMatrixAt(i, matrix.makeRotationY(turn).scale(new THREE.Vector3(scale, scale, scale)).setPosition(...at)));
      mesh.frustumCulled = false;
      mesh.userData.shared = true;
      this.target.group.add(mesh);
    }
  }

  /** The same for hands, as one thing with everything else while `grouped`. */
  reach(min: Vec3, max: Vec3): void {
    if (this.grouped && !this.target.part && this.target.owner === undefined) this.group('touch', min, max); else this.touch(min, max);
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
    if (touch) this.reach(...this.boxOf(name, at, turn, scale));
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

  private moved: Vec3 = [0, 0, 0];
  /** Everything drawn inside `build` stands this much further along. */
  shifted(by: Vec3, build: () => void): void { const before = this.moved; this.moved = by; build(); this.moved = before; }

  finish(): THREE.Group {
    this.flush();
    for (const kind of ['walk', 'touch'] as const) {
      const all = this.boxes[kind];
      for (let i = 0; i < all.length; i += STREAM.solids * 6) this.physics.addBoxes(Float32Array.from(all.slice(i, i + STREAM.solids * 6)), LAYER[kind]);
      all.length = 0;
    }
    this.grouped = false;
    return this.root;
  }

  world(v: Vec3): Vec3 { return [v[0] + this.origin[0], v[1] + this.origin[1], v[2] + this.origin[2]]; }

  private add(material: MaterialName, colour: Colour, source: THREE.BufferGeometry, centre: Vec3, turn: Vec3 | undefined, grain: Axis, sides?: BoxOptions['sides']): void {
    const geometry = source.index ? source.toNonIndexed() : source;
    geometry.clearGroups();
    for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name);
    // Rows of bricks lie flat, whichever way the wall runs.
    this.mapMetres(geometry, material === 'brick' || material === 'oldBrick' ? 1 : grain);
    if (turn) geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)));

    const normal = geometry.getAttribute('normal');
    const colours = new Float32Array(normal.count * 3);
    const main = new THREE.Color(colour);
    const negative = sides && new THREE.Color(sides.negative);
    const positive = sides && new THREE.Color(sides.positive);
    for (let i = 0; i < normal.count; i++) {
      const facing = sides ? normal.getComponent(i, sides.axis) : 0, { r, g, b } = facing < -0.5 ? negative! : facing > 0.5 ? positive! : main;
      colours[i * 3] = r; colours[i * 3 + 1] = g; colours[i * 3 + 2] = b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));

    const pivot = this.target.part?.pivot ?? [0, 0, 0];
    const { moved } = this;
    geometry.translate(centre[0] - pivot[0] + moved[0], centre[1] - pivot[1] + moved[1], centre[2] - pivot[2] + moved[2]);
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
    const p = position.array, n = normal.array, to = uv.array;
    for (let i = 0; i < position.count * 3; i += 9) {
      const x = Math.abs(n[i]! + n[i + 3]! + n[i + 6]!), y = Math.abs(n[i + 1]! + n[i + 4]! + n[i + 7]!), z = Math.abs(n[i + 2]! + n[i + 5]! + n[i + 8]!);
      const facing = x >= y && x >= z ? 0 : y >= z ? 1 : 2;
      let a = facing === 0 ? 2 : 0, b = facing === 1 ? 2 : 1;
      if (a === grain) [a, b] = [b, a];
      for (let j = i; j < i + 9; j += 3) { to[(j / 3) * 2] = p[j + a]! + shift; to[(j / 3) * 2 + 1] = p[j + b]! + shift; }
    }
  }

  protected flush(): void {
    for (const [name, geometries] of this.target.buckets) {
      const mesh = new THREE.Mesh(mergeGeometries(geometries), this.materials[name]);
      mesh.userData.surface = name;
      geometries.forEach((geometry) => geometry.dispose());
      mesh.castShadow = name !== 'glass';
      mesh.receiveShadow = true;
      this.target.group.add(mesh);
    }
    this.target.buckets.clear();
  }
}
