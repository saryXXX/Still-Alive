import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import type { Builder, Colour } from '../apartment/Builder';

/** One line across the body: how far from the middle of the car, half its width, and the heights of its underside, shoulder and roof or bonnet. */
type Station = readonly [z: number, half: number, low: number, shoulder: number, top: number];
interface CarKind {
  length: number; width: number; height: number; wheel: number; axles: readonly [number, number];
  body: readonly Station[];
  /** Cabin: bottom front, top front, top rear, bottom rear, as distances from the middle, then the height of the roof and half its width. */
  cabin: readonly [number, number, number, number]; roof: number; roofHalf: number;
  /** Doors, as distances from the middle. */
  seams: readonly number[];
  /** No side windows behind the front seats. */
  cargo?: boolean;
}

/** Positive Z is the front. Measures in metres of ordinary cars of three shapes. */
export const CARS = {
  saloon: {
    length: 4.5, width: 1.78, height: 1.44, wheel: 0.32, axles: [1.36, -1.32], roof: 1.44, roofHalf: 0.6, seams: [0.78, -0.12, -1.0],
    body: [[-2.25, 0.7, 0.42, 0.8, 0.86], [-2.18, 0.8, 0.3, 0.86, 0.96], [-1.7, 0.87, 0.24, 0.88, 0.99], [-0.6, 0.89, 0.22, 0.88, 0.95], [0.6, 0.89, 0.22, 0.87, 0.94], [1.1, 0.89, 0.22, 0.84, 0.93], [1.75, 0.86, 0.24, 0.74, 0.82], [2.1, 0.79, 0.28, 0.64, 0.7], [2.25, 0.66, 0.36, 0.56, 0.6]],
    cabin: [1.08, 0.32, -0.92, -1.62],
  },
  hatch: {
    length: 3.9, width: 1.7, height: 1.5, wheel: 0.3, axles: [1.24, -1.2], roof: 1.49, roofHalf: 0.6, seams: [0.66, -0.4],
    body: [[-1.95, 0.72, 0.4, 0.82, 0.92], [-1.88, 0.8, 0.28, 0.9, 0.98], [-1.4, 0.84, 0.22, 0.92, 0.98], [-0.4, 0.85, 0.2, 0.9, 0.96], [0.5, 0.85, 0.2, 0.88, 0.95], [1.0, 0.85, 0.2, 0.86, 0.95], [1.5, 0.82, 0.22, 0.76, 0.86], [1.82, 0.75, 0.27, 0.66, 0.73], [1.95, 0.63, 0.35, 0.56, 0.62]],
    cabin: [1.06, 0.36, -1.38, -1.84],
  },
  van: {
    length: 4.9, width: 1.92, height: 2.05, wheel: 0.33, axles: [1.62, -1.5], roof: 2.05, roofHalf: 0.82, seams: [1.35, 0.35], cargo: true,
    body: [[-2.45, 0.92, 0.36, 1.08, 1.12], [-2.4, 0.95, 0.26, 1.08, 1.12], [-0.8, 0.96, 0.24, 1.08, 1.12], [0.9, 0.96, 0.24, 1.08, 1.12], [1.6, 0.95, 0.24, 1.02, 1.1], [2.1, 0.9, 0.26, 0.84, 0.94], [2.38, 0.82, 0.3, 0.68, 0.76], [2.45, 0.72, 0.38, 0.6, 0.64]],
    cabin: [1.75, 0.95, -2.36, -2.44],
  },
} as const satisfies Record<string, CarKind>;
export type CarName = keyof typeof CARS;

/** Smooth sheet through rows of points. Sides stay sharp where `rows` begin and end. */
function sheet(rows: readonly (readonly Vec3[])[], flip = false): THREE.BufferGeometry {
  const n = rows[0]!.length, index: number[] = [];
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
    index.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2) as number[], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(rows.length * n * 2).fill(0), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const curve = (stations: readonly Station[], samples: number): Station[] => {
  const out: Station[] = [], first = stations[0]![0], last = stations.at(-1)![0];
  for (let i = 0; i <= samples; i++) {
    const z = first + ((last - first) * i) / samples;
    let k = stations.findIndex((s) => s[0] >= z - 1e-9);
    k = Math.max(1, k);
    const a = stations[k - 1]!, b = stations[k]!, p = stations[Math.max(0, k - 2)]!, q = stations[Math.min(stations.length - 1, k + 1)]!;
    const t = (z - a[0]) / (b[0] - a[0]);
    // Smooth through every station without swinging past it.
    const at = (i_: 1 | 2 | 3 | 4) => {
      const d = b[i_] - a[i_], slope = (x: Station, y: Station) => (y[0] === x[0] ? 0 : (y[i_] - x[i_]) / (y[0] - x[0])), h = b[0] - a[0];
      const limit = (m: number) => (d === 0 || m * d < 0 ? 0 : Math.sign(d) * Math.min(Math.abs(m), 3 * Math.abs(d / h)));
      const m0 = limit(slope(p, b)) * h, m1 = limit(slope(a, q)) * h;
      return (2 * t ** 3 - 3 * t ** 2 + 1) * a[i_] + (t ** 3 - 2 * t ** 2 + t) * m0 + (3 * t ** 2 - 2 * t ** 3) * b[i_] + (t ** 3 - t ** 2) * m1;
    };
    out.push([z, at(1), at(2), at(3), at(4)]);
  }
  return out;
};

export interface CarOptions { colour: Colour; /** Which tyres are flat: front left, front right, rear left, rear right. */ flat?: readonly number[]; plate?: string; }

/** Builds a car around the middle of its base, with its front toward positive Z. */
export function buildCar(b: Builder, name: CarName, { colour, flat = [] }: CarOptions): void {
  const kind: CarKind = CARS[name], no = { touch: false } as const, half = kind.length / 2;
  const [f0, f1, r1, r0] = kind.cabin, R = kind.wheel;
  const rows = curve(kind.body, 40);
  const DARK = '#0d0f11', TRIM = '#1c1d1e';
  // Sides, one curve from sill to shoulder, then the deck across the car.
  for (const side of [1, -1]) {
    b.shape('paint', colour, sheet(rows.map(([z, w, low, shoulder]) => {
      const out: Vec3[] = [];
      for (let j = 0; j <= 9; j++) {
        const t = j / 9, y = low + (shoulder - low) * t;
        // Tucked in below, widest at two thirds, with a crease under the windows.
        const bulge = 1 - 0.075 * (1 - Math.min(1, t / 0.3)) ** 2 - 0.04 * Math.max(0, (t - 0.72) / 0.28) ** 1.6 - (Math.abs(t - 0.78) < 0.06 ? 0.006 : 0);
        out.push([side * w * bulge, y, z]);
      }
      return out;
    }), side < 0), [0, 0, 0]);
  }
  b.shape('paint', colour, sheet(rows.map(([z, w, , shoulder, top]) => {
    const out: Vec3[] = [];
    for (let j = 0; j <= 14; j++) { const u = j / 7 - 1; out.push([u * w * 0.96, shoulder + (top - shoulder) * (1 - Math.abs(u) ** 3.4), z]); }
    return out;
  }), true), [0, 0, 0]);
  // Front and rear faces.
  for (const [end, i] of [[1, rows.length - 1], [-1, 0]] as const) {
    const [z, w, low, shoulder, top] = rows[i]!;
    b.box('paint', colour, [-w * 0.96, low, z - (end > 0 ? 0.05 : -0.004)], [w * 0.96, (shoulder + top) / 2, z + (end > 0 ? -0.004 : 0.05)], { touch: false, round: 0.02 });
    b.box('matte', TRIM, [-w * 0.98, low - 0.04, z - 0.09 * end - 0.05], [w * 0.98, low + 0.1, z - 0.09 * end + 0.12 * end + 0.05], { touch: false, round: 0.03 });
  }
  b.box('matte', DARK, [-kind.width / 2 + 0.14, 0.17, -half + 0.25], [kind.width / 2 - 0.14, 0.42, half - 0.25], no);

  // Cabin: roof and pillars in paint, everything else dark glass.
  const deck = (z: number): readonly [number, number] => { const s = rows.reduce((x, y) => (Math.abs(y[0] - z) < Math.abs(x[0] - z) ? y : x)); return [s[1] * 0.955, s[3] - 0.012]; };
  const top = kind.roof, H = kind.roofHalf, edge = top - 0.075;
  const lower = (z: number, side: number): Vec3 => { const [w, y] = deck(z); return [side * w, y, z]; };
  const crown = (z: number, side: number): Vec3 => [side * (H + 0.05), edge - 0.02 * Math.abs((z - (f1 + r1) / 2) / (f1 - r1)) * 2, z];
  const across = (p: Vec3, q: Vec3, bow: number, axis: 1 | 2): Vec3[] => Array.from({ length: 13 }, (_, i) => {
    const t = i / 12, k = 4 * t * (1 - t) * bow;
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + (axis === 1 ? k : 0), p[2] + (q[2] - p[2]) * t + (axis === 2 ? k : 0)];
  });
  const mix = (p: Vec3, q: Vec3, t: number): Vec3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  const glass = (g: THREE.BufferGeometry) => b.shape('gloss', DARK, g, [0, 0, 0]);
  const screen = (z0: number, z1: number, bow: number, flip: boolean) => {
    const r = [0, 0.25, 0.5, 0.75, 1].map((t) => across(mix(lower(z0, -1), crown(z1, -1), t), mix(lower(z0, 1), crown(z1, 1), t), bow * (1 - 0.4 * t), 2));
    glass(sheet(r, flip));
  };
  screen(f0, f1, 0.1, false); screen(r0, r1, -0.06, true);
  for (const side of [1, -1]) {
    const pane = (zs0: number, zs1: number, zt0: number, zt1: number, material: 'gloss' | 'paint', c: Colour) => {
      const steps = 6, bottom = Array.from({ length: steps + 1 }, (_, i) => lower(zs0 + ((zs1 - zs0) * i) / steps, side)), up = Array.from({ length: steps + 1 }, (_, i) => crown(zt0 + ((zt1 - zt0) * i) / steps, side));
      b.shape(material, c, sheet([bottom, bottom.map((p, i) => { const m = mix(p, up[i]!, 0.5); return [m[0] + side * 0.02, m[1], m[2]] as Vec3; }), up], side > 0), [0, 0, 0]);
    };
    if (kind.cargo) { pane(0.35, f0, 0.3, f1, 'gloss', DARK); pane(r0, 0.35, r1, 0.3, 'paint', colour); } else pane(r0, f0, r1, f1, 'gloss', DARK);
    // Pillars along the glass, and the frame of the doors.
    const bar = (p: Vec3, q: Vec3, w: number, c: Colour, out = 0.008) => {
      const a = new THREE.Vector3(...p), e = new THREE.Vector3(...q), mid = a.clone().add(e).multiplyScalar(0.5), g = new THREE.BoxGeometry(w, a.distanceTo(e), w * 0.7);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), e.clone().sub(a).normalize()));
      b.shape('paint', c, g, [mid.x + side * out, mid.y, mid.z]);
    };
    bar(lower(f0, side), crown(f1, side), 0.062, colour, -0.012);
    bar(lower(r0, side), crown(r1, side), kind.cargo ? 0.05 : 0.1, colour, -0.02);
    for (const z of kind.seams.slice(1)) {
      const t = (z - r0) / (f0 - r0);
      if (!kind.cargo && t > 0.06) bar(lower(z, side), crown(r1 + (f1 - r1) * t, side), 0.05, TRIM, 0.012);
    }
    // Shut lines, handles, mirror, sill.
    for (const z of kind.seams) { const [w, y] = deck(z); b.box('matte', DARK, [side * w * 1.045 - 0.012, 0.3, z - 0.004], [side * w * 1.045 + 0.004 * side + 0.008, y, z + 0.004], no); }
    for (const z of kind.seams.slice(1)) { const [w, y] = deck(z); const x = side * (w * 1.045 + 0.01); b.box('metal', '#8f918f', [Math.min(x, x + side * 0.02), y - 0.13, z + 0.08], [Math.max(x, x + side * 0.02), y - 0.105, z + 0.24], { touch: false, round: 0.008 }); }
    const [mw, my] = deck(f0 - 0.18), mx = side * (mw + 0.11);
    b.ball('paint', colour, [mx, my + 0.09, f0 - 0.2], [0.1, 0.07, 0.055]);
    b.box('gloss', '#7f8a90', [mx - 0.075, my + 0.045, f0 - 0.262], [mx + 0.075, my + 0.135, f0 - 0.25], { touch: false, round: 0.01 });
  }
  // Roof, slightly domed.
  const span = Array.from({ length: 9 }, (_, i) => { const z = r1 + ((f1 - r1) * i) / 8, e = 0.05 * (1 - (2 * i / 8 - 1) ** 4); return across(crown(z, -1), crown(z, 1), 0.03 + e, 1); });
  b.shape('paint', colour, sheet(span, true), [0, 0, 0]);

  // Lights, grille and plates.
  const front = rows.at(-1)!, rear = rows[0]!;
  for (const side of [1, -1]) {
    b.ball('gloss', '#c9cfd0', [side * front[1] * 0.86, front[3] - 0.03, front[0] - 0.07], [0.17, 0.075, 0.1], [0, side * 0.45, 0]);
    b.ball('gloss', DARK, [side * front[1] * 0.86, front[3] - 0.03, front[0] - 0.085], [0.185, 0.088, 0.1], [0, side * 0.45, 0]);
    // Vans carry upright lamps in the corners of the back doors.
    if (kind.cargo) { const x = side * rear[1] * 0.92; b.box('gloss', '#6e1512', [x - 0.065, 0.66, rear[0] - 0.062], [x + 0.065, 1.0, rear[0] - 0.02], { touch: false, round: 0.02 }); }
    else b.ball('gloss', '#6e1512', [side * rear[1] * 0.93, rear[3] - 0.05, rear[0] + 0.05], [0.13, 0.075, 0.07], [0, -side * 0.35, 0]);
  }
  b.box('matte', DARK, [-front[1] * 0.55, front[2] + 0.1, front[0] - 0.02], [front[1] * 0.55, front[3] - 0.06, front[0] + 0.004], { touch: false, round: 0.012 });
  for (const [z, y, c] of [[front[0] + 0.012, front[2] + 0.02, '#c9c8bd'], [rear[0] - 0.012, rear[2] + 0.18, '#c9c8bd']] as const) b.box('matte', c, [-0.26, y, z - 0.006], [0.26, y + 0.11, z + 0.006], { touch: false, round: 0.004 });

  // Wheels in dark arches.
  kind.axles.forEach((z, axle) => [1, -1].forEach((side, s) => {
    const w = deck(z)[0] * 1.035, low = flat.includes(axle * 2 + s), y = low ? R - 0.045 : R, turn: Vec3 = [0, 0, Math.PI / 2];
    b.tube('matte', DARK, [side * (w - 0.1), R + 0.02, z], 0.22, R + 0.055, R + 0.055, { turn, touch: false, segments: 32 });
    b.tube('matte', '#1f1f1f', [side * (w - 0.075), y, z], 0.2, R, R, { turn, touch: false, segments: 32 });
    if (low) b.box('matte', '#1f1f1f', [side * (w - 0.075) - 0.12, 0, z - R * 0.62], [side * (w - 0.075) + 0.12, 0.09, z + R * 0.62], { touch: false, round: 0.04 });
    b.tube('metal', '#6f7070', [side * (w + 0.022), y, z], 0.012, R * 0.66, R * 0.66, { turn, touch: false, segments: 28 });
    b.tube('matte', DARK, [side * (w + 0.026), y, z], 0.01, R * 0.56, R * 0.56, { turn, touch: false, segments: 28 });
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 + axle * 0.7 + s, l = R * 0.32;
      b.box('metal', '#8b8c8a', [side * (w + 0.034) - 0.008, y + Math.cos(a) * l - R * 0.3, z + Math.sin(a) * l - 0.028], [side * (w + 0.034) + 0.008, y + Math.cos(a) * l + R * 0.3, z + Math.sin(a) * l + 0.028], { touch: false, turn: [a, 0, 0], round: 0.006 });
    }
    b.tube('metal', '#777876', [side * (w + 0.038), y, z], 0.02, 0.05, 0.05, { turn, touch: false, segments: 16 });
  }));
}
