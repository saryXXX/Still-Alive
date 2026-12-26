import RAPIER from '@dimforge/rapier3d-compat';

export type Vec3 = readonly [number, number, number];

/** What a collider is for. Furniture blocks walking with simple boxes, while hands reach its detailed parts. */
export const LAYER = { walk: 1, touch: 2, player: 4 } as const;
const groups = (member: number, filter = 0xffff) => ((member << 16) | filter) >>> 0;
export const WALK_QUERY = groups(LAYER.player, LAYER.walk);
const TOUCH_QUERY = groups(LAYER.player, LAYER.touch);

export class Physics {
  readonly world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  private readonly fixed = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  private readonly owners = new Map<number, unknown>();

  /** Must finish once before the first Physics is created. */
  static load(): Promise<void> { return RAPIER.init(); }

  /** Box between two corners. `owner` is returned when the player looks at it. */
  addBox(min: Vec3, max: Vec3, layers: number, owner?: unknown, body = this.fixed): RAPIER.Collider {
    const half = [0, 1, 2].map((i) => Math.max((max[i]! - min[i]!) / 2, 0.002)) as [number, number, number];
    const desc = RAPIER.ColliderDesc.cuboid(...half)
      .setTranslation((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2)
      .setCollisionGroups(groups(layers));
    const collider = this.world.createCollider(desc, body);
    if (owner !== undefined) this.owners.set(collider.handle, owner);
    return collider;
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
