import * as THREE from 'three';
import { download } from '../core/download';
import type { Closed } from '../geo/places';
import type { Vec3 } from '../physics/Physics';
import data from './bounce.json';
import { DEPOT, FOUR, FRONT, GARAGE, GROCERY, HOME, KERB, LAUNDRY, PHARMACY, SHED, SEVENTEEN, STAIRS, STOREY, TEO, TILIA } from './district/layout';

/** Light that bounced off floors, walls and furniture. `tools/bake-light.js` follows it through the finished rooms once, for each window and lamp alone. The game adds them up as they shine now. */

export type LitPlace = 'home' | Closed;
/** One room, in world coordinates. Nothing is mixed across its walls. Where two overlap, the later one counts. */
export interface BounceBox { room: string; min: Vec3; max: Vec3; }
export const BOXES = 4;
const CELL = 0.4;

const box = (room: string, x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], [a, b, c]: Vec3 = HOME): BounceBox => ({ room, min: [x[0] + a, y[0] + b, z[0] + c], max: [x[1] + a, y[1] + b, z[1] + c] });
const { a: A17, b: B17, stairs: S17, high: HIGH17, storey: STOREY17 } = SEVENTEEN;
/** A room of number 17, on this floor. */
const in17 = (room: string, floor: number, x: readonly [number, number], z: readonly [number, number]): BounceBox => box(room, x, [0, HIGH17], z, [0, KERB + floor * STOREY17, 0]);
const { a: A4, b: B4, stairs: S4 } = FOUR;
/** Heights of the stairs run half a cell further on both ends, because each storey goes on in the next. */
const EDGE = STOREY / (Math.round(STOREY / CELL) * 2);
export const ROOM_BOXES: Record<LitPlace, readonly BounceBox[]> = {
  home: [box('living', [3.9, 10.4], [0, 2.7], [0, 4.2]), box('bedroom', [0, 3.8], [0, 2.7], [0, 4.2]), box('hall', [2.7, 10.4], [0, 2.7], [4.3, 6.45]), box('bathroom', [0, 2.6], [0, 2.7], [4.3, 7])],
  teo: [box('living', [TEO.x[0], 15.2], [0, 2.7], TEO.z), box('bedroom', [15.3, TEO.x[1]], [0, 2.7], TEO.z)],
  stairs: [box('stairs', STAIRS.x, [-0.1 - EDGE, STOREY - 0.1 + EDGE], STAIRS.z), box('lobby', [STAIRS.x[0], STAIRS.landing], [KERB - HOME[1], KERB - HOME[1] + 3], [FRONT, STAIRS.z[0] - 0.1]),
    // No stairs lead on from the highest floor. From the half landing up, it has light of its own.
    box('top', STAIRS.x, [-STOREY / 2, 3], STAIRS.z)],
  grocery: [box('shop', GROCERY.x, [KERB, KERB + GROCERY.top], GROCERY.z, [0, 0, 0])],
  pharmacy: [box('shop', PHARMACY.x, [KERB, KERB + PHARMACY.top], PHARMACY.z, [0, 0, 0])],
  laundry: [box('shop', LAUNDRY.x, [KERB, LAUNDRY.top], LAUNDRY.z, [0, 0, 0]), box('back', LAUNDRY.back.x, [KERB, LAUNDRY.top], [LAUNDRY.z[1] + 0.1, LAUNDRY.z[1] + 0.1 + LAUNDRY.back.deep], [0, 0, 0])],
  shed: [box('shed', SHED.x, [KERB, KERB + SHED.high], SHED.z, [0, 0, 0])],
  tilia: [box('shop', TILIA.x, [KERB, KERB + TILIA.high], TILIA.z, [0, 0, 0])],
  depot: [box('store', DEPOT.x, [KERB, KERB + DEPOT.high], DEPOT.z, [0, 0, 0])],
  garage: [box('hall', GARAGE.x, [KERB, KERB + GARAGE.high], GARAGE.z, [0, 0, 0])],
  stairs17: [box('stairs17', S17.x, [0, 3 * STOREY17 - 0.2], S17.z, [0, KERB, 0])],
  flat1a: [in17('kitchen', 1, [A17.walls[1] + 0.05, A17.x[1]], [0, A17.bath - 0.05]), in17('living', 1, [A17.walls[0] + 0.05, A17.walls[1] - 0.05], A17.z), in17('bedroom', 1, [A17.x[0], A17.walls[0] - 0.05], A17.z), in17('bath', 1, [A17.walls[1] + 0.05, A17.x[1]], [A17.bath + 0.05, A17.z[1]])],
  flat2b: [in17('living', 2, [B17.x[0], B17.walls[0] - 0.05], [B17.deep, B17.z[1]]), in17('kitchen', 2, [B17.walls[0] + 0.05, B17.walls[1] - 0.05], [0, B17.bath - 0.05]), in17('bedroom', 2, [B17.walls[1] + 0.05, B17.x[1]], B17.z), in17('bath', 2, [B17.walls[0] + 0.05, B17.walls[1] - 0.05], [B17.bath + 0.05, B17.z[1]])],
  stairs4: [box('stairs4', S4.x, [0, 3 * STOREY17 - 0.2], [FOUR.front - S4.back, FOUR.front], [0, KERB, 0])],
  flat11: [in17('living', 1, [A4.x[0], A4.x[1]], [A4.walls.living + 0.05, A4.z[1]]), in17('kitchen', 1, [A4.x[0], A4.walls.bath - 0.05], [A4.walls.bedroom + 0.05, A4.walls.living - 0.05]), in17('bedroom', 1, A4.x, [A4.z[0], A4.walls.bedroom - 0.05]), in17('bath', 1, [A4.walls.bath + 0.05, A4.x[1]], [A4.walls.bedroom + 0.05, A4.walls.living - 0.05])],
  flat22: [in17('living', 2, B4.x, [B4.walls.living[1], B4.z[1]]), in17('kitchen', 2, [B4.walls.bath + 0.05, B4.x[1]], [B4.walls.bedroom + 0.05, B4.walls.living[0]]), in17('bedroom', 2, [B4.back, B4.x[1]], [B4.z[0], B4.walls.bedroom - 0.05]), in17('bath', 2, [B4.back, B4.walls.bath - 0.05], [B4.walls.bedroom + 0.05, B4.walls.living[0]])],
};
/** Windows and lamps of the flats in number 17 have the names of their rooms. */
const FLAT17 = ['kitchen-window', 'living-window', 'bedroom-window', 'kitchen-lamp', 'living-lamp', 'bedroom-lamp', 'bath-lamp'] as const;
/** In number 4 the glass goes round corners, so each side of the house is one window. */
const FLAT4 = (side: 'west' | 'east') => [`${side}-windows`, 'south-windows', 'north-windows', 'kitchen-lamp', 'living-lamp', 'bedroom-lamp', 'bath-lamp'] as const;
/** The windows and lamps that were followed one by one, in this order. */
export const SOURCES = {
  home: ['bedroom-window', 'living-window', 'kitchen-window', 'bedroom-light', 'living-light', 'kitchen-light', 'bathroom-light', 'hall-light', 'bedside-lamp', 'tv'],
  teo: ['living-window', 'bedroom-window', 'lamp'], stairs: ['window', 'lamp', 'lobby-lamp'], grocery: ['windows', 'lamps'], pharmacy: ['windows', 'lamps'],
  stairs17: ['window-1', 'window-2', 'house-door', 'lamp-0', 'lamp-1', 'lamp-2'], flat1a: FLAT17, flat2b: FLAT17, laundry: ['windows', 'lamps'], shed: ['window', 'door', 'lamp'], tilia: ['papers', 'door', 'lamps'], depot: ['door', 'lamps'], garage: ['windows', 'roller', 'door', 'lamps'],
  stairs4: ['window-1', 'window-2', 'house-door', 'lamp-0', 'lamp-1', 'lamp-2'], flat11: FLAT4('west'), flat22: FLAT4('east'),
} as const satisfies Record<LitPlace, readonly string[]>;

/** Points where the light was measured, along each side. */
export const pointsIn = ({ min, max }: BounceBox): Vec3 => [0, 1, 2].map((i) => Math.max(2, Math.round((max[i]! - min[i]!) / CELL))) as unknown as Vec3;
const countIn = (one: BounceBox): number => pointsIn(one).reduce((a, b) => a * b, 1);
/** Numbers kept for each point and source: the colour, and which way the light goes. */
export const KEPT = 6, WAY = 2.2;

/** Tells from the furniture whether rooms changed since their light was followed. */
export function printOf(footprints: readonly { min: Vec3; max: Vec3 }[]): number {
  let sum = 0;
  for (const { min, max } of footprints) for (const [i, v] of [...min, ...max].entries()) sum = (sum * 31 + Math.round(v * 100) * (i + 1)) % 1_000_000_007;
  return sum;
}

interface Baked { print: number; at: number; /** For each room and source, the strongest light in it. */ peaks: number[][]; }
export const BAKED = data as unknown as Record<LitPlace, Baked>;
export const BOUNCE_FILE = 'world/bounce.light';
let bytes: Uint8Array | null = null;
export async function loadBounce(): Promise<void> { bytes = await download(BOUNCE_FILE); }
/** For tests. */
export const useBounce = (own: Uint8Array | null): void => { bytes = own; };

export interface BounceUniforms {
  uBounce: THREE.IUniform<THREE.Data3DTexture | null>;
  uBounceMin: THREE.IUniform<THREE.Vector3[]>; uBounceMax: THREE.IUniform<THREE.Vector3[]>;
  /** Points along each side, and the first layer in the texture. */
  uBounceAt: THREE.IUniform<THREE.Vector4[]>;
  uBounceSize: THREE.IUniform<THREE.Vector3>;
  /** Everything in the first box repeats at this height. 0 when it does not. */
  uBounceRepeat: THREE.IUniform<number>;
  /** 0 until the light is there. Then the simple light of the room makes way for it. */
  uBounceOn: THREE.IUniform<number>;
}
/** Share of the light that comes through a door. A little always finds its way around it. */
export const doorway = (open: number): number => 0.06 + 0.94 * open;

/** One black dot, because a shader needs something to look at. */
const NOTHING = (() => { const t = new THREE.Data3DTexture(new Uint16Array(4), 1, 1, 1); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.needsUpdate = true; return t; })();

/** The bounced light of one place. */
export class Bounce {
  readonly uniforms: BounceUniforms;
  private readonly boxes: readonly BounceBox[];
  private readonly points: Vec3[];
  private readonly size: Vec3;
  /** For each box, colour and direction of all points as they are now. */
  private readonly now: Float32Array[];
  private readonly texels: Uint16Array;
  private last: Float32Array | null = null;
  private texture: THREE.Data3DTexture | null = null;

  constructor(readonly place: LitPlace) {
    const boxes = this.boxes = ROOM_BOXES[place], far = () => new THREE.Vector3(1e6, 1e6, 1e6);
    this.points = boxes.map(pointsIn);
    const deep = this.points.reduce((sum, [, , z]) => sum + z, 0);
    this.size = [Math.max(...this.points.map((p) => p[0])), Math.max(...this.points.map((p) => p[1])), deep * 2];
    this.now = boxes.map((one) => new Float32Array(countIn(one) * KEPT));
    this.texels = new Uint16Array(this.size[0] * this.size[1] * this.size[2] * 4);
    let layer = 0;
    const at = this.points.map(([x, y, z]) => { const v = new THREE.Vector4(x, y, z, layer); layer += z; return v; });
    const fill = <T>(list: T[], make: () => T) => [...list, ...Array.from({ length: BOXES - list.length }, make)];
    this.uniforms = {
      uBounce: { value: NOTHING }, uBounceMin: { value: fill(boxes.map(({ min }) => new THREE.Vector3(...min)), far) }, uBounceMax: { value: fill(boxes.map(({ max }) => new THREE.Vector3(...max)), far) },
      uBounceAt: { value: fill(at, () => new THREE.Vector4(1, 1, 1, 0)) }, uBounceSize: { value: new THREE.Vector3(...this.size) }, uBounceRepeat: { value: place === 'stairs' ? STOREY : 0 }, uBounceOn: { value: 0 },
    };
  }

  /** How bright each window and lamp is now, in the order of `SOURCES`. `open` tells how much of a source reaches a room, through doors. */
  shine(sources: readonly THREE.Vector3[], open: (source: number, room: string) => number = () => 1): void {
    if (!bytes) return;
    const { peaks, at } = BAKED[this.place], n = sources.length;
    if (!peaks.length) return;
    const power = new Float32Array(this.boxes.length * n * 3);
    this.boxes.forEach(({ room }, b) => sources.forEach((s, i) => { const k = open(i, room), j = (b * n + i) * 3; power[j] = s.x * k; power[j + 1] = s.y * k; power[j + 2] = s.z * k; }));
    // Daylight changes slowly. Only what can be seen is worked out again.
    const { last } = this;
    if (last && power.every((v, i) => Math.abs(v - last[i]!) <= 0.004 * Math.max(v, last[i]!) + 1e-5)) return;
    this.last = power;
    let from = at;
    this.boxes.forEach((one, b) => {
      const count = countIn(one), sum = this.now[b]!.fill(0);
      for (let i = 0; i < n; i++, from += count * KEPT) {
        const peak = peaks[b]![i]!, j = (b * n + i) * 3, r = power[j]!, g = power[j + 1]!, blue = power[j + 2]!;
        if (peak <= 0 || r + g + blue <= 0) continue;
        const k = peak / (255 * 255);
        for (let p = 0; p < count; p++) {
          const a = from + p * KEPT, o = p * KEPT, R = bytes![a]! ** 2 * k * r, G = bytes![a + 1]! ** 2 * k * g, B = bytes![a + 2]! ** 2 * k * blue, l = ((0.24 * R + 0.62 * G + 0.14 * B) * WAY) / 127;
          sum[o]! += R; sum[o + 1]! += G; sum[o + 2]! += B;
          sum[o + 3]! += (bytes![a + 3]! - 128) * l; sum[o + 4]! += (bytes![a + 4]! - 128) * l; sum[o + 5]! += (bytes![a + 5]! - 128) * l;
        }
      }
    });
    this.upload();
  }

  private upload(): void {
    const { texels, size: [W, H, D] } = this, half = THREE.DataUtils.toHalfFloat;
    this.points.forEach(([x, y, z], b) => {
      const from = this.now[b]!, layer = this.uniforms.uBounceAt.value[b]!.w;
      for (let k = 0, p = 0; k < z; k++) for (let j = 0; j < y; j++) for (let i = 0; i < x; i++, p += KEPT) for (let half2 = 0; half2 < 2; half2++) {
        const t = (((k + layer + (half2 * D) / 2) * H + j) * W + i) * 4;
        for (let c = 0; c < 3; c++) texels[t + c] = half(from[p + half2 * 3 + c]!);
      }
    });
    if (!this.texture) {
      const t = this.texture = new THREE.Data3DTexture(texels, W, H, D);
      Object.assign(t, { format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 });
      this.uniforms.uBounce.value = t;
    }
    this.texture.needsUpdate = true;
    this.uniforms.uBounceOn.value = 1;
  }

  /** Bounced light at a point in the world, from all sides together. Null until it is there. */
  at(p: THREE.Vector3): THREE.Vector3 | null {
    if (!this.uniforms.uBounceOn.value) return null;
    let best = 0, near = Infinity, inside = p.y;
    this.boxes.forEach(({ min, max }, i) => {
      const v = i || !this.uniforms.uBounceRepeat.value ? p.y : min[1] + THREE.MathUtils.euclideanModulo(p.y - min[1], STOREY);
      const out = Math.max(min[0] - p.x, p.x - max[0], min[1] - v, v - max[1], min[2] - p.z, p.z - max[2]);
      if (out <= near) { near = Math.max(out, 0); best = i; inside = v; }
    });
    const { min, max } = this.boxes[best]!, n = this.points[best]!, at = [p.x, inside, p.z];
    const [i, j, k] = at.map((v, a) => Math.min(n[a]! - 1, Math.max(0, Math.floor(((v - min[a]!) / (max[a]! - min[a]!)) * n[a]!)))) as [number, number, number];
    const o = ((k * n[1] + j) * n[0] + i) * KEPT, light = this.now[best]!;
    return new THREE.Vector3(light[o], light[o + 1], light[o + 2]);
  }

  dispose(): void { this.texture?.dispose(); }
}

/** `bounced(p, n)`: what reaches a surface at `p` that faces `n`, after at least one bounce. */
export const BOUNCED = /* glsl */ `
  uniform highp sampler3D uBounce;
  uniform vec3 uBounceMin[${BOXES}], uBounceMax[${BOXES}], uBounceSize;
  uniform vec4 uBounceAt[${BOXES}];
  uniform float uBounceRepeat, uBounceOn;
  vec3 bounced(vec3 p, vec3 n) {
    // Most of a cell away from the surface, so that points behind it do not count.
    p += n * 0.32;
    int box = 0; float near = 1e5; vec3 inBox = p;
    for (int i = 0; i < ${BOXES}; i++) {
      vec3 q = p;
      if (i == 0 && uBounceRepeat > 0.0) q.y = uBounceMin[0].y + mod(q.y - uBounceMin[0].y, uBounceRepeat);
      vec3 out3 = max(uBounceMin[i] - q, q - uBounceMax[i]);
      float outside = max(max(out3.x, out3.y), out3.z);
      if (outside <= near) { near = max(outside, 0.0); box = i; inBox = q; }
    }
    vec4 at = uBounceAt[box];
    vec3 f = clamp((inBox - uBounceMin[box]) / (uBounceMax[box] - uBounceMin[box]) * at.xyz - 0.5, vec3(0.0), at.xyz - 1.0) + 0.5;
    f.z += at.w;
    vec3 light = textureLod(uBounce, f / uBounceSize, 0.0).rgb;
    f.z += uBounceSize.z * 0.5;
    vec3 way = textureLod(uBounce, f / uBounceSize, 0.0).rgb;
    float l = max(dot(light, vec3(0.24, 0.62, 0.14)), 1e-5);
    // How much of it a side gets: more towards the light, less away from it, but never nothing. After Geomerics, "Reconstructing diffuse lighting from spherical harmonics".
    float far = max(length(way), 1e-5), r = min(far / (2.0 * l), 0.95), a = (1.0 - r) / (1.0 + r), e = 1.0 + 2.0 * r;
    // Eyes get used to dim rooms, and to the colour of the light in them.
    light = mix(vec3(l), light, 0.68) * pow(clamp(0.3 / l, 1.0, 60.0), 0.62) * (a + (1.0 - a) * (e + 1.0) * pow(0.5 + 0.5 * dot(way, n) / far, e));
    // The faint light that is left in the darkest night. Next to a lamp nobody sees it.
    return light + vec3(0.045, 0.052, 0.066) / (1.0 + 40.0 * dot(light, vec3(0.24, 0.62, 0.14)));
  }
`;
