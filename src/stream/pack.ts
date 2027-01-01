import * as THREE from 'three';
import type { Physics } from '../physics/Physics';
import { Builder } from '../world/apartment/Builder';
import { plainMaterials } from '../world/apartment/materials';
import { buildShell } from '../world/district/blockShell';
import type { FrontKit } from '../world/district/fronts';
import type { NorthPart, Part } from '../world/district/layout';
import { buildNorth } from '../world/district/northShell';
import type { PackedPart } from './packed';

/** Width in metres after which a surface repeats, so that no number gets large. Surfaces without a picture need none. */
const REPEATS: Record<string, number> = { wood: 1.6, cloth: 0.36, asphalt: 3, pavement: 2.4, terrazzo: 1.2, brick: 1.9, concrete: 2.2, oldBrick: 2, plaster: 2.5, cobbles: 2.2, grass: 2.6, leaves: 2.4 };

/** Works the shapes of a part of the street out and writes them as src/stream/packed.ts reads them. Used by tools/pack-block.mjs, and by the test that compares the file with the code. */
export function packShell(part: Part): Uint8Array {
  const nobody = { addBox: () => {}, addBoxes: () => {} } as unknown as Physics, b = new Builder(nobody, plainMaterials(), [0, 0, 0]);
  b.edges = 3;
  const kit: FrontKit<Builder> = { b, board: () => {}, bulb: new THREE.MeshBasicMaterial({ name: '' }) };
  if (part === 's:0:0' || part === 's:-1:0') buildShell(kit, part); else buildNorth(kit, part as NorthPart);
  const parts: PackedPart[] = [], chunks: Uint8Array[] = [];
  const put = (values: number[], size: number): void => {
    const n = values.length, out = new Uint8Array(n * size);
    for (let i = 0, before = 0; i < n; i++) { const d = (values[i]! - before) >>> 0; before = values[i]!; for (let k = 0; k < size; k++) out[k * n + i] = (d >>> (8 * k)) & 255; }
    chunks.push(out);
  };
  for (const child of b.finish().children) {
    const mesh = child as THREE.Mesh, { name } = mesh.material as THREE.Material;
    if (!name) continue;
    const { position, normal, uv, color } = mesh.geometry.attributes as Record<string, THREE.BufferAttribute>, repeat = REPEATS[name], count = position!.count;
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox!, low = min.toArray(), step = max.toArray().map((v, k) => Math.max((v - low[k]!) / 65535, 1e-6)) as [number, number, number];
    const flat = new Float32Array(count * 2);
    // Every triangle may start at any repetition of its picture.
    for (let i = 0; i < count; i += 3) for (let k = 0; k < 2; k++) {
      const all = [0, 1, 2].map((j) => uv!.getComponent(i + j, k)), off = repeat ? Math.floor(Math.min(...all) / repeat) * repeat : Math.min(...all);
      for (let j = 0; j < 3; j++) flat[(i + j) * 2 + k] = all[j]! - off;
    }
    let grain = 0;
    for (const v of flat) grain = Math.max(grain, v);
    grain = Math.max(grain / 65535, 1e-6);
    const known = new Map<string, number>(), index: number[] = [], lists: number[][] = Array.from({ length: 11 }, () => []), tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      tint.setRGB(color!.getX(i), color!.getY(i), color!.getZ(i)).convertLinearToSRGB();
      const row = [
        ...[0, 1, 2].map((k) => Math.round((position!.getComponent(i, k) - low[k]!) / step[k]!)), ...[0, 1, 2].map((k) => Math.round(normal!.getComponent(i, k) * 127)),
        ...[0, 1].map((k) => (repeat ? Math.round(flat[i * 2 + k]! / grain) : 0)), ...[tint.r, tint.g, tint.b].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)),
      ], key = row.join();
      let at = known.get(key);
      if (at === undefined) { known.set(key, at = known.size); row.forEach((v, k) => lists[k]!.push(v)); }
      index.push(at);
    }
    parts.push({ material: name as PackedPart['material'], min: low, step, uv: grain, vertices: known.size, count: index.length });
    lists.forEach((list, k) => put(list, k < 3 || k === 6 || k === 7 ? 2 : 1));
    put(index, 4);
  }
  const head = new TextEncoder().encode(JSON.stringify(parts)), out = new Uint8Array(4 + head.length + chunks.reduce((n, c) => n + c.length, 0));
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  let at = 4 + head.length;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
  return out;
}

/** A short number that changes with any of these bytes. */
export function markOf(bytes: Uint8Array): number { let h = 0x811c9dc5; for (const byte of bytes) h = Math.imul(h ^ byte, 0x01000193) >>> 0; return h; }
