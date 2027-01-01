import RAPIER from '@dimforge/rapier3d-compat';
import { FILES, download, unzip } from '../core/download';

const PROGRAM = 'world/physics.mesh';
/** Read by the physics engine when it starts. See tools/files.js. */
declare global { var physicsProgram: Uint8Array<ArrayBuffer> | undefined; }

export type Vec3 = readonly [number, number, number];

/** What a collider is for. Furniture blocks walking with simple boxes, while hands reach its detailed parts. */
export const LAYER = { walk: 1, touch: 2, player: 4 } as const;
const groups = (member: number, filter = 0xffff) => ((member << 16) | filter) >>> 0;
export const WALK_QUERY = groups(LAYER.player, LAYER.walk);
const TOUCH_QUERY = groups(LAYER.player, LAYER.touch);

/** Two triangles for each side, seen from outside. Corner 4 is the far x, 2 the upper y, 1 the far z. */
const BOX_FACES = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];

export class Physics {
  readonly world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  private readonly fixed = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  private readonly owners = new Map<number, unknown>();

  constructor() {
    // After each step the library goes through every body and collider, looking for pieces of torn soft bodies. There are none here, and it cost more than the step itself.
    this.world.mapNewSoftBodies = () => {};
  }

  /** Must finish once before the first Physics is created. */
  static async load(): Promise<void> {
    // While developing and testing, the program is still inside the code.
    if (FILES[PROGRAM]) globalThis.physicsProgram = await unzip(await download(PROGRAM));
    await RAPIER.init();
    globalThis.physicsProgram = undefined;
  }

  /** Box between two corners. `owner` is returned when the player looks at it. */
  addBox(min: Vec3, max: Vec3, layers: number, owner?: unknown, body = this.fixed, turn?: { x: number; y: number; z: number; w: number }): RAPIER.Collider {
    const half = [0, 1, 2].map((i) => Math.max((max[i]! - min[i]!) / 2, 0.002)) as [number, number, number];
    const desc = RAPIER.ColliderDesc.cuboid(...half)
      .setTranslation((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2)
      .setCollisionGroups(groups(layers));
    if (turn) desc.setRotation(turn);
    const collider = this.world.createCollider(desc, body);
    if (owner !== undefined) this.owners.set(collider.handle, owner);
    this.gathered?.push(collider);
    return collider;
  }

  /**
   * Many boxes as one solid, for walls and furniture that never move and belong to nobody. Six numbers each: middle, then half sizes. 
   * With 20,000 single boxes a step took up to 15 ms after each change, in groups of 64 it takes 0.1.
   * It hangs on no body: the shared one is worked out anew with every change, which alone took 6 ms.
   */
  addBoxes(boxes: Float32Array, layers: number): RAPIER.Collider {
    const count = boxes.length / 6, corners = new Float32Array(count * 24), faces = new Uint32Array(count * 36);
    for (let b = 0; b < count; b++) {
      for (let c = 0; c < 8; c++) for (let axis = 0; axis < 3; axis++) corners[b * 24 + c * 3 + axis] = boxes[b * 6 + axis]! + (c & (4 >> axis) ? 1 : -1) * boxes[b * 6 + 3 + axis]!;
      for (let i = 0; i < 36; i++) faces[b * 36 + i] = b * 8 + BOX_FACES[i]!;
    }
    return this.world.createCollider(RAPIER.ColliderDesc.trimesh(corners, faces).setCollisionGroups(groups(layers)));
  }

  private gathered: RAPIER.Collider[] | null = null;
  /** Every box added by `build`, for something that can be taken away again. */
  gather(build: () => void): RAPIER.Collider[] {
    const found: RAPIER.Collider[] = this.gathered = [];
    build();
    this.gathered = null;
    return found;
  }

  /** A sloping floor along X or Z, `from` one end `to` the other, both at the middle of its width. Stairs are walked on this, so nobody bumps along the steps. */
  addRamp(from: Vec3, to: Vec3, width: number, layers: number): void {
    // Always from left to right or from north to south, or the box would hang above the line instead of below it.
    if (Math.abs(to[2] - from[2]) > Math.abs(to[0] - from[0])) {
      if (to[2] < from[2]) [from, to] = [to, from];
      const dz = to[2] - from[2], dy = to[1] - from[1], long = Math.hypot(dz, dy), lean = Math.atan2(dy, dz), thick = 0.2;
      const y = (from[1] + to[1]) / 2 - Math.cos(lean) * thick / 2, z = (from[2] + to[2]) / 2 + Math.sin(lean) * thick / 2;
      this.addBox([from[0] - width / 2, y - thick / 2, z - long / 2], [from[0] + width / 2, y + thick / 2, z + long / 2], layers, undefined, this.fixed, { x: Math.sin(-lean / 2), y: 0, z: 0, w: Math.cos(lean / 2) });
      return;
    }
    if (to[0] < from[0]) [from, to] = [to, from];
    const dx = to[0] - from[0], dy = to[1] - from[1], long = Math.hypot(dx, dy), lean = Math.atan2(dy, dx), thick = 0.2;
    const x = (from[0] + to[0]) / 2 + Math.sin(lean) * thick / 2, y = (from[1] + to[1]) / 2 - Math.cos(lean) * thick / 2;
    this.addBox([x - long / 2, y - thick / 2, from[2] - width / 2], [x + long / 2, y + thick / 2, from[2] + width / 2], layers, undefined, this.fixed, { x: 0, y: 0, z: Math.sin(lean / 2), w: Math.cos(lean / 2) });
  }

  /** Open ground: `points` heights along each side of a square, column by column from the west, each from north to south. */
  addGround(heights: Float32Array, points: number, [x, z]: readonly [number, number], size: number, layers: number): RAPIER.Collider {
    const desc = RAPIER.ColliderDesc.heightfield(points - 1, points - 1, heights, { x: size, y: 1, z: size }).setTranslation(x + size / 2, 0, z + size / 2).setCollisionGroups(groups(layers));
    return this.world.createCollider(desc);
  }

  /** True when a box turned around the vertical axis touches nothing that blocks walking. */
  isClear([x, y, z]: Vec3, [w, h, d]: Vec3, turn: number): boolean {
    const shape = new RAPIER.Cuboid(w / 2, h / 2, d / 2);
    return !this.world.intersectionWithShape({ x, y, z }, { x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) }, shape, undefined, WALK_QUERY);
  }

  /** Owners of everything that can be touched inside a box turned around the vertical axis. */
  touching([x, y, z]: Vec3, [w, h, d]: Vec3, turn: number): unknown[] {
    const found: unknown[] = [];
    this.world.intersectionsWithShape({ x, y, z }, { x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) }, new RAPIER.Cuboid(w / 2, h / 2, d / 2), (collider) => {
      const owner = this.owners.get(collider.handle);
      if (owner !== undefined) found.push(owner);
      return true;
    }, undefined, TOUCH_QUERY);
    return found;
  }

  /** True when someone could walk straight from one point to the other. */
  isOpen(from: Vec3, to: Vec3): boolean {
    const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]] as const;
    const far = Math.hypot(...d);
    return far < 0.01 || !this.world.castRay(new RAPIER.Ray({ x: from[0], y: from[1], z: from[2] }, { x: d[0] / far, y: d[1] / far, z: d[2] / far }), far, true, undefined, WALK_QUERY);
  }

  /** Height of the floor somebody would stand on below this point, or null when there is none that near. */
  floorBelow([x, y, z]: Vec3, far: number): number | null {
    const hit = this.world.castRay(new RAPIER.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), far, true, undefined, WALK_QUERY);
    // Starting inside something, such as a door that swings past, says nothing about the floor.
    return hit && hit.timeOfImpact > 0.01 ? y - hit.timeOfImpact : null;
  }

  /** Metres to the first upright thing that blocks walking, or null when the way is free or only a slope. */
  wallAhead([x, y, z]: Vec3, [dx, dy, dz]: Vec3, far: number): number | null {
    const hit = this.world.castRayAndGetNormal(new RAPIER.Ray({ x, y, z }, { x: dx, y: dy, z: dz }), far, true, undefined, WALK_QUERY);
    return hit && Math.abs(hit.normal.y) < 0.5 ? hit.timeOfImpact : null;
  }

  removeBox(collider: RAPIER.Collider): void {
    this.owners.delete(collider.handle);
    this.world.removeCollider(collider, false);
  }

  addMovingBody(position: Vec3): RAPIER.RigidBody {
    return this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...position));
  }

  /** The first touchable thing along a ray, and who owns it. */
  look(origin: Vec3, direction: Vec3, reach: number): { owner: unknown; distance: number } | null {
    const ray = new RAPIER.Ray({ x: origin[0], y: origin[1], z: origin[2] }, { x: direction[0], y: direction[1], z: direction[2] });
    const hit = this.world.castRay(ray, reach, true, undefined, TOUCH_QUERY);
    return hit && { owner: this.owners.get(hit.collider.handle), distance: hit.timeOfImpact };
  }

  step(seconds: number): void {
    this.world.timestep = seconds;
    this.world.step();
  }

  dispose(): void { this.world.free(); }
}
