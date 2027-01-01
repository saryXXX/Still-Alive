import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import type { Builder } from '../apartment/Builder';

/** Heights of the straight wires, and of the coil above them. */
export const WIRES = Array.from({ length: 9 }, (_, i) => 0.7 + i * 0.19), COIL = 2.4;
/** Height of a strand in the part that can be cut, from below. The last one is the coil. */
export const strandAt = (i: number): number => WIRES[i] ?? COIL - 0.2;
type Along = 'x' | 'z';
/** A point of a fence: along it, above the ground, and across. */
export const across = (along: Along, at: number) => (u: number, y: number, d: number): Vec3 => (along === 'x' ? [u, y, at + d] : [at + d, y, u]);

/** Concrete blocks in a row, never quite straight. */
export function blocksOf(from: Vec3, to: Vec3, turn: number, heightAt: (x: number, z: number) => number): { at: Vec3; turn: number }[] {
  const wobble = (i: number, k: number) => Math.sin(i * 7.3 + k) * 0.05, long = Math.hypot(to[0] - from[0], to[2] - from[2]), n = Math.ceil(long / 1.6);
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n, x = from[0] + (to[0] - from[0]) * t, z = from[2] + (to[2] - from[2]) * t;
    return { at: [x + wobble(i, 1), heightAt(x, z), z + wobble(i, 2)], turn: turn + wobble(i, 3) };
  });
}

/** Razor wire in loops around a line of this length, along X or Z. */
export function coil(b: Pick<Builder, 'shape'>, along: Along, middle: Vec3, long: number): void {
  const n = Math.max(1, Math.round(long / 0.42));
  const line = new THREE.CatmullRomCurve3(Array.from({ length: n * 6 + 1 }, (_, i) => new THREE.Vector3(((i / (n * 6)) - 0.5) * long, Math.sin((i * Math.PI) / 3) * 0.2, Math.cos((i * Math.PI) / 3) * 0.2)));
  b.shape('metal', '#8a887f', new THREE.TubeGeometry(line, n * 12, 0.007, 3), middle, [0, along === 'x' ? 0 : Math.PI / 2, 0]);
}

/** Posts and wire above the concrete. `gap` is a part between two posts that somebody else fills. */
export function wires(b: Builder, along: Along, at: number, from: number, to: number, gap?: readonly [number, number]): void {
  const place = across(along, at);
  for (let u = from; u <= to + 0.01; u += (to - from) / Math.round((to - from) / 2.4)) b.box('metal', '#5b5a55', place(u - 0.025, 0, 0.32), place(u + 0.025, 2.3, 0.37), { touch: false });
  for (const [a, c] of gap ? [[from, gap[0]], [gap[1], to]] as const : [[from, to]] as const) {
    for (const y of WIRES) b.box('metal', '#6c6a63', place(a, y, 0.34), place(c, y + 0.006, 0.346), { touch: false });
    coil(b, along, place((a + c) / 2, COIL, 0.34), c - a);
  }
}
