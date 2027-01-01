import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm } from './textures';

/** Soft things: cushions, garments, sheets. All are built around their own origin. */
const smooth = (geometry: THREE.BufferGeometry) => { geometry.computeVertexNormals(); return geometry; };

/** Creases that run in changing directions, about -1 to 1. */
function crease(x: number, y: number, seed: number): number {
  const bend = fbm(x * 0.13 + 0.31, y * 0.13 + 0.17, 7, 7, seed, 3) * 9;
  const ridge = Math.sin(x * 9 + bend * 2.2) * 0.6 + Math.sin(y * 13 - bend * 1.7) * 0.4;
  return Math.sign(ridge) * Math.pow(Math.abs(ridge), 1.6);
}

/**
 * Stuffed cushion of width, height and depth. `firm` near 1 gives a boxy sofa seat, near 0 a loose pillow.
 */
export function cushion(w: number, h: number, d: number, firm = 0.3, seed = 1): THREE.BufferGeometry {
  const n = 26;
  const sheet = new THREE.PlaneGeometry(2, 2, n, n).toNonIndexed();
  const flat = sheet.getAttribute('position');
  const position = new Float32Array(flat.count * 6);
  const power = 1.5 + firm * 9, edge = 0.62 - firm * 0.28;
  for (const side of [1, -1]) for (let i = 0; i < flat.count; i++) {
    // Reverse the winding below, so both halves face outward.
    const from = side > 0 ? i : i - (i % 3) + (2 - (i % 3));
    const x = flat.getX(from), z = -flat.getY(from);
    const puff = Math.pow(Math.max(0, (1 - Math.abs(x) ** power) * (1 - Math.abs(z) ** power)), edge);
    // Seams pull in between the corners.
    const pull = 1 - (1 - firm) * 0.07;
    const sx = x * (1 - (1 - pull) * (1 - z * z) * Math.abs(x)), sz = z * (1 - (1 - pull) * (1 - x * x) * Math.abs(z));
    const wrinkle = crease(x * w * 2.4, z * d * 2.4, seed) * 0.006 * puff * (0.4 + Math.abs(x * z));
    const dent = -0.1 * (1 - firm) * Math.exp(-((x - 0.1) ** 2 + (z + 0.05) ** 2) * 3.5);
    position.set([sx * w / 2, side * (h / 2) * puff * (1 + (side > 0 ? dent : 0)) + side * wrinkle, sz * d / 2], ((side > 0 ? 0 : flat.count) + i) * 3);
  }
  return weld(position);
}

/** Shares normals between touching triangles, for a smooth surface. */
function weld(position: Float32Array): THREE.BufferGeometry {
  const sums = new Map<string, THREE.Vector3>();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const key = (i: number) => `${Math.round(position[i * 3]! * 4e3)},${Math.round(position[i * 3 + 1]! * 4e3)},${Math.round(position[i * 3 + 2]! * 4e3)}`;
  const count = position.length / 3;
  for (let i = 0; i < count; i += 3) {
    a.fromArray(position, i * 3); b.fromArray(position, i * 3 + 3); c.fromArray(position, i * 3 + 6);
    const normal = b.sub(a).cross(c.sub(a)).clone();
    for (let j = 0; j < 3; j++) { const k = key(i + j); sums.set(k, (sums.get(k) ?? new THREE.Vector3()).add(normal)); }
  }
  const normals = new Float32Array(position.length);
  for (let i = 0; i < count; i++) a.copy(sums.get(key(i))!).normalize().toArray(normals, i * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  return geometry;
}

/** Cord sewn along the edge of a cushion lying flat. */
export function piping(w: number, d: number, radius = 0.006): THREE.BufferGeometry {
  const r = 0.03, points: THREE.Vector3[] = [];
  for (const [cx, cz, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const) {
    for (let i = 0; i <= 4; i++) {
      const angle = (from + i / 4) * Math.PI / 2;
      points.push(new THREE.Vector3(cx * (w / 2 - r) + Math.cos(angle) * r, 0, cz * (d / 2 - r) + Math.sin(angle) * r));
    }
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.1), 72, radius, 5, true);
}

/** Clothes on a hanger: shoulders at y = 0, hanging down. Width runs along Z, thickness along X. */
export function garment(width: number, length: number, thick: number, seed: number): THREE.BufferGeometry {
  const around = 44, down = 18;
  const shape = new THREE.CylinderGeometry(1, 1, 1, around, down, true);
  const p = shape.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const angle = Math.atan2(p.getZ(i), p.getX(i)), v = 0.5 - p.getY(i);
    const across = Math.sin(angle);
    const shoulder = Math.min(1, 0.32 + Math.pow(v * 7, 0.6) * 0.68);
    const fold = Math.sin(angle * 9 + seed * 2.1 + Math.sin(v * 3 + seed)) * 0.5 + Math.sin(angle * 5 - seed) * 0.5;
    const half = (thick / 2) * (0.75 + 0.35 * v) * (1 + fold * 0.42 * Math.min(1, v * 2.5));
    const hem = Math.sin(angle * 4 + seed) * 0.008;
    p.setXYZ(i,
      Math.cos(angle) * half * Math.min(1, 0.35 + v * 9),
      -v * length - Math.abs(across) ** 1.4 * 0.055 * (1 - v) + hem * v,
      across * (width / 2) * shoulder * (1 + 0.05 * Math.sin(v * 5 + seed)));
  }
  return smooth(shape);
}

/** An empty sleeve hanging from a rounded shoulder at y = 0. */
export function sleeve(width: number, length: number, seed: number): THREE.BufferGeometry {
  const shape = new THREE.CylinderGeometry(1, 1, 1, 24, 22, true);
  const p = shape.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const v = (0.5 - p.getY(i)) ** 1.6; // More rings near the shoulder.
    const down = v * length, dome = Math.sqrt(Math.min(1, down / (width * 0.75)));
    const wrinkle = 1 + 0.1 * Math.sin(v * 21 + seed + p.getX(i) * 1.5) * Math.min(1, v * 4);
    const r = (width / 2) * dome * (1 - 0.22 * v) * wrinkle;
    p.setXYZ(i, p.getX(i) * r * 0.8 + 0.05 * v * v, -down, p.getZ(i) * r);
  }
  return smooth(shape);
}

/** Cloth lying over something: `profile` is the path it follows, `width` how far it reaches sideways along Z. */
export function drape(profile: readonly (readonly [number, number])[], width: number, folds = 0.012, seed = 1): THREE.BufferGeometry {
  const path = new THREE.CatmullRomCurve3(profile.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'catmullrom', 0.25);
  const along = 48, side = 40;
  const sheet = new THREE.PlaneGeometry(1, 1, along, side);
  const p = sheet.getAttribute('position');
  const points = path.getSpacedPoints(along), tangents = points.map((_, i) => path.getTangentAt(i / along));
  for (let i = 0; i < p.count; i++) {
    const column = Math.round((p.getX(i) + 0.5) * along), v = p.getY(i);
    const at = points[column]!, t = tangents[column]!, u = column / along;
    const hang = Math.abs(t.y);
    const lift = Math.abs(Math.sin(v * width * 24 + Math.sin(u * 6 + seed) * 1.3 + seed)) * folds * (0.35 + hang) + (crease(u * 3, v * 3, seed) + 1) * folds * 0.35;
    const end = Math.sin(v * 11 + seed) * 0.012 * u;
    p.setXYZ(i, at.x - t.y * lift + t.x * end, at.y + t.x * lift + t.y * end, -v * width * (1 - 0.05 * hang * u));
  }
  return smooth(sheet);
}

/** A crumpled heap, such as thrown clothes. */
export function heap(x: number, y: number, z: number, seed: number): THREE.BufferGeometry {
  const shape = new THREE.SphereGeometry(1, 40, 26);
  const p = shape.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getY(i), c = p.getZ(i);
    const r = 1 + 0.12 * Math.sin(a * 3 + seed) * Math.cos(c * 4 - seed)
      + 0.075 * (1 - Math.abs(Math.sin(a * 5 + b * 4 + Math.sin(c * 5 + seed) * 1.6))) + 0.06 * (1 - Math.abs(Math.sin(c * 7 - b * 6 + Math.sin(a * 4 - seed) * 1.8)));
    p.setXYZ(i, a * r * x, Math.max(b * r, -0.5) * y, c * r * z);
  }
  return smooth(shape);
}

/** Thrown-back duvet on a bed: length along X, width along Y, thickness up Z. */
export function duvet(length: number, width: number, flat: number, drop: number): THREE.BufferGeometry {
  const sheet = new THREE.PlaneGeometry(length, width, 96, 110);
  const p = sheet.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / length + 0.5, v = p.getY(i) / width + 0.5;
    const over = Math.max(0, Math.abs(v - 0.5) * width - flat);
    const thrown = Math.max(0, 1 - Math.hypot(u * 1.1, (v - 0.06) * 1.15) / 0.62);
    // Filling bunches into soft squares between the stitching.
    const quilt = Math.pow(Math.abs(Math.sin(u * Math.PI * 5) * Math.sin(v * Math.PI * 6)), 0.5) * 0.02;
    const long = (fbm(u, v, 5, 5, 3, 4) - 0.5) * 0.085;
    const fine = crease(u * 5, v * 5, 4) * 0.007 * (1 + thrown * 2.4);
    const hang = Math.min(1, over / 0.05);
    const ripple = Math.sin(u * 34 + Math.sin(u * 11) * 1.6) * 0.016 * hang;
    const lip = Math.min(1, u * 14, (1 - u) * 14);
    const side = Math.sign(v - 0.5);
    p.setXYZ(i,
      p.getX(i) + thrown * 0.26,
      side * Math.min(Math.abs(p.getY(i)), flat + 0.022 + ripple * side * 0.4 + (over > 0 ? 0.008 + ripple * 0.6 : 0)),
      (0.03 + quilt + long * 0.6 + fine) * (0.25 + 0.75 * lip) + thrown * 0.15 - Math.min(over, drop) * 1.0 + hang * ripple * 0.4);
  }
  return smooth(sheet);
}

/** A blanket over someone lying on their back, head toward negative Z. */
export function shroud(): THREE.BufferGeometry {
  const width = 0.86, length = 1.98;
  const sheet = new THREE.PlaneGeometry(width, length, 64, 130).rotateX(-Math.PI / 2);
  const p = sheet.getAttribute('position');
  // Middle x and z, half width and length, height.
  const forms = [[0, -0.76, 0.115, 0.14, 0.2], [0, -0.4, 0.23, 0.26, 0.2], [0, -0.02, 0.19, 0.34, 0.185], [-0.1, 0.42, 0.09, 0.5, 0.13], [0.1, 0.42, 0.09, 0.5, 0.13], [-0.1, 0.83, 0.075, 0.1, 0.215], [0.1, 0.83, 0.075, 0.1, 0.215], [-0.27, -0.12, 0.07, 0.38, 0.11], [0.27, -0.12, 0.07, 0.38, 0.11]] as const;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let sum = 0;
    // Cloth bridges the gaps between limbs, so the heights are blended, not cut.
    for (const [cx, cz, w, l, h] of forms) {
      const r = Math.hypot((x - cx) / (w * 1.55), (z - cz) / (l * 1.3));
      sum += Math.pow(h * Math.max(0, 1 - r * r) ** 0.6, 5);
    }
    const body = Math.pow(sum, 0.2);
    const edge = Math.min(1, (width / 2 - Math.abs(x)) * 14, (length / 2 - Math.abs(z)) * 14);
    const folds = (crease(x * 3, z * 3, 7) + 1) * 0.009 + Math.abs(Math.sin(x * 21 + Math.sin(z * 5) * 1.4)) * 0.008 * (1 - body * 3);
    const wander = Math.sin(z * 9 + x * 3) * 0.018 * (1 - edge);
    p.setXYZ(i, x + wander, 0.004 + body + folds * (0.35 + 0.65 * edge), z + Math.sin(x * 11) * 0.02 * (1 - edge));
  }
  return smooth(sheet);
}

/** A long coat on a hook, flat against a wall behind it. It hangs from its collar at the origin, looks along +Z, and has its sleeves sewn on. */
export function coat(length: number, seed: number): THREE.BufferGeometry {
  const half = (t: number) => (t < 0.09 ? THREE.MathUtils.lerp(0.055, 0.185, Math.sin((t / 0.09) * (Math.PI / 2))) : THREE.MathUtils.lerp(0.185, 0.235, (t - 0.09) / 0.91));
  const body = new THREE.PlaneGeometry(1, 1, 44, 48), p = body.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, t = 0.5 - p.getY(i), edge = Math.sqrt(Math.max(0, 1 - u ** 4));
    // Folds that begin below the shoulders and deepen towards the hem.
    const fold = Math.sin(u * 9 + seed) * 0.5 + Math.sin(u * 17 + seed * 2.3) * 0.3;
    // One side lies over the other down the middle.
    const over = u > 0.06 ? 0.006 : 0;
    p.setXYZ(i, u * half(t) + Math.sin(t * 5 + seed) * 0.006 * t, -t * length - 0.02 * Math.abs(u) * (t < 0.1 ? 1 : 0), edge * (0.035 + 0.045 * Math.min(1, t * 4)) + fold * 0.016 * t * edge + over * edge);
  }
  const parts: THREE.BufferGeometry[] = [body];
  for (const side of [-1, 1]) {
    const way = new THREE.CatmullRomCurve3([new THREE.Vector3(side * 0.09, -0.075, 0.012), new THREE.Vector3(side * 0.175, -0.135, 0.04), new THREE.Vector3(side * 0.225, -0.34, 0.05), new THREE.Vector3(side * 0.24, -0.62, 0.06)]), sleeve = new THREE.TubeGeometry(way, 26, 0.05, 16), q = sleeve.getAttribute('position');
    for (let i = 0; i < q.count; i++) { const y = q.getY(i); q.setZ(i, 0.045 + (q.getZ(i) - 0.045) * 0.8 + 0.004 * Math.sin(y * 46 + seed)); q.setX(i, q.getX(i) + 0.003 * Math.sin(y * 38 + side)); }
    parts.push(sleeve);
  }
  // A collar folded over, in two halves.
  for (const side of [-1, 1]) { const lapel = new THREE.BoxGeometry(0.055, 0.2, 0.008, 2, 6, 1); lapel.rotateZ(side * 0.34); lapel.translate(side * 0.045, -0.085, 0.066); parts.push(lapel); }
  const all = mergeGeometries(parts.map((g) => g.toNonIndexed()))!;
  return smooth(mergeVertices(all.deleteAttribute('normal'), 1e-4));
}
