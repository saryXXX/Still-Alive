import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';

/** Distance to a surface in metres. Below 0 is inside. */
export type Field = (x: number, y: number, z: number) => number;
export type Paint = (x: number, y: number, z: number) => readonly [number, number, number];

/** Like Math.hypot, which is many times slower. This runs millions of times. */
export const length3 = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);

/** Joins two shapes with a soft seam about `k` wide. */
export function melt(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Round bar from `a` to `b` that changes thickness along the way. */
export function limb(x: number, y: number, z: number, a: Vec3, b: Vec3, ra: number, rb: number): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  return length3(px - dx * t, py - dy * t, pz - dz * t) - ra - (rb - ra) * t;
}

const BLOCK = 8;

/** Turns a field into a smooth coloured mesh ("surface nets"). `cell` is the size of the smallest detail. */
export function sculpt(field: Field, paint: Paint, min: Vec3, max: Vec3, cell: number): THREE.BufferGeometry {
  const [nx, ny, nz] = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / cell) + 1) as [number, number, number];
  const index = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const values = new Float32Array(nx * ny * nz);
  // Half the diagonal of a block, and a little more.
  const reach = BLOCK * cell * 0.98;
  for (let bk = 0; bk < nz; bk += BLOCK) for (let bj = 0; bj < ny; bj += BLOCK) for (let bi = 0; bi < nx; bi += BLOCK) {
    // Blocks far from the surface need no detail.
    const middle = field(min[0] + (bi + BLOCK / 2) * cell, min[1] + (bj + BLOCK / 2) * cell, min[2] + (bk + BLOCK / 2) * cell);
    const far = Math.abs(middle) > reach;
    for (let k = bk; k < Math.min(bk + BLOCK, nz); k++) for (let j = bj; j < Math.min(bj + BLOCK, ny); j++) for (let i = bi; i < Math.min(bi + BLOCK, nx); i++) {
      values[index(i, j, k)] = far ? middle : field(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
    }
  }

  const vertex = new Int32Array(values.length).fill(-1);
  const positions: number[] = [], normals: number[] = [], colours: number[] = [], faces: number[] = [];
  const e = cell * 0.5;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, crossings = 0;
    const cross = (a: number, b: number, ax: number, ay: number, az: number, axis: number) => {
      const va = values[a]!, vb = values[b]!;
      if (va < 0 === vb < 0) return;
      const t = va / (va - vb);
      sx += ax + (axis === 0 ? t : 0); sy += ay + (axis === 1 ? t : 0); sz += az + (axis === 2 ? t : 0);
      crossings++;
    };
    for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) {
      cross(index(i, j + u, k + v), index(i + 1, j + u, k + v), 0, u, v, 0);
      cross(index(i + u, j, k + v), index(i + u, j + 1, k + v), u, 0, v, 1);
      cross(index(i + u, j + v, k), index(i + u, j + v, k + 1), u, v, 0, 2);
    }
    if (!crossings) continue;
    vertex[index(i, j, k)] = positions.length / 3;
    const x = min[0] + (i + sx / crossings) * cell, y = min[1] + (j + sy / crossings) * cell, z = min[2] + (k + sz / crossings) * cell;
    const gx = field(x + e, y, z) - field(x - e, y, z), gy = field(x, y + e, z) - field(x, y - e, z), gz = field(x, y, z + e) - field(x, y, z - e);
    const length = length3(gx, gy, gz) || 1;
    positions.push(x, y, z);
    normals.push(gx / length, gy / length, gz / length);
    colours.push(...paint(x, y, z));
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (flip) faces.push(a, c, b, a, d, c); else faces.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = values[index(i, j, k)]! < 0;
    const v = (a: number, b: number, c: number) => vertex[index(i - a, j - b, k - c)]!;
    if (here !== values[index(i + 1, j, k)]! < 0) quad(v(0, 1, 1), v(0, 0, 1), v(0, 0, 0), v(0, 1, 0), !here);
    if (here !== values[index(i, j + 1, k)]! < 0) quad(v(1, 0, 1), v(1, 0, 0), v(0, 0, 0), v(0, 0, 1), !here);
    if (here !== values[index(i, j, k + 1)]! < 0) quad(v(1, 1, 0), v(0, 1, 0), v(0, 0, 0), v(1, 0, 0), !here);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(faces);
  return geometry;
}

export const rgb = (hex: string): readonly [number, number, number] => new THREE.Color(hex).toArray() as [number, number, number];
export const blend = (a: readonly number[], b: readonly number[], t: number): [number, number, number] => {
  const s = Math.max(0, Math.min(1, t));
  return [a[0]! + (b[0]! - a[0]!) * s, a[1]! + (b[1]! - a[1]!) * s, a[2]! + (b[2]! - a[2]!) * s];
};
/** Soft uneven pattern from -1 to 1. `size` is the width of a patch in metres. */
export const patches = (x: number, y: number, z: number, size: number) => {
  const s = 5 / size;
  return (Math.sin(x * s + Math.sin(y * s * 0.8) * 1.7) + Math.sin(y * s * 1.1 + Math.sin(z * s * 0.9) * 1.6) + Math.sin(z * s * 0.95 + Math.sin(x * s * 1.2) * 1.5)) / 3;
};
