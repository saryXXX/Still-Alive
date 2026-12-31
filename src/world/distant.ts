import * as THREE from 'three';
import { FAR_AWAY } from '../balance/world';
import { LAYERS } from './layers';

/** What stays when something is not drawn: its shadow. */
const SHADOWS = (1 << LAYERS.casts) | (1 << LAYERS.castsLiving);

/** Takes things out of the picture and puts them back exactly as they were. Whether they are `visible` is left alone, because that belongs to whoever placed them. */
export class Hidden {
  private readonly masks = new Map<THREE.Object3D, number>();
  has(thing: THREE.Object3D): boolean { return this.masks.has(thing); }
  hide(thing: THREE.Object3D): void {
    if (this.masks.has(thing)) return;
    this.masks.set(thing, thing.layers.mask);
    thing.layers.mask &= SHADOWS;
  }
  show(thing: THREE.Object3D): void {
    const mask = this.masks.get(thing);
    if (mask === undefined) return;
    thing.layers.mask = mask;
    this.masks.delete(thing);
  }
  showAll(): void { for (const thing of [...this.masks.keys()]) this.show(thing); }
}

/** Light is seen from far away, however small. The rest is not. */
function shines(mesh: THREE.Mesh): boolean {
  const { material } = mesh;
  if (Array.isArray(material) || !(material instanceof THREE.MeshStandardMaterial) || material.transparent) return true;
  return material.emissive.getHex() !== 0 && material.emissiveIntensity > 0;
}

/** Leaves out what would be smaller than a few pixels in a street that is seen from another one. */
export class Distant {
  private readonly hidden = new Hidden();
  private things: { mesh: THREE.Mesh; middle: THREE.Vector3; radius: number }[] | null = null;
  private next = 0;

  constructor(private readonly roots: readonly THREE.Object3D[]) {}

  /** Once for each picture. `eyes` is null while whoever looks stands in the street itself. */
  look(eyes: THREE.Vector3 | null): void {
    if (!eyes) { this.hidden.showAll(); this.things = null; return; }
    // Looked up again at every visit, because things are taken and moved.
    const first = !this.things, things = this.things ??= this.gather(), n = first ? things.length : Math.min(things.length, FAR_AWAY.perPicture);
    for (let i = 0; i < n; i++) {
      const { mesh, middle, radius } = things[this.next = (this.next + 1) % things.length]!, size = radius / middle.distanceTo(eyes);
      if (size < FAR_AWAY.hide) this.hidden.hide(mesh); else if (size > FAR_AWAY.show) this.hidden.show(mesh);
    }
  }

  private gather(): NonNullable<Distant['things']> {
    const found: NonNullable<Distant['things']> = [];
    const walk = (thing: THREE.Object3D): void => {
      // Those choose their own shape for each distance.
      if (thing instanceof THREE.LOD) return;
      if (thing instanceof THREE.Mesh && !(thing instanceof THREE.InstancedMesh) && !shines(thing)) {
        thing.updateWorldMatrix(true, false);
        if (!thing.geometry.boundingSphere) thing.geometry.computeBoundingSphere();
        const { center, radius } = thing.geometry.boundingSphere!;
        found.push({ mesh: thing, middle: center.clone().applyMatrix4(thing.matrixWorld), radius: radius * thing.matrixWorld.getMaxScaleOnAxis() });
      }
      thing.children.forEach(walk);
    };
    this.roots.forEach(walk);
    return found;
  }
}
