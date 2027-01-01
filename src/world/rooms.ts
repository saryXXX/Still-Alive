import * as THREE from 'three';
import { ROOMS_NEAR } from '../balance/world';
import type { Vec3 } from '../physics/Physics';
import type { Warmer } from './warm';

/** Rooms that are on the graphics card only while somebody is close enough to reach them soon. Their things stay in memory, so nothing that was taken comes back. */
export class LateRooms {
  private there = false;
  constructor(readonly roots: readonly THREE.Object3D[], private readonly door: Vec3) {}

  get loaded(): boolean { return this.there; }

  /** Call before each drawing with the place of the player. */
  approach({ x, y, z }: { x: number; y: number; z: number }, warmer: Warmer): void {
    const far = Math.hypot(x - this.door[0], y - this.door[1], z - this.door[2]);
    if (!this.there && far < ROOMS_NEAR.load) { this.there = true; warmer.add(this.roots); }
    else if (this.there && far > ROOMS_NEAR.leave) { this.there = false; warmer.forget(this.roots); this.free(); }
  }

  private free(): void {
    for (const root of this.roots) root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      if (!object.userData.shared) (object.geometry as THREE.BufferGeometry).dispose();
      // Pictures that were painted for these rooms only.
      for (const material of [object.material].flat() as THREE.MeshStandardMaterial[]) if (material.map instanceof THREE.CanvasTexture) material.map.dispose();
    });
  }
}
