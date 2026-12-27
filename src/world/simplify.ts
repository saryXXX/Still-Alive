import * as THREE from 'three';

/** The same shape with far fewer triangles, for things far away: corners closer together than `cell` metres become one. */
export function simplified(geometry: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), index = geometry.index;
  const corners = new Map<string, number>(), first: number[] = [], to = new Uint32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    // Sides that look different ways stay apart, so edges stay edges.
    const facing = normal ? [normal.getX(i), normal.getY(i), normal.getZ(i)].map(Math.round) : [];
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v / cell)).concat(facing).join();
    let at = corners.get(key);
    if (at === undefined) { corners.set(key, at = first.length); first.push(i); }
    to[i] = at;
  }
  const kept: number[] = [], seen = new Set<string>(), spot = (i: number) => [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v / cell)).join();
  for (let i = 0, n = index ? index.count : position.count; i < n; i += 3) {
    const raw = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k)), [a, b, c] = raw.map((k) => to[k]!) as [number, number, number], at = raw.map(spot);
    if (new Set(at).size < 3) continue;
    const key = [a, b, c].sort((x, y) => x - y).join();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const size = attribute.itemSize, values = new Float32Array(first.length * size);
    first.forEach((from, i) => { for (let k = 0; k < size; k++) values[i * size + k] = attribute.getComponent(from, k); });
    out.setAttribute(name, new THREE.BufferAttribute(values, size));
  }
  out.setIndex(kept);
  return out;
}

/** Many copies of one thing around the city. Only those in view are drawn, and those far away in a simpler shape. */
export class Copies {
  readonly meshes: readonly [near: THREE.InstancedMesh, far: THREE.InstancedMesh];
  private readonly spheres: THREE.Sphere[];
  private readonly frustum = new THREE.Frustum();
  private readonly view = new THREE.Matrix4();
  private readonly last = new THREE.Matrix4();

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, private readonly matrices: readonly THREE.Matrix4[], cell: number, private readonly near: number) {
    geometry.computeBoundingSphere();
    this.spheres = matrices.map((matrix) => geometry.boundingSphere!.clone().applyMatrix4(matrix));
    this.meshes = [geometry, simplified(geometry, cell)].map((shape) => {
      const mesh = new THREE.InstancedMesh(shape, material, matrices.length);
      mesh.frustumCulled = false;
      mesh.count = 0;
      return mesh;
    }) as [THREE.InstancedMesh, THREE.InstancedMesh];
  }

  /** Call before drawing. Does nothing while the view stands still. */
  look(camera: THREE.Camera): void {
    camera.updateMatrixWorld();
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.view.equals(this.last)) return;
    this.last.copy(this.view);
    this.frustum.setFromProjectionMatrix(this.view);
    const [close, far] = this.meshes, eye = camera.position;
    close.count = far.count = 0;
    this.spheres.forEach((sphere, i) => {
      if (!this.frustum.intersectsSphere(sphere)) return;
      const mesh = sphere.center.distanceTo(eye) - sphere.radius < this.near ? close : far;
      mesh.setMatrixAt(mesh.count++, this.matrices[i]!);
    });
    close.instanceMatrix.needsUpdate = far.instanceMatrix.needsUpdate = true;
  }
}
