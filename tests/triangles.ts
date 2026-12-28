import * as THREE from 'three';

export interface Hit { distance: number; mesh: THREE.Mesh; /** First corner of the triangle that was hit. */ corner: number; normal: THREE.Vector3; }

/** All triangles of a scene in a search tree, so that thousands of looks take seconds and not minutes. Finds the same as a raycaster. */
export class Triangles {
  private readonly p: Float64Array;
  private readonly mesh: THREE.Mesh[] = [];
  private readonly corner: number[] = [];
  /** 1 seen from the front only, -1 from the back only, 0 from both sides. */
  private readonly side: number[] = [];
  private readonly order: Uint32Array;
  private readonly bounds: number[] = [];
  private readonly nodes: number[] = [];

  constructor(meshes: readonly THREE.Mesh[]) {
    const p: number[] = [], v = new THREE.Vector3();
    for (const mesh of meshes) {
      const { index } = mesh.geometry, position = mesh.geometry.getAttribute('position');
      if (!position) continue;
      const { side } = mesh.material as THREE.Material, flips = mesh.matrixWorld.determinant() < 0 ? -1 : 1, n = index ? index.count : position.count;
      for (let i = 0; i + 2 < n; i += 3) {
        const at = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
        for (const k of at) { v.fromBufferAttribute(position, k).applyMatrix4(mesh.matrixWorld); p.push(v.x, v.y, v.z); }
        this.mesh.push(mesh); this.corner.push(at[0]!); this.side.push(side === THREE.DoubleSide ? 0 : side === THREE.BackSide ? -flips : flips);
      }
    }
    this.p = new Float64Array(p);
    this.order = new Uint32Array(this.mesh.length).map((_, i) => i);
    this.build(0, this.order.length);
  }

  private build(from: number, to: number): number {
    const { p, order, nodes, bounds } = this, id = nodes.length / 3, low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i++) for (let k = 0; k < 9; k++) { const x = p[order[i]! * 9 + k]!, a = k % 3; if (x < low[a]!) low[a] = x; if (x > high[a]!) high[a] = x; }
    bounds.push(...low, ...high);
    nodes.push(from, to, -1);
    if (to - from <= 6) return id;
    const axis = [0, 1, 2].sort((a, b) => high[b]! - low[b]! - (high[a]! - low[a]!))[0]!, middle = (t: number) => p[t * 9 + axis]! + p[t * 9 + 3 + axis]! + p[t * 9 + 6 + axis]!;
    order.subarray(from, to).sort((a, b) => middle(a) - middle(b));
    const half = (from + to) >> 1;
    this.build(from, half);
    // The left half always follows directly, so only the right one is noted.
    nodes[id * 3 + 2] = this.build(half, to);
    return id;
  }

  /** The nearest hit and everything at most `more` behind it. */
  look(o: THREE.Vector3, d: THREE.Vector3, more: number): Hit[] {
    const { p, order, nodes, bounds } = this, O = o.toArray(), D = d.toArray(), stack = [0], found: { t: number; i: number }[] = [];
    let nearest = Infinity;
    while (stack.length) {
      const id = stack.pop()!;
      let near = 0, far = nearest + more;
      for (let a = 0; a < 3 && near <= far; a++) {
        const q = 1 / D[a]!, t0 = (bounds[id * 6 + a]! - O[a]!) * q, t1 = (bounds[id * 6 + 3 + a]! - O[a]!) * q;
        near = Math.max(near, Math.min(t0, t1) - 1e-7); far = Math.min(far, Math.max(t0, t1) + 1e-7);
      }
      if (near > far) continue;
      const right = nodes[id * 3 + 2]!;
      if (right >= 0) { stack.push(right, id + 1); continue; }
      for (let i = nodes[id * 3]!; i < nodes[id * 3 + 1]!; i++) {
        const t = this.hit(p, order[i]! * 9, O, D, this.side[order[i]!]!);
        if (t === null || t > nearest + more) continue;
        nearest = Math.min(nearest, t);
        found.push({ t, i: order[i]! });
      }
    }
    return found.filter(({ t }) => t <= nearest + more).sort((a, b) => a.t - b.t).map(({ t, i }) => ({ distance: t, mesh: this.mesh[i]!, corner: this.corner[i]!, normal: this.normal(i) }));
  }

  private normal(i: number): THREE.Vector3 {
    const at = (k: number) => new THREE.Vector3().fromArray(this.p, i * 9 + k * 3), a = at(0);
    return at(1).sub(a).cross(at(2).sub(a)).normalize();
  }

  private hit(p: Float64Array, i: number, [ox, oy, oz]: number[], [dx, dy, dz]: number[], side: number): number | null {
    const ax = p[i]!, ay = p[i + 1]!, az = p[i + 2]!, ex = p[i + 3]! - ax, ey = p[i + 4]! - ay, ez = p[i + 5]! - az, fx = p[i + 6]! - ax, fy = p[i + 7]! - ay, fz = p[i + 8]! - az;
    const hx = dy! * fz - dz! * fy, hy = dz! * fx - dx! * fz, hz = dx! * fy - dy! * fx, det = ex * hx + ey * hy + ez * hz;
    if (Math.abs(det) < 1e-14 || det * side < 0) return null;
    const f = 1 / det, sx = ox! - ax, sy = oy! - ay, sz = oz! - az, u = f * (sx * hx + sy * hy + sz * hz);
    if (u < 0 || u > 1) return null;
    const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = f * (dx! * qx + dy! * qy + dz! * qz);
    if (v < 0 || u + v > 1) return null;
    const t = f * (fx * qx + fy * qy + fz * qz);
    return t > 0 ? t : null;
  }
}
