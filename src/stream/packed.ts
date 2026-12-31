import type { MaterialName } from '../world/apartment/materials';

/** Shapes of one part of a street that were worked out before publishing. All numbers count from `min`, in steps of `step`. */
export interface PackedPart { material: MaterialName; min: [number, number, number]; step: [number, number, number]; uv: number; vertices: number; count: number; }
export interface Shape { material: MaterialName; position: Float32Array; normal: Int8Array; uv: Float32Array; colour: Uint16Array; index: Uint32Array; /** Middle and radius. */ round: [number, number, number, number]; }

const LINEAR = Uint16Array.from({ length: 256 }, (_, i) => { const c = i / 255; return Math.round(65535 * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); });

/** A length, a list of parts as text, and then their numbers: each kind on its own, as differences, low bytes before high ones. That packs best. */
export function readShapes(bytes: Uint8Array): Shape[] {
  const head = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), parts = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + head))) as PackedPart[];
  let at = 4 + head;
  const take = (n: number, size: number): Uint32Array => {
    const out = new Uint32Array(n), mask = size === 4 ? 0xffffffff : 2 ** (8 * size) - 1;
    for (let i = 0, value = 0; i < n; i++) { let d = 0; for (let k = 0; k < size; k++) d |= bytes[at + k * n + i]! << (8 * k); value = (value + d) & mask; out[i] = value >>> 0; }
    at += n * size;
    return out;
  };
  return parts.map(({ material, min, step, uv: grain, vertices, count }) => {
    const position = new Float32Array(vertices * 3), normal = new Int8Array(vertices * 4), uv = new Float32Array(vertices * 2), colour = new Uint16Array(vertices * 4), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 3; k++) { const from = take(vertices, 2); for (let i = 0; i < vertices; i++) { const v = min[k]! + from[i]! * step[k]!; position[i * 3 + k] = v; low[k] = Math.min(low[k]!, v); high[k] = Math.max(high[k]!, v); } }
    for (let k = 0; k < 3; k++) { const from = take(vertices, 1); for (let i = 0; i < vertices; i++) normal[i * 4 + k] = (from[i]! << 24) >> 24; }
    for (let k = 0; k < 2; k++) { const from = take(vertices, 2); for (let i = 0; i < vertices; i++) uv[i * 2 + k] = from[i]! * grain; }
    for (let k = 0; k < 3; k++) { const from = take(vertices, 1); for (let i = 0; i < vertices; i++) colour[i * 4 + k] = LINEAR[from[i]!]!; }
    const index = take(count, 4), middle = low.map((v, k) => (v + high[k]!) / 2) as [number, number, number];
    return { material, position, normal, uv, colour, index, round: [...middle, Math.hypot(high[0]! - middle[0], high[1]! - middle[1], high[2]! - middle[2])] };
  });
}

/** Where the file of a part lies. */
export const fileOf = (sector: string): string => `world/block${sector.replaceAll(':', '_')}.mesh`;
